import env from "../config/env.config.js";
import ApiError from "../utils/apiError.util.js";
import { detectCsrfOriginViolation } from "../modules/security/services/accessControlThreatDetection.service.js";

const toOrigin = (value) => {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
};

const isProductionEnv = () =>
  (process.env.NODE_ENV || env.NODE_ENV) === "production";

const isLoopbackOrigin = (origin) =>
  /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);

const productionFrontendOrigins = [
  "https://hireshala.com",
  "https://www.hireshala.com",
];

const defaultDevOrigins = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:5000",
  "http://127.0.0.1:5000",
  "http://localhost:5001",
  "http://127.0.0.1:5001",
  "http://localhost:5002",
  "http://127.0.0.1:5002",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:5174",
  "http://127.0.0.1:5174",
  "http://localhost:5175",
  "http://127.0.0.1:5175",
];

const getAllowedOrigins = () => {
  const isProd = isProductionEnv();
  const configuredFrontendUrl =
    process.env.FRONTEND_URL ||
    (isProd ? "" : env.FRONTEND_URL || "http://localhost:5173");
  const configuredApiUrl =
    process.env.API_BASE_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    (isProd ? "" : env.API_BASE_URL || "http://localhost:5001");

  return new Set(
    [
      ...(configuredFrontendUrl ? configuredFrontendUrl.split(",").map(toOrigin) : []),
      ...productionFrontendOrigins.map(toOrigin),
      toOrigin(configuredApiUrl),
      ...(isProd ? [] : defaultDevOrigins),
    ].filter((origin) => Boolean(origin) && !(isProd && isLoopbackOrigin(origin))),
  );
};

export const isTrustedOrigin = (origin) => {
  if (!origin) return false;
  const parsed = toOrigin(origin) || origin;
  const isProd = isProductionEnv();

  if (isProd && isLoopbackOrigin(parsed)) {
    return false;
  }

  if (getAllowedOrigins().has(parsed)) return true;

  if (!isProd && isLoopbackOrigin(parsed)) {
    return true;
  }

  return false;
};

export const corsSecurityOptions = {
  origin(origin, callback) {
    if (!origin) return callback(null, true);
    return callback(null, isTrustedOrigin(origin) ? origin : false);
  },
  credentials: true,
};

const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);

const PUBLIC_UNAUTHENTICATED_AUTH_PATHS = new Set([
  "/api/v1/auth/login",
  "/api/v1/auth/google",
  "/api/v1/auth/forgot-password",
  "/api/v1/auth/verify-reset-otp",
  "/api/v1/auth/reset-password",
  "/api/v1/recruiter/signup",
  "/api/v1/candidate/signup",
]);

const CONDITIONAL_PUBLIC_OTP_PATHS = new Set([
  "/api/v1/auth/send-otp",
  "/api/v1/auth/verify-otp",
]);

const AUTHENTICATED_OTP_PURPOSES = new Set([
  "CHANGE_EMAIL_CURRENT",
  "CHANGE_EMAIL",
]);

const normalizeRequestPathname = (req) => {
  const rawTarget =
    req.originalUrl ||
    `${req.baseUrl || ""}${req.path || req.url || ""}`;
  if (!rawTarget) return "";

  try {
    const pathname = new URL(String(rawTarget), "http://localhost").pathname;
    return (
      decodeURIComponent(pathname)
        .replace(/\/{2,}/g, "/")
        .replace(/\/+$/, "")
        .toLowerCase() || "/"
    );
  } catch {
    const withoutQuery = String(rawTarget).split("?")[0].split("#")[0];
    return (
      withoutQuery
        .replace(/\/{2,}/g, "/")
        .replace(/\/+$/, "")
        .toLowerCase() || "/"
    );
  }
};

const isPublicUnauthenticatedAuthRoute = (req) => {
  const pathname = normalizeRequestPathname(req);
  if (PUBLIC_UNAUTHENTICATED_AUTH_PATHS.has(pathname)) {
    return true;
  }
  if (CONDITIONAL_PUBLIC_OTP_PATHS.has(pathname)) {
    const purpose = String(req.body?.purpose || "").trim().toUpperCase();
    return !AUTHENTICATED_OTP_PURPOSES.has(purpose);
  }
  return false;
};

// Require a trusted browser origin when a state-changing request uses auth cookies.
export const protectCookieAuthenticatedRequests = (req, _res, next) => {
  if (isPublicUnauthenticatedAuthRoute(req)) {
    return next();
  }

  const usesAuthCookie = Boolean(req.cookies?.accessToken || req.cookies?.refreshToken);
  if (safeMethods.has(req.method) || !usesAuthCookie) return next();

  // If explicit Bearer token is provided, bypass CSRF cookie check
  const authHeader = req.headers?.authorization;
  if (typeof authHeader === "string" && /^Bearer\s+\S+/i.test(authHeader.trim())) {
    return next();
  }

  const reqOrigin =
    req.get?.("origin") ||
    req.headers?.origin ||
    (req.get?.("referer") || req.headers?.referer ? toOrigin(req.get?.("referer") || req.headers?.referer) : null);

  if (!reqOrigin || !isTrustedOrigin(reqOrigin)) {
    void Promise.resolve(
      detectCsrfOriginViolation({
        user: req.user || null,
        originState: reqOrigin ? "UNTRUSTED_ORIGIN" : "MISSING_ORIGIN",
        observedOrigin: reqOrigin || null,
        req,
      }),
    ).catch(() => {});
    return next(
      new ApiError(403, "Untrusted request origin.", "CSRF_ORIGIN_NOT_ALLOWED"),
    );
  }

  next();
};
