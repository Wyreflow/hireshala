import net from "node:net";
import {
  GEO_CONFIDENCE,
  IP_CLASSIFICATIONS,
} from "../constants/geoIp.constants.js";
import { sanitizeSecurityText } from "./canonicalize.util.js";

const EARTH_RADIUS_KM = 6371;

export const isPrivateIpv4 = (host) => {
  const parts = String(host || "").split(".");
  if (parts.length !== 4 || parts.some((p) => !/^\d+$/.test(p))) return false;
  const nums = parts.map(Number);
  if (nums.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return false;

  const [a, b] = nums;
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  return false;
};

export const classifyIpv4 = (ip) => {
  const parts = ip.split(".").map(Number);
  const [a, b, c] = parts;

  if (a === 127) return IP_CLASSIFICATIONS.LOOPBACK;
  if (isPrivateIpv4(ip)) return IP_CLASSIFICATIONS.PRIVATE;
  if ((a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254)) {
    return IP_CLASSIFICATIONS.CGNAT_OR_LINK_LOCAL;
  }
  if (
    a === 0 ||
    a >= 224 ||
    (a === 192 && b === 0 && (c === 0 || c === 2)) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113)
  ) {
    return IP_CLASSIFICATIONS.MULTICAST_OR_RESERVED;
  }
  return IP_CLASSIFICATIONS.PUBLIC_V4;
};

export const classifyIpv6 = (ip) => {
  const normalized = ip.toLowerCase();
  if (normalized === "::1" || normalized === "0:0:0:0:0:0:0:1") {
    return IP_CLASSIFICATIONS.LOOPBACK;
  }
  if (normalized === "::" || normalized === "0:0:0:0:0:0:0:0") {
    return IP_CLASSIFICATIONS.MULTICAST_OR_RESERVED;
  }
  if (/^(fc|fd)/i.test(normalized)) {
    return IP_CLASSIFICATIONS.PRIVATE;
  }
  if (/^fe[89ab]/i.test(normalized)) {
    return IP_CLASSIFICATIONS.CGNAT_OR_LINK_LOCAL;
  }
  if (normalized.startsWith("ff") || normalized.startsWith("2001:db8:")) {
    return IP_CLASSIFICATIONS.MULTICAST_OR_RESERVED;
  }
  return IP_CLASSIFICATIONS.PUBLIC_V6;
};

/**
 * Strips brackets/ports/zone IDs and unwraps ::ffff: IPv4-mapped IPv6 addresses,
 * then classifies whether the IP is routable public or non-public/invalid.
 */
export const normalizeAndClassifyIp = (rawIp) => {
  if (!rawIp || typeof rawIp !== "string") {
    return { normalizedIp: null, family: 0, classification: IP_CLASSIFICATIONS.INVALID, isPublic: false };
  }

  let candidate = rawIp.trim();
  if (!candidate || candidate.toLowerCase() === "unknown") {
    return { normalizedIp: null, family: 0, classification: IP_CLASSIFICATIONS.INVALID, isPublic: false };
  }

  // Strip IPv6 brackets e.g. [::1]:3000
  if (candidate.startsWith("[")) {
    const closeBracket = candidate.indexOf("]");
    if (closeBracket > 1) {
      candidate = candidate.slice(1, closeBracket);
    }
  } else if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(candidate)) {
    candidate = candidate.split(":")[0];
  }

  // Strip zone index (%eth0)
  const zoneIndex = candidate.indexOf("%");
  if (zoneIndex > 0) {
    candidate = candidate.slice(0, zoneIndex);
  }

  // Unwrap IPv4-mapped IPv6 (e.g. ::ffff:8.8.8.8 or ::ffff:127.0.0.1)
  if (candidate.toLowerCase().startsWith("::ffff:")) {
    const mapped = candidate.slice(7);
    if (net.isIPv4(mapped)) {
      candidate = mapped;
    }
  }

  const family = net.isIP(candidate);
  if (family === 4) {
    const classification = classifyIpv4(candidate);
    return {
      normalizedIp: candidate,
      family: 4,
      classification,
      isPublic: classification === IP_CLASSIFICATIONS.PUBLIC_V4,
    };
  }
  if (family === 6) {
    const classification = classifyIpv6(candidate);
    return {
      normalizedIp: candidate,
      family: 6,
      classification,
      isPublic: classification === IP_CLASSIFICATIONS.PUBLIC_V6,
    };
  }

  return {
    normalizedIp: null,
    family: 0,
    classification: IP_CLASSIFICATIONS.INVALID,
    isPublic: false,
  };
};

export const computeGeoConfidence = ({ country, region, city, latitude, longitude } = {}) => {
  const hasCoords = Number.isFinite(latitude) && Number.isFinite(longitude);
  if (!country) return GEO_CONFIDENCE.NONE;
  if (city && hasCoords) return GEO_CONFIDENCE.HIGH;
  if (region && hasCoords) return GEO_CONFIDENCE.MEDIUM;
  return GEO_CONFIDENCE.LOW;
};

export const formatApproximateLocationSummary = (geo = {}) => {
  if (!geo?.country) return "Unknown";
  const parts = [geo.city, geo.region, geo.country]
    .map((p) => (typeof p === "string" ? p.trim() : ""))
    .filter(Boolean);
  return sanitizeSecurityText(parts.join(", ") || geo.country, 96);
};

const toRadians = (deg) => (deg * Math.PI) / 180;

/**
 * Computes approximate great-circle Haversine distance in kilometers.
 */
export const haversineDistanceKm = (lat1, lon1, lat2, lon2) => {
  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lon1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lon2)
  ) {
    return null;
  }

  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_KM * c);
};
