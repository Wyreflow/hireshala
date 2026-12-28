import mongoose from "mongoose";
import logger from "../../../config/logger.config.js";
import { getRedisClient } from "../../../config/redis.config.js";
import { SECURITY_CATEGORIES, SECURITY_SEVERITIES } from "../constants/security.constants.js";
import {
  GEO_CONFIDENCE,
  GEO_REDIS_KEYS,
  GEO_RULES,
  GEO_THRESHOLDS,
} from "../constants/geoIp.constants.js";
import SecurityEvent from "../models/SecurityEvent.model.js";
import { recordSecurityEventBestEffort } from "./securityEvent.service.js";
import { sanitizeSecurityText, sha256Hex } from "../utils/canonicalize.util.js";
import {
  extractRequestContext,
  maskEmail,
  resolvePortalFromRole,
} from "../utils/detectionContext.util.js";
import {
  acquireDetectionDedup,
  getGraceValue,
  incrementDetectionCounter,
  setGraceValue,
} from "../utils/detectionRedis.util.js";
import {
  formatApproximateLocationSummary,
  haversineDistanceKm,
} from "../utils/geoIp.util.js";

const buildBaselineSnapshot = (geoResult, timestampMs) => ({
  knownCountries: geoResult.country ? [geoResult.country] : [],
  lastCountry: geoResult.country || null,
  lastRegion: geoResult.region || null,
  lastCity: geoResult.city || null,
  lastLatitude: geoResult.latitude ?? null,
  lastLongitude: geoResult.longitude ?? null,
  lastConfidence: geoResult.confidence || GEO_CONFIDENCE.NONE,
  lastAsn: geoResult.asn || null,
  lastIsHosting: geoResult.isHosting ?? null,
  lastIpHash: geoResult.ipHash || null,
  lastAuthAtMs: timestampMs,
});

/**
 * Cold fallback against indexed SecurityEvent records when ephemeral Redis baseline is missing.
 * Intentionally avoids storing or reconstructing raw latitude/longitude coordinates in MongoDB;
 * supports country/region checks while velocity-based impossible travel relies on Redis history.
 */
const fetchIndexedEventHistoryFallback = async (userId) => {
  if (!userId || mongoose.connection?.readyState !== 1) return null;
  try {
    const lookbackDate = new Date(
      Date.now() - GEO_THRESHOLDS.DB_HISTORY_LOOKBACK_DAYS * 86400 * 1000,
    );
    const prior = await SecurityEvent.findOne({
      "actor.userId": new mongoose.Types.ObjectId(String(userId)),
      category: SECURITY_CATEGORIES.AUTH,
      occurredAt: { $gte: lookbackDate },
      "evidence.metadata.geoCountry": { $type: "string" },
    })
      .sort({ occurredAt: -1 })
      .select("occurredAt request.ipHash evidence.metadata")
      .lean();

    if (!prior?.evidence?.metadata?.geoCountry) return null;
    const meta = prior.evidence.metadata;
    return {
      knownCountries: [meta.geoCountry],
      lastCountry: meta.geoCountry,
      lastRegion: meta.geoRegion || null,
      lastCity: meta.geoCity || null,
      lastLatitude: null,
      lastLongitude: null,
      lastConfidence: meta.geoConfidence || GEO_CONFIDENCE.LOW,
      lastAsn: null,
      lastIsHosting: null,
      lastIpHash: prior.request?.ipHash || null,
      lastAuthAtMs: new Date(prior.occurredAt).getTime(),
      historySource: "db_event_fallback",
    };
  } catch {
    return null;
  }
};

const emitLocationEvent = async ({
  user,
  actorPortal,
  requestContext,
  rule,
  severity,
  riskScore,
  userHash,
  geoResult,
  metadata = {},
  signals = [],
  dedupDetail = "",
  eventRecorder = recordSecurityEventBestEffort,
  redisClientProvider = getRedisClient,
}) => {
  const detailHash = sha256Hex(`${rule.ruleId}:${dedupDetail}`).slice(0, 16);
  const dedupKey = GEO_REDIS_KEYS.dedup(rule.ruleId, userHash, detailHash);
  const isFresh = await acquireDetectionDedup(
    dedupKey,
    GEO_THRESHOLDS.DEDUP_COOLDOWN_SECONDS,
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
      userAgent: null, // Never store raw User-Agent in location anomaly events
    },
    resource: {
      type: "AUTH_LOCATION",
      id: geoResult.ipHash,
      summary: formatApproximateLocationSummary(geoResult),
    },
    evidence: {
      ruleId: rule.ruleId,
      threshold: metadata.threshold ?? null,
      observedCount: metadata.observedCount ?? 1,
      windowSeconds: GEO_THRESHOLDS.ANOMALY_WINDOW_SECONDS,
      signals: [...signals, "approximate_geoip_estimate"].slice(0, 20),
      metadata: {
        geoCountry: geoResult.country,
        geoRegion: geoResult.region,
        geoCity: geoResult.city,
        geoConfidence: geoResult.confidence,
        geoSource: geoResult.source,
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
 * Evaluates passive GeoIP location anomalies (unseen country, rapid country transitions,
 * approximate impossible travel, unusual hosting transitions, repeated anomalies) on login.
 */
export const detectLocationAnomalies = async (
  {
    user,
    extraPortalMeta = {},
    requestMeta = {},
    geoResult,
    previousHistory,
    now = Date.now(),
  } = {},
  deps = {},
) => {
  const {
    eventRecorder = recordSecurityEventBestEffort,
    redisClientProvider = getRedisClient,
    dbHistoryFetcher = fetchIndexedEventHistoryFallback,
  } = deps;

  try {
    if (!user?._id) return { evaluated: false, reason: "NO_USER", findings: [] };

    if (!geoResult || !geoResult.available || !geoResult.isPublic || !geoResult.country) {
      return {
        evaluated: false,
        reason: geoResult?.reason || "GEOIP_UNAVAILABLE_OR_NON_PUBLIC",
        findings: [],
      };
    }

    const userId = String(user._id);
    const userHash = sha256Hex(`user:${userId}`).slice(0, 24);
    const historyKey = GEO_REDIS_KEYS.userGeoHistory(userHash);

    let history = previousHistory;
    if (history === undefined) {
      history = await getGraceValue(historyKey, { redisClientProvider });
      if (!history) {
        history = await dbHistoryFetcher(userId);
      }
    }

    const nextSnapshot = buildBaselineSnapshot(geoResult, now);
    if (history?.knownCountries && Array.isArray(history.knownCountries)) {
      const mergedCountries = Array.from(new Set([...history.knownCountries, geoResult.country])).slice(-15);
      nextSnapshot.knownCountries = mergedCountries;
    }

    // Always persist updated baseline cleanly
    await setGraceValue(historyKey, nextSnapshot, GEO_THRESHOLDS.HISTORY_TTL_SECONDS, {
      redisClientProvider,
    });

    if (!history || !history.lastCountry) {
      return { evaluated: true, baselineInitialized: true, findings: [] };
    }

    const requestContext = extractRequestContext({
      ...requestMeta,
      ipHash: geoResult.ipHash,
    });
    const actorPortal = resolvePortalFromRole(user.role, extraPortalMeta);
    const findings = [];

    const elapsedHours =
      history.lastAuthAtMs && now >= history.lastAuthAtMs
        ? (now - history.lastAuthAtMs) / (60 * 60 * 1000)
        : null;

    const knownCountries = Array.isArray(history.knownCountries) ? history.knownCountries : [history.lastCountry];
    const isUnseenCountry = !knownCountries.includes(geoResult.country);
    const isCountryChanged = history.lastCountry !== geoResult.country;

    // 1. Distance & Impossible travel evaluation (only when both records carry coordinates)
    const distanceKm = haversineDistanceKm(
      history.lastLatitude,
      history.lastLongitude,
      geoResult.latitude,
      geoResult.longitude,
    );

    const impliedSpeedKmh =
      distanceKm !== null && elapsedHours !== null && elapsedHours > 0
        ? Math.round(distanceKm / elapsedHours)
        : null;

    const isImpossibleTravel =
      distanceKm !== null &&
      impliedSpeedKmh !== null &&
      elapsedHours !== null &&
      elapsedHours <= GEO_THRESHOLDS.IMPOSSIBLE_TRAVEL_WINDOW_HOURS &&
      distanceKm >= GEO_THRESHOLDS.MIN_IMPOSSIBLE_TRAVEL_DISTANCE_KM &&
      impliedSpeedKmh > GEO_THRESHOLDS.MAX_PLAUSIBLE_TRAVEL_SPEED_KMH;

    if (isImpossibleTravel) {
      const isHighConfidence =
        geoResult.confidence !== GEO_CONFIDENCE.LOW &&
        history.lastConfidence !== GEO_CONFIDENCE.LOW;
      const rule = GEO_RULES.IMPOSSIBLE_TRAVEL;
      findings.push(
        await emitLocationEvent({
          user,
          actorPortal,
          requestContext,
          rule,
          severity: isHighConfidence ? rule.defaultSeverity : rule.lowConfidenceSeverity,
          riskScore: isHighConfidence ? rule.defaultRiskScore : rule.lowConfidenceRiskScore,
          userHash,
          geoResult,
          dedupDetail: `${history.lastCountry}:${geoResult.country}`,
          signals: [
            "impossible_travel_velocity",
            isHighConfidence ? "city_or_region_precision" : "country_centroid_uncertainty",
          ],
          metadata: {
            previousCountry: history.lastCountry,
            previousSummary: formatApproximateLocationSummary({
              country: history.lastCountry,
              region: history.lastRegion,
              city: history.lastCity,
            }),
            distanceKm,
            elapsedHours: Number(elapsedHours.toFixed(2)),
            impliedSpeedKmh,
            threshold: GEO_THRESHOLDS.MAX_PLAUSIBLE_TRAVEL_SPEED_KMH,
          },
          eventRecorder,
          redisClientProvider,
        }),
      );
    } else if (
      isCountryChanged &&
      elapsedHours !== null &&
      elapsedHours <= GEO_THRESHOLDS.RAPID_COUNTRY_CHANGE_HOURS
    ) {
      const rule = GEO_RULES.COUNTRY_CHANGE;
      findings.push(
        await emitLocationEvent({
          user,
          actorPortal,
          requestContext,
          rule,
          severity: rule.defaultSeverity,
          riskScore: rule.defaultRiskScore,
          userHash,
          geoResult,
          dedupDetail: `${history.lastCountry}:${geoResult.country}`,
          signals: ["rapid_country_change"],
          metadata: {
            previousCountry: history.lastCountry,
            elapsedHours: Number(elapsedHours.toFixed(2)),
            threshold: GEO_THRESHOLDS.RAPID_COUNTRY_CHANGE_HOURS,
          },
          eventRecorder,
          redisClientProvider,
        }),
      );
    } else if (isUnseenCountry) {
      const rule = GEO_RULES.NEW_COUNTRY;
      findings.push(
        await emitLocationEvent({
          user,
          actorPortal,
          requestContext,
          rule,
          severity: rule.defaultSeverity,
          riskScore: rule.defaultRiskScore,
          userHash,
          geoResult,
          dedupDetail: geoResult.country,
          signals: ["previously_unseen_country"],
          metadata: {
            previousCountry: history.lastCountry,
            knownCountriesCount: knownCountries.length,
          },
          eventRecorder,
          redisClientProvider,
        }),
      );
    }

    // 2. Network hosting / ASN transition (only when trustworthy network metadata exists)
    if (
      geoResult.isHosting === true &&
      history.lastIsHosting === false &&
      history.lastAsn &&
      geoResult.asn &&
      history.lastAsn !== geoResult.asn
    ) {
      const rule = GEO_RULES.UNUSUAL_NETWORK;
      findings.push(
        await emitLocationEvent({
          user,
          actorPortal,
          requestContext,
          rule,
          severity: rule.defaultSeverity,
          riskScore: rule.defaultRiskScore,
          userHash,
          geoResult,
          dedupDetail: `${history.lastAsn}:${geoResult.asn}`,
          signals: ["residential_to_hosting_network_transition"],
          metadata: {
            previousAsn: history.lastAsn,
            currentAsn: geoResult.asn,
            networkOrg: geoResult.networkOrg,
          },
          eventRecorder,
          redisClientProvider,
        }),
      );
    }

    // 3. Repeated location anomalies in 24h window
    if (findings.length > 0) {
      const counter = await incrementDetectionCounter(
        GEO_REDIS_KEYS.anomalyCount(userHash),
        GEO_THRESHOLDS.ANOMALY_WINDOW_SECONDS,
        { redisClientProvider },
      );
      if (counter.count >= GEO_THRESHOLDS.REPEATED_GEO_ANOMALY_COUNT) {
        const rule = GEO_RULES.REPEATED_ANOMALY;
        findings.push(
          await emitLocationEvent({
            user,
            actorPortal,
            requestContext,
            rule,
            severity: rule.defaultSeverity,
            riskScore: rule.defaultRiskScore,
            userHash,
            geoResult,
            dedupDetail: String(counter.count),
            signals: ["repeated_location_anomalies_24h", `counter:${counter.backend}`],
            metadata: {
              observedCount: counter.count,
              threshold: GEO_THRESHOLDS.REPEATED_GEO_ANOMALY_COUNT,
            },
            eventRecorder,
            redisClientProvider,
          }),
        );
      }
    }

    return { evaluated: true, findings };
  } catch (error) {
    logger.warn("Location anomaly detection suppressed non-fatal error", {
      message: error?.message,
    });
    return { evaluated: false, error: error?.message, findings: [] };
  }
};
