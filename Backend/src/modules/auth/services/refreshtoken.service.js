 import ApiError from "../../../utils/apiError.util.js";

import {
  verifyToken,
  generateAccessToken,
  generateRefreshToken,
} from "../../../utils/jwt.util.js";

import {
  findUserById,
} from "../repositories/auth.repository.js";

import {
  getRefreshToken,
  storeRefreshToken,
  deleteRefreshToken,
  isRefreshTokenRevoked,
} from "../../../utils/refreshTokenRedis.util.js";

import ROLES from "../../../constants/roles.constant.js";
import {
  ACCOUNT_DELETED_CODE,
  RECRUITER_DELETED_MESSAGE,
} from "../../../constants/access.constant.js";
import {
  getAccessBlockMessage,
  verifyRecruiterPortalExpiry,
} from "../../admin/recruiter-management/services/recruiter-access.service.js";
import { verifyManagerPortalExpiry } from "../../admin/hrmanager-management/services/manager-access.service.js";
import {
  detectRefreshTokenThreat,
  recordRefreshRotationGrace,
} from "../../security/services/authThreatDetection.service.js";
import { dispatchPassiveTelemetry } from "../../security/utils/passiveTelemetry.util.js";

import Session from "../../admin/settings/models/session.model.js";

import crypto from "node:crypto";

/**
 * Verify admin/sub-admin session and generate new tokens.
 */
const handleAdminRefreshToken = async (
  user,
  refreshToken,
  decoded,
  requestMeta = {},
) => {
  const sessionId = decoded.sessionId;

  if (!sessionId) {
    throw new ApiError(
      401,
      "Session ID missing from refresh token",
      "SESSION_ID_MISSING",
    );
  }

  const sessionQuery = Session.findById(sessionId);
  const session =
    typeof sessionQuery?.select === "function"
      ? await sessionQuery.select("+refreshTokenHash")
      : await sessionQuery;

  if (!session) {
    throw new ApiError(
      401,
      "Session not found",
      "SESSION_NOT_FOUND",
    );
  }

  if (session.userId.toString() !== user._id.toString()) {
    throw new ApiError(
      401,
      "Invalid session",
      "SESSION_INVALID",
    );
  }

  if (session.userType !== user.role) {
    throw new ApiError(
      401,
      "Invalid session",
      "SESSION_INVALID",
    );
  }

  if (!session.isActive) {
    dispatchPassiveTelemetry(
      () =>
        detectRefreshTokenThreat({
          reason: "SESSION_INACTIVE_OR_REVOKED",
          user,
          session,
          incomingToken: refreshToken,
          requestMeta,
        }),
      "refreshTokenService.SESSION_INACTIVE_OR_REVOKED",
    );
    throw new ApiError(
      401,
      "Session is inactive",
      "SESSION_INACTIVE",
    );
  }

  if (session.expiresAt && session.expiresAt < new Date()) {
    throw new ApiError(
      401,
      "Session expired",
      "SESSION_EXPIRED",
    );
  }

  const incomingTokenHash = crypto
    .createHash("sha256")
    .update(refreshToken)
    .digest("hex");

  if (session.refreshTokenHash !== incomingTokenHash) {
    dispatchPassiveTelemetry(
      () =>
        detectRefreshTokenThreat({
          reason: "REPLAY_OR_MISMATCH",
          user,
          session,
          scopeKey: `admin:${session._id}`,
          incomingToken: refreshToken,
          requestMeta,
        }),
      "refreshTokenService.ADMIN_REPLAY_OR_MISMATCH",
    );
    throw new ApiError(
      401,
      "Invalid refresh token",
      "REFRESH_TOKEN_INVALID",
    );
  }

  const newAccessToken = generateAccessToken(user, session._id);
  const newRefreshToken = generateRefreshToken(user, session._id);
  const newRefreshTokenHash = crypto
    .createHash("sha256")
    .update(newRefreshToken)
    .digest("hex");

  session.refreshTokenHash = newRefreshTokenHash;
  session.lastActivityAt = new Date();
  await session.save();

  await recordRefreshRotationGrace({
    scopeKey: `admin:${session._id}`,
    previousToken: refreshToken,
    requestMeta,
  });

  return {
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
    persistentSession: false,
  };
};

/**
 * Verify regular user refresh token and generate new tokens.
 */
const handleUserRefreshToken = async (user, refreshToken, decoded, requestMeta = {}) => {
  const userId = user._id.toString();
  const persistentSession = [ROLES.STUDENT, ROLES.CANDIDATE].includes(
    user.role,
  );
  const storedRefreshToken = await getRefreshToken(userId);

  if (persistentSession) {
    if (await isRefreshTokenRevoked(userId, decoded?.iat)) {
      dispatchPassiveTelemetry(
        () =>
          detectRefreshTokenThreat({
            reason: "REVOKED_REFRESH_REUSE",
            user,
            incomingToken: refreshToken,
            requestMeta,
          }),
        "refreshTokenService.REVOKED_REFRESH_REUSE",
      );
      throw new ApiError(
        401,
        "Refresh token expired or not found",
        "REFRESH_TOKEN_INVALID",
      );
    }

    const newAccessToken = generateAccessToken(user);
    if (!storedRefreshToken || storedRefreshToken === refreshToken) {
      await storeRefreshToken(userId, refreshToken, { persistent: true });
    }

    return {
      accessToken: newAccessToken,
      refreshToken,
      persistentSession: true,
    };
  }

  if (!storedRefreshToken) {
    throw new ApiError(
      401,
      "Refresh token expired or not found",
      "REFRESH_TOKEN_INVALID",
    );
  }

  if (storedRefreshToken !== refreshToken) {
    dispatchPassiveTelemetry(
      () =>
        detectRefreshTokenThreat({
          reason: "REPLAY_OR_MISMATCH",
          user,
          scopeKey: `user:${userId}`,
          incomingToken: refreshToken,
          requestMeta,
        }),
      "refreshTokenService.USER_REPLAY_OR_MISMATCH",
    );
    await deleteRefreshToken(userId);
    throw new ApiError(
      401,
      "Invalid refresh token",
      "REFRESH_TOKEN_INVALID",
    );
  }

  const newAccessToken = generateAccessToken(user);
  const newRefreshToken = generateRefreshToken(user);

  await storeRefreshToken(userId, newRefreshToken, {
    persistent: false,
  });

  await recordRefreshRotationGrace({
    scopeKey: `user:${userId}`,
    previousToken: refreshToken,
    requestMeta,
  });

  return {
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
    persistentSession: false,
  };
};

export const refreshTokenService = async (refreshToken, requestMeta = {}) => {
  if (!refreshToken) {
    throw new ApiError(
      401,
      "Refresh token required",
      "REFRESH_TOKEN_MISSING",
    );
  }

  let decoded;
  try {
    decoded = verifyToken(refreshToken);
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      dispatchPassiveTelemetry(
        () =>
          detectRefreshTokenThreat({
            reason: "EXPIRED_REFRESH",
            incomingToken: refreshToken,
            requestMeta,
          }),
        "refreshTokenService.EXPIRED_REFRESH",
      );
      throw new ApiError(
        401,
        "Refresh token expired",
        "REFRESH_TOKEN_EXPIRED",
      );
    }
    dispatchPassiveTelemetry(
      () =>
        detectRefreshTokenThreat({
          reason: "INVALID_REFRESH_JWT",
          incomingToken: refreshToken,
          requestMeta,
        }),
      "refreshTokenService.INVALID_REFRESH_JWT",
    );
    throw new ApiError(
      401,
      "Invalid or expired refresh token",
      "REFRESH_TOKEN_INVALID",
    );
  }

  const user = await findUserById(decoded.id);
  if (!user) {
    if (decoded?.role === ROLES.RECRUITER && decoded?.id) {
      await deleteRefreshToken(String(decoded.id));
      throw new ApiError(
        403,
        RECRUITER_DELETED_MESSAGE,
        ACCOUNT_DELETED_CODE,
      );
    }
    throw new ApiError(
      404,
      "User not found",
      "USER_NOT_FOUND",
    );
  }

  if (!user.isActive) {
    if (user.role === ROLES.RECRUITER) {
      await deleteRefreshToken(user._id.toString());
      const accessMessage = await getAccessBlockMessage(user._id);
      if (accessMessage === RECRUITER_DELETED_MESSAGE) {
        throw new ApiError(
          403,
          RECRUITER_DELETED_MESSAGE,
          ACCOUNT_DELETED_CODE,
        );
      }
      throw new ApiError(
        403,
        accessMessage || "Account is disabled",
        "ACCOUNT_DISABLED",
      );
    }
    throw new ApiError(
      403,
      user.role === ROLES.SUB_ADMIN
        ? "Account is inactive"
        : "Account is disabled",
      "ACCOUNT_DISABLED",
    );
  }
  if (user.role === ROLES.RECRUITER) {
    try {
      await verifyRecruiterPortalExpiry(user._id);
    } catch (error) {
      await deleteRefreshToken(user._id.toString());
      throw error;
    }
  }
  if (user.role === ROLES.MANAGER) {
    try {
      await verifyManagerPortalExpiry(user._id);
    } catch (error) {
      await deleteRefreshToken(user._id.toString());
      throw error;
    }
  }
  if (user.passwordChangedAt && decoded?.iat) {
    const changedAtSec = Math.floor(new Date(user.passwordChangedAt).getTime() / 1000);
    if (decoded.iat < changedAtSec) {
      dispatchPassiveTelemetry(
        () =>
          detectRefreshTokenThreat({
            reason: "PASSWORD_CHANGED",
            user,
            incomingToken: refreshToken,
            requestMeta,
          }),
        "refreshTokenService.PASSWORD_CHANGED",
      );
      throw new ApiError(
        401,
        "Password was recently changed. Please log in again.",
        "PASSWORD_CHANGED",
      );
    }
  }

  const refreshVersionRevoked =
    typeof user.tokenVersion === "number" &&
    Number(decoded?.tv ?? 0) < user.tokenVersion;
  const refreshRevokedByTs =
    user.tokensRevokedAt &&
    decoded?.iat &&
    decoded.iat < Math.floor(new Date(user.tokensRevokedAt).getTime() / 1000);
  if (refreshVersionRevoked || refreshRevokedByTs) {
    dispatchPassiveTelemetry(
      () =>
        detectRefreshTokenThreat({
          reason: "REVOKED_REFRESH_REUSE",
          user,
          incomingToken: refreshToken,
          requestMeta,
        }),
      "refreshTokenService.TOKEN_VERSION_REVOKED",
    );
    throw new ApiError(
      401,
      "Refresh token expired or not found",
      "REFRESH_TOKEN_INVALID",
    );
  }
  if (
    user.role === ROLES.ADMIN ||
    user.role === ROLES.SUB_ADMIN
  ) {
    return handleAdminRefreshToken(
      user,
      refreshToken,
      decoded,
      requestMeta,
    );
  }

  return handleUserRefreshToken(user, refreshToken, decoded, requestMeta);
};