import crypto from "node:crypto";
import { UAParser } from "ua-parser-js";
import env from "../../../config/env.config.js";
import logger from "../../../config/logger.config.js";
import { getRedisClient } from "../../../config/redis.config.js";
import { SECURITY_SEVERITIES } from "../constants/security.constants.js";
import {
  DEVICE_CONFIDENCE,
  DEVICE_REDIS_KEYS,
  DEVICE_RULES,
  DEVICE_THRESHOLDS,
} from "../constants/deviceAnomaly.constants.js";
import { recordSecurityEventBestEffort } from "./securityEvent.service.js";
import { sanitizeSecurityText, sha256Hex } from "../utils/canonicalize.util.js";
import {
  extractRequestContext,
  maskEmail,
  resolvePortalFromRole,
} from "../utils/detectionContext.util.js";
import {
  acquireDetectionDedup,
  addToDetectionSet,
  getGraceValue,
  setGraceValue,
} from "../utils/detectionRedis.util.js";

let ephemeralDevSecret = null;
let warnedMissingProdDeviceSecret = false;

/**
 * Resolves a dedicated device/browser profile fingerprint secret. Never reuses JWT_SECRET.
 * In production, never silently generates a per-process ephemeral key.
 */
export const resolveDeviceFingerprintSecret = (
  overrideSecret = null,
  { nodeEnv = process.env.NODE_ENV || env.NODE_ENV } = {},
) => {
  const jwtSecret = String(process.env.JWT_SECRET || env.JWT_SECRET || "").trim();

  if (overrideSecret && String(overrideSecret).trim()) {
    const candidate = String(overrideSecret).trim();
    if (!jwtSecret || candidate !== jwtSecret) {
      return candidate;
    }
  }

  const configured = String(
    process.env.SECURITY_DEVICE_FINGERPRINT_SECRET ||
      env.SECURITY_DEVICE_FINGERPRINT_SECRET ||
      "",
  ).trim();
  if (configured && (!jwtSecret || configured !== jwtSecret)) {
    return configured;
  }

  const checkpointSecret = String(
    process.env.AUDIT_CHECKPOINT_HMAC_SECRET ||
      env.AUDIT_CHECKPOINT_HMAC_SECRET ||
      "",
  ).trim();
  if (checkpointSecret && (!jwtSecret || checkpointSecret !== jwtSecret)) {
    return crypto
      .createHmac("sha256", checkpointSecret)
      .update("hireshala:device-fingerprint-subkey:v1", "utf8")
      .digest("hex");
  }

  if (nodeEnv === "production") {
    if (!warnedMissingProdDeviceSecret) {
      warnedMissingProdDeviceSecret = true;
      logger.warn(
        "Device profile fingerprinting disabled in production: configure SECURITY_DEVICE_FINGERPRINT_SECRET (ephemeral keys are disallowed).",
      );
    }
    return null;
  }

  if (!ephemeralDevSecret) {
    ephemeralDevSecret = crypto.randomBytes(32).toString("hex");
  }
  return ephemeralDevSecret;
};

const normalizeBrowserFamily = (name) => {
  const n = String(name || "").trim().toLowerCase();
  if (!n) return "unknown";
  if (n.includes("chrome") || n.includes("chromium")) return "chrome";
  if (n.includes("edge") || n.includes("edg")) return "edge";
  if (n.includes("firefox") || n.includes("fxios")) return "firefox";
  if (n.includes("safari")) return "safari";
  if (n.includes("opera") || n.includes("opr")) return "opera";
  return sanitizeSecurityText(n, 32);
};

const normalizeOsFamily = (name) => {
  const n = String(name || "").trim().toLowerCase();
  if (!n) return "unknown";
  if (n.includes("windows")) return "windows";
  if (n.includes("mac") || n === "darwin") return "macos";
  if (n.includes("ios") || n.includes("iphone") || n.includes("ipad")) return "ios";
  if (n.includes("android")) return "android";
  if (n.includes("linux") || n.includes("ubuntu") || n.includes("debian")) return "linux";
  return sanitizeSecurityText(n, 32);
};

const normalizeDeviceCategory = (type, osFamily) => {
  const t = String(type || "").trim().toLowerCase();
  if (t === "mobile" || t === "tablet" || t === "desktop") return t;
  if (t === "smarttv" || t === "wearable" || t === "console") return t;
  if (osFamily === "android" || osFamily === "ios") return "mobile";
  if (["windows", "macos", "linux"].includes(osFamily)) return "desktop";
  return "unknown";
};

const parseClientHints = (hints = {}) => {
  if (!hints || typeof hints !== "object") return { hasHints: false };
  const rawPlatform = typeof hints.platform === "string" ? hints.platform.replace(/"/g, "").trim() : "";
  const rawUa = typeof hints.ua === "string" ? hints.ua : "";
  const rawMobile = typeof hints.mobile === "string" ? hints.mobile : "";

  let hintBrowser = null;
  let hintMajor = null;
  if (rawUa) {
    const brandMatch = rawUa.match(/"([^"]*(?:Chrome|Edge|Firefox|Safari|Opera)[^"]*)";\s*v="(\d+)/i);
    if (brandMatch) {
      hintBrowser = normalizeBrowserFamily(brandMatch[1]);
      hintMajor = Number(brandMatch[2]);
    }
  }

  return {
    hasHints: Boolean(rawPlatform || hintBrowser || rawMobile),
    osFamily: rawPlatform ? normalizeOsFamily(rawPlatform) : null,
    browserFamily: hintBrowser,
    browserMajor: Number.isFinite(hintMajor) ? hintMajor : null,
    isMobileHint: rawMobile === "?1" ? "mobile" : null,
  };
};

/**
 * Extracts normalized, privacy-minimized browser/OS/category profile attributes and computes
 * a keyed HMAC profile identifier (not a unique physical hardware ID).
 * Browser minor/patch versions are intentionally omitted from the stable profile hash.
 */
export const extractDeviceContext = (
  requestMeta = {},
  { secret = null, nodeEnv = process.env.NODE_ENV || env.NODE_ENV } = {},
) => {
  const rawUa = typeof requestMeta?.userAgent === "string" ? requestMeta.userAgent.trim() : "";
  const hints = parseClientHints(requestMeta?.clientHints);

  if (!rawUa && !hints.hasHints) {
    return {
      available: false,
      confidence: DEVICE_CONFIDENCE.NONE,
      fingerprintScope: "browser_os_profile",
      browserFamily: "unknown",
      browserMajor: null,
      osFamily: "unknown",
      deviceCategory: "unknown",
      deviceHash: null,
    };
  }

  const parsed = rawUa ? new UAParser(rawUa).getResult() : {};
  const uaBrowserFamily = normalizeBrowserFamily(parsed?.browser?.name);
  const uaMajorNum = parsed?.browser?.major ? Number.parseInt(parsed.browser.major, 10) : null;
  const uaOsFamily = normalizeOsFamily(parsed?.os?.name);

  const browserFamily =
    uaBrowserFamily !== "unknown" ? uaBrowserFamily : hints.browserFamily || "unknown";
  const browserMajor = Number.isFinite(uaMajorNum) ? uaMajorNum : hints.browserMajor ?? null;
  const osFamily = uaOsFamily !== "unknown" ? uaOsFamily : hints.osFamily || "unknown";
  const deviceCategory = hints.isMobileHint || normalizeDeviceCategory(parsed?.device?.type, osFamily);

  const key = resolveDeviceFingerprintSecret(secret, { nodeEnv });
  if (!key) {
    return {
      available: false,
      confidence: DEVICE_CONFIDENCE.NONE,
      fingerprintScope: "browser_os_profile",
      reason: "DEVICE_FINGERPRINT_SECRET_UNCONFIGURED",
      browserFamily,
      browserMajor,
      osFamily,
      deviceCategory,
      deviceHash: null,
    };
  }

  const canonicalAttrs = `dfp:v1:${browserFamily}|${osFamily}|${deviceCategory}`;
  const deviceHash = crypto
    .createHmac("sha256", key)
    .update(canonicalAttrs, "utf8")
    .digest("hex")
    .slice(0, 32);

  const confidence =
    rawUa && browserFamily !== "unknown" && osFamily !== "unknown"
      ? DEVICE_CONFIDENCE.HIGH
      : hints.hasHints || browserFamily !== "unknown" || osFamily !== "unknown"
        ? DEVICE_CONFIDENCE.MEDIUM
        : DEVICE_CONFIDENCE.LOW;

  return {
    available: true,
    confidence,
    fingerprintScope: "browser_os_profile",
    browserFamily,
    browserMajor,
    osFamily,
    deviceCategory,
    deviceHash,
  };
};

const emitDeviceEvent = async ({
  user,
  actorPortal,
  requestContext,
  rule,
  severity,
  riskScore,
  userHash,
  deviceContext,
  metadata = {},
  signals = [],
  dedupDetail = "",
  eventRecorder = recordSecurityEventBestEffort,
  redisClientProvider = getRedisClient,
}) => {
  const detailHash = sha256Hex(`${rule.ruleId}:${dedupDetail}`).slice(0, 16);
  const dedupKey = DEVICE_REDIS_KEYS.dedup(rule.ruleId, userHash, detailHash);
  const isFresh = await acquireDetectionDedup(
    dedupKey,
    DEVICE_THRESHOLDS.DEDUP_COOLDOWN_SECONDS,
    { redisClientProvider },
  );

  if (!isFresh) {
    return { recorded: false, skipped: "dedup_cooldown", ruleId: rule.ruleId };
  }

  const res = await eventRecorder({
    category: rule.category,
    subcategory: rule.subcategory,
    eventType: rule.eventType,
    severity,
    riskScore,
    associateIncident:
      severity === SECURITY_SEVERITIES.HIGH || severity === SECURITY_SEVERITIES.CRITICAL,
    actor: {
      userId: String(user._id),
      role: sanitizeSecurityText(user.role, 40),
      portal: actorPortal,
      emailMasked: maskEmail(user.email),
      accountRef: `user:${String(user._id)}`,
      isAuthenticated: true,
    },
    request: {
      ...requestContext,
      userAgent: null, // Privacy rule: never store raw User-Agent in SecurityEvent evidence
      deviceFingerprint: deviceContext.deviceHash,
    },
    resource: {
      type: "AUTH_DEVICE",
      id: deviceContext.deviceHash,
      summary: `profile:${deviceContext.browserFamily}/${deviceContext.osFamily}/${deviceContext.deviceCategory}`,
    },
    evidence: {
      ruleId: rule.ruleId,
      threshold: metadata.threshold ?? null,
      observedCount: metadata.observedCount ?? 1,
      windowSeconds: DEVICE_THRESHOLDS.REPEATED_WINDOW_SECONDS,
      signals: [...signals, "device_profile_hash_only"].slice(0, 20),
      metadata: {
        fingerprintScope: deviceContext.fingerprintScope || "browser_os_profile",
        deviceHash: deviceContext.deviceHash,
        browserFamily: deviceContext.browserFamily,
        browserMajor: deviceContext.browserMajor,
        osFamily: deviceContext.osFamily,
        deviceCategory: deviceContext.deviceCategory,
        deviceConfidence: deviceContext.confidence,
        ...metadata,
      },
    },
  });

  return {
    recorded: Boolean(res?.durablyRecorded),
    ruleId: rule.ruleId,
    subcategory: rule.subcategory,
    severity,
    persistenceResult: res,
  };
};

/**
 * Passively evaluates device anomalies (first-seen device, OS/category changes, non-routine browser changes,
 * combined device+location anomalies, repeated device churn) while ignoring minor/patch browser updates.
 */
export const detectDeviceAnomalies = async (
  {
    user,
    extraPortalMeta = {},
    requestMeta = {},
    deviceContext,
    locationFindings = [],
    previousHistory,
    now = Date.now(),
  } = {},
  deps = {},
) => {
  const {
    eventRecorder = recordSecurityEventBestEffort,
    redisClientProvider = getRedisClient,
  } = deps;

  try {
    if (!user?._id) return { evaluated: false, reason: "NO_USER", findings: [] };

    if (!deviceContext || !deviceContext.available || !deviceContext.deviceHash) {
      return { evaluated: false, reason: "MISSING_DEVICE_CONTEXT", findings: [] };
    }

    const userId = String(user._id);
    const userHash = sha256Hex(`user:${userId}`).slice(0, 24);
    const historyKey = DEVICE_REDIS_KEYS.userDeviceHistory(userHash);

    let history = previousHistory;
    if (history === undefined) {
      history = await getGraceValue(historyKey, { redisClientProvider });
    }

    // Track 24h distinct device hashes
    const distinct24State = await addToDetectionSet(
      DEVICE_REDIS_KEYS.distinctDevices24h(userHash),
      deviceContext.deviceHash,
      DEVICE_THRESHOLDS.REPEATED_WINDOW_SECONDS,
      { redisClientProvider },
    );

    const priorKnownHashes = Array.isArray(history?.knownDeviceHashes)
      ? history.knownDeviceHashes
      : [];
    const nextSnapshot = {
      knownDeviceHashes: Array.from(new Set([...priorKnownHashes, deviceContext.deviceHash])).slice(
        -DEVICE_THRESHOLDS.MAX_STORED_DEVICE_HASHES,
      ),
      lastDeviceHash: deviceContext.deviceHash,
      lastBrowserFamily: deviceContext.browserFamily,
      lastBrowserMajor: deviceContext.browserMajor,
      lastOsFamily: deviceContext.osFamily,
      lastDeviceCategory: deviceContext.deviceCategory,
      lastSeenAtMs: now,
    };

    await setGraceValue(historyKey, nextSnapshot, DEVICE_THRESHOLDS.HISTORY_TTL_SECONDS, {
      redisClientProvider,
    });

    const requestContext = extractRequestContext(requestMeta);
    const actorPortal = resolvePortalFromRole(user.role, extraPortalMeta);
    const findings = [];

    if (!history || !history.lastDeviceHash) {
      return { evaluated: true, baselineInitialized: true, findings: [] };
    }

    const isKnownDevice = priorKnownHashes.includes(deviceContext.deviceHash);
    const elapsedSeconds =
      history.lastSeenAtMs && now >= history.lastSeenAtMs
        ? Math.floor((now - history.lastSeenAtMs) / 1000)
        : null;

    // 1. Combined unseen device + location anomaly
    const hasSignificantGeoChange =
      Array.isArray(locationFindings) &&
      locationFindings.some((f) =>
        ["GEO_NEW_COUNTRY", "GEO_COUNTRY_CHANGE", "GEO_IMPOSSIBLE_TRAVEL"].includes(f?.subcategory),
      );

    if (!isKnownDevice && hasSignificantGeoChange) {
      const rule = DEVICE_RULES.DEVICE_LOCATION_COMBINATION;
      findings.push(
        await emitDeviceEvent({
          user,
          actorPortal,
          requestContext,
          rule,
          severity: rule.defaultSeverity,
          riskScore: rule.defaultRiskScore,
          userHash,
          deviceContext,
          dedupDetail: deviceContext.deviceHash,
          signals: ["unseen_device_with_unusual_location"],
          metadata: {
            previousOs: history.lastOsFamily,
            previousBrowser: history.lastBrowserFamily,
            previousCategory: history.lastDeviceCategory,
          },
          eventRecorder,
          redisClientProvider,
        }),
      );
    }

    // 2. Significant OS family change
    if (
      history.lastOsFamily &&
      deviceContext.osFamily !== "unknown" &&
      history.lastOsFamily !== "unknown" &&
      history.lastOsFamily !== deviceContext.osFamily
    ) {
      const rule = DEVICE_RULES.OS_CHANGE;
      findings.push(
        await emitDeviceEvent({
          user,
          actorPortal,
          requestContext,
          rule,
          severity: rule.defaultSeverity,
          riskScore: rule.defaultRiskScore,
          userHash,
          deviceContext,
          dedupDetail: `${history.lastOsFamily}:${deviceContext.osFamily}`,
          signals: ["os_family_transition"],
          metadata: {
            previousOs: history.lastOsFamily,
          },
          eventRecorder,
          redisClientProvider,
        }),
      );
    }

    // 3. Rapid device category change (e.g., desktop -> mobile within 1 hour)
    if (
      history.lastDeviceCategory &&
      deviceContext.deviceCategory !== "unknown" &&
      history.lastDeviceCategory !== "unknown" &&
      history.lastDeviceCategory !== deviceContext.deviceCategory &&
      elapsedSeconds !== null &&
      elapsedSeconds <= DEVICE_THRESHOLDS.SHORT_TRANSITION_SECONDS
    ) {
      const rule = DEVICE_RULES.CATEGORY_CHANGE;
      findings.push(
        await emitDeviceEvent({
          user,
          actorPortal,
          requestContext,
          rule,
          severity: rule.defaultSeverity,
          riskScore: rule.defaultRiskScore,
          userHash,
          deviceContext,
          dedupDetail: `${history.lastDeviceCategory}:${deviceContext.deviceCategory}`,
          signals: ["short_window_device_category_change"],
          metadata: {
            previousCategory: history.lastDeviceCategory,
            elapsedSeconds,
          },
          eventRecorder,
          redisClientProvider,
        }),
      );
    }

    // 4. Browser change: family change OR abnormal major-version shift (routine +1..+3 major updates ignored!)
    const browserFamilyChanged =
      history.lastBrowserFamily &&
      deviceContext.browserFamily !== "unknown" &&
      history.lastBrowserFamily !== "unknown" &&
      history.lastBrowserFamily !== deviceContext.browserFamily;

    const majorDiff =
      Number.isFinite(history.lastBrowserMajor) && Number.isFinite(deviceContext.browserMajor)
        ? deviceContext.browserMajor - history.lastBrowserMajor
        : 0;
    const isAbnormalMajorJump =
      !browserFamilyChanged &&
      Number.isFinite(history.lastBrowserMajor) &&
      Number.isFinite(deviceContext.browserMajor) &&
      (majorDiff < 0 || majorDiff > DEVICE_THRESHOLDS.SAFE_MAJOR_VERSION_DELTA);

    if (browserFamilyChanged || isAbnormalMajorJump) {
      const rule = DEVICE_RULES.BROWSER_CHANGE;
      findings.push(
        await emitDeviceEvent({
          user,
          actorPortal,
          requestContext,
          rule,
          severity: rule.defaultSeverity,
          riskScore: rule.defaultRiskScore,
          userHash,
          deviceContext,
          dedupDetail: `${history.lastBrowserFamily}:${deviceContext.browserFamily}:${deviceContext.browserMajor}`,
          signals: [
            browserFamilyChanged ? "browser_family_changed" : "anomalous_major_version_jump",
          ],
          metadata: {
            previousBrowser: history.lastBrowserFamily,
            previousBrowserMajor: history.lastBrowserMajor,
          },
          eventRecorder,
          redisClientProvider,
        }),
      );
    }

    // 5. First-seen device hash (when account already has prior device history)
    if (!isKnownDevice && priorKnownHashes.length > 0 && findings.length === 0) {
      const rule = DEVICE_RULES.FIRST_SEEN;
      findings.push(
        await emitDeviceEvent({
          user,
          actorPortal,
          requestContext,
          rule,
          severity: rule.defaultSeverity,
          riskScore: rule.defaultRiskScore,
          userHash,
          deviceContext,
          dedupDetail: deviceContext.deviceHash,
          signals: ["previously_unseen_device"],
          metadata: {
            knownDeviceCount: priorKnownHashes.length,
          },
          eventRecorder,
          redisClientProvider,
        }),
      );
    }

    // 6. Repeated distinct devices within 24h window
    if (distinct24State.cardinality >= DEVICE_THRESHOLDS.REPEATED_DISTINCT_DEVICES) {
      const rule = DEVICE_RULES.REPEATED_CHANGES;
      findings.push(
        await emitDeviceEvent({
          user,
          actorPortal,
          requestContext,
          rule,
          severity: rule.defaultSeverity,
          riskScore: rule.defaultRiskScore,
          userHash,
          deviceContext,
          dedupDetail: String(distinct24State.cardinality),
          signals: ["repeated_device_churn_24h", `counter:${distinct24State.backend}`],
          metadata: {
            observedCount: distinct24State.cardinality,
            threshold: DEVICE_THRESHOLDS.REPEATED_DISTINCT_DEVICES,
          },
          eventRecorder,
          redisClientProvider,
        }),
      );
    }

    return { evaluated: true, findings };
  } catch (error) {
    logger.warn("Device anomaly detection suppressed non-fatal error", {
      message: error?.message,
    });
    return { evaluated: false, error: error?.message, findings: [] };
  }
};
