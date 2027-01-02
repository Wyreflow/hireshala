import mongoose from "mongoose";
import Job, { JOB_STATUS, JOB_POSTED_BY_TYPES } from "../../job/models/job.model.js";
import Internship, { INTERNSHIP_STATUS, INTERNSHIP_POSTED_BY_TYPES } from "../../internship/models/internship.model.js";
import ApiError from "../../../utils/apiError.util.js";
import {
  deleteAdminJobService,
  updateJobStatusService,
} from "../job-management/services/job-management.service.js";
import {
  deleteAdminInternshipService,
  updateAdminInternshipStatusService,
} from "../internship-list/services/internship-list.service.js";
import Application from "../../application/models/application.model.js";
import Interview from "../../interview/models/interview.model.js";
import Recruiter from "../../recruiter/models/recruiter.model.js";
import { resolveCanonicalRecruiterId } from "../../recruiter/helper/recruiterId.helper.js";
import { buildSafeRegex } from "../../../utils/regex.util.js";
import {
  buildPremiumOpportunityIdMap,
  htmlToPlainText,
  isPremiumRecord,
} from "./premium-opportunities.helpers.js";

const normalizeTypeFilter = (value) => {
  const normalized = String(value || "").trim().toLowerCase();
  if (!normalized || normalized === "all" || normalized === "all types") return "All";
  if (normalized === "job" || normalized === "jobs") return "Job";
  if (normalized === "internship" || normalized === "internships") return "Internship";
  return String(value).trim();
};

const normalizeStatusFilter = (value) => {
  const normalized = String(value || "").trim().toLowerCase();
  if (!normalized || normalized === "all" || normalized === "all status") return "All";
  if (normalized === "active") return "Active";
  if (normalized === "inactive") return "Inactive";
  return String(value).trim();
};

const getTimestamp = (value) => {
  if (!value) return 0;
  const ms = new Date(value).getTime();
  return Number.isNaN(ms) ? 0 : ms;
};

export { isPremiumRecord };

export const buildPremiumOpportunityMongoFilter = (managedRecruiterIds = []) => {
  const orClauses = [
    { isManaged: true },
    { badge: "Managed by Hireshala" },
    { postedByType: JOB_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA },
    { postedByType: INTERNSHIP_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA },
  ];
  if (Array.isArray(managedRecruiterIds) && managedRecruiterIds.length > 0) {
    orClauses.push({ recruiterId: { $in: managedRecruiterIds } });
  }
  return { $or: orClauses };
};

const canUseLivePremiumFilter = () =>
  mongoose.connection?.readyState === 1 && !Job.find?.mock && !Internship.find?.mock;

const recruiterDisplayId = (recruiter) =>
  resolveCanonicalRecruiterId(recruiter);

const formatDate = (date) => {
  if (!date) return "";
  const value = new Date(date);
  if (Number.isNaN(value.getTime())) return "";
  return value.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const formatLocation = (record, type) => {
  if (type === "Job") {
    const location = record.location || {};
    return [location.city, location.state, location.country].filter(Boolean).join(", ");
  }
  return record.location || "";
};

const activeStatus = (record, type) => {
  if (type === "Job") {
    if (record.status !== JOB_STATUS.PUBLISHED) return "Inactive";
    if (record.applicationEndDate && new Date(record.applicationEndDate) < new Date()) return "Inactive";
  } else {
    if (record.status !== INTERNSHIP_STATUS.PUBLISHED) return "Inactive";
    if (record.applicationDeadline && new Date(record.applicationDeadline) < new Date()) return "Inactive";
  }
  return "Active";
};

const PREMIUM_RECRUITER_SELECT =
  "isManagedHiringHr isAdminManaged managedHiringHrId governmentIdType idProofType idNumber recruiterUniqueId employeeId firstName lastName companyName contactNumber contactNo whatsappNumber whatsappNo companyEmail personalEmail";
const PREMIUM_JOB_SELECT =
  "_id jobId isManaged badge postedByType postingPlan plan status isDeleted applicationEndDate publishedAt createdAt title location package numberOfOpenings aboutTheRole recruiterId companyId";
const PREMIUM_INTERNSHIP_SELECT =
  "_id internshipId isManaged badge postedByType postingPlan plan status isDeleted applicationDeadline publishedAt createdAt title location stipend numberOfOpenings aboutRole recruiterId companyId";

const withOptionalSelect = (query, fields) =>
  query && typeof query.select === "function" ? query.select(fields) : query;

export const getPremiumOpportunitiesService = async (query = {}) => {
  let opportunityFilter = {};
  if (canUseLivePremiumFilter()) {
    const managedRecruiters = await Recruiter.find({
      $or: [
        { isManagedHiringHr: true },
        { isAdminManaged: true },
        { managedHiringHrId: { $exists: true, $nin: [null, "", false, 0] } },
      ],
    })
      .select("_id")
      .lean();
    const managedRecruiterIds = managedRecruiters.map((r) => r._id).filter(Boolean);
    opportunityFilter = buildPremiumOpportunityMongoFilter(managedRecruiterIds);
  }

  const [jobs, internships] = await Promise.all([
    withOptionalSelect(Job.find(opportunityFilter), PREMIUM_JOB_SELECT)
      .populate("recruiterId", PREMIUM_RECRUITER_SELECT)
      .populate("companyId", "organizationName")
      .lean(),
    withOptionalSelect(Internship.find(opportunityFilter), PREMIUM_INTERNSHIP_SELECT)
      .populate("recruiterId", PREMIUM_RECRUITER_SELECT)
      .populate("companyId", "organizationName")
      .lean(),
  ]);

  const records = [];
  for (const job of jobs) {
    if (job.status === JOB_STATUS.DELETED || job.isDeleted === true) continue;
    if (isPremiumRecord(job)) records.push({ type: "Job", record: job });
  }
  for (const internship of internships) {
    if (internship.status === INTERNSHIP_STATUS.DELETED || internship.isDeleted === true) continue;
    if (isPremiumRecord(internship)) records.push({ type: "Internship", record: internship });
  }

  const jobIds = records.filter((item) => item.type === "Job").map((item) => item.record._id).filter(Boolean);
  const internshipIds = records.filter((item) => item.type === "Internship").map((item) => item.record._id).filter(Boolean);
  const applicationMatch = [];
  if (jobIds.length) applicationMatch.push({ jobId: { $in: jobIds } });
  if (internshipIds.length) applicationMatch.push({ internshipId: { $in: internshipIds } });

  const [applicationMetrics, interviewMetrics] = await Promise.all([
    applicationMatch.length
      ? Application.aggregate([
          { $match: { $or: applicationMatch } },
          { $group: {
            _id: {
              opportunityId: { $ifNull: ["$jobId", "$internshipId"] },
              date: {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: { $ifNull: ["$appliedAt", "$createdAt"] },
                },
              },
            },
            count: { $sum: 1 },
          } },
        ])
      : [],
    (jobIds.length || internshipIds.length)
      ? Interview.aggregate([
          { $match: { $or: [
            ...(jobIds.length ? [{ jobId: { $in: jobIds } }] : []),
            ...(internshipIds.length ? [{ internshipId: { $in: internshipIds } }] : []),
          ] } },
          { $group: {
            _id: { opportunityId: { $ifNull: ["$jobId", "$internshipId"] } },
            pending: { $sum: { $cond: [{ $in: ["$status", ["UPCOMING", "RESCHEDULED"]] }, 1, 0] } },
            completed: { $sum: { $cond: [{ $eq: ["$status", "COMPLETED"] }, 1, 0] } },
          } },
        ])
      : [],
  ]);

  const now = new Date();
  const todayKey = now.toISOString().slice(0, 10);
  const monthKey = todayKey.slice(0, 7);
  const applicationMap = new Map();

  for (const metric of applicationMetrics) {
    const opportunityId = String(metric._id.opportunityId);
    const current = applicationMap.get(opportunityId) || { total: 0, today: 0, month: 0 };
    current.total += metric.count;
    if (metric._id.date === todayKey) current.today += metric.count;
    if (metric._id.date?.startsWith(monthKey)) current.month += metric.count;
    applicationMap.set(opportunityId, current);
  }

  const interviewMap = new Map();
  for (const metric of interviewMetrics) {
    interviewMap.set(String(metric._id.opportunityId), {
      pending: metric.pending || 0,
      completed: metric.completed || 0,
    });
  }

  const premiumOpportunityIds = buildPremiumOpportunityIdMap(records);

  const allOpportunities = records.map(({ type, record }) => {
    const recruiter = record.recruiterId || {};
    const company = record.companyId || {};
    const app = applicationMap.get(String(record._id)) || { total: 0, today: 0, month: 0 };
    const interview = interviewMap.get(String(record._id)) || { pending: 0, completed: 0 };
    const rawPostedDate = record.publishedAt || record.createdAt || null;

    const canonicalJobId =
      type === "Internship"
        ? record.internshipId || record.jobId
        : record.jobId || record.internshipId;

    return {
      id: String(record._id),
      jobId: canonicalJobId || premiumOpportunityIds.get(String(record._id)),
      profile: record.title,
      type,
      recruiterName: `${recruiter.firstName || ""} ${recruiter.lastName || ""}`.trim() || recruiter.companyName || "Recruiter",
      recruiterId: recruiterDisplayId(recruiter),
      mobile: recruiter.contactNumber || recruiter.contactNo || recruiter.whatsappNumber || recruiter.whatsappNo || "",
      email: recruiter.companyEmail || recruiter.personalEmail || "",
      postedDate: formatDate(rawPostedDate),
      rawPostedDate,
      totalApplications: app.total,
      today: app.today,
      thisMonth: app.month,
      pendingInterviews: interview.pending,
      completedInterviews: interview.completed,
      status: activeStatus(record, type),
      companyName: company.organizationName || recruiter.companyName || "",
      location: formatLocation(record, type),
      stipendSalary: type === "Internship"
        ? `${record.stipend?.min || 0}${record.stipend?.max ? ` - ${record.stipend.max}` : ""}`
        : record.package?.isNotDisclosed
          ? "Not disclosed"
          : `${record.package?.minCTC || 0}${record.package?.maxCTC ? ` - ${record.package.maxCTC}` : ""}`,
      openings: record.numberOfOpenings || 0,
      description: htmlToPlainText(
        type === "Job" ? record.aboutTheRole || "" : record.aboutRole || ""
      ),
    };
  });

  const typeFilter = normalizeTypeFilter(query.type);
  const statusFilter = normalizeStatusFilter(query.status);
  const searchRegex = buildSafeRegex(query.search);

  const tabScopedOpportunities =
    typeFilter !== "All"
      ? allOpportunities.filter((item) => item.type === typeFilter)
      : allOpportunities;

  let opportunities = tabScopedOpportunities;
  if (searchRegex) {
    opportunities = opportunities.filter((item) =>
      [item.jobId, item.id, item.profile, item.recruiterName, item.recruiterId, item.email, item.mobile]
        .some((value) => searchRegex.test(String(value || "")))
    );
  }
  if (statusFilter !== "All") {
    opportunities = opportunities.filter((item) => item.status === statusFilter);
  }

  opportunities = [...opportunities].sort((a, b) => {
    const diff = getTimestamp(b.rawPostedDate) - getTimestamp(a.rawPostedDate);
    if (diff !== 0) return diff;
    return b.id.localeCompare(a.id);
  });

  const stats = {
    totalOpportunities: tabScopedOpportunities.length,
    thisMonth: tabScopedOpportunities.filter((item) => {
      if (!item.rawPostedDate) return false;
      const date = new Date(item.rawPostedDate);
      return !Number.isNaN(date.getTime()) && date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
    }).length,
    thisYear: tabScopedOpportunities.filter((item) => {
      if (!item.rawPostedDate) return false;
      const date = new Date(item.rawPostedDate);
      return !Number.isNaN(date.getTime()) && date.getFullYear() === now.getFullYear();
    }).length,
    active: tabScopedOpportunities.filter((item) => item.status === "Active").length,
    inactive: tabScopedOpportunities.filter((item) => item.status === "Inactive").length,
    totalApplications: tabScopedOpportunities.reduce((sum, item) => sum + item.totalApplications, 0),
  };

  const page = Math.max(Number(query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(query.limit) || 10, 1), 100);
  const start = (page - 1) * limit;
  const paginated = opportunities.slice(start, start + limit);

  return {
    stats,
    opportunities: paginated,
    pagination: {
      page,
      limit,
      total: opportunities.length,
      totalPages: Math.max(Math.ceil(opportunities.length / limit), 1),
    },
  };
};

export const updatePremiumOpportunityStatusService = async ({
  type,
  id,
  status,
  reason = "",
  adminUserId = null,
}) => {
  if (!mongoose.isValidObjectId(id)) {
    throw new ApiError(400, "Invalid opportunity ID");
  }

  const normalizedType = String(type || "").trim().toLowerCase();
  const isJob = normalizedType === "job" || normalizedType === "jobs";
  const isInternship =
    normalizedType === "internship" || normalizedType === "internships";
  if (!isJob && !isInternship) {
    throw new ApiError(
      400,
      "Invalid opportunity type. Expected 'job' or 'internship'."
    );
  }

  const normalizedStatus = String(status || "").trim().toUpperCase();
  let targetBackendStatus = null;
  if (normalizedStatus === "ACTIVE" || normalizedStatus === "PUBLISHED") {
    targetBackendStatus = isJob
      ? JOB_STATUS.PUBLISHED
      : INTERNSHIP_STATUS.PUBLISHED;
  } else if (normalizedStatus === "INACTIVE" || normalizedStatus === "CLOSED") {
    targetBackendStatus = isJob ? JOB_STATUS.CLOSED : INTERNSHIP_STATUS.CLOSED;
  }

  if (!targetBackendStatus) {
    throw new ApiError(400, "Invalid status. Expected 'Active' or 'Inactive'.");
  }

  const updated = isJob
    ? await updateJobStatusService(id, targetBackendStatus, {
        reason,
        adminUserId,
      })
    : await updateAdminInternshipStatusService(id, targetBackendStatus, {
        reason,
        adminUserId,
      });

  return {
    id: String(updated?._id || id),
    type: isJob ? "Job" : "Internship",
    status: activeStatus(updated || { status: targetBackendStatus }, isJob ? "Job" : "Internship"),
    rawStatus: updated?.status || targetBackendStatus,
  };
};

export const deletePremiumOpportunityService = async ({
  type,
  id,
  reason,
  adminUserId = null,
}) => {
  if (!mongoose.isValidObjectId(id)) {
    throw new ApiError(400, "Invalid opportunity ID");
  }

  const normalizedType = String(type || "").trim().toLowerCase();
  if (normalizedType === "job" || normalizedType === "jobs") {
    return await deleteAdminJobService(id, reason, adminUserId);
  }
  if (normalizedType === "internship" || normalizedType === "internships") {
    return await deleteAdminInternshipService(id, reason, adminUserId);
  }

  throw new ApiError(400, "Invalid opportunity type. Expected 'job' or 'internship'.");
};
