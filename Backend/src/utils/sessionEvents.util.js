import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import jwtConfig from "../config/jwt.config.js";
import ROLES from "../constants/roles.constant.js";
import {
  ACCOUNT_DELETED_CODE,
  RECRUITER_DELETED_MESSAGE,
} from "../constants/access.constant.js";
import User from "../modules/auth/models/user.model.js";
import Session from "../modules/admin/settings/models/session.model.js";
import { isRefreshTokenRevoked } from "./refreshTokenRedis.util.js";
import Recruiter from "../modules/recruiter/models/recruiter.model.js";
import RecruiterAccessAction, {
  ACCESS_STATUS,
} from "../modules/admin/recruiter-management/models/recruiter-access-action.model.js";

const clientsByUserId = new Map();

export const extractStreamToken = (req) => {
  if (req.cookies?.accessToken) {
    return req.cookies.accessToken;
  }
  const authHeader = req.headers?.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  return null;
};

const addClient = (userId, res) => {
  const key = String(userId);
  if (!clientsByUserId.has(key)) {
    clientsByUserId.set(key, new Set());
  }
  clientsByUserId.get(key).add(res);
};

const removeClient = (userId, res) => {
  const key = String(userId);
  const set = clientsByUserId.get(key);
  if (!set) return;
  set.delete(res);
  if (set.size === 0) {
    clientsByUserId.delete(key);
  }
};

/**
 * Push a real-time session-revoked event to all open SSE streams for a user.
 */
export const emitSessionRevoked = (userId, reason = "PASSWORD_CHANGED") => {
  if (!userId) return;
  const key = String(userId);
  const clients = clientsByUserId.get(key);
  if (!clients || clients.size === 0) return;

  const data =
    reason === ACCOUNT_DELETED_CODE
      ? { reason, message: RECRUITER_DELETED_MESSAGE }
      : { reason };
  const payload = `event: session-revoked\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of Array.from(clients)) {
    try {
      res.write(payload);
      res.end();
    } catch {
      // Ignore closed sockets
    }
    clients.delete(res);
  }
  if (clients.size === 0) {
    clientsByUserId.delete(key);
  }
};

const isDeletedRecruiterUser = async (userId, decodedRole) => {
  if (decodedRole === ROLES.RECRUITER) {
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return false;
    }
    const sanitizedUserId = new mongoose.Types.ObjectId(String(userId));
    const recruiter = await Recruiter.findOne({ userId: { $eq: sanitizedUserId } })
      .select("_id")
      .lean();
    if (!recruiter) {
      return true;
    }
    const latest = await RecruiterAccessAction.findOne({
      recruiterId: recruiter._id,
      resultingStatus: { $in: Object.values(ACCESS_STATUS) },
    })
      .sort({ createdAt: -1 })
      .lean();
    return latest?.resultingStatus === ACCESS_STATUS.DELETED;
  }
  return false;
};

const writeSseRevokedAndEnd = (res, data) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();
  res.write(`event: session-revoked\ndata: ${JSON.stringify(data)}\n\n`);
  return res.end();
};

/**
 * SSE endpoint for authenticated tabs to receive real-time session revocation.
 */
export const subscribeSessionEventsController = async (req, res) => {
  const token = extractStreamToken(req);
  if (!token) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, jwtConfig.secret, { algorithms: ["HS256"] });
  } catch {
    return res.status(401).json({ success: false, message: "Invalid token" });
  }

  if (!decoded || typeof decoded.id !== "string" || !mongoose.Types.ObjectId.isValid(decoded.id)) {
    return res.status(401).json({ success: false, message: "Invalid token" });
  }

  const sanitizedUserId = new mongoose.Types.ObjectId(decoded.id);
  const user = await User.findById(sanitizedUserId)
    .select("_id role isActive passwordChangedAt tokenVersion tokensRevokedAt")
    .lean();
  if (!user || !user.isActive) {
    const effectiveRole = user?.role || decoded.role;
    if (effectiveRole === ROLES.RECRUITER && (!user || (await isDeletedRecruiterUser(sanitizedUserId, effectiveRole)))) {
      return writeSseRevokedAndEnd(res, {
        reason: ACCOUNT_DELETED_CODE,
        message: RECRUITER_DELETED_MESSAGE,
      });
    }
    return res.status(401).json({ success: false, message: "Account unavailable" });
  }

  if (user.role === ROLES.RECRUITER && (await isDeletedRecruiterUser(user._id, user.role))) {
    return writeSseRevokedAndEnd(res, {
      reason: ACCOUNT_DELETED_CODE,
      message: RECRUITER_DELETED_MESSAGE,
    });
  }

  if (user.passwordChangedAt && decoded.iat) {
    const changedAtSec = Math.floor(new Date(user.passwordChangedAt).getTime() / 1000);
    if (decoded.iat < changedAtSec) {
      return res.status(401).json({
        success: false,
        message: "Password was recently changed. Please log in again.",
      });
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
    (await isRefreshTokenRevoked(user._id.toString(), decoded.iat));

  if (tokenVersionRevoked || revokedBeforeTs || revokedInStore) {
    return res.status(401).json({
      success: false,
      message: "Session has been revoked. Please log in again.",
    });
  }

  if (user.role === ROLES.ADMIN || user.role === ROLES.SUB_ADMIN) {
    if (!decoded.sessionId || typeof decoded.sessionId !== "string") {
      return res.status(401).json({ success: false, message: "Invalid session" });
    }
    const activeSession = await Session.findOne({
      _id: String(decoded.sessionId),
      isActive: true,
    })
      .select("_id")
      .lean();
    if (!activeSession) {
      return res.status(401).json({ success: false, message: "Session expired" });
    }
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  const userId = String(user._id);
  addClient(userId, res);
  res.write(": connected\n\n");

  const heartbeat = setInterval(() => {
    try {
      res.write(": ping\n\n");
    } catch {
      clearInterval(heartbeat);
      removeClient(userId, res);
    }
  }, 25000);
  heartbeat.unref?.();

  req.on("close", () => {
    clearInterval(heartbeat);
    removeClient(userId, res);
  });
};
