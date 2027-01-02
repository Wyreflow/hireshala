import crypto from "node:crypto";
import mongoose from "mongoose";
import bcrypt from "bcrypt";
import Recruiter from "../../../recruiter/models/recruiter.model.js";
import { generateNextManagedHrId } from "../../../recruiter/models/managedHrCounter.model.js";
import User from "../../../auth/models/user.model.js";
import Session from "../../settings/models/session.model.js";
import Candidate from "../../../candidate/models/candidate.model.js";
import Job, { JOB_STATUS, JOB_POSTED_BY_TYPES } from "../../../job/models/job.model.js";
import Internship, {
  INTERNSHIP_STATUS,
  INTERNSHIP_POSTED_BY_TYPES,
} from "../../../internship/models/internship.model.js";
import {
  emitOpportunityRemoved,
  emitOpportunityStatusChanged,
} from "../../../job/events/opportunity.events.js";
import { invalidatePublicListCache } from "../../../internship/utils/internship.cache.js";
import { invalidateJobCaches } from "../../../../utils/responseCache.util.js";
import Application from "../../../application/models/application.model.js";
import Interview from "../../../interview/models/interview.model.js";
import Company, { COMPANY_VERIFICATION_STATUS } from "../../../company/models/company.model.js";
import ROLES from "../../../../constants/roles.constant.js";
import { ACCOUNT_DELETED_CODE } from "../../../../constants/access.constant.js";
import ApiError from "../../../../utils/apiError.util.js";
import { resolveProvisionedPassword } from "../../../../utils/passwordProvision.util.js";
import { deleteRefreshToken, revokeUserRefreshTokens } from "../../../../utils/refreshTokenRedis.util.js";
import { emitSessionRevoked } from "../../../../utils/sessionEvents.util.js";
import {
  isValidManagedHrEmail,
  normalizeEmail,
} from "../../../../utils/validation.util.js";
import { KNOWN_MANAGED_HIRING_EMAILS } from "../../../recruiter/services/managedHiringLimits.service.js";
import { resolveGovernmentIdUpdate } from "../../../recruiter/helper/governmentId.helper.js";
import {
  buildPremiumOpportunityIdMap,
  isPremiumRecord,
} from "../../premium-opportunities/premium-opportunities.helpers.js";

export const formatHrRecord = (recruiter, stats = {}, jobsList = []) => {
  const user = recruiter.userId || {};
  const email = (
    recruiter.personalEmail ||
    user.email ||
    recruiter.companyEmail ||
    ""
  ).toLowerCase().trim();

  const firstName = recruiter.firstName || "";
  const lastName = recruiter.lastName || "";
  const name = `${firstName} ${lastName}`.trim() || recruiter.companyName || "HR Recruiter";

  const initials = firstName && lastName
    ? `${firstName[0]}${lastName[0]}`.toUpperCase()
    : (name.slice(0, 2) || "HR").toUpperCase();

  const isInactive =
    recruiter.accountStatus === "rejected" ||
    user.isActive === false;

  const status = isInactive ? "Inactive" : "Active";

  const uniqueCategories = Array.from(
    new Set(
      (jobsList || [])
        .map((j) => j.category)
        .filter(Boolean)
    )
  );
  const categories = uniqueCategories.length > 0 ? uniqueCategories : ["Internships", "Fresher jobs"];

  const paymentThisMonth = stats.thisMonth ? (stats.thisMonth * 299).toLocaleString("en-IN") : "0";

  const totalJobsPosted = Array.isArray(jobsList) ? jobsList.length : (stats.totalJobsPosted || 0);
  let interviewsCompleted = stats.interviewsCompleted || 0;
  let candidatesSelected = stats.candidatesSelected || 0;
  if (Array.isArray(jobsList)) {
    jobsList.forEach((j) => {
      interviewsCompleted += Number(j.interviewCompleted) || 0;
      candidatesSelected += Number(j.candidatesSelected) || 0;
    });
  }

  const assignedManager = recruiter.manager || null;
  const assignedManagerId = assignedManager?.managerID || (assignedManager?._id ? assignedManager._id.toString() : null);
  const assignedManagerName = assignedManager?.fullName || null;
  const assignedManagerMongoId = assignedManager?._id
    ? assignedManager._id.toString()
    : (typeof recruiter.manager === "string" ? recruiter.manager : null);

  const formattedCreated = recruiter.createdAt
    ? new Date(recruiter.createdAt).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "Recently";

  return {
    id: recruiter.managedHiringHrId || recruiter._id.toString(),
    _id: recruiter._id.toString(),
    recruiterId: recruiter._id.toString(),
    hrId: recruiter.managedHiringHrId || `HR-${recruiter._id.toString().slice(-4).toUpperCase()}`,
    name,
    firstName,
    lastName,
    email,
    mobile: recruiter.contactNumber || recruiter.contactNo || "",
    initials,
    role: recruiter.designation || "HR Recruiter",
    portalExpiry: recruiter.portalExpiry
      ? new Date(recruiter.portalExpiry).toISOString().slice(0, 10)
      : "",
    jobPostingLimit: recruiter.jobPostingLimit ?? 25,
    status,
    today: stats.today || 0,
    applicationsToday: stats.today || 0,
    thisMonth: stats.thisMonth || 0,
    thisYear: stats.thisYear || 0,
    allTime: stats.allTime || 0,
    paymentCollectedThisMonth: paymentThisMonth,
    paidApplicationsThisMonth: stats.thisMonth || 0,
    amountThisMonth: (stats.thisMonth || 0) * 299,
    categories,
    isManagedHiring: true,
    postedJobs: jobsList,
    totalJobsPosted,
    interviewsCompleted,
    candidatesSelected,
    assignedManagerId,
    assignedManagerName,
    assignedManagerMongoId,
    created: formattedCreated,
  };
};

/**
 * Fetch all Managed Hiring HR Accounts with live posting and application metrics.
 */
export const findManagedHrAccounts = async ({ search = "", status = "All statuses" } = {}) => {
  const query = {
    $or: [
      { isManagedHiringHr: true },
      { isAdminManaged: true },
      { managedHiringHrId: { $exists: true, $nin: [null, ""] } },
      { personalEmail: { $in: KNOWN_MANAGED_HIRING_EMAILS } },
    ],
  };

  const recruiters = await Recruiter.find(query)
    .populate({
      path: "userId",
      select: "email isActive isEmailVerified lastLogin",
    })
    .populate({
      path: "manager",
      select: "managerID fullName",
    })
    .sort({ createdAt: -1 })
    .lean();

  if (!recruiters.length) return [];

  const recruiterIds = recruiters.map((r) => r._id);

  const premiumRecordsQuery = {
    $or: [
      { isManaged: true },
      { badge: "Managed by Hireshala" },
      {
        postedByType: {
          $in: [
            JOB_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA,
            INTERNSHIP_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA,
          ],
        },
      },
      { recruiterId: { $in: recruiterIds } },
    ],
  };
  const [premiumJobs, premiumInternships] = await Promise.all([
    Job.find(premiumRecordsQuery)
      .select("isManaged badge postedByType postingPlan plan createdAt publishedAt recruiterId")
      .populate("recruiterId", "isManagedHiringHr isAdminManaged managedHiringHrId")
      .lean(),
    Internship.find(premiumRecordsQuery)
      .select("isManaged badge postedByType postingPlan plan createdAt publishedAt recruiterId")
      .populate("recruiterId", "isManagedHiringHr isAdminManaged managedHiringHrId")
      .lean(),
  ]);
  const premiumOpportunityIds = buildPremiumOpportunityIdMap([
    ...premiumJobs
      .filter(isPremiumRecord)
      .map((record) => ({ type: "Job", record })),
    ...premiumInternships
      .filter(isPremiumRecord)
      .map((record) => ({ type: "Internship", record })),
  ]);

  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfYear = new Date(now.getFullYear(), 0, 1);

  // 1. Batch fetch all jobs and internships across all recruiters
  const [allJobs, allInternships] = await Promise.all([
    Job.find({ recruiterId: { $in: recruiterIds } })
      .select("jobId title companyName category department workMode openings status createdAt stipend salary duration location skills roleResponsibilities requirements recruiterId")
      .lean(),
    Internship.find({ recruiterId: { $in: recruiterIds } })
      .select("internshipId title companyName category department workMode openings status createdAt stipend duration location skills roleResponsibilities requirements recruiterId")
      .lean(),
  ]);

  // Group postings by recruiterId using Map (O(1) lookups)
  const recruiterJobsMap = new Map();
  const recruiterInternshipsMap = new Map();

  const allJobIds = [];
  allJobs.forEach((j) => {
    allJobIds.push(j._id);
    const key = j.recruiterId ? j.recruiterId.toString() : "";
    if (!recruiterJobsMap.has(key)) recruiterJobsMap.set(key, []);
    recruiterJobsMap.get(key).push(j);
  });

  const allInternshipIds = [];
  allInternships.forEach((i) => {
    allInternshipIds.push(i._id);
    const key = i.recruiterId ? i.recruiterId.toString() : "";
    if (!recruiterInternshipsMap.has(key)) recruiterInternshipsMap.set(key, []);
    recruiterInternshipsMap.get(key).push(i);
  });

  // 2. Batch aggregate applications and interviews per target job / internship
  const targetMetricsMap = new Map();
  const interviewMetricsMap = new Map();

  if (allJobIds.length > 0 || allInternshipIds.length > 0) {
    const targetMatch = {
      $or: [
        ...(allJobIds.length ? [{ jobId: { $in: allJobIds } }] : []),
        ...(allInternshipIds.length ? [{ internshipId: { $in: allInternshipIds } }] : []),
      ],
    };

    const [appAggregates, interviewAggregates] = await Promise.all([
      Application.aggregate([
        { $match: targetMatch },
        {
          $project: {
            targetId: { $ifNull: ["$jobId", "$internshipId"] },
            status: 1,
            createdAt: 1,
            isToday: { $gte: ["$createdAt", startOfDay] },
            isThisMonth: { $gte: ["$createdAt", startOfMonth] },
            isThisYear: { $gte: ["$createdAt", startOfYear] },
            isSelected: {
              $in: ["$status", ["SELECTED", "ACCEPTED", "JOINED"]],
            },
          },
        },
        {
          $group: {
            _id: "$targetId",
            total: { $sum: 1 },
            today: { $sum: { $cond: ["$isToday", 1, 0] } },
            thisMonth: { $sum: { $cond: ["$isThisMonth", 1, 0] } },
            thisYear: { $sum: { $cond: ["$isThisYear", 1, 0] } },
            selected: { $sum: { $cond: ["$isSelected", 1, 0] } },
          },
        },
      ]),
      Interview.aggregate([
        { $match: targetMatch },
        {
          $group: {
            _id: { $ifNull: ["$jobId", "$internshipId"] },
            pending: {
              $sum: { $cond: [{ $in: ["$status", ["UPCOMING", "RESCHEDULED"]] }, 1, 0] },
            },
            completed: {
              $sum: { $cond: [{ $eq: ["$status", "COMPLETED"] }, 1, 0] },
            },
          },
        },
      ]),
    ]);

    appAggregates.forEach((agg) => {
      if (agg._id) {
        targetMetricsMap.set(agg._id.toString(), {
          total: agg.total || 0,
          today: agg.today || 0,
          thisMonth: agg.thisMonth || 0,
          thisYear: agg.thisYear || 0,
          selected: agg.selected || 0,
        });
      }
    });

    interviewAggregates.forEach((agg) => {
      if (agg._id) {
        interviewMetricsMap.set(agg._id.toString(), {
          pending: agg.pending || 0,
          completed: agg.completed || 0,
        });
      }
    });
  }

  // 3. Assemble formatted recruiter records in-memory with O(1) lookups
  const formattedList = recruiters.map((r) => {
    const rIdStr = r._id.toString();
    const rJobs = recruiterJobsMap.get(rIdStr) || [];
    const rInternships = recruiterInternshipsMap.get(rIdStr) || [];

    let today = 0;
    let thisMonth = 0;
    let thisYear = 0;
    let allTime = 0;

    const mapPosting = (item, defaultCat, isJob) => {
      const itemIdStr = item._id.toString();
      const metrics = targetMetricsMap.get(itemIdStr) || {
        total: 0,
        today: 0,
        thisMonth: 0,
        thisYear: 0,
        selected: 0,
      };
      const interviewMetrics = interviewMetricsMap.get(itemIdStr) || {
        completed: 0,
        pending: 0,
      };

      today += metrics.today;
      thisMonth += metrics.thisMonth;
      thisYear += metrics.thisYear;
      allTime += metrics.total;

      return {
        id: itemIdStr,
        jobId:
          (isJob
            ? item.jobId || item.internshipId
            : item.internshipId || item.jobId) ||
          premiumOpportunityIds.get(itemIdStr) ||
          itemIdStr,
        jobTitle: item.title,
        createdAt: item.createdAt || null,
        companyName: item.companyName || "Managed Hiring",
        category: item.category || defaultCat,
        status: item.status || "Active",
        jobStatus: item.status || "Active",
        openings: item.openings || 1,
        applicationsReceived: metrics.total,
        interviewCompleted: interviewMetrics.completed,
        pendingInterview: interviewMetrics.pending,
        candidatesSelected: metrics.selected || 0,
        salary: item.salary || "",
        stipend: item.stipend || "",
        duration: item.duration || "",
        location: item.location || "",
        department: item.department || "",
        workMode: item.workMode || "",
        skills: Array.isArray(item.skills) ? item.skills : [],
        responsibilities: Array.isArray(item.roleResponsibilities)
          ? item.roleResponsibilities
          : [],
        requirements: Array.isArray(item.requirements) ? item.requirements : [],
      };
    };

    const combinedPostings = [
      ...rJobs.map((j) => mapPosting(j, "Fresher jobs", true)),
      ...rInternships.map((i) => mapPosting(i, "Internships", false)),
    ];

    return formatHrRecord(
      r,
      { today, thisMonth, thisYear, allTime },
      combinedPostings
    );
  });

  // Apply filters in memory
  return formattedList.filter((hr) => {
    if (search && search.trim()) {
      const q = search.toLowerCase().trim();
      const matches =
        hr.name.toLowerCase().includes(q) ||
        hr.hrId.toLowerCase().includes(q) ||
        hr.email.toLowerCase().includes(q) ||
        hr.mobile.replace(/\s+/g, "").includes(q);
      if (!matches) return false;
    }

    if (status && status !== "All statuses" && status !== "All") {
      if (hr.status.toLowerCase() !== status.toLowerCase()) {
        return false;
      }
    }

    return true;
  });
};

/**
 * Find single HR account by recruiterId.
 */
export const findManagedHrAccountById = async (recruiterId) => {
  const recruiter = await Recruiter.findById(recruiterId)
    .populate({
      path: "userId",
      select: "email isActive isEmailVerified lastLogin",
    })
    .lean();

  if (!recruiter) return null;
  return formatHrRecord(recruiter);
};

/**
 * Create a new Managed Hiring HR Account.
 */
export const createManagedHrAccount = async (data = {}) => {
  const {
    name = "",
    email = "",
    mobile = "",
    role = "Talent Acquisition HR",
    password,
    hrId,
    jobPostingLimit = 25,
    portalExpiry,
    status = "Active",
  } = data;

  if (!isValidManagedHrEmail(email)) {
    throw new ApiError(400, "Enter a valid email address");
  }

  const normalizedEmail = normalizeEmail(email);
  const isActive = String(status || "Active").toLowerCase() === "active";
  const plainPassword = resolveProvisionedPassword(password, { minLength: 6 });

  // Pre-hash the password with bcrypt directly (12 rounds).
  // We bypass Mongoose's pre('save') hook to guarantee a proper 60-char hash
  // regardless of isModified() state (e.g. when re-saving an existing user).
  const hashedPassword = await bcrypt.hash(plainPassword, 12);

  // Find or create user Ã¢â‚¬â€ write the pre-hashed password directly via native
  // MongoDB driver to avoid any Mongoose validator / hook interference.
  let user = await User.findOne({ email: normalizedEmail });

  if (user) {
    if (user.role !== ROLES.RECRUITER) {
      throw new ApiError(
        409,
        `Cannot create HR account: email ${normalizedEmail} is already registered with role '${user.role}'.`
      );
    }
    throw new ApiError(
      409,
      `Cannot create HR account: email ${normalizedEmail} is already registered.`
    );
  }

  const existingRecruiterByEmail = await Recruiter.findOne({
    personalEmail: normalizedEmail,
  });
  if (existingRecruiterByEmail) {
    throw new ApiError(
      409,
      `Cannot create HR account: email ${normalizedEmail} is already registered.`
    );
  }

  const inserted = await mongoose.connection.db.collection("users").insertOne({
    email: normalizedEmail,
    password: hashedPassword,
    role: ROLES.RECRUITER,
    provider: "LOCAL",
    isEmailVerified: true,
    isActive,
    emailPreferences: {},
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  user = await User.findById(inserted.insertedId);

  // Parse name
  const nameParts = String(name || "").trim().split(/\s+/).filter(Boolean);
  const firstName = nameParts[0] || "HR";
  const lastName = nameParts.slice(1).join(" ") || "Recruiter";

  const assignedHrId = await generateNextManagedHrId(Recruiter);

  let recruiter = await Recruiter.findOne({
    $or: [{ userId: user._id }, { personalEmail: normalizedEmail }],
  });

  const parsedExpiry = portalExpiry
    ? new Date(portalExpiry)
    : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);

  const idUpdates = resolveGovernmentIdUpdate({
    incomingIdType: data.governmentIdType ?? data.idProofType,
    incomingIdNumber: data.idNumber,
    existingRecruiter: null,
  });

  if (!recruiter) {
    recruiter = await Recruiter.createWithRecruiterUniqueId({
      userId: user._id,
      firstName,
      lastName,
      companyName: "HireShala Managed Hiring",
      personalEmail: normalizedEmail,
      contactNumber: mobile || "9876543210",
      contactNo: mobile || "9876543210",
      designation: role || "Talent Acquisition HR",
      isAdminManaged: true,
      isManagedHiringHr: true,
      managedHiringHrId: assignedHrId,
      jobPostingLimit: Number(jobPostingLimit) || 25,
      portalExpiry: parsedExpiry,
      accountStatus: isActive ? "approved" : "rejected",
      isCompanyVerified: true,
      profileCompleted: true,
      ...idUpdates,
    });
  } else {
    recruiter.userId = user._id;
    recruiter.firstName = firstName;
    recruiter.lastName = lastName;
    recruiter.personalEmail = normalizedEmail;
    recruiter.contactNumber = mobile || recruiter.contactNumber || "9876543210";
    recruiter.contactNo = mobile || recruiter.contactNo || "9876543210";
    recruiter.designation = role || recruiter.designation || "Talent Acquisition HR";
    recruiter.isAdminManaged = true;
    recruiter.isManagedHiringHr = true;
    recruiter.managedHiringHrId = assignedHrId;
    recruiter.jobPostingLimit = Number(jobPostingLimit) || 25;
    recruiter.portalExpiry = parsedExpiry;
    recruiter.accountStatus = isActive ? "approved" : "rejected";
    recruiter.isCompanyVerified = true;
    recruiter.profileCompleted = true;
    Object.assign(recruiter, idUpdates);
    await recruiter.save();
  }

  // Ensure Company profile exists for this HR recruiter so they can post opportunities without error
  try {
    let company = await Company.findOne({
      $or: [
        { recruiterId: recruiter._id },
        { createdBy: recruiter._id },
        { officialEmail: normalizedEmail },
      ],
    });

    if (!company) {
      await Company.create({
        organizationName: recruiter.companyName || "HireShala Managed Hiring",
        industry: "Human Resources / Staffing",
        companySize: "51-200",
        officialEmail: normalizedEmail,
        contactNumber: mobile || "9876543210",
        location: "India",
        headquartersLocation: "India",
        fullAddress: "India",
        verificationStatus: COMPANY_VERIFICATION_STATUS?.VERIFIED || "VERIFIED",
        showInDirectory: false,
        createdBy: recruiter._id,
        createdByModel: "Recruiter",
        recruiterId: recruiter._id,
      });
    } else {
      if (company.verificationStatus !== (COMPANY_VERIFICATION_STATUS?.VERIFIED || "VERIFIED")) {
        company.verificationStatus = COMPANY_VERIFICATION_STATUS?.VERIFIED || "VERIFIED";
      }
      company.recruiterId = recruiter._id;
      await company.save();
    }
  } catch (compErr) {
    console.warn("Failed to auto-create company for managed HR:", compErr?.message);
  }

  const populated = recruiter.toObject ? recruiter.toObject() : { ...recruiter };
  populated.userId = {
    _id: user._id,
    email: user.email,
    isActive: user.isActive,
    isEmailVerified: user.isEmailVerified,
  };

  return formatHrRecord(populated);
};

/**
 * Update an existing Managed Hiring HR Account.
 */
export const updateManagedHrAccount = async (recruiterId, data = {}) => {
  if (data.email !== undefined && !isValidManagedHrEmail(data.email)) {
    throw new ApiError(400, "Enter a valid email address");
  }

  let recruiter = null;
  if (mongoose.isValidObjectId(recruiterId)) {
    recruiter = await Recruiter.findById(recruiterId);
  }
  if (!recruiter) {
    recruiter = await Recruiter.findOne({
      $or: [
        { managedHiringHrId: recruiterId },
        { personalEmail: String(recruiterId).toLowerCase().trim() },
      ],
    });
  }
  if (!recruiter) return null;

  if (data.name) {
    const parts = String(data.name).trim().split(/\s+/).filter(Boolean);
    recruiter.firstName = parts[0] || recruiter.firstName;
    recruiter.lastName = parts.slice(1).join(" ") || recruiter.lastName;
  }

  if (data.email !== undefined) {
    if (!isValidManagedHrEmail(data.email)) {
      throw new ApiError(400, "Enter a valid email address");
    }
    const normalizedEmail = normalizeEmail(data.email);
    const currentEmail = normalizeEmail(recruiter.personalEmail);
    if (normalizedEmail !== currentEmail) {
      const existingUser = await User.findOne({
        email: normalizedEmail,
        ...(recruiter.userId ? { _id: { $ne: recruiter.userId } } : {}),
      });
      if (existingUser) {
        throw new ApiError(
          409,
          `Cannot update HR account: email ${normalizedEmail} is already registered.`
        );
      }
      recruiter.personalEmail = normalizedEmail;
      if (recruiter.userId) {
        await User.findByIdAndUpdate(recruiter.userId, { email: normalizedEmail });
      }
    }
  }

  if (data.mobile) {
    recruiter.contactNumber = data.mobile;
    recruiter.contactNo = data.mobile;
  }

  if (data.role) {
    recruiter.designation = data.role;
  }

  if (data.hrId && data.hrId !== recruiter.managedHiringHrId) {
    const duplicateHrId = await Recruiter.findOne({
      managedHiringHrId: data.hrId,
      _id: { $ne: recruiter._id },
    })
      .select("_id")
      .lean();
    if (duplicateHrId) {
      throw new ApiError(409, `HR ID ${data.hrId} is already assigned to another account.`);
    }
    recruiter.managedHiringHrId = data.hrId;
  }

  if (data.jobPostingLimit !== undefined) {
    recruiter.jobPostingLimit = Number(data.jobPostingLimit);
  }

  if (data.portalExpiry !== undefined) {
    recruiter.portalExpiry = data.portalExpiry ? new Date(data.portalExpiry) : null;
  }

  if (data.status) {
    const isActive = String(data.status).toLowerCase() === "active";
    recruiter.accountStatus = isActive ? "approved" : "rejected";
    if (recruiter.userId) {
      await User.findByIdAndUpdate(recruiter.userId, { isActive });
    }
  }

  // Update password if provided Ã¢â‚¬â€ pre-hash via bcrypt to guarantee a proper
  // 60-char hash stored in MongoDB, bypassing Mongoose pre-save hook issues.
  if (data.password !== undefined && data.password !== null && data.password !== "") {
    const plain = resolveProvisionedPassword(data.password, { minLength: 6 });
    const newHash = await bcrypt.hash(plain, 12);

    await updateManagedHrUserPasswordAndRevoke({
      userId: recruiter.userId || null,
      email: recruiter.personalEmail || null,
      hashedPassword: newHash,
    });
  }

  const idUpdates = resolveGovernmentIdUpdate({
    incomingIdType: data.governmentIdType ?? data.idProofType,
    incomingIdNumber: data.idNumber,
    existingRecruiter: recruiter,
  });
  Object.assign(recruiter, idUpdates);

  recruiter.isManagedHiringHr = true;
  recruiter.isAdminManaged = true;
  await recruiter.save();

  let user = null;
  if (recruiter.userId) {
    user = await User.findById(recruiter.userId).lean();
  }

  const populated = recruiter.toObject ? recruiter.toObject() : { ...recruiter };
  if (user) {
    populated.userId = user;
  }

  return formatHrRecord(populated);
};

/**
 * Permanently delete a Managed Hiring HR account from MongoDB.
 */
export const deleteManagedHrAccount = async (recruiterId) => {
  let recruiter = null;
  if (mongoose.isValidObjectId(recruiterId)) {
    recruiter = await Recruiter.findById(recruiterId);
  }
  if (!recruiter) {
    recruiter = await Recruiter.findOne({
      $or: [
        { managedHiringHrId: recruiterId },
        { personalEmail: String(recruiterId).toLowerCase().trim() },
      ],
    });
  }

  if (!recruiter) {
    // Check if it's an email or user ID
    let deletedUser = null;
    if (String(recruiterId).includes("@")) {
      deletedUser = await User.findOneAndDelete({ email: String(recruiterId).toLowerCase().trim() });
    } else if (mongoose.isValidObjectId(recruiterId)) {
      deletedUser = await User.findByIdAndDelete(recruiterId);
    }
    const targetUserId = deletedUser?._id || (mongoose.isValidObjectId(recruiterId) ? recruiterId : null);
    if (targetUserId) {
      await deleteRefreshToken(String(targetUserId));
      emitSessionRevoked(String(targetUserId), ACCOUNT_DELETED_CODE);
    }
    return { id: String(recruiterId), success: true, message: "Account deleted" };
  }

  const userId = recruiter.userId;
  const email = (recruiter.personalEmail || "").toLowerCase().trim();
  const revokedUserIds = new Set();
  if (userId) {
    revokedUserIds.add(String(userId));
  }

  // Remove all live/non-deleted jobs and internships posted by this HR recruiter
  const [recruiterJobs, recruiterInternships] = await Promise.all([
    Job.find({ recruiterId: recruiter._id, isDeleted: { $ne: true } })
      .select("_id")
      .lean(),
    Internship.find({ recruiterId: recruiter._id, isDeleted: { $ne: true } })
      .select("_id")
      .lean(),
  ]);

  const jobIds = recruiterJobs.map((j) => j._id).filter(Boolean);
  const internshipIds = recruiterInternships.map((i) => i._id).filter(Boolean);
  const deletedAt = new Date();
  const deletionReason = "Recruiter account deleted by Admin";

  await Promise.all([
    jobIds.length
      ? Job.updateMany(
          { _id: { $in: jobIds } },
          {
            $set: {
              status: JOB_STATUS.DELETED,
              isDeleted: true,
              publishedAt: null,
              deletionReason,
              deletedAt,
              deletedByRole: "ADMIN",
            },
          }
        )
      : Promise.resolve(),
    internshipIds.length
      ? Internship.updateMany(
          { _id: { $in: internshipIds } },
          {
            $set: {
              status: INTERNSHIP_STATUS.DELETED,
              isDeleted: true,
              isActive: false,
              publishedAt: null,
              deletionReason,
              deletedAt,
              deletedByRole: "ADMIN",
            },
          }
        )
      : Promise.resolve(),
  ]);

  if (jobIds.length > 0) {
    try {
      await invalidateJobCaches();
    } catch {
      // Non-fatal: cache TTL will expire if Redis is unavailable
    }
  }

  if (internshipIds.length > 0) {
    try {
      await invalidatePublicListCache();
    } catch {
      // Non-fatal: cache TTL will expire if Redis is unavailable
    }
  }

  for (const jobId of jobIds) {
    const idStr = String(jobId);
    emitOpportunityRemoved({ opportunityType: "JOB", id: idStr, status: JOB_STATUS.DELETED });
    emitOpportunityStatusChanged({ opportunityType: "JOB", id: idStr, status: JOB_STATUS.DELETED });
  }
  for (const internId of internshipIds) {
    const idStr = String(internId);
    emitOpportunityRemoved({ opportunityType: "INTERNSHIP", id: idStr, status: INTERNSHIP_STATUS.DELETED });
    emitOpportunityStatusChanged({ opportunityType: "INTERNSHIP", id: idStr, status: INTERNSHIP_STATUS.DELETED });
  }

  // Delete Recruiter record
  await Recruiter.findByIdAndDelete(recruiter._id);

  // Delete User auth record
  if (userId) {
    await User.findByIdAndDelete(userId);
  }
  if (email) {
    const emailUser = await User.findOneAndDelete({ email });
    if (emailUser?._id) {
      revokedUserIds.add(String(emailUser._id));
    }
    // Also delete any auto-created Company
    await Company.deleteMany({ officialEmail: email });
  }

  await Promise.all(
    Array.from(revokedUserIds).map((id) => deleteRefreshToken(id))
  );
  for (const id of revokedUserIds) {
    emitSessionRevoked(id, ACCOUNT_DELETED_CODE);
  }

  return { id: recruiter._id.toString(), success: true, message: "Account deleted permanently" };
};

/**
 * Disable an HR account or permanently delete it.
 */
export const disableManagedHrAccount = async (recruiterId) => {
  return await deleteManagedHrAccount(recruiterId);
};

/**
 * Updates the Managed HR user's password hash and revokes all active access
 * tokens, refresh tokens, and sessions for that user.
 */
const updateManagedHrUserPasswordAndRevoke = async ({
  userId,
  email,
  hashedPassword,
}) => {
  const normalizedEmail = email ? String(email).toLowerCase().trim() : "";
  const filter = userId
    ? { _id: userId }
    : normalizedEmail
      ? { email: normalizedEmail }
      : null;
  if (!filter) return false;

  const now = new Date();
  let resolvedUserId = userId || null;

  if (!resolvedUserId && normalizedEmail) {
    const matchedUser = await User.findOne({ email: normalizedEmail })
      .select("_id")
      .lean();
    resolvedUserId = matchedUser?._id || null;
  }

  await mongoose.connection.db.collection("users").updateOne(filter, {
    $set: {
      password: hashedPassword,
      passwordChangedAt: now,
      tokensRevokedAt: now,
      updatedAt: now,
    },
    $inc: { tokenVersion: 1 },
  });

  if (resolvedUserId) {
    await Promise.all([
      revokeUserRefreshTokens(String(resolvedUserId)),
      Session.updateMany(
        { userId: resolvedUserId, isActive: true },
        {
          $set: {
            isActive: false,
            loggedOutAt: now,
          },
        }
      ),
    ]);
    emitSessionRevoked(String(resolvedUserId), "PASSWORD_CHANGED");
  }

  return true;
};

/**
 * Reset the password for a Managed Hiring HR account.
 * Uses direct MongoDB write to guarantee a proper 60-char bcrypt hash and
 * revokes all active tokens and sessions.
 */
export const resetManagedHrPassword = async (recruiterId, newPassword) => {
  if (!newPassword || String(newPassword).trim().length < 6) {
    throw new Error("New password must be at least 6 characters");
  }

  let recruiter = null;
  if (mongoose.isValidObjectId(recruiterId)) {
    recruiter = await Recruiter.findById(recruiterId).lean();
  }
  if (!recruiter) {
    recruiter = await Recruiter.findOne({
      $or: [
        { managedHiringHrId: recruiterId },
        { personalEmail: String(recruiterId).toLowerCase().trim() },
      ],
    }).lean();
  }

  if (!recruiter) return null;

  const hashedPassword = await bcrypt.hash(String(newPassword).trim(), 12);

  const updated = await updateManagedHrUserPasswordAndRevoke({
    userId: recruiter.userId || null,
    email: recruiter.personalEmail || null,
    hashedPassword,
  });
  if (!updated) return null;

  return { recruiterId: recruiter._id.toString(), success: true, message: "Password reset successfully" };
};

/**
 * Fetch real paid application activity for Managed Hiring HR recruiters.
 */
export const findManagedHrActivity = async () => {
  const recruiters = await Recruiter.find({
    $or: [
      { isManagedHiringHr: true },
      { isAdminManaged: true },
      { personalEmail: { $in: KNOWN_MANAGED_HIRING_EMAILS } },
    ],
  }).select("_id firstName lastName companyName personalEmail").lean();

  if (!recruiters.length) return [];

  const recruiterMap = new Map();
  recruiters.forEach((r) => {
    const name = `${r.firstName || ""} ${r.lastName || ""}`.trim() || r.companyName || "HR Recruiter";
    recruiterMap.set(r._id.toString(), name);
  });

  const recruiterIds = recruiters.map((r) => r._id);

  const [jobs, internships] = await Promise.all([
    Job.find({ recruiterId: { $in: recruiterIds } }).select("_id title category recruiterId").lean(),
    Internship.find({ recruiterId: { $in: recruiterIds } }).select("_id title category recruiterId").lean(),
  ]);

  const jobMap = new Map();
  const jobIds = [];
  jobs.forEach((j) => {
    jobIds.push(j._id);
    jobMap.set(j._id.toString(), {
      title: j.title,
      category: j.category || "Fresher jobs",
      hrName: recruiterMap.get(j.recruiterId?.toString()) || "HR Recruiter",
    });
  });

  const internshipMap = new Map();
  const internshipIds = [];
  internships.forEach((i) => {
    internshipIds.push(i._id);
    internshipMap.set(i._id.toString(), {
      title: i.title,
      category: i.category || "Internships",
      hrName: recruiterMap.get(i.recruiterId?.toString()) || "HR Recruiter",
    });
  });

  if (!jobIds.length && !internshipIds.length) return [];

  const opportunityMatch = {
    $or: [
      ...(jobIds.length ? [{ jobId: { $in: jobIds } }] : []),
      ...(internshipIds.length ? [{ internshipId: { $in: internshipIds } }] : []),
    ],
  };

  const [applications, interviews] = await Promise.all([
    Application.find(opportunityMatch)
      .populate("candidateId", "email firstName lastName studentId")
      .sort({ createdAt: -1 })
      .lean(),
    Interview.find(opportunityMatch)
      .select("jobId internshipId candidateId applicationId status")
      .lean(),
  ]);

  const candidateUserIds = Array.from(
    new Set(
      applications
        .map((app) => (app.candidateId?._id || app.candidateId)?.toString())
        .filter(Boolean)
    )
  );

  const candidateProfiles = candidateUserIds.length
    ? await Candidate.find({ userId: { $in: candidateUserIds } })
        .select("userId firstName lastName personal.contactNumber personal.whatsappNumber")
        .lean()
    : [];

  const candidateProfileMap = new Map();
  candidateProfiles.forEach((profile) => {
    if (profile.userId) {
      candidateProfileMap.set(profile.userId.toString(), profile);
    }
  });

  const interviewStatusMap = new Map();
  interviews.forEach((iv) => {
    const oppId = (iv.jobId || iv.internshipId)?.toString();
    const candId = iv.candidateId?.toString();
    const appId = iv.applicationId?.toString();
    const mapped = ["UPCOMING", "RESCHEDULED"].includes(iv.status)
      ? "Pending"
      : iv.status === "COMPLETED"
      ? "Completed"
      : null;
    if (mapped) {
      if (appId) interviewStatusMap.set(appId, mapped);
      if (oppId && candId) interviewStatusMap.set(`${oppId}:${candId}`, mapped);
    }
  });

  return applications.map((app, idx) => {
    const jobInfo = app.jobId
      ? jobMap.get(app.jobId.toString())
      : app.internshipId
      ? internshipMap.get(app.internshipId.toString())
      : null;

    const candidate = app.candidateId || {};
    const oppId = (app.jobId || app.internshipId)?.toString();
    const candId = (app.candidateId?._id || app.candidateId)?.toString();
    const profile = candId ? candidateProfileMap.get(candId) : null;

    const candidateName =
      `${candidate.firstName || profile?.firstName || ""} ${candidate.lastName || profile?.lastName || ""}`.trim() ||
      candidate.email?.split("@")[0] ||
      `Student-${app._id.toString().slice(-4)}`;

    const resolvedStudentId =
      candidate.studentId ||
      (candId ? `HS${candId.slice(-6).toUpperCase()}` : "");
    const resolvedEmail = candidate.email || "";
    const resolvedMobile =
      profile?.personal?.contactNumber ||
      profile?.personal?.whatsappNumber ||
      "";

    const resolvedInterviewStatus =
      interviewStatusMap.get(app._id.toString()) ||
      (oppId && candId ? interviewStatusMap.get(`${oppId}:${candId}`) : null) ||
      "Not Scheduled";

    return {
      id: app._id.toString(),
      sNo: idx + 1,
      txnId: `TXN-${app._id.toString().slice(-5).toUpperCase()}`,
      studentId: resolvedStudentId,
      studentName: candidateName,
      email: resolvedEmail,
      mobile: resolvedMobile,
      jobRole: jobInfo?.title || "Opportunity",
      category: jobInfo?.category || (app.applicationType === "JOB" ? "Fresher jobs" : "Internships"),
      assignedHr: jobInfo?.hrName || "HR Recruiter",
      payment: 299,
      formattedPayment: "₹299",
      dateTime: app.createdAt ? new Date(app.createdAt).toISOString().replace("T", " ").slice(0, 16) : "",
      upiId: candidate.email ? `${candidate.email.split("@")[0]}@upi` : `user${idx + 1}@upi`,
      paymentMethod: "UPI",
      interviewStatus: resolvedInterviewStatus,
    };
  });
};

export default {
  findManagedHrAccounts,
  findManagedHrAccountById,
  createManagedHrAccount,
  updateManagedHrAccount,
  deleteManagedHrAccount,
  disableManagedHrAccount,
  resetManagedHrPassword,
  findManagedHrActivity,
};
