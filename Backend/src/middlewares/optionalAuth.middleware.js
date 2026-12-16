import jwt from "jsonwebtoken";
import { findUserById } from "../modules/auth/repositories/auth.repository.js";
import jwtConfig from "../config/jwt.config.js";
import asyncHandler from "../utils/asyncHandler.util.js";
import ROLES from "../constants/roles.constant.js";
import { verifyRecruiterPortalExpiry } from "../modules/admin/recruiter-management/services/recruiter-access.service.js";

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
    const decoded = jwt.verify(token, jwtConfig.secret);
    if (!decoded || !decoded.id) return next();

    const user = await findUserById(decoded.id);
    if (!user || !user.isActive) return next();

    if (user.role === ROLES.RECRUITER) {
      await verifyRecruiterPortalExpiry(user._id);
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