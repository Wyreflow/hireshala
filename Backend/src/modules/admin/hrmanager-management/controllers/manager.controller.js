import managerService from "../services/manager.service.js";
import ApiResponse from "../../../../utils/apiResponse.util.js";
import asyncHandler from "../../../../utils/asyncHandler.util.js";
import { ROLES } from "../../../../constants/roles.constant.js";

export const createManager = asyncHandler(async (req, res) => {
  const manager = await managerService.createManager(req.body);
  return res.status(201).json(
    new ApiResponse(201, manager, "Manager account created successfully")
  );
});

export const getAllManagers = asyncHandler(async (req, res) => {
  const { search, status } = req.validatedQuery || req.query;
  const managers = await managerService.getAllManagers({ search, status });
  return res.status(200).json(
    new ApiResponse(200, managers, "Managers fetched successfully")
  );
});

export const getManagerStats = asyncHandler(async (req, res) => {
  const stats = await managerService.getManagerStats();
  return res.status(200).json(
    new ApiResponse(200, stats, "Manager KPI stats fetched successfully")
  );
});

export const getManagerById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const manager = await managerService.getManagerById(id);
  return res.status(200).json(
    new ApiResponse(200, manager, "Manager details fetched successfully")
  );
});

export const updateManager = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const updated = await managerService.updateManager(id, req.body);
  return res.status(200).json(
    new ApiResponse(200, updated, "Manager account updated successfully")
  );
});

export const toggleManagerStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status } = req.body || {};
  const result = await managerService.toggleManagerStatus(id, status);
  return res.status(200).json(
    new ApiResponse(200, result, "Manager status updated successfully")
  );
});

export const deleteManager = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await managerService.deleteManager(id);
  return res.status(200).json(
    new ApiResponse(200, result, "Manager account deleted successfully")
  );
});

export const assignHr = asyncHandler(async (req, res) => {
  const { recruiterId, managerId } = req.body;
  const result = await managerService.assignHrToManager(recruiterId, managerId);
  return res.status(200).json(
    new ApiResponse(200, result, "HR Recruiter assigned to manager successfully")
  );
});

export const unassignHr = asyncHandler(async (req, res) => {
  const { recruiterId } = req.body;
  const result = await managerService.unassignHrFromManager(recruiterId);
  return res.status(200).json(
    new ApiResponse(200, result, "HR Recruiter unassigned from manager successfully")
  );
});


export const getManagerPortalDashboard = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { period, managerId, from, to } = req.validatedQuery || req.query;
  const isManagerUser = req.user?.role === ROLES.MANAGER;
  const targetId = isManagerUser
    ? req.user.id
    : id || managerId || req.user?.id || req.user?._id;
  const dashboardData = await managerService.getManagerPortalDashboard(targetId, { period, from, to });
  return res.status(200).json(
    new ApiResponse(200, dashboardData, "Manager portal dashboard data fetched successfully")
  );
});

export const setHrTarget = asyncHandler(async (req, res) => {
  const isManagerUser = req.user?.role === ROLES.MANAGER;
  const payload = isManagerUser
    ? {
        ...req.body,
        managerId: req.user.id,
        enforceOwnership: true,
      }
    : req.body;
  const result = await managerService.setHrTarget(payload);
  return res.status(201).json(
    new ApiResponse(201, result, "Target set successfully")
  );
});

export const getTargetHistory = asyncHandler(async (req, res) => {
  const { managerId, limit } = req.validatedQuery || req.query;
  const isManagerUser = req.user?.role === ROLES.MANAGER;
  const scopedManagerId = isManagerUser ? req.user.id : managerId;
  const history = await managerService.getTargetHistory({
    managerId: scopedManagerId,
    limit: limit ? Number(limit) : 50,
  });
  return res.status(200).json(
    new ApiResponse(200, history, "Target history fetched successfully")
  );
});

export const getHrJobPosts = asyncHandler(async (req, res) => {
  const { hrId } = req.params;
  const isManagerUser = req.user?.role === ROLES.MANAGER;
  const posts = await managerService.getHrJobPosts(
    hrId,
    isManagerUser ? { managerUserId: req.user.id } : {}
  );
  return res.status(200).json(
    new ApiResponse(200, posts, "HR job postings fetched successfully")
  );
});

const ADMIN_BYPASS_ROLES = new Set(["admin", "superadmin", "subadmin"]);

export const getManagedOpportunityById = asyncHandler(async (req, res) => {
  const { opportunityType, opportunityId } = req.params;
  const normalizedRole = String(req.user?.role || "")
    .toLowerCase()
    .replace(/[-_]/g, "");
  const isAdminBypass = ADMIN_BYPASS_ROLES.has(normalizedRole);
  const managerUserId = isAdminBypass ? null : req.user?.id || req.user?._id;

  const opportunity = await managerService.getManagedOpportunityById(
    opportunityType,
    opportunityId,
    isAdminBypass ? {} : { managerUserId }
  );

  return res.status(200).json(
    new ApiResponse(200, opportunity, "Opportunity details fetched successfully")
  );
});

export default {
  createManager,
  getAllManagers,
  getManagerStats,
  getManagerById,
  updateManager,
  toggleManagerStatus,
  deleteManager,
  assignHr,
  unassignHr,
  getManagerPortalDashboard,
  setHrTarget,
  getTargetHistory,
  getHrJobPosts,
};
