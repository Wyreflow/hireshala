import crypto from "crypto";
import mongoose from "mongoose";
import ApiError from "../../../utils/apiError.util.js";
import {
  CANONICAL_VERSION,
  FORBIDDEN_SECURITY_KEY_PATTERN,
} from "../constants/security.constants.js";

const CONTROL_CHAR_PATTERN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const JWT_TOKEN_PATTERN = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;
const BEARER_PATTERN = /\bBearer\s+[A-Za-z0-9\-._~+/]+=*\b/gi;

const isObjectIdInstance = (value) =>
  value instanceof mongoose.Types.ObjectId ||
  (Boolean(value) &&
    typeof value === "object" &&
    value._bsontype === "ObjectId" &&
    typeof value.toHexString === "function");

/**
 * Deterministically normalize any JS/BSON value for canonical JSON serialization.
 * - Sorts object keys lexicographically
 * - Normalizes Date to UTC ISO-8601
 * - Normalizes ObjectId to lowercase 24-char hex string
 * - Omits undefined object properties
 */
export const canonicalizeValue = (value, seen = new WeakSet()) => {
  if (value === undefined) return undefined;
  if (value === null) return null;

  if (typeof value === "string" || typeof value === "boolean") {
    return value;
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value === "bigint") {
    return value.toString();
  }

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new ApiError(400, "Invalid Date in canonical security payload", "INVALID_SECURITY_DATE");
    }
    return value.toISOString();
  }

  if (isObjectIdInstance(value)) {
    return value.toHexString().toLowerCase();
  }

  if (Buffer.isBuffer(value)) {
    return value.toString("hex");
  }

  if (Array.isArray(value)) {
    if (seen.has(value)) {
      throw new ApiError(400, "Circular reference in canonical security payload", "CIRCULAR_PAYLOAD");
    }
    seen.add(value);
    const normalized = value.map((item) => {
      const next = canonicalizeValue(item, seen);
      return next === undefined ? null : next;
    });
    seen.delete(value);
    return normalized;
  }

  if (typeof value === "object") {
    if (seen.has(value)) {
      throw new ApiError(400, "Circular reference in canonical security payload", "CIRCULAR_PAYLOAD");
    }
    seen.add(value);

    const source =
      typeof value.toObject === "function"
        ? value.toObject({ getters: false, virtuals: false })
        : value;

    const sortedKeys = Object.keys(source).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const result = {};

    for (const key of sortedKeys) {
      const normalized = canonicalizeValue(source[key], seen);
      if (normalized !== undefined) {
        result[key] = normalized;
      }
    }

    seen.delete(value);
    return result;
  }

  return String(value);
};

export const canonicalStringify = (value) => JSON.stringify(canonicalizeValue(value));

export const sha256Hex = (input) =>
  crypto.createHash("sha256").update(String(input), "utf8").digest("hex");

export const getUtcPartitionKey = (dateInput = new Date()) => {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) {
    throw new ApiError(400, "Invalid occurredAt timestamp for partitionKey", "INVALID_PARTITION_DATE");
  }
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
};

export const sanitizeSecurityText = (value, maxLength = 256) => {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(CONTROL_CHAR_PATTERN, "")
    .replace(BEARER_PATTERN, "Bearer [REDACTED]")
    .replace(JWT_TOKEN_PATTERN, "[REDACTED_JWT]")
    .trim()
    .slice(0, maxLength);
};

/**
 * Validates and sanitizes bounded evidence metadata. Rejects prototype pollution keys
 * and forbids secret-bearing keys (passwords, OTPs, tokens, cookies, raw bodies).
 */
export const sanitizeEvidenceMetadata = (metadata, { maxKeys = 20, maxDepth = 2 } = {}) => {
  if (metadata === null || metadata === undefined) return {};
  if (typeof metadata !== "object" || Array.isArray(metadata)) {
    throw new ApiError(400, "Security evidence metadata must be a plain object", "INVALID_EVIDENCE_METADATA");
  }

  const walk = (obj, depth) => {
    if (depth > maxDepth) {
      throw new ApiError(400, "Security evidence metadata exceeds allowed nesting depth", "INVALID_EVIDENCE_METADATA");
    }

    const keys = Object.keys(obj);
    if (keys.length > maxKeys) {
      throw new ApiError(400, `Security evidence metadata cannot exceed ${maxKeys} keys`, "INVALID_EVIDENCE_METADATA");
    }

    const out = {};
    for (const key of keys) {
      if (key === "__proto__" || key === "constructor" || key === "prototype") {
        throw new ApiError(400, "Unsafe key rejected in security evidence metadata", "UNSAFE_METADATA_KEY");
      }
      if (FORBIDDEN_SECURITY_KEY_PATTERN.test(key)) {
        throw new ApiError(
          400,
          `Sensitive field "${key}" is forbidden in security events`,
          "FORBIDDEN_SECURITY_FIELD",
        );
      }

      const val = obj[key];
      if (val === undefined) continue;
      if (val === null || typeof val === "boolean" || typeof val === "number") {
        out[key] = typeof val === "number" && !Number.isFinite(val) ? null : val;
      } else if (typeof val === "string") {
        out[key] = sanitizeSecurityText(val, 256);
      } else if (val instanceof Date) {
        out[key] = Number.isNaN(val.getTime()) ? null : val.toISOString();
      } else if (isObjectIdInstance(val)) {
        out[key] = val.toHexString().toLowerCase();
      } else if (Array.isArray(val)) {
        out[key] = val.slice(0, 20).map((item) => {
          if (item === null || item === undefined) return null;
          if (typeof item === "number") return Number.isFinite(item) ? item : null;
          if (typeof item === "boolean") return item;
          return sanitizeSecurityText(item, 128);
        });
      } else if (typeof val === "object") {
        out[key] = walk(val, depth + 1);
      } else {
        out[key] = sanitizeSecurityText(val, 128);
      }
    }
    return out;
  };

  return walk(metadata, 1);
};

/**
 * Extracts the strictly allowlisted, immutable event fields included in the hash chain.
 * Mutable incident/investigation fields (status, assignment, notes, legalHold) are never included.
 */
export const buildCanonicalSecurityEventPayload = (event) => {
  const actor = event.actor || {};
  const request = event.request || {};
  const resource = event.resource || {};
  const evidence = event.evidence || {};
  const canonicalVersion = event.canonicalVersion ?? event.integrity?.canonicalVersion ?? CANONICAL_VERSION;

  return canonicalizeValue({
    canonicalVersion,
    eventId: String(event.eventId),
    partitionKey: String(event.partitionKey),
    sequence: Number(event.sequence),
    category: String(event.category),
    ...(event.subcategory ? { subcategory: String(event.subcategory) } : {}),
    eventType: String(event.eventType),
    severity: String(event.severity),
    riskScore: Number(event.riskScore ?? 0),
    incidentId: event.incidentId ?? null,
    dedupKey: event.dedupKey ?? null,
    actor: {
      userId: actor.userId ?? null,
      role: actor.role ?? null,
      portal: actor.portal,
      emailMasked: actor.emailMasked ?? null,
      accountRef: actor.accountRef ?? null,
      isAuthenticated: Boolean(actor.isAuthenticated),
    },
    request: {
      requestId: request.requestId ?? null,
      method: request.method ?? null,
      path: request.path ?? null,
      statusCode: request.statusCode ?? null,
      ipHash: request.ipHash ?? null,
      ipAddress: request.ipAddress ?? null,
      userAgent: request.userAgent ?? null,
      deviceFingerprint: request.deviceFingerprint ?? null,
      origin: request.origin ?? null,
    },
    resource: {
      type: resource.type ?? null,
      id: resource.id ?? null,
      summary: resource.summary ?? null,
    },
    evidence: {
      ruleId: evidence.ruleId,
      threshold: evidence.threshold ?? null,
      observedCount: evidence.observedCount ?? null,
      windowSeconds: evidence.windowSeconds ?? null,
      signals: Array.isArray(evidence.signals) ? evidence.signals.map(String) : [],
      metadata: evidence.metadata ?? {},
    },
    occurredAt: event.occurredAt,
  });
};

export const computeSecurityEventHash = (event, prevHash) => {
  const canonicalPayload = buildCanonicalSecurityEventPayload(event);
  const serialized = JSON.stringify(canonicalPayload);
  return sha256Hex(`${serialized}|${String(prevHash)}`);
};
