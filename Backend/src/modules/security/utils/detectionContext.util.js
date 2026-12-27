import crypto from "crypto";
import ROLES from "../../../constants/roles.constant.js";
import env from "../../../config/env.config.js";
import { SECURITY_PORTALS } from "../constants/security.constants.js";
import { sanitizeSecurityText, sha256Hex } from "./canonicalize.util.js";

const getCorrelationSecret = () => {
  // Never reuse AUDIT_CHECKPOINT_HMAC_SECRET or log any secret.
  const base = process.env.JWT_SECRET || env.JWT_SECRET || "hireshala-local-detect-salt";
  return sha256Hex(`hireshala:sec:detect:key:${base}`);
};

export const hmacCorrelationHash = (namespace, value) => {
  if (value === null || value === undefined) return null;
  const normalized = String(value).trim();
  if (!normalized) return null;
  return crypto
    .createHmac("sha256", getCorrelationSecret())
    .update(`${namespace}:${normalized}`, "utf8")
    .digest("hex");
};

export const maskEmail = (email) => {
  if (typeof email !== "string") return null;
  const trimmed = email.trim().toLowerCase();
  const atIndex = trimmed.indexOf("@");
  if (atIndex <= 0) return null;
  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);
  if (!domain) return null;
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}***@${domain}`;
};

export const maskPhone = (phone) => {
  if (typeof phone !== "string") return null;
  const trimmed = phone.trim();
  if (trimmed.length < 4) return null;
  const tail = trimmed.slice(-4);
  return `******${tail}`;
};

export const maskIdentifier = (identifier, { isPhone = false } = {}) => {
  if (!identifier) return null;
  const str = String(identifier).trim();
  if (!str) return null;
  if (isPhone || (!str.includes("@") && /^\+?\d[\d\s-]{5,}$/.test(str))) {
    return maskPhone(str);
  }
  return maskEmail(str);
};

export const normalizeIpAddress = (rawIp) => {
  if (!rawIp || typeof rawIp !== "string") return "unknown";
  return rawIp.trim().replace(/^::ffff:/, "") || "unknown";
};

/**
 * Masks IPv4 (/24) or IPv6 (/48) so raw client IP addresses are minimized in events
 * while ipHash enables exact cross-event correlation.
 */
export const maskIpAddress = (rawIp) => {
  const ip = normalizeIpAddress(rawIp);
  if (ip === "unknown") return "unknown";
  if (ip.includes(".")) {
    const parts = ip.split(".");
    if (parts.length === 4) {
      return `${parts[0]}.${parts[1]}.${parts[2]}.0/24`;
    }
  }
  if (ip.includes(":")) {
    const parts = ip.split(":").filter(Boolean);
    return `${parts.slice(0, 3).join(":")}::/48`;
  }
  return "masked";
};

export const hashTokenFingerprint = (token) => {
  if (!token || typeof token !== "string") return null;
  return sha256Hex(`token-fp:${token}`).slice(0, 24);
};

export const resolvePortalFromRole = (role, extra = {}) => {
  const normalized = String(role || "").trim().toLowerCase().replace(/[-_]/g, "");
  if (normalized === ROLES.STUDENT || normalized === ROLES.CANDIDATE) {
    return SECURITY_PORTALS.STUDENT;
  }
  if (normalized === ROLES.RECRUITER) {
    if (extra.isManagedHiring || extra.isAdminManaged || extra.isManagedHiringHr) {
      return SECURITY_PORTALS.PREMIUM_HR_MANAGER_PORTAL;
    }
    return SECURITY_PORTALS.RECRUITER;
  }
  if (normalized === ROLES.SUB_ADMIN) {
    return SECURITY_PORTALS.SUB_ADMIN;
  }
  if (normalized === ROLES.MANAGER) {
    return SECURITY_PORTALS.MANAGER_PORTAL;
  }
  if (normalized === ROLES.ADMIN || normalized === "superadmin") {
    return SECURITY_PORTALS.ADMIN;
  }
  return SECURITY_PORTALS.PUBLIC;
};

export const extractRequestContext = (requestMeta = {}) => {
  const ipRaw = normalizeIpAddress(requestMeta.ipAddress || requestMeta.ip);
  const ipHash = ipRaw !== "unknown" ? hmacCorrelationHash("ip", ipRaw) : null;
  const ua = sanitizeSecurityText(requestMeta.userAgent, 256) || null;
  const deviceFingerprint = ua ? sha256Hex(`ua:${ua}`).slice(0, 32) : null;

  return {
    rawIpKnown: ipRaw !== "unknown",
    requestId: sanitizeSecurityText(requestMeta.requestId, 80) || null,
    method: requestMeta.method ? sanitizeSecurityText(requestMeta.method, 12).toUpperCase() : null,
    path: requestMeta.path ? sanitizeSecurityText(String(requestMeta.path).split("?")[0], 256) : null,
    statusCode: typeof requestMeta.statusCode === "number" ? requestMeta.statusCode : null,
    ipHash,
    ipAddress: maskIpAddress(ipRaw),
    userAgent: ua,
    deviceFingerprint,
    origin: sanitizeSecurityText(requestMeta.origin, 256) || null,
  };
};
