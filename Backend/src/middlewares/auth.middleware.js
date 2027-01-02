/**
 * Authentication Middleware
 * Validates access token and attaches user to request
 * Returns proper error codes for frontend to determine refresh strategy
 */
import jwt from "jsonwebtoken";
import { findUserById } from "../modules/auth/repositories/auth.repository.js";
import ApiError from "../utils/apiError.util.js";
import asyncHandler from "../utils/asyncHandler.util.js";
import ROLES from "../constants/roles.constant.js";
import {
  ACCOUNT_DELETED_CODE,
  RECRUITER_DELETED_MESSAGE,
} from "../constants/access.constant.js";
import Session from "../modules/admin/settings/models/session.model.js";
import jwtConfig from "../config/jwt.config.js";
import * as refreshTokenRedisUtil from "../utils/refreshTokenRedis.util.js";
import {
  getAccessBlockMessage,
  verifyRecruiterPortalExpiry,
} from "../modules/admin/recruiter-management/services/recruiter-access.service.js";
import { verifyManagerPortalExpiry } from "../modules/admin/hrmanager-management/services/manager-access.service.js";
import { detectAccessTokenThreat } from "../modules/security/services/authThreatDetection.service.js";
import { dispatchPassiveTelemetry } from "../modules/security/utils/passiveTelemetry.util.js";

const buildRequestMeta = (req) => ({
  requestId: req.headers?.["x-request-id"],
  ipAddress: req.ip,
  userAgent: req.headers?.["user-agent"],
  origin: req.headers?.origin,
  path: req.originalUrl || req.path,
  method: req.method,
});

export const authMiddleware = asyncHandler(async (req, res, next) => {
  // Extract token from cookie first, fall back to Authorization header
  let token = null;
  if (req.cookies && req.cookies.accessToken) {
    token = req.cookies.accessToken;
  } else {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.split(" ")[1];
    }
  }

  if (!token) {
    throw new ApiError(401, "Authorization token required", "ACCESS_TOKEN_MISSING");
  }

  let decoded;
  const requestMeta = buildRequestMeta(req);

  try {
    decoded = jwt.verify(token, jwtConfig.secret, { algorithms: ["HS256"] });
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      throw new ApiError(401, "Access token expired", "ACCESS_TOKEN_EXPIRED");
    }
    dispatchPassiveTelemetry(
      () =>
        detectAccessTokenThreat({
          reason: "INVALID_JWT",
          token,
          requestMeta,
        }),
      "authMiddleware.INVALID_JWT",
    );
    throw new ApiError(401, "Invalid access token", "ACCESS_TOKEN_INVALID");
  }

  if (!decoded || typeof decoded.id !== "string" || !decoded.id) {
    dispatchPassiveTelemetry(
      () =>
        detectAccessTokenThreat({
          reason: "INVALID_JWT",
          token,
          requestMeta,
        }),
      "authMiddleware.INVALID_JWT_CLAIMS",
    );
    throw new ApiError(401, "Invalid token claims", "ACCESS_TOKEN_INVALID");
  }

  // Check user exists
  const user = await findUserById(decoded.id);

  if (!user) {
    if (decoded.role === ROLES.RECRUITER) {
      throw new ApiError(403, RECRUITER_DELETED_MESSAGE, ACCOUNT_DELETED_CODE);
    }
    throw new ApiError(401, "User not found", "USER_NOT_FOUND");
  }

  if (!user.isActive) {
    const accessMessage = await getAccessBlockMessage(user._id);
    if (accessMessage === RECRUITER_DELETED_MESSAGE) {
      throw new ApiError(403, RECRUITER_DELETED_MESSAGE, ACCOUNT_DELETED_CODE);
    }
    throw new ApiError(
      403,
      accessMessage ||
        (user.role === ROLES.SUB_ADMIN
          ? "Account is inactive"
          : "Account is disabled"),
      "ACCOUNT_DISABLED"
    );
  }

  if (user.passwordChangedAt && decoded.iat) {
    const changedAtSec = Math.floor(new Date(user.passwordChangedAt).getTime() / 1000);
    if (decoded.iat < changedAtSec) {
      dispatchPassiveTelemetry(
        () =>
          detectAccessTokenThreat({
            reason: "PASSWORD_CHANGED",
            user,
            sessionId: decoded.sessionId,
            token,
            requestMeta,
          }),
        "authMiddleware.PASSWORD_CHANGED",
      );
      throw new ApiError(
        401,
        "Password was recently changed. Please log in again.",
        "PASSWORD_CHANGED"
      );
    }
  }

  const hasTokenVersion = typeof user.tokenVersion === "number";
  const tokenVersionRevoked =
    hasTokenVersion && Number(decoded.tv ?? 0) < user.tokenVersion;
  const revokedBeforeTs =
    user.tokensRevokedAt &&
    decoded.iat &&
    decoded.iat < Math.floor(new Date(user.tokensRevokedAt).getTime() / 1000);
  const revokedInStore =
    !hasTokenVersion &&
    decoded.iat &&
    typeof refreshTokenRedisUtil.isRefreshTokenRevoked === "function" &&
    (await refreshTokenRedisUtil.isRefreshTokenRevoked(
      user._id.toString(),
      decoded.iat,
    ));

  if (tokenVersionRevoked || revokedBeforeTs || revokedInStore) {
    dispatchPassiveTelemetry(
      () =>
        detectAccessTokenThreat({
          reason: "SESSION_REVOKED",
          user,
          sessionId: decoded.sessionId,
          token,
          requestMeta,
        }),
      "authMiddleware.TOKEN_REVOKED",
    );
    throw new ApiError(
      401,
      "Session has been revoked. Please log in again.",
      "SESSION_REVOKED"
    );
  }

  // For admin/sub-admin: Validate session
  if (user.role === ROLES.ADMIN || user.role === ROLES.SUB_ADMIN) {
    if (!decoded.sessionId || typeof decoded.sessionId !== "string") {
      dispatchPassiveTelemetry(
        () =>
          detectAccessTokenThreat({
            reason: "INVALID_JWT",
            user,
            token,
            requestMeta,
          }),
        "authMiddleware.INVALID_JWT_SESSION",
      );
      throw new ApiError(401, "Invalid session", "SESSION_INVALID");
    }

    const session = await Session.findOne({
      _id: String(decoded.sessionId),
      isActive: true,
    });

    if (!session) {
      dispatchPassiveTelemetry(
        () =>
          detectAccessTokenThreat({
            reason: "SESSION_REVOKED",
            user,
            sessionId: decoded.sessionId,
            token,
            requestMeta,
          }),
        "authMiddleware.SESSION_REVOKED",
      );
      throw new ApiError(401, "Session has been revoked. Please log in again.", "SESSION_REVOKED");
    }

    // Update session activity
    session.lastActivityAt = new Date();
    session.save().catch(() => {});
  }

  // For recruiter / manager: Auto-logout if portal access has expired
  if (user.role === ROLES.RECRUITER) {
    await verifyRecruiterPortalExpiry(user._id);
  }
  if (user.role === ROLES.MANAGER) {
    await verifyManagerPortalExpiry(user._id);
  }

  // Attach user to request
  req.user = {
    id: user._id,
    email: user.email,
    role: user.role,
    sessionId: decoded.sessionId,
  };

  next();
});

export const optionalAuthMiddleware = asyncHandler(async (req, res, next) => {
  let token = null;
  if (req.cookies && req.cookies.accessToken) {
    token = req.cookies.accessToken;
  } else {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.split(" ")[1];
    }
  }

  if (!token) {
    return next();
  }

  try {
    const decoded = jwt.verify(token, jwtConfig.secret, { algorithms: ["HS256"] });
    if (decoded && decoded.id) {
      const user = await findUserById(decoded.id);
      if (user && user.isActive) {
        if (
          user.passwordChangedAt &&
          decoded.iat &&
          decoded.iat < Math.floor(new Date(user.passwordChangedAt).getTime() / 1000)
        ) {
          return next();
        }
        const hasTokenVersion = typeof user.tokenVersion === "number";
        const tokenVersionRevoked =
          hasTokenVersion && Number(decoded.tv ?? 0) < user.tokenVersion;
        const revokedBeforeTs =
          user.tokensRevokedAt &&
          decoded.iat &&
          decoded.iat < Math.floor(new Date(user.tokensRevokedAt).getTime() / 1000);
        const revokedInStore =
          !hasTokenVersion &&
          decoded.iat &&
          typeof refreshTokenRedisUtil.isRefreshTokenRevoked === "function" &&
          (await refreshTokenRedisUtil.isRefreshTokenRevoked(
            user._id.toString(),
            decoded.iat,
          ));
        if (tokenVersionRevoked || revokedBeforeTs || revokedInStore) {
          return next();
        }
        if (user.role === ROLES.ADMIN || user.role === ROLES.SUB_ADMIN) {
          if (!decoded.sessionId || typeof decoded.sessionId !== "string") {
            return next();
          }
          const session = await Session.findOne({
            _id: String(decoded.sessionId),
            isActive: true,
          });
          if (!session) return next();
        }
        req.user = {
          id: user._id,
          email: user.email,
          role: user.role,
          sessionId: decoded.sessionId,
        };
      }
    }
  } catch (err) {
    // Ignore invalid tokens for optional auth
  }

  next();
});
