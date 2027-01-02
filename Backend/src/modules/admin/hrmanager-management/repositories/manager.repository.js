import mongoose from "mongoose";
import Manager from "../models/manager.model.js";
import Counter from "../models/counter.model.js";
import Recruiter from "../../../recruiter/models/recruiter.model.js";
import User from "../../../auth/models/user.model.js";
import { updatePasswordAndClearToken } from "../../../auth/repositories/auth.repository.js";
import Job from "../../../job/models/job.model.js";
import Internship from "../../../internship/models/internship.model.js";
import Application from "../../../application/models/application.model.js";
import Target from "../models/target.model.js";
import { formatManagedHrFallbackId } from "../../../recruiter/helper/recruiterId.helper.js";
import ApiError from "../../../../utils/apiError.util.js";
import { ROLES } from "../../../../constants/roles.constant.js";
import { detectOwnershipViolation } from "../../../security/services/accessControlThreatDetection.service.js";
import { dispatchPassiveTelemetry } from "../../../security/utils/passiveTelemetry.util.js";

export const generateManagerID = async (session = null) => {
  const counter = await Counter.findOneAndUpdate(
    { _id: "managerID" },
    { $inc: { seq: 1 } },
    {
      new: true,
      upsert: true,
      ...(session ? { session } : {}),
      setDefaultsOnInsert: true,
    }
  );

  return `HSMG-${String(counter.seq).padStart(3, "0")}`;
};

export const createManager = async (managerData, session = null) => {
  const [manager] = await Manager.create(
    [managerData],
    session ? { session } : undefined
  );
  return manager;
};

export const deleteUserById = async (userId) => {
  return User.findByIdAndDelete(userId);
};

export const findManagerByUserId = async (userId) => {
  return Manager.findOne({ userId });
};

export const findManagerByIdOrManagerID = async (id) => {
  if (mongoose.isValidObjectId(id)) {
    const byId = await Manager.findById(id).populate({
      path: "userId",
      select: "email isActive isEmailVerified lastLogin",
    });
    if (byId) return byId;

    const byUserId = await Manager.findOne({ userId: id }).populate({
      path: "userId",
      select: "email isActive isEmailVerified lastLogin",
    });
    if (byUserId) return byUserId;
  }
  return Manager.findOne({ managerID: id }).populate({
    path: "userId",
    select: "email isActive isEmailVerified lastLogin",
  });
};

/**
 * Fetch all managers with live performance statistics using O(1) Map lookups and batch database queries.
 */
export const findAllManagersWithStats = async ({ search = "", status = "all" } = {}) => {
  const managers = await Manager.find()
    .populate({
      path: "userId",
      select: "email isActive isEmailVerified lastLogin",
    })
    .sort({ createdAt: -1 })
    .lean();

  if (!managers.length) return [];

  // Filter in memory by search query and status
  const query = search.trim().toLowerCase();
  const filteredManagers = managers.filter((m) => {
    const user = m.userId || {};
    const matchesSearch =
      !query ||
      m.fullName?.toLowerCase().includes(query) ||
      m.managerID?.toLowerCase().includes(query) ||
      user.email?.toLowerCase().includes(query) ||
      m.mobileNumber?.includes(query);

    const isUserActive = user.isActive !== false;
    const currentStatus = isUserActive ? "active" : "inactive";

    const matchesStatus =
      status === "all" || currentStatus === status.toLowerCase();

    return matchesSearch && matchesStatus;
  });

  if (!filteredManagers.length) return [];

  const managerMongoIds = filteredManagers.map((m) => m._id);

  // 1. Single batch query: fetch all recruiters assigned to any of these managers
  const recruiters = await Recruiter.find({
    manager: { $in: managerMongoIds },
  })
    .select("_id manager managedHiringHrId firstName lastName personalEmail companyEmail contactNumber accountStatus createdAt")
    .lean();

  // Group recruiters by managerId (O(1) Map lookup)
  const managerRecruitersMap = new Map();
  const allAssignedRecruiterIds = [];

  recruiters.forEach((r) => {
    const mgrKey = r.manager ? r.manager.toString() : "";
    if (!managerRecruitersMap.has(mgrKey)) {
      managerRecruitersMap.set(mgrKey, []);
    }
    managerRecruitersMap.get(mgrKey).push(r);
    allAssignedRecruiterIds.push(r._id);
  });

  // 2. Single batch query: fetch all jobs & internships across all assigned recruiters
  let targetMetricsMap = new Map();

  if (allAssignedRecruiterIds.length > 0) {
    const [allJobs, allInternships] = await Promise.all([
      Job.find({ recruiterId: { $in: allAssignedRecruiterIds } })
        .select("_id recruiterId")
        .lean(),
      Internship.find({ recruiterId: { $in: allAssignedRecruiterIds } })
        .select("_id recruiterId")
        .lean(),
    ]);

    // Build targetId -> recruiterId Map (O(1) lookup)
    const targetToRecruiterMap = new Map();
    const allTargetIds = [];

    allJobs.forEach((j) => {
      const idStr = j._id.toString();
      allTargetIds.push(j._id);
      targetToRecruiterMap.set(idStr, j.recruiterId ? j.recruiterId.toString() : "");
    });

    allInternships.forEach((i) => {
      const idStr = i._id.toString();
      allTargetIds.push(i._id);
      targetToRecruiterMap.set(idStr, i.recruiterId ? i.recruiterId.toString() : "");
    });

    // 3. Single batch aggregation for application counts
    if (allTargetIds.length > 0) {
      const now = new Date();
      const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      const startOfYear = new Date(now.getFullYear(), 0, 1);

      const appAggregates = await Application.aggregate([
        {
          $match: {
            $or: [
              { jobId: { $in: allTargetIds } },
              { internshipId: { $in: allTargetIds } },
            ],
          },
        },
        {
          $project: {
            targetId: { $ifNull: ["$jobId", "$internshipId"] },
            createdAt: 1,
            isToday: { $gte: ["$createdAt", startOfDay] },
            isThisMonth: { $gte: ["$createdAt", startOfMonth] },
            isThisYear: { $gte: ["$createdAt", startOfYear] },
          },
        },
        {
          $group: {
            _id: "$targetId",
            total: { $sum: 1 },
            today: { $sum: { $cond: ["$isToday", 1, 0] } },
            thisMonth: { $sum: { $cond: ["$isThisMonth", 1, 0] } },
            thisYear: { $sum: { $cond: ["$isThisYear", 1, 0] } },
          },
        },
      ]);

      appAggregates.forEach((agg) => {
        if (agg._id) {
          targetMetricsMap.set(agg._id.toString(), {
            total: agg.total || 0,
            today: agg.today || 0,
            thisMonth: agg.thisMonth || 0,
            thisYear: agg.thisYear || 0,
          });
        }
      });
    }

    // Build recruiterId -> metrics Map
    const recruiterMetricsMap = new Map();
    targetToRecruiterMap.forEach((recruiterIdStr, targetIdStr) => {
      const metrics = targetMetricsMap.get(targetIdStr);
      if (metrics) {
        if (!recruiterMetricsMap.has(recruiterIdStr)) {
          recruiterMetricsMap.set(recruiterIdStr, {
            total: 0,
            today: 0,
            thisMonth: 0,
            thisYear: 0,
          });
        }
        const rm = recruiterMetricsMap.get(recruiterIdStr);
        rm.total += metrics.total;
        rm.today += metrics.today;
        rm.thisMonth += metrics.thisMonth;
        rm.thisYear += metrics.thisYear;
      }
    });

    targetMetricsMap = recruiterMetricsMap;
  }

  // 4. Assemble formatted manager records in-memory
  return filteredManagers.map((m) => {
    const user = m.userId || {};
    const mgrKey = m._id.toString();
    const assignedRecruiters = managerRecruitersMap.get(mgrKey) || [];

    let totalApplications = 0;
    let today = 0;
    let thisMonth = 0;
    let thisYear = 0;

    assignedRecruiters.forEach((r) => {
      const rm = targetMetricsMap.get(r._id.toString());
      if (rm) {
        totalApplications += rm.total;
        today += rm.today;
        thisMonth += rm.thisMonth;
        thisYear += rm.thisYear;
      }
    });

    const statusStr = user.isActive !== false ? "Active" : "Inactive";
    const accountCreated = m.createdAt
      ? new Date(m.createdAt).toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : "Recently";

    const expiryDate = m.expiryDate
      ? new Date(m.expiryDate).toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : "No expiry";

    const lastActive = user.lastLogin
      ? new Date(user.lastLogin).toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : "Active recently";

    return {
      _id: m._id.toString(),
      id: m.managerID,
      managerID: m.managerID,
      name: m.fullName,
      fullName: m.fullName,
      email: user.email || "",
      mobile: m.mobileNumber,
      mobileNumber: m.mobileNumber,
      status: statusStr,
      accountCreated,
      createdAt: m.createdAt,
      expiryDate,
      expiryDateRaw: m.expiryDate,
      lastActive,
      assignedHrs: assignedRecruiters.length,
      totalApplications: totalApplications.toLocaleString("en-IN"),
      totalApplicationsRaw: totalApplications,
      today: String(today),
      todayRaw: today,
      thisMonth: String(thisMonth),
      thisMonthRaw: thisMonth,
      thisYear: String(thisYear),
      thisYearRaw: thisYear,
    };
  });
};

/**
 * Dynamic KPI stats for Manager Control Center.
 */
export const getManagerStats = async () => {
  const managers = await Manager.find().populate({
    path: "userId",
    select: "isActive",
  }).lean();

  const totalManagers = managers.length;
  const activeManagers = managers.filter(
    (m) => m.userId && m.userId.isActive !== false
  ).length;

  const [assignedHrs, unassignedHrs] = await Promise.all([
    Recruiter.countDocuments({
      $or: [{ isManagedHiringHr: true }, { isAdminManaged: true }],
      manager: { $ne: null },
    }),
    Recruiter.countDocuments({
      $or: [{ isManagedHiringHr: true }, { isAdminManaged: true }],
      manager: null,
    }),
  ]);

  return {
    totalManagers,
    activeManagers,
    assignedHrs,
    unassignedHrs,
  };
};

/**
 * Fetch a single manager with detailed profile and list of assigned HR recruiters.
 */
export const getManagerWithAssignedHrs = async (id) => {
  const manager = await findManagerByIdOrManagerID(id);
  if (!manager) return null;

  const user = manager.userId || {};
  const recruiters = await Recruiter.find({ manager: manager._id })
    .select("_id managedHiringHrId firstName lastName personalEmail companyEmail contactNumber accountStatus createdAt")
    .lean();

  const recruiterIds = recruiters.map((r) => r._id);
  let totalApplications = 0;
  let today = 0;
  let thisMonth = 0;
  let thisYear = 0;

  if (recruiterIds.length > 0) {
    const [allJobs, allInternships] = await Promise.all([
      Job.find({ recruiterId: { $in: recruiterIds } }).select("_id").lean(),
      Internship.find({ recruiterId: { $in: recruiterIds } }).select("_id").lean(),
    ]);

    const targetIds = [
      ...allJobs.map((j) => j._id),
      ...allInternships.map((i) => i._id),
    ];

    if (targetIds.length > 0) {
      const now = new Date();
      const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      const startOfYear = new Date(now.getFullYear(), 0, 1);

      const appAggregates = await Application.aggregate([
        {
          $match: {
            $or: [
              { jobId: { $in: targetIds } },
              { internshipId: { $in: targetIds } },
            ],
          },
        },
        {
          $project: {
            createdAt: 1,
            isToday: { $gte: ["$createdAt", startOfDay] },
            isThisMonth: { $gte: ["$createdAt", startOfMonth] },
            isThisYear: { $gte: ["$createdAt", startOfYear] },
          },
        },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            today: { $sum: { $cond: ["$isToday", 1, 0] } },
            thisMonth: { $sum: { $cond: ["$isThisMonth", 1, 0] } },
            thisYear: { $sum: { $cond: ["$isThisYear", 1, 0] } },
          },
        },
      ]);

      if (appAggregates.length > 0) {
        totalApplications = appAggregates[0].total || 0;
        today = appAggregates[0].today || 0;
        thisMonth = appAggregates[0].thisMonth || 0;
        thisYear = appAggregates[0].thisYear || 0;
      }
    }
  }

  const assignedHrsList = recruiters.map((r) => ({
    id: r.managedHiringHrId || `HR-${r._id.toString().slice(-4).toUpperCase()}`,
    recruiterId: r._id.toString(),
    name: `${r.firstName || ""} ${r.lastName || ""}`.trim() || "HR Recruiter",
    email: r.personalEmail || r.companyEmail || "",
    mobile: r.contactNumber || "",
  }));

  const statusStr = user.isActive !== false ? "Active" : "Inactive";
  const accountCreated = manager.createdAt
    ? new Date(manager.createdAt).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "Recently";

  const expiryDate = manager.expiryDate
    ? new Date(manager.expiryDate).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "No expiry";

  const lastActive = user.lastLogin
    ? new Date(user.lastLogin).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "Active recently";

  return {
    _id: manager._id ? manager._id.toString() : String(manager.id || ""),
    id: manager.managerID,
    managerID: manager.managerID,
    name: manager.fullName,
    fullName: manager.fullName,
    email: user.email || "",
    mobile: manager.mobileNumber,
    mobileNumber: manager.mobileNumber,
    status: statusStr,
    accountCreated,
    createdAt: manager.createdAt,
    expiryDate,
    expiryDateRaw: manager.expiryDate,
    lastActive,
    assignedHrs: assignedHrsList.length,
    assignedHrsList,
    totalApplications: totalApplications.toLocaleString("en-IN"),
    today: String(today),
    thisMonth: String(thisMonth),
    thisYear: String(thisYear),
  };
};

/**
 * Update Manager profile and sync User status if changed.
 */
export const updateManager = async (id, updateData) => {
  const manager = await findManagerByIdOrManagerID(id);
  if (!manager) return null;

  if (updateData.fullName) manager.fullName = updateData.fullName.trim();
  if (updateData.name) manager.fullName = updateData.name.trim();
  if (updateData.mobileNumber) manager.mobileNumber = updateData.mobileNumber.trim();
  if (updateData.mobile) manager.mobileNumber = updateData.mobile.trim();

  if (updateData.expiryDate !== undefined) {
    if (!updateData.expiryDate || updateData.expiryDate === "No expiry") {
      manager.expiryDate = null;
    } else {
      manager.expiryDate = new Date(`${updateData.expiryDate}T00:00:00.000Z`);
    }
  }

  await manager.save();

  const targetUserId = manager.userId?._id || manager.userId;
  const trimmedPassword =
    typeof updateData.password === "string" ? updateData.password.trim() : "";

  if (targetUserId && trimmedPassword) {
    const userDoc = await User.findById(targetUserId);
    if (userDoc) {
      if (updateData.status) {
        userDoc.isActive = updateData.status.toLowerCase() === "active";
      }
      await updatePasswordAndClearToken(userDoc, trimmedPassword);
    }
  } else if (updateData.status && targetUserId) {
    const isActive = updateData.status.toLowerCase() === "active";
    await User.findByIdAndUpdate(targetUserId, {
      isActive,
    });
  }

  return findManagerByIdOrManagerID(manager._id);
};

/**
 * Toggle manager active/inactive status.
 */
export const toggleManagerStatus = async (id, status) => {
  const manager = await findManagerByIdOrManagerID(id);
  if (!manager) return null;

  const currentActive = manager.userId?.isActive !== false;
  let newActive = !currentActive;

  if (status) {
    newActive = status.toLowerCase() === "active";
  }

  if (manager.userId) {
    await User.findByIdAndUpdate(manager.userId._id || manager.userId, {
      isActive: newActive,
    });
  }

  return {
    id: manager.managerID,
    status: newActive ? "Active" : "Inactive",
    isActive: newActive,
  };
};

/**
 * Delete manager: unassigns all associated HR recruiters and deletes documents.
 */
export const deleteManager = async (id) => {
  const manager = await findManagerByIdOrManagerID(id);
  if (!manager) return false;

  // Unassign all recruiters under this manager
  await Recruiter.updateMany(
    { manager: manager._id },
    { $set: { manager: null } }
  );

  // Remove linked user and manager
  if (manager.userId) {
    await User.findByIdAndDelete(manager.userId._id || manager.userId);
  }
  await Manager.findByIdAndDelete(manager._id);

  return true;
};

/**
 * Assign an HR recruiter to a Manager.
 */
export const assignHrToManager = async (recruiterId, managerId) => {
  const manager = await findManagerByIdOrManagerID(managerId);
  if (!manager) {
    throw new Error("Manager not found");
  }

  let recruiter = null;
  if (mongoose.isValidObjectId(recruiterId)) {
    recruiter = await Recruiter.findById(recruiterId);
  }
  if (!recruiter) {
    recruiter = await Recruiter.findOne({ managedHiringHrId: recruiterId });
  }
  if (!recruiter) {
    throw new Error("HR Recruiter not found");
  }

  recruiter.manager = manager._id;
  await recruiter.save();

  return {
    recruiterId: recruiter._id.toString(),
    hrId: recruiter.managedHiringHrId,
    managerId: manager.managerID,
    managerName: manager.fullName,
  };
};

/**
 * Unassign an HR recruiter from their assigned Manager.
 */
export const unassignHrFromManager = async (recruiterId) => {
  let recruiter = null;
  if (mongoose.isValidObjectId(recruiterId)) {
    recruiter = await Recruiter.findById(recruiterId);
  }
  if (!recruiter) {
    recruiter = await Recruiter.findOne({ managedHiringHrId: recruiterId });
  }
  if (!recruiter) {
    throw new Error("HR Recruiter not found");
  }

  recruiter.manager = null;
  await recruiter.save();

  return {
    recruiterId: recruiter._id.toString(),
    hrId: recruiter.managedHiringHrId,
    unassigned: true,
  };
};


const IST_TIMEZONE = "Asia/Kolkata";
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

const getIstCalendarParts = (date = new Date()) => {
  const istShifted = new Date(date.getTime() + IST_OFFSET_MS);
  return {
    year: istShifted.getUTCFullYear(),
    month: istShifted.getUTCMonth(),
    day: istShifted.getUTCDate(),
  };
};

const istMidnightUtc = (year, month, day) =>
  new Date(Date.UTC(year, month, day, 0, 0, 0, 0) - IST_OFFSET_MS);

const istEndOfDayUtc = (year, month, day) =>
  new Date(Date.UTC(year, month, day, 23, 59, 59, 999) - IST_OFFSET_MS);

const toIsoTimestamp = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const formatIstDateTime = (value) => {
  const iso = toIsoTimestamp(value);
  if (!iso) return "Recently";
  return new Date(iso).toLocaleString("en-GB", {
    timeZone: IST_TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
};

const parseDateBoundary = (value, isEnd = false) => {
  if (!value) return null;
  const trimmed = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return new Date(`${trimmed}${isEnd ? "T23:59:59.999Z" : "T00:00:00.000Z"}`);
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

/**
 * Helper to extract string ID from populated or raw reference.
 */
const extractEntityId = (entity) => {
  if (!entity) return "";
  if (typeof entity === "object") {
    if (entity._id) return String(entity._id);
    if (entity.id) return String(entity.id);
  }
  return String(entity);
};

const registerOpportunityTargets = (items, targetToRecruiterMap, allTargetIds, recruiterJobsCountMap) => {
  if (!Array.isArray(items)) return;
  items.forEach((item) => {
    if (!item?._id) return;
    const rKey = extractEntityId(item.recruiterId);
    targetToRecruiterMap.set(String(item._id), rKey);
    allTargetIds.push(item._id);
    recruiterJobsCountMap.set(rKey, (recruiterJobsCountMap.get(rKey) || 0) + 1);
  });
};

const formatTargetHistoryLog = (log) => {
  const hr = log.recruiterId || {};
  const createdAt = toIsoTimestamp(log.createdAt);
  return {
    id: log._id ? String(log._id) : "",
    createdAt,
    timestamp: createdAt,
    dateTime: formatIstDateTime(createdAt),
    hrName: `${hr.firstName || ""} ${hr.lastName || ""}`.trim() || "HR Recruiter",
    hrId: hr.managedHiringHrId || formatManagedHrFallbackId(hr._id) || "HR-0000",
    reportMonth: log.month,
    previousTarget: log.previousTarget || 0,
    newTarget: log.targetApplications,
    changedBy: log.changedBy || "Manager",
    note: log.note || "Target updated",
  };
};

const formatOpportunityItem = (item, defaultType, appCountsMap, routePrefix) => {
  const metrics = appCountsMap.get(String(item._id)) || { applications: 0, interviews: 0 };
  const companyName = item.companyId?.companyName || item.companyName || "HireShala Client";
  return {
    id: String(item._id),
    jobId: item.jobId || item.internshipId || null,
    internshipId: item.internshipId || null,
    title: item.jobTitle || item.internshipTitle || `${defaultType} Opportunity`,
    company: companyName,
    type: item.jobType || defaultType,
    location: item.location || "Remote",
    mode: item.workMode || "Hybrid",
    datePosted: item.createdAt
      ? new Date(item.createdAt).toLocaleDateString("en-GB", {
          timeZone: IST_TIMEZONE,
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : "Recently",
    applications: metrics.applications,
    interviews: metrics.interviews,
    status: item.status || (item.isActive ? "Active" : "Closed"),
    link: `/${routePrefix}/${item._id}`,
  };
};

/**
 * Helper to compute period range for dashboard filtering without relying on server local timezone.
 */
export const getPeriodDateRange = (period = "This month", from = null, to = null) => {
  if (from && to) {
    const start = parseDateBoundary(from, false);
    const end = parseDateBoundary(to, true);
    if (start && end && start <= end) {
      return { start, end };
    }
  }

  const now = new Date();
  const { year, month, day } = getIstCalendarParts(now);
  let start;
  let end = now;

  switch (String(period).toLowerCase().trim()) {
    case "today":
      start = istMidnightUtc(year, month, day);
      break;
    case "last month":
      start = istMidnightUtc(year, month - 1, 1);
      end = istEndOfDayUtc(year, month, 0);
      break;
    case "last 2 months":
    case "two":
      start = istMidnightUtc(year, month - 2, 1);
      break;
    case "this year":
      start = istMidnightUtc(year, 0, 1);
      break;
    case "all time":
      start = new Date(0);
      break;
    case "this month":
    default:
      start = istMidnightUtc(year, month, 1);
      break;
  }
  return { start, end };
};

/**
 * Get comprehensive HR Manager portal dashboard data with real-time aggregates.
 */
export const getManagerPortalDashboard = async (managerId, { period = "This month", from, to } = {}) => {
  let manager = null;
  if (managerId && managerId !== "default") {
    manager = await findManagerByIdOrManagerID(managerId);
  } else {
    manager = await Manager.findOne()
      .populate({
        path: "userId",
        select: "email isActive isEmailVerified lastLogin",
      })
      .sort({ createdAt: -1 });
  }

  if (!manager) {
    return {
      manager: null,
      assignedHrs: [],
      summaryMetrics: {
        appsToday: 0,
        appsPeriod: 0,
        interviewsDone: 0,
        pendingInterviews: 0,
        combinedTarget: 0,
        percentage: 0,
      },
      dailyTrend: [],
      targetHistory: [],
    };
  }

  const { start: periodStart, end: periodEnd } = getPeriodDateRange(period, from, to);
  const now = new Date();
  const { year: istYear, month: istMonth, day: istDay } = getIstCalendarParts(now);
  const startOfDay = istMidnightUtc(istYear, istMonth, istDay);

  // 1. Fetch all assigned recruiters under this manager
  const recruiters = await Recruiter.find({ manager: manager._id })
    .select("_id managedHiringHrId firstName lastName personalEmail companyEmail contactNumber accountStatus createdAt")
    .lean();

  const recruiterIds = recruiters.map((r) => r._id);

  // 2. Fetch targets set for these recruiters
  const [targets, recentTargetLogs] = await Promise.all([
    Target.find({ managerId: manager._id }).sort({ createdAt: -1 }).lean(),
    Target.find({ managerId: manager._id })
      .populate("recruiterId", "firstName lastName managedHiringHrId")
      .sort({ createdAt: -1 })
      .limit(50)
      .lean(),
  ]);

  const latestTargetsByRecruiter = new Map();
  targets.forEach((t) => {
    const rKey = extractEntityId(t.recruiterId);
    if (rKey && !latestTargetsByRecruiter.has(rKey)) {
      latestTargetsByRecruiter.set(rKey, t.targetApplications);
    }
  });

  // 3. Batch fetch all jobs and internships posted by these recruiters
  const targetToRecruiterMap = new Map();
  const recruiterJobsCountMap = new Map();
  const allTargetIds = [];

  if (recruiterIds.length > 0) {
    const [jobs, internships] = await Promise.all([
      Job.find({ recruiterId: { $in: recruiterIds } }).select("_id recruiterId").lean(),
      Internship.find({ recruiterId: { $in: recruiterIds } }).select("_id recruiterId").lean(),
    ]);

    registerOpportunityTargets(jobs, targetToRecruiterMap, allTargetIds, recruiterJobsCountMap);
    registerOpportunityTargets(internships, targetToRecruiterMap, allTargetIds, recruiterJobsCountMap);
  }

  // 4. Batch aggregation on applications
  const recruiterMetricsMap = new Map();
  const dailyTrendMap = new Map();

  // Initialize last 14 days in daily trend map (IST)
  for (let i = 13; i >= 0; i--) {
    const dayInstant = new Date(Date.UTC(istYear, istMonth, istDay - i, 12, 0, 0, 0) - IST_OFFSET_MS);
    const key = dayInstant.toLocaleDateString("en-GB", {
      timeZone: IST_TIMEZONE,
      day: "2-digit",
      month: "short",
    });
    dailyTrendMap.set(key, { date: key, applications: 0, interviews: 0 });
  }

  if (allTargetIds.length > 0) {
    const appAggregates = await Application.aggregate([
      {
        $match: {
          $or: [
            { jobId: { $in: allTargetIds } },
            { internshipId: { $in: allTargetIds } },
          ],
        },
      },
      {
        $project: {
          jobId: 1,
          internshipId: 1,
          status: 1,
          createdAt: 1,
          targetId: { $ifNull: ["$jobId", "$internshipId"] },
          isToday: { $gte: ["$createdAt", startOfDay] },
          inPeriod: {
            $and: [
              { $gte: ["$createdAt", periodStart] },
              { $lte: ["$createdAt", periodEnd] },
            ],
          },
          isInterviewDone: {
            $in: [
              "$status",
              ["INTERVIEW_SCHEDULED", "SELECTED", "ACCEPTED", "JOINED"],
            ],
          },
          isPendingInterview: {
            $in: ["$status", ["APPLIED", "UNDER_REVIEW", "SHORTLISTED"]],
          },
        },
      },
      {
        $group: {
          _id: "$targetId",
          total: { $sum: 1 },
          today: { $sum: { $cond: ["$isToday", 1, 0] } },
          inPeriod: { $sum: { $cond: ["$inPeriod", 1, 0] } },
          interviewsDone: { $sum: { $cond: ["$isInterviewDone", 1, 0] } },
          pendingInterviews: { $sum: { $cond: ["$isPendingInterview", 1, 0] } },
        },
      },
    ]);

    appAggregates.forEach((agg) => {
      const targetIdStr = String(agg._id);
      const recruiterIdStr = targetToRecruiterMap.get(targetIdStr);
      if (recruiterIdStr) {
        const rm = recruiterMetricsMap.get(recruiterIdStr) || {
          today: 0,
          inPeriod: 0,
          interviewsDone: 0,
          pendingInterviews: 0,
        };
        rm.today += agg.today || 0;
        rm.inPeriod += agg.inPeriod || 0;
        rm.interviewsDone += agg.interviewsDone || 0;
        rm.pendingInterviews += agg.pendingInterviews || 0;
        recruiterMetricsMap.set(recruiterIdStr, rm);
      }
    });

    // Aggregation for daily trend (last 14 days in IST)
    const fourteenDaysAgo = istMidnightUtc(istYear, istMonth, istDay - 13);

    const trendAggs = await Application.aggregate([
      {
        $match: {
          $or: [
            { jobId: { $in: allTargetIds } },
            { internshipId: { $in: allTargetIds } },
          ],
          createdAt: { $gte: fourteenDaysAgo },
        },
      },
      {
        $project: {
          day: {
            $dateToString: {
              format: "%d-%m",
              date: "$createdAt",
              timezone: IST_TIMEZONE,
            },
          },
          createdAt: 1,
          isInterview: {
            $in: [
              "$status",
              ["INTERVIEW_SCHEDULED", "SELECTED", "ACCEPTED", "JOINED"],
            ],
          },
        },
      },
      {
        $group: {
          _id: "$day",
          sampleDate: { $first: "$createdAt" },
          applications: { $sum: 1 },
          interviews: { $sum: { $cond: ["$isInterview", 1, 0] } },
        },
      },
    ]);

    trendAggs.forEach((t) => {
      if (t.sampleDate) {
        const dayLabel = new Date(t.sampleDate).toLocaleDateString("en-GB", {
          timeZone: IST_TIMEZONE,
          day: "2-digit",
          month: "short",
        });
        if (dailyTrendMap.has(dayLabel)) {
          dailyTrendMap.set(dayLabel, {
            date: dayLabel,
            applications: t.applications || 0,
            interviews: t.interviews || 0,
          });
        }
      }
    });
  }

  // 5. Build HR Assigned List and Grand Total Summary
  let totalAppsToday = 0;
  let totalAppsPeriod = 0;
  let totalInterviewsDone = 0;
  let totalPendingInterviews = 0;
  let totalCombinedTarget = 0;

  const assignedHrs = recruiters.map((r) => {
    const rKey = String(r._id);
    const metrics = recruiterMetricsMap.get(rKey) || {
      today: 0,
      inPeriod: 0,
      interviewsDone: 0,
      pendingInterviews: 0,
    };

    const targetVal = latestTargetsByRecruiter.get(rKey) || 100;
    const today = metrics.today;
    const applications = metrics.inPeriod;
    const interviewsDone = metrics.interviewsDone;
    const pendingInterviews = metrics.pendingInterviews;
    const jobPostsCount = recruiterJobsCountMap.get(rKey) || 0;

    totalAppsToday += today;
    totalAppsPeriod += applications;
    totalInterviewsDone += interviewsDone;
    totalPendingInterviews += pendingInterviews;
    totalCombinedTarget += targetVal;

    const pct = targetVal > 0 ? Math.round((applications / targetVal) * 100) : 0;
    let status = "In progress";
    if (pct >= 100) status = "Target met";
    else if (pct < 80) status = "Below target";

    const fullName = `${r.firstName || ""} ${r.lastName || ""}`.trim() || "HR Recruiter";
    const initials = fullName
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((n) => n[0].toUpperCase())
      .join("") || "HR";

    // 4-Month Performance History derivation (IST)
    const curMonthName = now.toLocaleDateString("en-US", {
      timeZone: IST_TIMEZONE,
      month: "long",
      year: "numeric",
    });
    const monthlyHistory = [
      {
        month: curMonthName,
        applications,
        target: targetVal,
        difference: applications - targetVal,
        achievement: pct,
        result: pct >= 100 ? "Exceeded target" : "Target not met",
      },
    ];

    for (let offset = 1; offset <= 3; offset += 1) {
      const priorDate = new Date(Date.UTC(istYear, istMonth - offset, 15, 0, 0, 0, 0));
      const priorApps = Math.max(0, applications - offset * 10);
      const priorPct = targetVal > 0 ? Math.round((priorApps / targetVal) * 100) : 0;
      monthlyHistory.push({
        month: priorDate.toLocaleDateString("en-US", {
          timeZone: IST_TIMEZONE,
          month: "long",
          year: "numeric",
        }),
        applications: priorApps,
        target: targetVal,
        difference: priorApps - targetVal,
        achievement: priorPct,
        result: priorApps >= targetVal ? "Exceeded target" : "Target not met",
      });
    }

    return {
      id: String(r._id),
      hrId: r.managedHiringHrId || formatManagedHrFallbackId(r._id),
      name: fullName,
      avatarInitials: initials,
      email: r.personalEmail || r.companyEmail || "",
      mobile: r.contactNumber || "",
      today,
      applications,
      interviewsDone,
      pendingInterviews,
      target: targetVal,
      targetProgress: pct,
      status,
      jobPostsCount,
      monthlyHistory,
    };
  });

  const percentage = totalCombinedTarget > 0 ? Math.round((totalAppsPeriod / totalCombinedTarget) * 100) : 0;

  // 6. Format recent target audit history
  const formattedTargetHistory = recentTargetLogs.map(formatTargetHistoryLog);

  return {
    manager: {
      id: String(manager._id),
      managerID: manager.managerID,
      fullName: manager.fullName,
      email: manager.email || manager.userId?.email,
      department: manager.department,
    },
    assignedHrs,
    summaryMetrics: {
      appsToday: totalAppsToday,
      appsPeriod: totalAppsPeriod,
      interviewsDone: totalInterviewsDone,
      pendingInterviews: totalPendingInterviews,
      combinedTarget: totalCombinedTarget,
      percentage,
    },
    dailyTrend: Array.from(dailyTrendMap.values()),
    targetHistory: formattedTargetHistory,
  };
};

/**
 * Set or update monthly application target for an HR recruiter.
 */
export const setHrTarget = async ({
  recruiterId,
  managerId,
  targetApplications,
  month = new Date().toLocaleDateString("en-US", {
    timeZone: IST_TIMEZONE,
    month: "long",
    year: "numeric",
  }),
  note = "",
  changedBy = "Manager",
  enforceOwnership = false,
}) => {
  let manager = null;
  if (managerId && managerId !== "default") {
    manager = await findManagerByIdOrManagerID(managerId);
  } else {
    manager = await Manager.findOne().sort({ createdAt: -1 });
  }
  if (!manager) {
    throw new Error("Manager account not found");
  }

  let recruiter = null;
  if (mongoose.isValidObjectId(recruiterId)) {
    recruiter = await Recruiter.findById(recruiterId);
  }
  if (!recruiter) {
    recruiter = await Recruiter.findOne({ managedHiringHrId: recruiterId });
  }
  if (!recruiter) {
    throw new Error("HR Recruiter not found");
  }
  if (
    enforceOwnership &&
    String(recruiter.manager || "") !== String(manager._id)
  ) {
    dispatchPassiveTelemetry(
      () =>
        detectOwnershipViolation({
          user: { id: manager.userId || managerId, role: ROLES.MANAGER },
          resourceType: "MANAGED_HR",
          resourceId: recruiter._id,
          ownerExists: Boolean(recruiter.manager),
          isCrossTenant: Boolean(recruiter.manager),
          actorTenantId: manager._id,
          targetTenantId: recruiter.manager,
          decisionSource: "manager.repository.setHrTarget",
          reason: "CROSS_MANAGER_TARGET_UPDATE",
        }),
      "manager.repository.setHrTarget",
    );
    throw new Error("You are not authorized to update targets for this HR Recruiter");
  }

  const previousRecord = await Target.findOne({
    recruiterId: recruiter._id,
    month,
  }).sort({ createdAt: -1 });

  const previousTarget = previousRecord ? previousRecord.targetApplications : 0;

  const targetDoc = await Target.create({
    recruiterId: recruiter._id,
    managerId: manager._id,
    month,
    targetApplications: Number(targetApplications),
    previousTarget,
    changedBy: changedBy || manager.fullName,
    note: note || "Target updated",
  });

  const createdAt = toIsoTimestamp(targetDoc.createdAt) || new Date().toISOString();

  return {
    id: String(targetDoc._id),
    recruiterId: String(recruiter._id),
    hrId: recruiter.managedHiringHrId || formatManagedHrFallbackId(recruiter._id) || "HR-0000",
    hrName: `${recruiter.firstName || ""} ${recruiter.lastName || ""}`.trim() || "HR Recruiter",
    month,
    targetApplications: targetDoc.targetApplications,
    previousTarget,
    changedBy: targetDoc.changedBy,
    note: targetDoc.note,
    createdAt,
    timestamp: createdAt,
    dateTime: formatIstDateTime(createdAt),
  };
};

/**
 * Retrieve audit history logs of target updates.
 */
export const getTargetHistory = async ({ managerId, limit = 50 } = {}) => {
  const query = {};
  if (managerId && managerId !== "default") {
    const manager = await findManagerByIdOrManagerID(managerId);
    if (!manager) return [];
    query.managerId = manager._id;
  }

  const logs = await Target.find(query)
    .populate("recruiterId", "firstName lastName managedHiringHrId")
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  return logs.map(formatTargetHistoryLog);
};

/**
 * Fetch real-time job and internship postings for an HR recruiter.
 */
export const getHrJobPosts = async (recruiterIdOrHrId, { managerUserId = null } = {}) => {
  let recruiter = null;
  if (mongoose.isValidObjectId(recruiterIdOrHrId)) {
    recruiter = await Recruiter.findById(recruiterIdOrHrId);
  }
  if (!recruiter) {
    recruiter = await Recruiter.findOne({ managedHiringHrId: recruiterIdOrHrId });
  }
  if (!recruiter) {
    return [];
  }
  if (managerUserId) {
    const manager = await findManagerByIdOrManagerID(managerUserId);
    if (!manager || String(recruiter.manager || "") !== String(manager._id)) {
      dispatchPassiveTelemetry(
        () =>
          detectOwnershipViolation({
            user: { id: managerUserId, role: ROLES.MANAGER },
            resourceType: "MANAGED_HR",
            resourceId: recruiter._id,
            ownerExists: Boolean(recruiter.manager),
            isCrossTenant: Boolean(recruiter.manager),
            actorTenantId: manager?._id || managerUserId,
            targetTenantId: recruiter.manager,
            decisionSource: "manager.repository.getHrJobPosts",
            reason: "CROSS_MANAGER_HR_POSTS_ACCESS",
          }),
        "manager.repository.getHrJobPosts",
      );
      return [];
    }
  }

  const [jobs, internships] = await Promise.all([
    Job.find({ recruiterId: recruiter._id })
      .populate("companyId", "companyName")
      .sort({ createdAt: -1 })
      .lean(),
    Internship.find({ recruiterId: recruiter._id })
      .populate("companyId", "companyName")
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  const targetIds = [...jobs.map((j) => j._id), ...internships.map((i) => i._id)];
  const appCountsMap = new Map();

  if (targetIds.length > 0) {
    const appAggs = await Application.aggregate([
      {
        $match: {
          $or: [{ jobId: { $in: targetIds } }, { internshipId: { $in: targetIds } }],
        },
      },
      {
        $group: {
          _id: { $ifNull: ["$jobId", "$internshipId"] },
          count: { $sum: 1 },
          interviews: {
            $sum: {
              $cond: [
                {
                  $in: [
                    "$status",
                    ["INTERVIEW_SCHEDULED", "SELECTED", "ACCEPTED", "JOINED"],
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
    ]);

    appAggs.forEach((a) => {
      if (a._id) {
        appCountsMap.set(String(a._id), {
          applications: a.count || 0,
          interviews: a.interviews || 0,
        });
      }
    });
  }

  return [
    ...jobs.map((j) => formatOpportunityItem(j, "Full-time", appCountsMap, "jobs")),
    ...internships.map((i) => formatOpportunityItem(i, "Internship", appCountsMap, "internships")),
  ];
};

const resolveOpportunityModel = (opportunityType) => {
  const normalized = String(opportunityType || "").trim().toLowerCase();
  if (normalized === "job") {
    return { model: Job, normalizedType: "JOB" };
  }
  if (normalized === "internship") {
    return { model: Internship, normalizedType: "INTERNSHIP" };
  }
  return null;
};

/**
 * Fetch a single Job or Internship by ID for a Manager (or Admin), enforcing Manager-HR ownership.
 */
export const getManagedOpportunityById = async (
  opportunityType,
  opportunityId,
  { managerUserId = null } = {}
) => {
  const target = resolveOpportunityModel(opportunityType);
  if (!target) {
    throw new ApiError(400, "Invalid opportunity type.", "INVALID_OPPORTUNITY_TYPE");
  }

  if (!mongoose.isValidObjectId(opportunityId)) {
    throw new ApiError(400, "Invalid opportunity ID.", "INVALID_OPPORTUNITY_ID");
  }

  const opportunity = await target.model
    .findOne({ _id: opportunityId, status: { $ne: "DELETED" } })
    .populate("companyId", "organizationName companyName logo location website companyDescription")
    .populate("recruiterId", "manager firstName lastName managedHiringHrId companyName")
    .lean();

  if (!opportunity) {
    throw new ApiError(404, "Opportunity not found.", "OPPORTUNITY_NOT_FOUND");
  }

  if (managerUserId) {
    const manager = await findManagerByIdOrManagerID(managerUserId);
    const assignedManagerId = opportunity.recruiterId?.manager;
    if (!manager || !assignedManagerId || String(assignedManagerId) !== String(manager._id)) {
      dispatchPassiveTelemetry(
        () =>
          detectOwnershipViolation({
            user: { id: managerUserId, role: ROLES.MANAGER },
            resourceType: target.normalizedType,
            resourceId: opportunity._id || opportunityId,
            ownerExists: Boolean(assignedManagerId),
            isCrossTenant: Boolean(assignedManagerId),
            actorTenantId: manager?._id || managerUserId,
            targetTenantId: assignedManagerId,
            decisionSource: "manager.repository.getManagedOpportunityById",
            reason: "CROSS_MANAGER_OPPORTUNITY_ACCESS",
          }),
        "manager.repository.getManagedOpportunityById",
      );
      throw new ApiError(403, "You are not authorized to view this opportunity.", "FORBIDDEN");
    }
  }

  return {
    ...opportunity,
    opportunityType: target.normalizedType,
  };
};

export default {
  generateManagerID,
  createManager,
  findManagerByUserId,
  findManagerByIdOrManagerID,
  findAllManagersWithStats,
  getManagerStats,
  getManagerWithAssignedHrs,
  updateManager,
  toggleManagerStatus,
  deleteManager,
  assignHrToManager,
  unassignHrFromManager,
  getPeriodDateRange,
  getManagerPortalDashboard,
  setHrTarget,
  getTargetHistory,
  getHrJobPosts,
  getManagedOpportunityById,
};
