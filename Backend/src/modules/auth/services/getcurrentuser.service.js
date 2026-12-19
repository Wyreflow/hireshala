import { findUserById } from "../repositories/auth.repository.js";
import ApiError from "../../../utils/apiError.util.js";
import ROLES from "../../../constants/roles.constant.js";
import SubAdminProfile from "../../admin/access-management/models/adminProfile.model.js";
import Session from "../../admin/settings/models/session.model.js";
import Recruiter from "../../recruiter/models/recruiter.model.js";

const findLatestSessionIp = async (userId) => {
  const session = await Session.findOne({ userId })
    .sort({ createdAt: -1 })
    .select("ipAddress")
    .lean();

  return session?.ipAddress && session.ipAddress !== "Unknown"
    ? session.ipAddress
    : null;
};

export const getCurrentUser = async (userId) => {
  if (!userId) {
    throw new ApiError(401, "Unauthorized user");
  }

  const user = await findUserById(userId);

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  const isAdminAccount =
    user.role === ROLES.ADMIN || user.role === ROLES.SUB_ADMIN;

  const lastLoginIp = isAdminAccount
    ? await findLatestSessionIp(user._id)
    : null;

  let canExportCsv;
  let subAdminProfile = null;

  if (user.role === ROLES.SUB_ADMIN) {
    subAdminProfile = await SubAdminProfile.findOne({ user: user._id })
      .select("canExportCsv permissions expiryDate fullName")
      .lean();

    canExportCsv = Boolean(subAdminProfile?.canExportCsv);
  }

  let recruiterProfileMeta = null;
  if (user.role === ROLES.RECRUITER) {
    const recruiterQuery = Recruiter.findOne({ userId: user._id });
    const recruiter =
      typeof recruiterQuery?.select === "function"
        ? await recruiterQuery
            .select("profileCompleted companyId isManagedHiringHr isAdminManaged")
            .lean()
        : await recruiterQuery.lean();

    if (recruiter && !recruiter.isManagedHiringHr && !recruiter.isAdminManaged) {
      recruiterProfileMeta = {
        profileCompleted: Boolean(recruiter.profileCompleted),
        companyProfileCompleted: Boolean(recruiter.companyId),
      };
    }
  }

  return {
    id: user._id,
    email: user.email,
    role: user.role,
    isEmailVerified: user.isEmailVerified,
    isActive: user.isActive,
    lastLogin: user.lastLogin || null,
    ...(lastLoginIp ? { lastLoginIp } : {}),
    ...(canExportCsv !== undefined ? { canExportCsv } : {}),
    ...(recruiterProfileMeta || {}),
    ...(subAdminProfile
      ? {
          fullName: subAdminProfile.fullName,
          permissions: subAdminProfile.permissions || [],
          expiryDate: subAdminProfile.expiryDate || null,
        }
      : {}),
    createdAt: user.createdAt,
  };
};
