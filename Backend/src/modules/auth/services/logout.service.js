 import ApiError from "../../../utils/apiError.util.js";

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

  if (
    user.role === ROLES.ADMIN ||
    user.role === ROLES.SUB_ADMIN
  ) {
    await Session.updateMany(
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
    );

    return true;
  }

  // ==========================================
  // 4. Other Users
  // ==========================================
  //
  // Recruiter / Candidate / Student
  // refresh tokens are stored in Redis.
  //
  // ==========================================

  await revokeUserRefreshTokens(
    user._id.toString(),
  );

  return true;
};