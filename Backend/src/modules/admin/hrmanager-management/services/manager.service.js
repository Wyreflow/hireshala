import { ROLES } from "../../../../constants/roles.constant.js";
import ApiError from "../../../../utils/apiError.util.js";

import {
  findUserByEmail,
  createUser,
} from "../../../auth/repositories/auth.repository.js";

import {
  generateManagerID,
  createManager as createManagerDocument,
  deleteUserById,
  findAllManagersWithStats,
  getManagerStats as fetchManagerStats,
  getManagerWithAssignedHrs,
  updateManager as updateManagerDocument,
  toggleManagerStatus as toggleManagerStatusRepo,
  deleteManager as deleteManagerDocument,
  assignHrToManager as assignHrRepo,
  unassignHrFromManager as unassignHrRepo,
  getManagerPortalDashboard as getManagerPortalDashboardRepo,
  setHrTarget as setHrTargetRepo,
  getTargetHistory as getTargetHistoryRepo,
  getHrJobPosts as getHrJobPostsRepo,
  getManagedOpportunityById as getManagedOpportunityByIdRepo,
} from "../repositories/manager.repository.js";

const createManager = async (data) => {
  try {
    // 1. Check whether email already exists
    const existingUser = await findUserByEmail(data.email);

    if (existingUser) {
      throw new ApiError(
        409,
        "An account with this email already exists",
        "EMAIL_ALREADY_EXISTS"
      );
    }

    // 2. Create User account
    const user = await createUser({
      email: data.email,
      password: data.password,
      role: ROLES.MANAGER,
      provider: "LOCAL",
      isEmailVerified: true,
      isActive: (data.status || "active").toLowerCase() === "active",
    });

    // 3. Generate Manager ID and create Manager profile (clean up user on failure)
    let manager;
    try {
      const managerID = await generateManagerID();

      manager = await createManagerDocument({
        userId: user._id,
        managerID,
        fullName: data.fullName || data.name,
        mobileNumber: data.mobileNumber || data.mobile,
        expiryDate: data.expiryDate && data.expiryDate !== "No expiry"
          ? new Date(`${data.expiryDate}T00:00:00.000Z`)
          : null,
      });
    } catch (profileError) {
      await deleteUserById(user._id).catch(() => {});
      throw profileError;
    }

    // 4. Construct a safe response matching frontend structure
    return {
      _id: manager._id,
      userId: user._id,
      id: manager.managerID,
      managerID: manager.managerID,
      name: manager.fullName,
      fullName: manager.fullName,
      email: user.email,
      mobile: manager.mobileNumber,
      mobileNumber: manager.mobileNumber,
      status: user.isActive ? "Active" : "Inactive",
      accountCreated: new Date(manager.createdAt).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }),
      createdAt: manager.createdAt,
      expiryDate: manager.expiryDate
        ? new Date(manager.expiryDate).toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "short",
            year: "numeric",
          })
        : "No expiry",
      lastActive: "Active recently",
      assignedHrs: 0,
      totalApplications: "0",
      today: "0",
      thisMonth: "0",
      thisYear: "0",
    };
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (error.code === 11000) {
      throw new ApiError(
        409,
        "An account with this email or Manager ID already exists",
        "DUPLICATE_MANAGER"
      );
    }

    throw error;
  }
};

const getAllManagers = async ({ search = "", status = "all" } = {}) => {
  return findAllManagersWithStats({ search, status });
};

const getManagerStats = async () => {
  return fetchManagerStats();
};

const getManagerById = async (id) => {
  const manager = await getManagerWithAssignedHrs(id);
  if (!manager) {
    throw new ApiError(404, "Manager account not found", "MANAGER_NOT_FOUND");
  }
  return manager;
};

const updateManager = async (id, data) => {
  const updated = await updateManagerDocument(id, data);
  if (!updated) {
    throw new ApiError(404, "Manager account not found", "MANAGER_NOT_FOUND");
  }
  return getManagerById(updated._id);
};

const toggleManagerStatus = async (id, status) => {
  const result = await toggleManagerStatusRepo(id, status);
  if (!result) {
    throw new ApiError(404, "Manager account not found", "MANAGER_NOT_FOUND");
  }
  return result;
};

const deleteManager = async (id) => {
  const success = await deleteManagerDocument(id);
  if (!success) {
    throw new ApiError(404, "Manager account not found", "MANAGER_NOT_FOUND");
  }
  return { message: "Manager account and associated user deleted, assigned HRs unassigned successfully" };
};

const assignHrToManager = async (recruiterId, managerId) => {
  try {
    return await assignHrRepo(recruiterId, managerId);
  } catch (err) {
    throw new ApiError(400, err.message, "ASSIGNMENT_ERROR");
  }
};

const unassignHrFromManager = async (recruiterId) => {
  try {
    return await unassignHrRepo(recruiterId);
  } catch (err) {
    throw new ApiError(400, err.message, "UNASSIGN_ERROR");
  }
};


const getManagerPortalDashboard = async (managerId, options = {}) => {
  return getManagerPortalDashboardRepo(managerId, options);
};

const setHrTarget = async (data) => {
  try {
    return await setHrTargetRepo(data);
  } catch (err) {
    throw new ApiError(400, err.message, "TARGET_UPDATE_ERROR");
  }
};

const getTargetHistory = async (options = {}) => {
  return getTargetHistoryRepo(options);
};

const getHrJobPosts = async (hrId, options = {}) => {
  return getHrJobPostsRepo(hrId, options);
};

const getManagedOpportunityById = async (opportunityType, opportunityId, options = {}) => {
  return getManagedOpportunityByIdRepo(opportunityType, opportunityId, options);
};

export default {
  createManager,
  getAllManagers,
  getManagerStats,
  getManagerById,
  updateManager,
  toggleManagerStatus,
  deleteManager,
  assignHrToManager,
  unassignHrFromManager,
  getManagerPortalDashboard,
  setHrTarget,
  getTargetHistory,
  getHrJobPosts,
  getManagedOpportunityById,
};
