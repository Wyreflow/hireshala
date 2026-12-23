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

import Session from "../../admin/settings/models/session.model.js";

import crypto from "node:crypto";

/**
 * Verify admin/sub-admin session and generate new tokens.
 */
const handleAdminRefreshToken = async (
  user,
  refreshToken,
  decoded,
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

  return {
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
    persistentSession: false,
  };
};

/**
 * Verify regular user refresh token and generate new tokens.
 */
const handleUserRefreshToken = async (user, refreshToken, decoded) => {
  const userId = user._id.toString();
  const persistentSession = [ROLES.STUDENT, ROLES.CANDIDATE].includes(
    user.role,
  );
  const storedRefreshToken = await getRefreshToken(userId);

  if (persistentSession) {
    if (await isRefreshTokenRevoked(userId, decoded?.iat)) {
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

  return {
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
    persistentSession: false,
  };
};

export const refreshTokenService = async (refreshToken) => {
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
      throw new ApiError(
        401,
        "Refresh token expired",
        "REFRESH_TOKEN_EXPIRED",
      );
    }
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
      "Account is disabled",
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
  if (user.passwordChangedAt && decoded?.iat) {
    const changedAtSec = Math.floor(new Date(user.passwordChangedAt).getTime() / 1000);
    if (decoded.iat < changedAtSec) {
      throw new ApiError(
        401,
        "Password was recently changed. Please log in again.",
        "PASSWORD_CHANGED",
      );
    }
  }
  if (
    user.role === ROLES.ADMIN ||
    user.role === ROLES.SUB_ADMIN
  ) {
    return handleAdminRefreshToken(
      user,
      refreshToken,
      decoded,
    );
  }

  return handleUserRefreshToken(user, refreshToken, decoded);
};