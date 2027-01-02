import geoip from "geoip-lite";
import logger from "../../../config/logger.config.js";
import { getRedisClient } from "../../../config/redis.config.js";
import {
  GEO_CONFIDENCE,
  GEO_REDIS_KEYS,
  GEO_THRESHOLDS,
} from "../constants/geoIp.constants.js";
import { sanitizeSecurityText } from "../utils/canonicalize.util.js";
import { hmacCorrelationHash } from "../utils/detectionContext.util.js";
import { getGraceValue, setGraceValue } from "../utils/detectionRedis.util.js";
import {
  computeGeoConfidence,
  normalizeAndClassifyIp,
} from "../utils/geoIp.util.js";

/**
 * Default synchronous offline GeoIP provider backed by bundled geoip-lite database.
 * Never performs external HTTP requests.
 */
export const defaultOfflineGeoIpProvider = (normalizedIp) => {
  if (typeof geoip?.lookup !== "function") {
    return null;
  }
  const raw = geoip.lookup(normalizedIp);
  if (!raw || !raw.country) {
    return null;
  }
  const ll = Array.isArray(raw.ll) && raw.ll.length === 2 ? raw.ll : [null, null];
  return {
    country: raw.country || null,
    region: raw.region || null,
    city: raw.city || null,
    latitude: Number.isFinite(Number(ll[0])) ? Number(ll[0]) : null,
    longitude: Number.isFinite(Number(ll[1])) ? Number(ll[1]) : null,
    timezone: raw.timezone || null,
    asn: null,
    networkOrg: null,
    isHosting: null,
    source: "geoip-lite",
  };
};

let registeredGeoIpProvider = defaultOfflineGeoIpProvider;

export const registerGeoIpProvider = (providerFn) => {
  registeredGeoIpProvider =
    typeof providerFn === "function" ? providerFn : defaultOfflineGeoIpProvider;
};

export const resetGeoIpProviderForTest = () => {
  registeredGeoIpProvider = defaultOfflineGeoIpProvider;
};

const buildUnavailableGeoResult = ({ classification, ipHash = null, reason }) => ({
  available: false,
  isPublic: classification === "PUBLIC_V4" || classification === "PUBLIC_V6",
  classification,
  ipHash,
  country: null,
  region: null,
  city: null,
  latitude: null,
  longitude: null,
  timezone: null,
  asn: null,
  networkOrg: null,
  isHosting: null,
  confidence: GEO_CONFIDENCE.NONE,
  source: "none",
  cached: false,
  reason,
});

const normalizeProviderPayload = (raw, { classification, ipHash, cached }) => {
  if (!raw || !raw.country) {
    return buildUnavailableGeoResult({
      classification,
      ipHash,
      reason: "GEOIP_RECORD_NOT_FOUND",
    });
  }

  const normalized = {
    available: true,
    isPublic: true,
    classification,
    ipHash,
    country: sanitizeSecurityText(String(raw.country).toUpperCase(), 8) || null,
    region: raw.region ? sanitizeSecurityText(raw.region, 64) : null,
    city: raw.city ? sanitizeSecurityText(raw.city, 64) : null,
    latitude: Number.isFinite(Number(raw.latitude)) ? Number(raw.latitude) : null,
    longitude: Number.isFinite(Number(raw.longitude)) ? Number(raw.longitude) : null,
    timezone: raw.timezone ? sanitizeSecurityText(raw.timezone, 64) : null,
    asn: raw.asn ? sanitizeSecurityText(String(raw.asn), 32) : null,
    networkOrg: raw.networkOrg ? sanitizeSecurityText(String(raw.networkOrg), 96) : null,
    isHosting: typeof raw.isHosting === "boolean" ? raw.isHosting : null,
    confidence: GEO_CONFIDENCE.NONE,
    source: sanitizeSecurityText(raw.source || "geoip-lite", 32),
    cached: Boolean(cached),
  };
  normalized.confidence = computeGeoConfidence(normalized);
  return normalized;
};

/**
 * Resolves approximate geolocation for a client IP using local offline GeoIP data
 * and Redis/bounded-memory caching. Non-public or invalid IPs never trigger external or DB lookups.
 */
export const lookupGeoIp = async (
  rawIp,
  {
    provider = registeredGeoIpProvider,
    useCache = true,
    redisClientProvider = getRedisClient,
  } = {},
) => {
  const { normalizedIp, classification, isPublic } = normalizeAndClassifyIp(rawIp);

  if (!isPublic || !normalizedIp) {
    return buildUnavailableGeoResult({
      classification,
      ipHash: normalizedIp ? hmacCorrelationHash("ip", normalizedIp) : null,
      reason: "NON_PUBLIC_OR_INVALID_IP",
    });
  }

  const ipHash = hmacCorrelationHash("ip", normalizedIp);
  const cacheKey = GEO_REDIS_KEYS.ipCache(ipHash);

  if (useCache) {
    const cached = await getGraceValue(cacheKey, { redisClientProvider });
    if (cached && cached.country) {
      return normalizeProviderPayload(cached, {
        classification,
        ipHash,
        cached: true,
      });
    }
  }

  if (typeof provider !== "function") {
    return buildUnavailableGeoResult({
      classification,
      ipHash,
      reason: "GEOIP_PROVIDER_UNAVAILABLE",
    });
  }

  try {
    const rawGeo = await provider(normalizedIp);
    const result = normalizeProviderPayload(rawGeo, {
      classification,
      ipHash,
      cached: false,
    });

    if (useCache && result.available) {
      await setGraceValue(
        cacheKey,
        {
          country: result.country,
          region: result.region,
          city: result.city,
          latitude: result.latitude,
          longitude: result.longitude,
          timezone: result.timezone,
          asn: result.asn,
          networkOrg: result.networkOrg,
          isHosting: result.isHosting,
          source: result.source,
        },
        GEO_THRESHOLDS.CACHE_TTL_SECONDS,
        { redisClientProvider },
      );
    }

    return result;
  } catch (error) {
    logger.warn("GeoIP lookup failed gracefully", { message: error?.message });
    return buildUnavailableGeoResult({
      classification,
      ipHash,
      reason: "GEOIP_LOOKUP_FAILED",
    });
  }
};
