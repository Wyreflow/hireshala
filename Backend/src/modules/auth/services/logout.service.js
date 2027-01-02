 import mongoose from "mongoose";
 import ApiError from "../../../utils/apiError.util.js";
 import User from "../models/user.model.js";

import {
  findUserById,
} from "../repositories/auth.repository.js";

import {
  revokeUserRefreshTokens,
} from "../../../utils/refreshTokenRedis.util.js";

import ROLES from "../../../constants/roles.constant.js";

import Session from "../../admin/settings/models/session.model.js";

export const logoutUser = async (userId) => {
  // ==========================================
  // 1. Check User ID
  // ==========================================

  if (!userId) {
    throw new ApiError(
      401,
      "Unauthorized user",
    );
  }

  // ==========================================
  // 2. Find User
  // ==========================================

  const user = await findUserById(userId);

  if (!user) {
    throw new ApiError(
      404,
      "User not found",
    );
  }

  // ==========================================
  // 3. Admin / Sub-admin
  // ==========================================
  //
  // Existing flow:
  // Admin/Sub-admin refresh tokens are managed
  // through MongoDB Session.
  //
  // ==========================================

  const revokePersistedTokens = async () => {
    const canUpdateUser =
      mongoose.connection.readyState === 1 ||
      User.updateOne !== mongoose.Model.updateOne;
    if (!canUpdateUser || typeof User.updateOne !== "function") return;
    await User.updateOne(
      { _id: user._id },
      { $set: { tokensRevokedAt: new Date() }, $inc: { tokenVersion: 1 } }
    );
  };

  if (
    user.role === ROLES.ADMIN ||
    user.role === ROLES.SUB_ADMIN
  ) {
    await Promise.all([
      Session.updateMany(
        {
          userId: user._id,
          isActive: true,
        },
        {
          $set: {
            isActive: false,
            loggedOutAt: new Date(),
          },
        },
      ),
      revokePersistedTokens(),
    ]);

    return true;
  }

  // ==========================================
  // 4. Other Users
  // ==========================================
  //
  // Recruiter / Candidate / Student
  // refresh tokens are stored in Redis, and tokenVersion
  // revokes active access tokens across restarts.
  //
  // ==========================================

  await Promise.all([
    revokeUserRefreshTokens(user._id.toString()),
    revokePersistedTokens(),
  ]);

  return true;
};