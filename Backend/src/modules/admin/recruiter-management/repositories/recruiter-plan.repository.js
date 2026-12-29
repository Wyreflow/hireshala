import mongoose from "mongoose";
import Recruiter from "../../../recruiter/models/recruiter.model.js";
import Job from "../../../job/models/job.model.js";
import Internship from "../../../internship/models/internship.model.js";
import PricingModel from "../../content-management/models/pricing-model.model.js";
import { findDeletedRecruiterIds } from "./recruiter-access.repository.js";
import {
  getEffectiveRecruiterPlan,
  formatDateReadable,
  toIsoDateString,
} from "../../../recruiter/helper/recruiterPlan.helper.js";
import { resolveCanonicalRecruiterId } from "../../../recruiter/helper/recruiterId.helper.js";

/**
 * Count deleted free opportunities for a recruiter within the current month.
 */
function getDeletedThisMonthCount(recruiter, now) {
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const endOfMonth = new Date(
    now.getFullYear(),
    now.getMonth() + 1,
    0,
    23,
    59,
    59,
    999
  );
  const deletedList = Array.isArray(recruiter?.deletedOpportunities)
    ? recruiter.deletedOpportunities
    : [];
  return deletedList.filter((entry) => {
    const dt = entry?.deletedAt ? new Date(entry.deletedAt) : null;
    return dt && dt >= startOfMonth && dt <= endOfMonth;
  }).length;
}

/**
 * Format a short, readable Unique ID from a Recruiter document.
 */
export function buildUniqueId(rec) {
  return resolveCanonicalRecruiterId(rec);
}

export const matchesRecruiterPlanSearch = (values, search) => {
  const normalize = (value) =>
    String(value || "").replace(/-/g, "").toLowerCase();
  const searchText = normalize(search);
  return (
    !searchText ||
    normalize(values.filter(Boolean).join(" ")).includes(searchText)
  );
};

/**
 * Aggregate monthly & lifetime free/paid posting counts for a list of recruiter IDs.
 */
async function aggregatePostingCounts(recruiterIds, now) {
  if (!recruiterIds.length) return new Map();

  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const endOfMonth = new Date(
    now.getFullYear(),
    now.getMonth() + 1,
    0,
    23,
    59,
    59,
    999
  );

  const buildPipeline = () => [
    {
      $match: {
        recruiterId: { $in: recruiterIds },
        status: { $nin: ["PENDING_PAYMENT", "DRAFT"] },
      },
    },
    {
      $project: {
        recruiterId: 1,
        isPaidPost: {
          $or: [
            { $eq: ["$isPaid", true] },
            { $eq: ["$plan", "PREMIUM"] },
            { $eq: ["$postingPlan", "PREMIUM"] },
          ],
        },
        isThisMonth: {
          $and: [
            { $gte: ["$createdAt", startOfMonth] },
            { $lte: ["$createdAt", endOfMonth] },
          ],
        },
      },
    },
    {
      $group: {
        _id: "$recruiterId",
        freeTotal: {
          $sum: { $cond: [{ $eq: ["$isPaidPost", false] }, 1, 0] },
        },
        freeThisMonth: {
          $sum: {
            $cond: [
              { $and: [{ $eq: ["$isPaidPost", false] }, "$isThisMonth"] },
              1,
              0,
            ],
          },
        },
        paidTotal: {
          $sum: { $cond: [{ $eq: ["$isPaidPost", true] }, 1, 0] },
        },
        paidThisMonth: {
          $sum: {
            $cond: [
              { $and: [{ $eq: ["$isPaidPost", true] }, "$isThisMonth"] },
              1,
              0,
            ],
          },
        },
      },
    },
  ];

  const [jobStats, internshipStats] = await Promise.all([
    Job.aggregate(buildPipeline()),
    Internship.aggregate(buildPipeline()),
  ]);

  const map = new Map();
  const merge = (rows) => {
    for (const row of rows) {
      const key = String(row._id);
      const prev = map.get(key) || {
        freeTotal: 0,
        freeThisMonth: 0,
        paidTotal: 0,
        paidThisMonth: 0,
      };
      map.set(key, {
        freeTotal: prev.freeTotal + (row.freeTotal || 0),
        freeThisMonth: prev.freeThisMonth + (row.freeThisMonth || 0),
        paidTotal: prev.paidTotal + (row.paidTotal || 0),
        paidThisMonth: prev.paidThisMonth + (row.paidThisMonth || 0),
      });
    }
  };
  merge(jobStats);
  merge(internshipStats);
  return map;
}

/**
 * Transform a Recruiter doc + aggregated counts + freePricing into the DTO
 * expected by the Recruiter Plan Management UI.
 */
export function mapRecruiterToPlanDto(rec, counts, freePricing, now) {
  const eff = getEffectiveRecruiterPlan(rec, freePricing, now);
  const cfg = rec.planConfig || {};
  const user = rec.userId && typeof rec.userId === "object" ? rec.userId : {};
  const company =
    rec.companyId && typeof rec.companyId === "object" ? rec.companyId : {};

  const fullName =
    [rec.firstName, rec.lastName].filter(Boolean).join(" ").trim() ||
    "Recruiter";
  const email = rec.companyEmail || rec.personalEmail || user.email || "NA";
  const mobile = rec.contactNumber || rec.contactNo || user.phone || "NA";
  const deletedCount = getDeletedThisMonthCount(rec, now);
  const freeUsedThisMonth = (counts?.freeThisMonth || 0) + deletedCount;

  return {
    _id: String(rec._id),
    uniqueId: buildUniqueId(rec),
    recruiterName: fullName,
    designation: rec.designation || "Recruiter",
    companyName: company.organizationName || rec.companyName || "NA",
    industry: company.industry || rec.industry || "NA",
    companySize: company.companySize || rec.companySize || "NA",
    location:
      company.headquartersLocation || company.location || rec.location || "NA",
    website: company.website || rec.website || "NA",
    gstNumber:
      company.gstNumber ||
      company.registrationNumber ||
      company.cinNumber ||
      "NA",
    joinedOn: formatDateReadable(rec.joiningDate || rec.createdAt),
    email,
    mobile,
    accountStatus: rec.accountStatus,
    planType: eff.planType,
    freeJobsUsedThisMonth: freeUsedThisMonth,
    monthlyLimit: eff.monthlyLimit,
    isQuotaDisabled: eff.isQuotaDisabled,
    disabledNote: eff.disabledNote,
    applicationLimitText: eff.applicationLimitText,
    customValidityText: eff.customValidityText,
    customStatusText: eff.customStatusText,
    customFreeLimit: cfg.customFreeLimit ?? 10,
    customAppLimitType: cfg.customAppLimitType || "Number",
    customAppLimitNumber: cfg.customAppLimitNumber ?? 100,
    customValidFrom: toIsoDateString(cfg.customValidFrom),
    customValidTo: toIsoDateString(cfg.customValidTo),
    customStatus: eff.effectiveCustomStatus || cfg.customStatus || "Active",
    customVisibilityDays: cfg.customVisibilityDays ?? null,
    customPlanPrice: cfg.customPlanPrice ?? null,
    autoDowngrade: cfg.autoDowngrade !== false,
    hasCustomPlan: Boolean(
      cfg.planType === "Custom" ||
        cfg.customValidFrom ||
        cfg.customValidTo ||
        cfg.customVisibilityDays != null ||
        cfg.customPlanPrice != null
    ),
    defaultFreeLimit: freePricing?.jobPostsPerMonth ?? 5,
    defaultAppLimit: freePricing?.applicationsPerJob ?? 50,
    defaultVisibilityDays: freePricing?.postLiveDuration ?? 30,
    defaultPlanPrice: freePricing?.price ?? 0,
    totalFreeJobsPosted: counts?.freeTotal || 0,
    paidJobsTotal: counts?.paidTotal || 0,
    paidJobsThisMonth: counts?.paidThisMonth || 0,
  };
}

/**
 * Fetch active (non-deleted, non-managed-HR) recruiters with plan details,
 * summary KPI counts, search & filter, and pagination.
 */
export const findRecruitersForPlanManagement = async ({
  search = "",
  filter = "All",
  page = 1,
  limit = 10,
}) => {
  const now = new Date();
  const deletedIds = await findDeletedRecruiterIds();

  const baseMatch = {
    _id: { $nin: deletedIds },
    isManagedHiringHr: { $ne: true },
    $or: [
      { accountStatus: { $in: ["approved", "verified", "VERIFIED"] } },
      { isCompanyVerified: true },
    ],
  };

  const [recruiters, freePricing] = await Promise.all([
    Recruiter.find(baseMatch)
      .select("+recruiterUniqueId")
      .populate("userId", "email phone")
      .populate(
        "companyId",
        "organizationName industry companySize website location headquartersLocation registrationNumber cinNumber gstNumber"
      )
      .sort({ createdAt: -1 })
      .lean(),
    PricingModel.findOne({ key: "FREE_JOB_POST" }).lean(),
  ]);

  const recruiterIds = recruiters.map((r) => r._id);
  const countsMap = await aggregatePostingCounts(recruiterIds, now);

  const allDtos = recruiters.map((rec) =>
    mapRecruiterToPlanDto(
      rec,
      countsMap.get(String(rec._id)),
      freePricing,
      now
    )
  );

  // 5 KPI summary counts across all active recruiters
  const kpis = {
    totalRecruiters: allDtos.length,
    defaultPlans: allDtos.filter((r) => r.planType === "Default").length,
    activeCustomPlans: allDtos.filter(
      (r) => r.planType === "Custom" && r.customStatusText === "Active"
    ).length,
    expiredCustomPlans: allDtos.filter(
      (r) => r.planType === "Custom" && r.customStatusText === "Expired"
    ).length,
    purchasedPaidServices: allDtos.filter((r) => r.paidJobsTotal > 0).length,
  };

  // Search + filter
  const searchText = String(search || "").trim();
  const filtered = allDtos.filter((rec) => {
    if (
      !matchesRecruiterPlanSearch(
        [
          rec.uniqueId,
          rec.recruiterName,
          rec.companyName,
          rec.email,
          rec.mobile,
        ],
        searchText
      )
    ) {
      return false;
    }

    if (filter === "Default") return rec.planType === "Default";
    if (filter === "ActiveCustom")
      return rec.planType === "Custom" && rec.customStatusText === "Active";
    if (filter === "ExpiredCustom")
      return rec.planType === "Custom" && rec.customStatusText === "Expired";
    if (filter === "Disabled") return rec.planType === "Disabled";
    if (filter === "PaidServices") return rec.paidJobsTotal > 0;
    return true;
  });

  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 10));
  const totalFiltered = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / safeLimit));
  const startIdx = (safePage - 1) * safeLimit;
  const items = filtered.slice(startIdx, startIdx + safeLimit);

  return {
    items,
    kpis,
    defaults: {
      freeLimitPerMonth: freePricing?.jobPostsPerMonth ?? 5,
      applicationLimitPerJob: freePricing?.applicationsPerJob ?? 50,
    },
    pagination: {
      page: safePage,
      limit: safeLimit,
      total: totalFiltered,
      totalAll: allDtos.length,
      totalPages,
    },
  };
};

/**
 * Fetch a single recruiter's plan management details by Mongo _id.
 */
export const findRecruiterPlanById = async (recruiterId) => {
  if (!mongoose.Types.ObjectId.isValid(recruiterId)) {
    return null;
  }

  const now = new Date();
  const [rec, freePricing] = await Promise.all([
    Recruiter.findById(recruiterId)
      .select("+recruiterUniqueId")
      .populate("userId", "email phone")
      .populate(
        "companyId",
        "organizationName industry companySize website location headquartersLocation registrationNumber cinNumber gstNumber"
      )
      .lean(),
    PricingModel.findOne({ key: "FREE_JOB_POST" }).lean(),
  ]);

  if (!rec) return null;

  const countsMap = await aggregatePostingCounts([rec._id], now);
  return mapRecruiterToPlanDto(
    rec,
    countsMap.get(String(rec._id)),
    freePricing,
    now
  );
};

/**
 * Update a recruiter's planConfig by Mongo _id.
 */
export const updateRecruiterPlanById = async (recruiterId, payload) => {
  if (!mongoose.Types.ObjectId.isValid(recruiterId)) {
    return null;
  }

  const updateFields = {
    "planConfig.planType": payload.planType,
  };

  if (payload.autoDowngrade !== undefined) {
    updateFields["planConfig.autoDowngrade"] = Boolean(payload.autoDowngrade);
  }

  if (payload.planType === "Custom") {
    updateFields["planConfig.customFreeLimit"] = Number(payload.customFreeLimit);
    updateFields["planConfig.customValidFrom"] = new Date(
      payload.customValidFrom
    );
    updateFields["planConfig.customValidTo"] = new Date(payload.customValidTo);
    updateFields["planConfig.customAppLimitType"] =
      payload.customAppLimitType || "Number";
    if ((payload.customAppLimitType || "Number") === "Number") {
      updateFields["planConfig.customAppLimitNumber"] = Number(
        payload.customAppLimitNumber
      );
    }
    if (payload.customVisibilityDays !== undefined) {
      updateFields["planConfig.customVisibilityDays"] = Number(
        payload.customVisibilityDays
      );
    }
    if (payload.customPlanPrice !== undefined) {
      updateFields["planConfig.customPlanPrice"] = Number(
        payload.customPlanPrice
      );
    }
    updateFields["planConfig.customStatus"] = payload.customStatus || "Active";
  }

  const updated = await Recruiter.findByIdAndUpdate(
    recruiterId,
    { $set: updateFields },
    { new: true, runValidators: true }
  );

  if (!updated) return null;
  return findRecruiterPlanById(recruiterId);
};
