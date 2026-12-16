import Job, { JOB_STATUS, JOB_POSTED_BY_TYPES } from "../../job/models/job.model.js";
import Internship, { INTERNSHIP_STATUS, INTERNSHIP_POSTED_BY_TYPES } from "../../internship/models/internship.model.js";
import Application from "../../application/models/application.model.js";
import Interview from "../../interview/models/interview.model.js";

const escapeRegex = (value) => String(value || "").trim().replace(/[.*+?{}()[\]\\/]/g, "\\$&");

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

const isPremiumRecord = (record) => {
  const recruiter = record.recruiterId && typeof record.recruiterId === "object" ? record.recruiterId : {};
  return (
    record.isManaged === true ||
    recruiter.isManagedHiringHr === true ||
    recruiter.isAdminManaged === true ||
    Boolean(recruiter.managedHiringHrId) ||
    record.badge === "Managed by Hireshala" ||
    record.postedByType === JOB_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA ||
    record.postedByType === INTERNSHIP_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA ||
    String(record.postingPlan || "").toUpperCase() === "PREMIUM" ||
    String(record.plan || "").toUpperCase() === "PREMIUM"
  );
};

const recruiterDisplayId = (recruiter) => {
  const candidates = [
    recruiter?.recruiterUniqueId,
    recruiter?.managedHiringHrId,
    recruiter?.employeeId,
    recruiter?.idNumber,
  ];
  const validId = candidates.find(
    (val) => typeof val === "string" && val.trim() !== "" && !val.includes("@")
  );
  if (validId) return validId.trim();

  const rawId = String(recruiter?._id || "");
  if (!rawId) return "";
  if (
    recruiter?.isManagedHiringHr === true ||
    recruiter?.isAdminManaged === true
  ) {
    return `HR-${rawId.slice(-4).toUpperCase()}`;
  }
  return rawId;
};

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

export const getPremiumOpportunitiesService = async (query = {}) => {
  const [jobs, internships] = await Promise.all([
    Job.find({}).populate("recruiterId").populate("companyId").lean(),
    Internship.find({}).populate("recruiterId").populate("companyId").lean(),
  ]);

  const records = [];
  for (const job of jobs) {
    if (isPremiumRecord(job)) records.push({ type: "Job", record: job });
  }
  for (const internship of internships) {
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

  // Assign deterministic sequential display IDs (HSPO1, HSPO2, ...) oldest-first
  // so IDs remain stable regardless of tab, filter, sort, or page.
  const orderedRecords = [...records].sort((a, b) => {
    const timeDiff =
      getTimestamp(a.record.createdAt || a.record.publishedAt) -
      getTimestamp(b.record.createdAt || b.record.publishedAt);
    if (timeDiff !== 0) return timeDiff;
    return String(a.record._id || "").localeCompare(String(b.record._id || ""));
  });

  const allOpportunities = orderedRecords.map(({ type, record }, index) => {
    const recruiter = record.recruiterId || {};
    const company = record.companyId || {};
    const app = applicationMap.get(String(record._id)) || { total: 0, today: 0, month: 0 };
    const interview = interviewMap.get(String(record._id)) || { pending: 0, completed: 0 };
    const rawPostedDate = record.publishedAt || record.createdAt || null;

    return {
      id: String(record._id),
      jobId: `HSPO${index + 1}`,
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
      description: type === "Job" ? record.aboutTheRole || "" : record.aboutRole || "",
    };
  });

  const typeFilter = normalizeTypeFilter(query.type);
  const statusFilter = normalizeStatusFilter(query.status);
  const search = escapeRegex(query.search);

  const tabScopedOpportunities =
    typeFilter !== "All"
      ? allOpportunities.filter((item) => item.type === typeFilter)
      : allOpportunities;

  let opportunities = tabScopedOpportunities;
  if (search) {
    const searchRegex = new RegExp(search, "i");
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
