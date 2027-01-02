import Job, { JOB_POSTED_BY_TYPES, JOB_STATUS } from "../../../job/models/job.model.js";
import Internship, {
  INTERNSHIP_POSTED_BY_TYPES,
  INTERNSHIP_STATUS,
} from "../../../internship/models/internship.model.js";
import Application from "../../../application/models/application.model.js";
import { sanitizeIdNumberForDisplay } from "../../../recruiter/helper/governmentId.helper.js";
import { resolveCanonicalRecruiterId } from "../../../recruiter/helper/recruiterId.helper.js";
import { formatWorkModeDisplay } from "../../../../helpers/workMode.helper.js";

const buildJobVacancyMatch = (now = new Date()) => ({
  status: JOB_STATUS.PUBLISHED,
  $or: [
    { applicationEndDate: null },
    { applicationEndDate: { $exists: false } },
    { applicationEndDate: { $gte: now } },
  ],
});

const buildInternshipVacancyMatch = (now = new Date()) => ({
  status: INTERNSHIP_STATUS.PUBLISHED,
  isActive: true,
  applicationDeadline: { $gte: now },
});

export const buildJobVacancyPipeline = (now = new Date()) => [
  { $match: buildJobVacancyMatch(now) },
  {
    $group: {
      _id: null,
      totalOpenings: {
        $sum: "$numberOfOpenings",
      },
      totalVacancies: {
        $sum: 1,
      },
    },
  },
];

export const buildInternshipVacancyPipeline = (now = new Date()) => [
  { $match: buildInternshipVacancyMatch(now) },
  {
    $group: {
      _id: null,
      totalOpenings: {
        $sum: "$numberOfOpenings",
      },
      totalVacancies: {
        $sum: 1,
      },
    },
  },
];

const getAggregateTotals = (rows) => {
  const row = rows?.[0];
  return {
    totalOpenings: Number.isFinite(row?.totalOpenings) ? row.totalOpenings : 0,
    totalVacancies: Number.isFinite(row?.totalVacancies) ? row.totalVacancies : 0,
  };
};

export const getVacancySummary = async () => {
  const now = new Date();
  const [jobRows, internshipRows] = await Promise.all([
    Job.aggregate(buildJobVacancyPipeline(now)),
    Internship.aggregate(buildInternshipVacancyPipeline(now)),
  ]);

  const jobs = getAggregateTotals(jobRows);
  const internships = getAggregateTotals(internshipRows);

  return {
    totalOpenings: jobs.totalOpenings + internships.totalOpenings,
    totalVacancies: jobs.totalVacancies + internships.totalVacancies,
  };
};

const isPremiumOpportunity = (doc) => {
  const recruiter = doc?.recruiterId && typeof doc.recruiterId === "object" ? doc.recruiterId : {};
  const plan = String(doc?.plan || "").toUpperCase();
  const postingPlan = String(doc?.postingPlan || "").toUpperCase();
  return (
    doc?.isManaged === true ||
    recruiter.isManagedHiringHr === true ||
    recruiter.isAdminManaged === true ||
    Boolean(recruiter.managedHiringHrId) ||
    doc?.badge === "Managed by Hireshala" ||
    doc?.postedByType === JOB_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA ||
    doc?.postedByType === INTERNSHIP_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA ||
    Boolean(doc?.isPaid) ||
    plan === "PREMIUM" ||
    postingPlan === "PREMIUM"
  );
};

const formatDisplayDate = (value, fallback = "—") => {
  if (!value) return fallback;
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return fallback;
  return dt.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const toRawDateOnly = (value) => {
  if (!value) return "";
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toISOString().slice(0, 10);
};

const formatWorkMode = (mode, workModes) =>
  formatWorkModeDisplay(mode, workModes) || "On-site";

const formatLocationText = (location, fallback = "—") => {
  if (!location) return fallback;
  if (typeof location === "string") return location.trim() || fallback;
  const parts = [location.city, location.state].filter(Boolean);
  if (parts.length > 0) return parts.join(", ");
  return location.country || location.address || fallback;
};

const toLpaNumber = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return null;
  const lpa = num >= 1000 ? num / 100000 : num;
  return Number(lpa.toFixed(2));
};

const formatJobCtc = (pkg) => {
  if (!pkg || pkg.isNotDisclosed) return { ctc: "Not Disclosed", ctcVal: null };
  const minLpa = toLpaNumber(pkg.minCTC);
  const maxLpa = toLpaNumber(pkg.maxCTC);
  if (minLpa == null && maxLpa == null) return { ctc: "Not Disclosed", ctcVal: null };
  if (minLpa != null && maxLpa != null && minLpa !== maxLpa) {
    return { ctc: `${minLpa} - ${maxLpa} LPA`, ctcVal: minLpa };
  }
  const single = minLpa ?? maxLpa;
  return { ctc: `${single} LPA`, ctcVal: single };
};

const formatInternshipStipend = (stipend, internshipType) => {
  if (String(internshipType || "").toLowerCase() === "unpaid") {
    return { ctc: "Unpaid", ctcVal: null };
  }
  if (!stipend || typeof stipend !== "object") {
    return { ctc: "Not Disclosed", ctcVal: null };
  }
  const minVal = stipend.min != null ? Number(stipend.min) : null;
  const maxVal = stipend.max != null ? Number(stipend.max) : null;
  if (minVal === 0 && (maxVal === 0 || maxVal == null)) {
    return { ctc: "Unpaid", ctcVal: null };
  }
  if (Number.isFinite(minVal) && Number.isFinite(maxVal) && minVal !== maxVal) {
    return {
      ctc: `₹${minVal.toLocaleString("en-IN")} - ₹${maxVal.toLocaleString("en-IN")}/month`,
      ctcVal: null,
    };
  }
  const single = Number.isFinite(minVal) ? minVal : maxVal;
  if (Number.isFinite(single) && single > 0) {
    return { ctc: `₹${single.toLocaleString("en-IN")}/month`, ctcVal: null };
  }
  return { ctc: "Not Disclosed", ctcVal: null };
};

const parseExperienceFields = (experience, isInternship = false) => {
  if (isInternship) {
    return {
      freshersOrExperienced: "Freshers can apply",
      minExperience: "Fresher",
      minExpNum: 0,
      maxExpNum: 0,
    };
  }

  const label = String(experience || "").trim() || "Fresher";
  const lower = label.toLowerCase();
  if (!label || lower.includes("fresher")) {
    return {
      freshersOrExperienced: "Freshers can apply",
      minExperience: label,
      minExpNum: 0,
      maxExpNum: 0,
    };
  }

  const numbers = label.match(/\d+(?:\.\d+)?/g)?.map(Number) || [];
  const minExpNum = numbers[0] ?? 0;
  const maxExpNum =
    numbers.length >= 2 ? numbers[1] : label.includes("+") ? 30 : minExpNum;
  const freshersOrExperienced =
    minExpNum <= 0 ? "Freshers can apply" : "Only experienced";

  return { freshersOrExperienced, minExperience: label, minExpNum, maxExpNum };
};

const joinTextList = (value, fallback = "—") => {
  if (Array.isArray(value)) {
    const cleaned = value.map((item) => String(item || "").trim()).filter(Boolean);
    return cleaned.length > 0 ? cleaned.join(", ") : fallback;
  }
  const str = String(value || "").trim();
  return str || fallback;
};

const firstNonEmptyText = (...candidates) => {
  for (const candidate of candidates) {
    const text = joinTextList(candidate, "");
    if (text) return text;
  }
  return "—";
};

const buildRecruiterCompanyFields = (doc, locationText) => {
  const company = doc?.companyId && typeof doc.companyId === "object" ? doc.companyId : {};
  const recruiter = doc?.recruiterId && typeof doc.recruiterId === "object" ? doc.recruiterId : {};

  const companyName = company.organizationName || recruiter.companyName || "-";
  const recruiterName =
    [recruiter.firstName, recruiter.lastName].filter(Boolean).join(" ").trim() ||
    recruiter.companyName ||
    "-";
  const safeIdNumber = sanitizeIdNumberForDisplay(
    recruiter.governmentIdType || recruiter.idProofType,
    recruiter.idNumber,
  );
  const recruiterId = resolveCanonicalRecruiterId(recruiter, { fallback: "-" });

  return {
    companyName,
    companyType: company.companyType || company.industry || "-",
    recruiterName,
    recruiterId,
    recruiterEmail: recruiter.personalEmail || doc.contactEmail || recruiter.companyEmail || "-",
    recruiterMobile: recruiter.contactNumber || recruiter.contactNo || "-",
    recruiterWhatsApp: recruiter.whatsappNumber || recruiter.whatsappNo || "-",
    recruiterDesignation: recruiter.designation || "-",
    employeeId: recruiter.employeeId || safeIdNumber || recruiter.managedHiringHrId || "-",
    recruiterLocation: recruiter.workLocation || recruiter.location || locationText || "-",
    companyEmail: company.officialEmail || recruiter.companyEmail || "-",
    companyContact: company.contactNumber || recruiter.contactNo || "-",
    companyWebsite: company.website || recruiter.website || "",
    companyLinkedIn: company.linkedin || recruiter.linkedinUrl || "",
    companyInstagram: company.instagram || "",
    yearFounded: company.yearFounded || "-",
    headquarters: company.headquartersLocation || company.location || "-",
    companyAddress: company.fullAddress || company.location || "-",
  };
};

const mapOpportunityToVacancy = (doc, isInternship, applicationCountMap) => {
  const id = String(doc._id);
  const isPremium = isPremiumOpportunity(doc);
  const category = isPremium ? "Premium Opportunity" : isInternship ? "Internship" : "Job";
  const location = formatLocationText(doc.location);
  const expFields = parseExperienceFields(doc.experience, isInternship);
  const compFields = isInternship
    ? formatInternshipStipend(doc.stipend, doc.internshipType)
    : formatJobCtc(doc.package);
  const postedTimestamp = doc.publishedAt || doc.createdAt || null;
  const closingTimestamp = isInternship ? doc.applicationDeadline : doc.applicationEndDate;
  const totalApplications = applicationCountMap.has(id)
    ? applicationCountMap.get(id)
    : Number(doc.applicationCount) || 0;
  const relFields = buildRecruiterCompanyFields(doc, location);
  const publicIdentifier = doc.slug || id;
  const publicJobPath = isPremium
    ? `/premium-opportunities/${isInternship ? "internship" : "job"}/${publicIdentifier}`
    : isInternship
      ? `/internships/${publicIdentifier}`
      : `/jobs/${publicIdentifier}`;

  return {
    id,
    slug: doc.slug || undefined,
    isManaged: isPremium,
    opportunityKind: isInternship ? "INTERNSHIP" : "JOB",
    jobId: isInternship
      ? doc.internshipId || `INT-${id.slice(-6).toUpperCase()}`
      : doc.jobId || `JOB-${id.slice(-6).toUpperCase()}`,
    profile: doc.title || "—",
    ...expFields,
    ...compFields,
    category,
    numberOfOpenings: Math.max(0, Number(doc.numberOfOpenings) || 0),
    totalApplications,
    postedDate: formatDisplayDate(postedTimestamp),
    rawPostedDate: toRawDateOnly(postedTimestamp),
    closingDate: closingTimestamp ? formatDisplayDate(closingTimestamp) : "Open",
    location,
    workMode: formatWorkMode(doc.workMode, doc.workModes),
    jobUrl: publicJobPath,
    description: doc.aboutTheRole || doc.aboutRole || "—",
    qualification: isInternship
      ? firstNonEmptyText(doc.preferredQualification, doc.eligibility, doc.requirements)
      : firstNonEmptyText(doc.preferredQualifications, doc.eligibility, doc.requirements),
    skills: joinTextList(doc.skills),
    ...relFields,
    _sortTs: postedTimestamp ? new Date(postedTimestamp).getTime() : 0,
  };
};

const fetchApplicationCountMap = async (jobIds, internshipIds) => {
  const matchOr = [];
  if (jobIds.length > 0) matchOr.push({ jobId: { $in: jobIds } });
  if (internshipIds.length > 0) matchOr.push({ internshipId: { $in: internshipIds } });
  if (matchOr.length === 0) return new Map();

  const rows = await Application.aggregate([
    { $match: { $or: matchOr } },
    {
      $group: {
        _id: { $ifNull: ["$jobId", "$internshipId"] },
        count: { $sum: 1 },
      },
    },
  ]);

  const map = new Map();
  for (const row of rows || []) {
    if (row?._id) map.set(String(row._id), Number(row.count) || 0);
  }
  return map;
};

const VACANCY_COMPANY_SELECT =
  "organizationName companyType industry officialEmail contactNumber website linkedin instagram yearFounded headquartersLocation location fullAddress";
const VACANCY_RECRUITER_SELECT =
  "isManagedHiringHr isAdminManaged managedHiringHrId +recruiterUniqueId companyName firstName lastName governmentIdType idProofType idNumber employeeId personalEmail companyEmail contactNumber contactNo whatsappNumber whatsappNo designation workLocation location website linkedinUrl";
const VACANCY_JOB_SELECT =
  "_id slug jobId isManaged badge postedByType isPaid plan postingPlan title experience location publishedAt createdAt applicationCount numberOfOpenings workMode workModes eligibility requirements skills contactEmail package applicationEndDate aboutTheRole preferredQualifications companyId recruiterId";
const VACANCY_INTERNSHIP_SELECT =
  "_id slug internshipId isManaged badge postedByType isPaid plan postingPlan title experience location publishedAt createdAt applicationCount numberOfOpenings workMode workModes eligibility requirements skills contactEmail stipend internshipType applicationDeadline aboutRole preferredQualification companyId recruiterId";

const withOptionalSelect = (query, fields) =>
  query && typeof query.select === "function" ? query.select(fields) : query;

export const getVacanciesList = async (now = new Date()) => {
  const [jobs, internships] = await Promise.all([
    withOptionalSelect(Job.find(buildJobVacancyMatch(now)), VACANCY_JOB_SELECT)
      .populate("companyId", VACANCY_COMPANY_SELECT)
      .populate("recruiterId", VACANCY_RECRUITER_SELECT)
      .lean(),
    withOptionalSelect(
      Internship.find(buildInternshipVacancyMatch(now)),
      VACANCY_INTERNSHIP_SELECT
    )
      .populate("companyId", VACANCY_COMPANY_SELECT)
      .populate("recruiterId", VACANCY_RECRUITER_SELECT)
      .lean(),
  ]);

  const jobList = Array.isArray(jobs) ? jobs : [];
  const internshipList = Array.isArray(internships) ? internships : [];
  const applicationCountMap = await fetchApplicationCountMap(
    jobList.map((j) => j._id).filter(Boolean),
    internshipList.map((i) => i._id).filter(Boolean)
  );

  const combined = [
    ...jobList.map((doc) => mapOpportunityToVacancy(doc, false, applicationCountMap)),
    ...internshipList.map((doc) => mapOpportunityToVacancy(doc, true, applicationCountMap)),
  ]
    .sort((a, b) => b._sortTs - a._sortTs)
    .map(({ _sortTs, ...item }, index) => ({ sNo: index + 1, ...item }));

  const stats = {
    totalOpenings: 0,
    totalVacancies: combined.length,
    jobOpenings: 0,
    internshipOpenings: 0,
    premiumOpenings: 0,
    activeJobs: 0,
    activeInternships: 0,
    activePremium: 0,
  };

  for (const item of combined) {
    stats.totalOpenings += item.numberOfOpenings;
    if (item.category === "Job") {
      stats.jobOpenings += item.numberOfOpenings;
      stats.activeJobs += 1;
    } else if (item.category === "Internship") {
      stats.internshipOpenings += item.numberOfOpenings;
      stats.activeInternships += 1;
    } else if (item.category === "Premium Opportunity") {
      stats.premiumOpenings += item.numberOfOpenings;
      stats.activePremium += 1;
    }
  }

  return {
    summary: {
      totalOpenings: stats.totalOpenings,
      totalVacancies: stats.totalVacancies,
    },
    stats,
    vacancies: combined,
  };
};
