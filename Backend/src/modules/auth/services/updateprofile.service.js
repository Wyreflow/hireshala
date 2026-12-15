import ApiError from "../../../utils/apiError.util.js";
import ROLES from "../../../constants/roles.constant.js";
import SubAdminProfile from "../../admin/access-management/models/adminProfile.model.js";
import { findUserById } from "../repositories/auth.repository.js";
import { getCurrentUser } from "./getcurrentuser.service.js";

const sanitizeFullName = (value) => String(value ?? "").trim().replace(/\s+/g, " ");

export const updateOwnProfileService = async (userId, payload) => {
  if (!userId) {
    throw new ApiError(401, "Unauthorized user");
  }

  const user = await findUserById(userId);
  if (!user) {
    throw new ApiError(404, "User not found");
  }
  if (user.role !== ROLES.SUB_ADMIN) {
    throw new ApiError(403, "Only sub-admin profiles can be updated from this endpoint");
  }

  const fullName = sanitizeFullName(payload?.fullName);
  if (!fullName) {
    throw new ApiError(400, "Full name is required");
  }

  const profile = await SubAdminProfile.findOne({ user: userId });
  if (!profile) {
    throw new ApiError(404, "Profile not found");
  }

  profile.fullName = fullName;
  await profile.save();

  return getCurrentUser(userId);
};


