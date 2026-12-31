import { formatWorkMode } from "./opportunityFormatter";

/**
 * Small helpers shared by the admin pages that map backend records to what the UI reads
 * (Posted Jobs, Posted Internships and Recruiter Accounts).
 */

export const pad = (n) => String(n).padStart(2, "0");

/**
 * Format a date-like value as YYYY-MM-DD in local time.
 * Returns an empty string for a missing or invalid value.
 */
export const toDateOnly = (value) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/**
 * Own-property lookup, so inherited keys such as "constructor" or "__proto__"
 * never match. Returns null when the key is not present.
 */
export const lookup = (map, key) => (Object.hasOwn(map, key) ? map[key] : null);

/**
 * Resolve an opportunity's openings count for display or CSV export,
 * supporting both mapped (`openings`) and raw (`numberOfOpenings`) fields while preserving 0.
 */
export const formatOpenings = (item) => item?.openings ?? item?.numberOfOpenings ?? "-";

/**
 * Build the shared CSV column header list for admin job and internship tables.
 */
export const buildOpportunityCsvHeaders = ({
  profileHeader,
  compensationHeader,
  includePostType = false,
  postTypePosition = "afterLocation",
}) => {
  const afterId = includePostType && postTypePosition === "afterId";
  return [
    "S.NO",
    profileHeader,
    "UNIQUE ID",
    ...(afterId ? ["POST TYPE"] : []),
    "COMPANY",
    "RECRUITER NAME",
    "RECRUITER ID",
    "EMAIL ID",
    "MOBILE NO",
    compensationHeader,
    "NO. OF OPENINGS",
    "WORK MODE",
    "LOCATION",
    ...(includePostType && !afterId ? ["POST TYPE"] : []),
    "DATE POSTED",
    "STATUS",
    "TOTAL APPLICATIONS",
    "SELECTED",
    "REJECTED",
    "PENDING INTERVIEW",
  ];
};

/**
 * Build the ordered header column definitions for admin job and internship tables.
 */
export const buildOpportunityTableColumns = ({
  profileLabel,
  includeJobId = false,
  idLabel = includeJobId ? "Job ID" : "",
  idKey = includeJobId ? "jobId" : "internshipId",
  compensationLabel,
  includePostType = false,
  postTypePosition = "afterLocation",
}) => {
  const afterId = includePostType && postTypePosition === "afterId";
  const postTypeCol = "postType|Post Type|text-center min-w-[90px] whitespace-nowrap";
  const specs = [
    "sno|S.No|text-center w-[50px]",
    `profile|${profileLabel}|text-left min-w-[200px] whitespace-nowrap`,
    ...(idLabel ? [`${idKey}|${idLabel}|text-left min-w-[130px] whitespace-nowrap`] : []),
    ...(afterId ? [postTypeCol] : []),
    "recruiterName|Recruiter Name|text-left min-w-[140px] whitespace-nowrap",
    "recruiterId|Recruiter ID|text-left min-w-[140px] whitespace-nowrap",
    "companyName|Company Name|text-left min-w-[150px] whitespace-nowrap",
    "mobileNo|Mobile No.|text-left min-w-[110px] whitespace-nowrap",
    "emailId|Email ID|text-left min-w-[180px] whitespace-nowrap",
    `compensation|${compensationLabel}|text-left min-w-[120px] whitespace-nowrap`,
    "openings|No. of Openings|text-center min-w-[110px] whitespace-nowrap",
    "workMode|Work Mode|text-left min-w-[100px] whitespace-nowrap",
    "location|Location|text-left min-w-[100px] whitespace-nowrap",
    ...(includePostType && !afterId ? [postTypeCol] : []),
    "datePosted|Date Posted|text-left min-w-[105px] whitespace-nowrap",
    "status|Status|text-center min-w-[110px] whitespace-nowrap",
    "applications|Applications|text-center min-w-[110px] whitespace-nowrap",
    "views|Total Views|text-center min-w-[100px] whitespace-nowrap",
  ];
  return specs.map((spec) => {
    const [key, label, layout] = spec.split("|");
    return { key, label, className: `px-3 py-3 ${layout}` };
  });
};

export const filterOpportunityTableColumns = (columns, showApplications = true) =>
  showApplications
    ? columns
    : columns.filter((col) => col.key !== "applications" && col.key !== "views");

/**
 * Shared CSV export workflow for admin job and internship tables.
 */
export const exportOpportunityCsv = ({
  records,
  emptyMessage,
  isDateRangeOnly = false,
  startDate,
  endDate,
  headers,
  mapRow,
  filePrefix,
  recordLabel,
  toast,
  exportToCsv,
}) => {
  if (records.length === 0) {
    toast.error(emptyMessage);
    return;
  }
  if (isDateRangeOnly && !startDate && !endDate) {
    toast("Exporting all records. Select a date range to filter exports.", { icon: "i" });
  }
  const rows = records.map(mapRow);
  const dateRangeSuffix = startDate && endDate ? `_${startDate}_to_${endDate}` : "";
  exportToCsv(`${filePrefix}${dateRangeSuffix}`, headers, rows);
  toast.success(`Exported ${records.length} ${recordLabel}(s) successfully`);
};

const normalizeId = (value) => String(value || "").trim();

const isPremiumOpportunityCategory = (value) => {
  const normalized = String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
  return normalized === "premium opportunity" || normalized === "premium opportunities";
};

const isManagedRecruiter = (item, { checkRole = false } = {}) =>
  Boolean(
    item?.isManaged ||
      item?.isManagedRecruiter ||
      item?.recruiter?.isManaged ||
      isPremiumOpportunityCategory(item?.category) ||
      (checkRole && String(item?.recruiterRole || "").toLowerCase().includes("managed")) ||
      (checkRole && String(item?.recruiter?.role || "").toLowerCase().includes("managed")) ||
      (item?.recruiterID && String(item.recruiterID).toUpperCase().includes("HSMR")) ||
      (checkRole && item?.recruiter?.id && String(item.recruiter.id).toUpperCase().includes("HSMR"))
  );

export const isPremiumOpportunityRecord = (item) =>
  Boolean(isPremiumOpportunityCategory(item?.category) || item?.isManaged);

export const resolvePostType = (item) => {
  const raw = String(item?.postType || item?.plan || "").trim().toLowerCase();
  if (raw === "paid" || raw === "premium") return "Paid";
  if (raw === "free") return "Free";
  if (item?.isPaid === true) return "Paid";
  if (item?.isPaid === false) return "Free";
  return item?.postType || "-";
};

/**
 * Canonical recruiter ID display used across admin job-management pages.
 * Preserves explicit HSR/HSMR IDs; otherwise derives a stable HSR/HSMR ID from
 * the recruiter's real identifier (never from table row sequence).
 */
export const formatRecruiterId = (value, { managed = false, fallback = "-" } = {}) => {
  const raw = normalizeId(value);
  if (!raw) return fallback;
  const upper = raw.toUpperCase();
  if (/^HS(M)?R[A-Z0-9-]*$/.test(upper)) return upper;
  if (/^[A-F0-9]{24}$/i.test(raw)) {
    return `${managed ? "HSMR" : "HSR"}${raw.slice(-6).toUpperCase()}`;
  }
  return raw;
};

const normalizeHrSuffix = (value) => {
  const suffix = String(value || "").replace(/[^A-Z0-9]/gi, "").toUpperCase();
  if (!suffix) return "";
  return /^\d+$/.test(suffix) ? suffix.padStart(4, "0") : suffix;
};

export const formatHrId = (value, { fallback = "-" } = {}) => {
  const raw = normalizeId(value);
  if (!raw) return fallback;
  if (/^[A-F0-9]{24}$/i.test(raw)) {
    return `HR-${normalizeHrSuffix(raw.slice(-4))}`;
  }
  const normalizedRaw = raw
    .toUpperCase()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-");
  const match = normalizedRaw.match(/^(?:HS-)?(?:HR|HSMR|HSR)-?([A-Z0-9]+)$/);
  if (match) {
    const normalized = normalizeHrSuffix(match[1]);
    return normalized ? `HR-${normalized}` : fallback;
  }
  return raw;
};

export const resolveAdminRecruiterId = (
  item,
  { managed = false, fallback = "-" } = {}
) => {
  const rawId = managed
    ? normalizeId(item?.managedHiringHrId) ||
      normalizeId(item?.recruiter?.managedHiringHrId) ||
      normalizeId(item?.recruiterUniqueId) ||
      normalizeId(item?.recruiterCode) ||
      normalizeId(item?.uniqueId) ||
      normalizeId(item?.recruiterId) ||
      normalizeId(item?.recruiterID) ||
      normalizeId(item?.recruiter?.recruiterUniqueId)
    : normalizeId(item?.recruiterUniqueId) ||
      normalizeId(item?.recruiterCode) ||
      normalizeId(item?.uniqueId) ||
      normalizeId(item?.recruiterId) ||
      normalizeId(item?.recruiterID) ||
      normalizeId(item?.managedHiringHrId) ||
      normalizeId(item?.recruiter?.recruiterUniqueId) ||
      normalizeId(item?.recruiter?.managedHiringHrId);
  if (managed) return formatHrId(rawId, { fallback });
  return formatRecruiterId(rawId, { fallback });
};

/**
 * Determine the canonical recruiter ID for a job/internship/vacancy record.
 * Uses the same recruiter ID source/formatting family as Recruiter Accounts
 * (formatRecruiterId / HSR-HSMR), never employeeId or government ID.
 */
export const resolveRecruiterDisplay = (item, _sequenceNum, { checkRole = false } = {}) => {
  const managed = isManagedRecruiter(item, { checkRole });
  const candidateUniqueId = normalizeId(item?.uniqueId);
  const nonOpportunityUniqueId =
    candidateUniqueId && !/^HSP[JIO]/i.test(candidateUniqueId)
      ? candidateUniqueId
      : "";
  if (managed) {
    const managedHrId =
      normalizeId(item?.managedHiringHrId) ||
      normalizeId(item?.recruiter?.managedHiringHrId);
    if (managedHrId) {
      return formatHrId(managedHrId);
    }
  }
  const rawId =
    normalizeId(item?.recruiterUniqueId) ||
    normalizeId(item?.recruiterCode) ||
    normalizeId(item?.recruiterID) ||
    normalizeId(item?.recruiter?.id) ||
    normalizeId(item?.recruiterId) ||
    normalizeId(item?.managedHiringHrId) ||
    normalizeId(item?.recruiter?.recruiterUniqueId) ||
    normalizeId(item?.recruiter?.managedHiringHrId) ||
    nonOpportunityUniqueId;
  return formatRecruiterId(rawId, { managed });
};

/**
 * Resolve the recruiter contact email for a job or internship record,
 * preferring the recruiter's login/company email over shared company or personal email.
 */
export const resolveOpportunityRecruiterEmail = (
  item,
  recruiter = {},
  company = {}
) =>
  String(
    recruiter?.email ||
      recruiter?.companyEmail ||
      recruiter?.corporateEmail ||
      recruiter?.officialEmail ||
      company?.officialEmail ||
      company?.officeEmail ||
      company?.email ||
      item?.contactEmail ||
      recruiter?.personalEmail ||
      ""
  ).trim();

export const formatLocation = (location) => {
  if (!location) return 'Remote';

  const rawLocation =
    typeof location === 'object'
      ? [location.city, location.state].filter(Boolean).join(', ')
      : String(location);

  const [city, state] = rawLocation
    .split(/[,/]/)
    .map(value => value.trim());

  if (!city) return 'Remote';

  return city.toLowerCase() === state?.toLowerCase()
    ? city
    : [city, state].filter(Boolean).join(', ');
};

export const mapAdminWorkMode = (workMode, workModes) =>
  formatWorkMode(workMode, workModes, { strict: true }).toLowerCase();