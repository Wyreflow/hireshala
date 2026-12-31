import dns from "node:dns/promises";
import ApiError from "./apiError.util.js";

export const STRICT_EMAIL_REGEX =
  /^[a-zA-Z0-9_%+-]+(?:\.[a-zA-Z0-9_%+-]+)*@(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$/;

const RESERVED_INVALID_TLDS = new Set([
  "invalid",
  "localhost",
  "local",
  "internal",
  "example",
]);
const DNS_LOOKUP_TIMEOUT_MS = 2500;
const DEFINITIVE_MISSING_DOMAIN_CODES = new Set([
  "ENOTFOUND",
  "ENODATA",
  "NXDOMAIN",
]);

const damerauLevenshteinDistance = (a, b) => {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;

  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + cost);
      }
    }
  }
  return dp[m][n];
};

const isMisspelledGmailLabel = (label) => {
  if (!label || label === "gmail") return false;
  if (label === "gmailcom") return true;
  return label.startsWith("g") && damerauLevenshteinDistance(label, "gmail") <= 1;
};

export const normalizeEmail = (email) =>
  typeof email === "string" ? email.trim().toLowerCase() : "";

export const isStrictEmailSyntax = (email, { maxLength = 254 } = {}) => {
  const normalized = normalizeEmail(email);
  if (!normalized || normalized.length > maxLength) return false;

  const atIndex = normalized.indexOf("@");
  if (atIndex <= 0 || atIndex > 64) return false;
  if (!STRICT_EMAIL_REGEX.test(normalized)) return false;

  const domain = normalized.slice(atIndex + 1);
  if (domain.length > 253) return false;

  const labels = domain.split(".");
  const tld = labels[labels.length - 1];
  if (RESERVED_INVALID_TLDS.has(tld)) return false;
  if (labels.some((label) => label === "gmail") && domain !== "gmail.com") {
    return false;
  }
  if (labels.some((label) => isMisspelledGmailLabel(label))) {
    return false;
  }

  return true;
};

const withTimeout = (promise, ms) =>
  Promise.race([
    promise,
    new Promise((resolve) => {
      const timer = setTimeout(() => resolve({ timedOut: true }), ms);
      timer.unref?.();
    }),
  ]);

const shouldSkipDnsCheck = () =>
  process.env.NODE_ENV === "test" || process.env.SKIP_DB_CONNECTION === "true";

/**
 * Verifies email syntax and checks DNS MX/A records in non-test environments so
 * non-existent or null-MX domains are rejected before creating OTPs or sending mail.
 */
export const assertDeliverableEmailDomain = async (email, resolver = dns) => {
  const normalized = normalizeEmail(email);
  if (!isStrictEmailSyntax(normalized)) {
    throw new ApiError(400, "Please provide a valid email address.");
  }

  if (resolver === dns && shouldSkipDnsCheck()) {
    return true;
  }

  const domain = normalized.split("@")[1];
  try {
    const mxResult = await withTimeout(
      resolver.resolveMx(domain),
      DNS_LOOKUP_TIMEOUT_MS,
    );
    if (mxResult?.timedOut) return true;
    if (Array.isArray(mxResult)) {
      const hasValidMx = mxResult.some((record) =>
        Boolean(record?.exchange && record.exchange.trim()),
      );
      if (hasValidMx) return true;
      throw new ApiError(
        400,
        "Please enter a valid email address with an active email domain.",
      );
    }
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (!DEFINITIVE_MISSING_DOMAIN_CODES.has(err?.code)) {
      return true;
    }

    try {
      const aResult = await withTimeout(
        resolver.resolve4(domain),
        DNS_LOOKUP_TIMEOUT_MS,
      );
      if (aResult?.timedOut || (Array.isArray(aResult) && aResult.length > 0)) {
        return true;
      }
    } catch (aErr) {
      if (!DEFINITIVE_MISSING_DOMAIN_CODES.has(aErr?.code)) {
        return true;
      }
    }

    throw new ApiError(
      400,
      "Please enter a valid email address with an active email domain.",
    );
  }

  return true;
};
