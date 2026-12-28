import crypto from "crypto";
import env from "../../../config/env.config.js";
import ApiError from "../../../utils/apiError.util.js";
import { CHECKPOINT_VERSION, GENESIS_HASH } from "../constants/security.constants.js";
import { canonicalizeValue, canonicalStringify } from "./canonicalize.util.js";

const MIN_PRODUCTION_SECRET_LENGTH = 32;

/**
 * Resolves and validates the dedicated checkpoint HMAC secret.
 * Never reuses JWT_SECRET and never logs secret material.
 */
export const resolveCheckpointHmacSecret = ({
  secretOverride,
  nodeEnv = process.env.NODE_ENV || env.NODE_ENV,
  jwtSecret = process.env.JWT_SECRET ?? env.JWT_SECRET,
} = {}) => {
  const raw =
    secretOverride !== undefined
      ? secretOverride
      : process.env.AUDIT_CHECKPOINT_HMAC_SECRET ?? env.AUDIT_CHECKPOINT_HMAC_SECRET;

  const secret = typeof raw === "string" ? raw.trim() : "";
  if (!secret) {
    throw new ApiError(
      500,
      "AUDIT_CHECKPOINT_HMAC_SECRET is required for checkpoint signing and verification.",
      "AUDIT_CHECKPOINT_SECRET_MISSING",
    );
  }

  const trimmedJwt = typeof jwtSecret === "string" ? jwtSecret.trim() : "";
  if (trimmedJwt && secret === trimmedJwt) {
    throw new ApiError(
      500,
      "AUDIT_CHECKPOINT_HMAC_SECRET must be distinct from JWT_SECRET.",
      "AUDIT_CHECKPOINT_SECRET_REUSE",
    );
  }

  if (nodeEnv === "production" && secret.length < MIN_PRODUCTION_SECRET_LENGTH) {
    throw new ApiError(
      500,
      `AUDIT_CHECKPOINT_HMAC_SECRET must be at least ${MIN_PRODUCTION_SECRET_LENGTH} characters in production.`,
      "AUDIT_CHECKPOINT_SECRET_WEAK",
    );
  }

  return secret;
};

export const buildCanonicalCheckpointPayload = (checkpoint) =>
  canonicalizeValue({
    checkpointVersion: Number(checkpoint.checkpointVersion ?? CHECKPOINT_VERSION),
    checkpointId: String(checkpoint.checkpointId),
    partitionKey: String(checkpoint.partitionKey),
    fromSeq: Number(checkpoint.fromSeq),
    toSeq: Number(checkpoint.toSeq),
    eventCount: Number(checkpoint.eventCount),
    headHash: String(checkpoint.headHash),
    prevCheckpointHash: String(checkpoint.prevCheckpointHash ?? GENESIS_HASH),
    createdAt: checkpoint.createdAt,
  });

export const signCheckpoint = (checkpoint, secretOptions = {}) => {
  const secret = resolveCheckpointHmacSecret(secretOptions);
  const canonicalJson = canonicalStringify(buildCanonicalCheckpointPayload(checkpoint));
  return crypto.createHmac("sha256", secret).update(canonicalJson, "utf8").digest("hex");
};

export const verifyCheckpointSignature = (checkpoint, secretOptions = {}) => {
  try {
    const expected = signCheckpoint(checkpoint, secretOptions);
    const provided = typeof checkpoint?.hmacSignature === "string" ? checkpoint.hmacSignature.trim() : "";

    if (!provided || !/^[a-f0-9]{64}$/i.test(provided)) {
      return { valid: false, reason: "MISSING_OR_MALFORMED_SIGNATURE" };
    }

    const expectedBuf = Buffer.from(expected, "hex");
    const providedBuf = Buffer.from(provided.toLowerCase(), "hex");
    if (expectedBuf.length !== providedBuf.length) {
      return { valid: false, reason: "SIGNATURE_LENGTH_MISMATCH" };
    }

    const valid = crypto.timingSafeEqual(expectedBuf, providedBuf);
    return valid
      ? { valid: true, reason: null }
      : { valid: false, reason: "INVALID_CHECKPOINT_SIGNATURE" };
  } catch (error) {
    return {
      valid: false,
      reason: error?.code || "SIGNATURE_VERIFICATION_ERROR",
      message: error?.message,
    };
  }
};

/**
 * External immutable checkpoint sink adapter.
 * Defaults to unconfigured unless an explicit custom adapter or SECURITY_CHECKPOINT_SINK_URL is provided.
 */
export const createExternalCheckpointSink = ({
  sinkUrl = process.env.SECURITY_CHECKPOINT_SINK_URL ?? env.SECURITY_CHECKPOINT_SINK_URL,
  fetchImpl = globalThis.fetch,
  timeoutMs = 5000,
} = {}) => {
  const normalizedUrl = typeof sinkUrl === "string" ? sinkUrl.trim() : "";
  const isConfigured = Boolean(normalizedUrl && typeof fetchImpl === "function");

  return {
    sinkType: normalizedUrl ? "HTTP_WORM_SINK" : "NONE",
    isConfigured: () => isConfigured,

    async writeCheckpoint(checkpoint) {
      if (!isConfigured) {
        return {
          configured: false,
          anchored: false,
          status: "NOT_CONFIGURED",
          sinkType: "NONE",
          anchorRef: null,
          anchoredAt: null,
        };
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetchImpl(normalizedUrl, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: canonicalStringify(checkpoint),
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new ApiError(502, `External checkpoint sink returned HTTP ${res.status}`, "EXTERNAL_SINK_ERROR");
        }
        const body = await res.json().catch(() => ({}));
        return {
          configured: true,
          anchored: true,
          status: "ANCHORED",
          sinkType: "HTTP_WORM_SINK",
          anchorRef: body?.anchorRef || checkpoint.checkpointId,
          anchoredAt: new Date(),
        };
      } finally {
        clearTimeout(timer);
      }
    },

    async verifyCheckpoint(checkpoint) {
      if (!isConfigured) {
        return {
          configured: false,
          verified: false,
          status: "NOT_CONFIGURED",
          reason: "EXTERNAL_SINK_NOT_CONFIGURED",
        };
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const lookupUrl = `${normalizedUrl.replace(/\/$/, "")}/${encodeURIComponent(checkpoint.checkpointId)}`;
        const res = await fetchImpl(lookupUrl, {
          method: "GET",
          signal: controller.signal,
        });
        if (!res.ok) {
          return {
            configured: true,
            verified: false,
            status: "MISMATCH",
            reason: `EXTERNAL_SINK_HTTP_${res.status}`,
          };
        }
        const remote = await res.json();
        const matches =
          remote?.headHash === checkpoint.headHash &&
          remote?.hmacSignature === checkpoint.hmacSignature &&
          Number(remote?.toSeq) === Number(checkpoint.toSeq);

        return {
          configured: true,
          verified: matches,
          status: matches ? "VERIFIED" : "MISMATCH",
          reason: matches ? null : "EXTERNAL_CHECKPOINT_MISMATCH",
        };
      } finally {
        clearTimeout(timer);
      }
    },
  };
};
