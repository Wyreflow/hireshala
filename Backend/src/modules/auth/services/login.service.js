import {
  findUserByEmail,
} from "../repositories/auth.repository.js";

import {
  generateAccessToken,
  generateRefreshToken,
} from "../../../utils/jwt.util.js";

import ApiError from "../../../utils/apiError.util.js";
import geoip from "geoip-lite";
import { UAParser } from "ua-parser-js";
import Session from "../../admin/settings/models/session.model.js";
import crypto from "node:crypto";
import ROLES from "../../../constants/roles.constant.js";
import Recruiter from "../../recruiter/models/recruiter.model.js";
import SubAdminProfile from "../../admin/access-management/models/adminProfile.model.js";
import { isManagedHiringRecruiter } from "../../recruiter/services/managedHiringLimits.service.js";

import { storeRefreshToken } from "../../../utils/refreshTokenRedis.util.js";
import User from "../models/user.model.js";
import { getAccessBlockMessage } from "../../admin/recruiter-management/services/recruiter-access.service.js";
import {
  ACCOUNT_DELETED_CODE,
  RECRUITER_DELETED_MESSAGE,
} from "../../../constants/access.constant.js";
import Manager from "../../admin/hrmanager-management/models/manager.model.js";

const validateLocalCredentials = async (user, password) => {
  if (!user) {
    throw new ApiError(401, "Invalid email or password");
  }

  if (!user.isActive) {
    const accessMessage = await getAccessBlockMessage(user._id);
    if (accessMessage === RECRUITER_DELETED_MESSAGE) {
      throw new ApiError(403, RECRUITER_DELETED_MESSAGE, ACCOUNT_DELETED_CODE);
    }
    // A recruiter closed by an admin is told why; anyone else gets the plain message.
    throw new ApiError(
      403,
      accessMessage || "Account is disabled",
    );
  }

  if (!user.isEmailVerified) {
    throw new ApiError(403, "Please verify your email first");
  }

  if (user.provider !== "LOCAL") {
    throw new ApiError(400, "Please login using Google");
  }

  const isPasswordMatch = await user.comparePassword(password);
  if (!isPasswordMatch) {
    throw new ApiError(401, "Invalid email or password");
  }
};

const createAdminSession = async (user, { ipAddress, userAgent } = {}) => {
  if (user.role !== ROLES.ADMIN && user.role !== ROLES.SUB_ADMIN) {
    return null;
  }

  const geo = ipAddress ? geoip.lookup(ipAddress) : null;
  const ua = new UAParser(userAgent || "").getResult();

  return Session.create({
    userId: user._id,
    userType: user.role,
    deviceName: ua.device.model || `${ua.os.name || "Unknown"} Device`,
    browser: `${ua.browser.name || "Unknown"} ${ua.browser.version || ""}`.trim(),
    os: `${ua.os.name || "Unknown"} ${ua.os.version || ""}`.trim(),
    ipAddress: ipAddress || "Unknown",
    location: {
      city: geo?.city || "Unknown",
      country: geo?.country || "Unknown",
    },
    isActive: true,
    lastActivityAt: new Date(),
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });
};

const persistRefreshToken = async (userId, refreshToken, session) => {
  if (session) {
    // Keep existing MongoDB behavior. Store HASH, not raw refresh token.
    session.refreshTokenHash = crypto
      .createHash("sha256")
      .update(refreshToken)
      .digest("hex");
    await session.save();
    console.log("Refresh token stored in MongoDB Session for:", userId.toString());
    return;
  }

  await storeRefreshToken(userId.toString(), refreshToken);
  console.log("Refresh token stored in Redis for:", userId.toString());
};

const validateManagedRecruiterAccess = (recruiter) => {
  if (recruiter?.accountStatus === "rejected") {
    throw new ApiError(403, "Account is disabled. Please contact the administrator.");
  }
  if (!recruiter?.portalExpiry) {
    return;
  }
  const expiryDate = new Date(recruiter.portalExpiry);
  if (!Number.isNaN(expiryDate.getTime()) && expiryDate <= new Date()) {
    throw new ApiError(
      403,
      "Managed Hiring portal access has expired. Please contact the administrator.",
    );
  }
};

const attachRecruiterLoginMeta = async (user, normalizedEmail, userResponse) => {
  if (user.role !== ROLES.RECRUITER) {
    return;
  }

  const recruiter = await Recruiter.findOne({
    $or: [{ userId: user._id }, { personalEmail: normalizedEmail }],
  }).lean();

  if (!isManagedHiringRecruiter(recruiter, normalizedEmail)) {
    return;
  }

  validateManagedRecruiterAccess(recruiter);

  userResponse.isManagedHiring = true;
  userResponse.isAdminManaged = true;
  userResponse.portalMode = "managed_hiring";
  userResponse.managedHiringHrId = recruiter?.managedHiringHrId;
  userResponse.jobPostingLimit = recruiter?.jobPostingLimit ?? 25;
};

const attachManagerLoginMeta = async (user, userResponse) => {
  if (user.role !== ROLES.MANAGER) {
    return;
  }

  const manager = await Manager.findOne({ userId: user._id }).lean();
  if (manager?.expiryDate) {
    const expiryDate = new Date(manager.expiryDate);
    if (!Number.isNaN(expiryDate.getTime()) && expiryDate <= new Date()) {
      throw new ApiError(
        403,
        "Manager account access has expired. Please contact the administrator.",
      );
    }
  }

  if (manager) {
    userResponse.managerID = manager.managerID;
    userResponse.managerProfileId = manager._id;
    userResponse.fullName = manager.fullName;
  }
};

export const loginUser = async (data, requestMeta = {}) => {
  const { email, password } = data;
  const normalizedEmail = email.toLowerCase().trim();

  const user = await findUserByEmail(normalizedEmail);
  await validateLocalCredentials(user, password);

  if (user.role === ROLES.RECRUITER) {
    const accessMessage = await getAccessBlockMessage(user._id);
    if (accessMessage === RECRUITER_DELETED_MESSAGE) {
      throw new ApiError(403, RECRUITER_DELETED_MESSAGE, ACCOUNT_DELETED_CODE);
    }
  }

  // A sub-admin whose profile was disabled or has expired must not receive
  // tokens at all, even if the underlying user document is still active.
  let subAdminProfile = null;
  if (user.role === ROLES.SUB_ADMIN) {
    subAdminProfile = await SubAdminProfile.findOne({ user: user._id })
      .select("canExportCsv permissions expiryDate fullName isActive")
      .lean();
    if (subAdminProfile && !subAdminProfile.isActive) {
      throw new ApiError(403, "Sub-admin account is disabled");
    }
    if (
      subAdminProfile?.expiryDate &&
      new Date(subAdminProfile.expiryDate) <= new Date()
    ) {
      throw new ApiError(403, "Sub-admin account has expired");
    }
  }

  const session = await createAdminSession(user, requestMeta);
  const accessToken = generateAccessToken(user, session?._id);
  const refreshToken = generateRefreshToken(user, session?._id);

  await persistRefreshToken(user._id, refreshToken, session);
  const loggedInAt = new Date();
  await User.updateOne({ _id: user._id }, { $set: { lastLogin: loggedInAt } });

  const userResponse = {
    id: user._id,
    email: user.email,
    role: user.role,
    isEmailVerified: user.isEmailVerified,
    isActive: user.isActive,
    lastLogin: loggedInAt,
    ...(session?.ipAddress && session.ipAddress !== "Unknown"
      ? { lastLoginIp: session.ipAddress }
      : {}),
  };

  if (user.role === ROLES.SUB_ADMIN) {
    userResponse.canExportCsv = Boolean(subAdminProfile?.canExportCsv);
    if (subAdminProfile) {
      // The portal uses these to show only the sections this sub-admin was
      // granted; without them the sidebar cannot scope itself.
      userResponse.fullName = subAdminProfile.fullName;
      userResponse.permissions = subAdminProfile.permissions || [];
      userResponse.expiryDate = subAdminProfile.expiryDate || null;
    }
  }

  await attachRecruiterLoginMeta(user, normalizedEmail, userResponse);
  await attachManagerLoginMeta(user, userResponse);

  return {
    user: userResponse,
    accessToken,
    refreshToken,
  };
};
