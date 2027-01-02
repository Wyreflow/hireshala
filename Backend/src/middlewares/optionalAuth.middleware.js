import jwt from "jsonwebtoken";
import { findUserById } from "../modules/auth/repositories/auth.repository.js";
import jwtConfig from "../config/jwt.config.js";
import asyncHandler from "../utils/asyncHandler.util.js";
import ROLES from "../constants/roles.constant.js";
import Session from "../modules/admin/settings/models/session.model.js";
import * as refreshTokenRedisUtil from "../utils/refreshTokenRedis.util.js";
import { verifyRecruiterPortalExpiry } from "../modules/admin/recruiter-management/services/recruiter-access.service.js";
import { verifyManagerPortalExpiry } from "../modules/admin/hrmanager-management/services/manager-access.service.js";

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
    return next(); // no token: continue as a logged-out visitor
  }

  try {
    const decoded = jwt.verify(token, jwtConfig.secret, { algorithms: ["HS256"] });
    if (!decoded || !decoded.id) return next();

    const user = await findUserById(decoded.id);
    if (!user || !user.isActive) return next();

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

    if (user.role === ROLES.RECRUITER) {
      await verifyRecruiterPortalExpiry(user._id);
    }
    if (user.role === ROLES.MANAGER) {
      await verifyManagerPortalExpiry(user._id);
    }

    req.user = {
      id: user._id,
      email: user.email,
      role: user.role,
      sessionId: decoded.sessionId,
    };
  } catch {
    // expired or invalid token: continue as logged-out rather than failing
  }

  next();
});