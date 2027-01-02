export const formatLocation = (location) => {
  if (!location) return "";
  let rawStr = "";

  if (typeof location === "string") {
    rawStr = location;
  } else if (Array.isArray(location)) {
    rawStr = location
      .map((l) => (typeof l === "object" ? `${l?.city || ""}, ${l?.state || ""}` : l))
      .filter(Boolean)
      .join(", ");
  } else if (typeof location === "object") {
    const city = (location.city || location.name || "").trim();
    const state = (location.state || "").trim();
    const country = (location.country || "").trim();

    if (city && state && city.toLowerCase() === state.toLowerCase()) {
      rawStr = city;
    } else if (city && state) {
      rawStr = `${city}, ${state}`;
    } else {
      rawStr = city || state || country || location.address || "";
    }
  }

  // Remove prefixes like "location:" or trailing work modes like "/Hybrid", "/Remote", "/Onsite"
  let cleaned = rawStr.replace(/^location:\s*/i, "").trim();
  cleaned = cleaned.replace(/\/\s*(hybrid|remote|onsite|on-site)$/i, "").trim();
  if (!cleaned) return "";

  // Split on commas or slashes and trim
  const parts = cleaned
    .split(/[,/]/)
    .map((p) => p.trim())
    .filter(Boolean);

  // Case-insensitive deduplication
  const uniqueParts = parts.filter(
    (p, index) =>
      parts.findIndex((x) => x.toLowerCase() === p.toLowerCase()) === index
  );

  return uniqueParts.join(", ");
};

const WORK_MODE_LABELS = Object.assign(Object.create(null), {
  REMOTE: "Remote",
  HYBRID: "Hybrid",
  ONSITE: "On-site",
  ON_SITE: "On-site",
  "ON-SITE": "On-site",
  WORK_FROM_OFFICE: "On-site",
  "WORK FROM OFFICE": "On-site",
  IN_OFFICE: "On-site",
  "IN OFFICE": "On-site",
  OFFICE: "On-site",
  WORK_FROM_HOME: "Remote",
  "WORK FROM HOME": "Remote",
  WFH: "Remote",
});

const WORK_MODE_ORDER = ["Remote", "On-site", "Hybrid"];

const resolveSingleWorkModeLabel = (
  trimmed,
  { onsiteLabel = "On-site", preserveOpenToAll = false, strict = false } = {},
) => {
  const upper = trimmed.toUpperCase();
  if (preserveOpenToAll && (upper === "OPEN_TO_ALL" || upper === "OPEN TO ALL")) {
    return "Open to all";
  }
  if (Object.hasOwn(WORK_MODE_LABELS, upper)) {
    return WORK_MODE_LABELS[upper] === "On-site"
      ? onsiteLabel
      : WORK_MODE_LABELS[upper];
  }
  if (strict) return null;
  return upper.includes("OFFICE") ? onsiteLabel : trimmed;
};

export const formatWorkMode = (
  mode,
  workModes,
  {
    onsiteLabel = "On-site",
    defaultValue = "",
    preserveOpenToAll = false,
    expandOpenToAll = false,
    strict = false,
  } = {},
) => {
  const source = Array.isArray(workModes) && workModes.length > 0 ? workModes : mode;
  if (!source) return defaultValue;

  const parts = Array.isArray(source) ? source : String(source).split(",");
  const labels = [];
  const seen = new Set();

  const addLabel = (label) => {
    if (label && !seen.has(label)) {
      seen.add(label);
      labels.push(label);
    }
  };

  for (const part of parts) {
    for (const token of String(part || "").split(",")) {
      const trimmed = token.trim();
      if (!trimmed) continue;
      const upper = trimmed.toUpperCase();
      if (expandOpenToAll && (upper === "OPEN_TO_ALL" || upper === "OPEN TO ALL")) {
        WORK_MODE_ORDER.forEach(addLabel);
        continue;
      }
      addLabel(
        resolveSingleWorkModeLabel(trimmed, {
          onsiteLabel,
          preserveOpenToAll,
          strict,
        }),
      );
    }
  }

  return labels.join(", ") || defaultValue;
};

const normalizeComparableWorkMode = (value) => {
  const upper = String(value || "").trim().toUpperCase();
  if (!upper) return "";
  if (Object.hasOwn(WORK_MODE_LABELS, upper)) {
    return WORK_MODE_LABELS[upper].toLowerCase();
  }
  return upper.toLowerCase();
};

export const matchesWorkModeFilter = (itemMode, filterMode, workModes) => {
  const target = normalizeComparableWorkMode(filterMode);
  if (!target || target === "all") return true;

  const formatted = formatWorkMode(itemMode, workModes);
  if (!formatted) return false;

  return formatted
    .split(",")
    .map((part) => normalizeComparableWorkMode(part))
    .includes(target);
};

export const isManagedOpportunity = (item) => {
  if (!item) return false;
  const badgeLower = typeof item.badge === "string" ? item.badge.toLowerCase() : "";
  const postedByTypeLower = typeof item.postedByType === "string" ? item.postedByType.toLowerCase() : "";
  const rawPostedByTypeLower = typeof item.rawJob?.postedByType === "string" ? item.rawJob.postedByType.toLowerCase() : "";
  const managedByLower = typeof item.managedBy === "string" ? item.managedBy.toLowerCase() : "";

  if (
    item.isManaged === true ||
    item.rawJob?.isManaged === true ||
    postedByTypeLower === "managed_by_hireshala" ||
    rawPostedByTypeLower === "managed_by_hireshala"
  ) {
    return true;
  }

  if (
    postedByTypeLower === "posted_directly_by_company" ||
    rawPostedByTypeLower === "posted_directly_by_company" ||
    badgeLower.includes("posted directly by company")
  ) {
    return false;
  }

  return (
    badgeLower.includes("managed") ||
    managedByLower.includes("managed")
  );
};

export const isJobOpportunity = (entry) => {
  if (!entry) return false;
  const oppType = String(entry.opportunityType || "").toUpperCase();
  if (oppType === "JOB") return true;
  if (oppType === "INTERNSHIP") return false;
  const typeStr = String(entry.type || "").toLowerCase();
  if (typeStr === "internship") return false;
  if (typeStr === "job" || typeStr === "full-time" || typeStr === "full_time") return true;
  if (entry.internshipType || entry.stipend || entry.internshipDuration) return false;
  return Boolean(entry.package || entry.experience || entry.salary);
};

const formatObjectStipend = (stipend, unit) => {
  if (stipend.isNotDisclosed) return "Not Disclosed";
  const minVal = stipend.min ?? stipend.minCTC;
  const maxVal = stipend.max ?? stipend.maxCTC;
  if (minVal == null && maxVal == null) return "Not Disclosed";
  const nMin = minVal != null ? Number(minVal) : null;
  const nMax = maxVal != null ? Number(maxVal) : null;
  if (nMin === 0 && nMax === 0) return "Unpaid";

  const suffix = unit ? `/${unit}` : "";
  if (nMin != null && nMax != null) {
    if (nMin === nMax) return `₹${nMin.toLocaleString("en-IN")}${suffix}`;
    return `₹${nMin.toLocaleString("en-IN")} - ₹${nMax.toLocaleString("en-IN")}${suffix}`;
  }
  const val = nMin ?? nMax;
  return `₹${val.toLocaleString("en-IN")}${suffix}`;
};

const formatPrimitiveStipendOrSalary = (stipend, unit) => {
  const sStr = String(stipend).trim();
  if (!sStr || sStr.toLowerCase() === "not disclosed") return "Not Disclosed";
  if (sStr.toLowerCase() === "unpaid") return "Unpaid";
  if (sStr.includes("₹") || sStr.toLowerCase().includes("lpa") || sStr.includes("/month") || sStr.includes("/mo")) return sStr;
  const num = Number(sStr);
  if (!Number.isNaN(num)) {
    if (num === 0) return "Unpaid";
    const suffix = unit ? `/${unit}` : "";
    return `₹${num.toLocaleString("en-IN")}${suffix}`;
  }
  return sStr;
};

export const formatStipendOrSalary = (stipend, unit = "", internshipType = "") => {
  if (String(internshipType || "").toLowerCase() === "unpaid") return "Unpaid";
  if (!stipend) return "Not Disclosed";
  if (typeof stipend === "object") return formatObjectStipend(stipend, unit);
  return formatPrimitiveStipendOrSalary(stipend, unit);
};

export const toArray = (val) => {
  if (Array.isArray(val)) return val;
  return val ? [val] : [];
};

export const extractLogoUrl = (val) => {
  if (!val) return null;
  if (typeof val === "string") return val;
  if (typeof val === "object") {
    return val.url || val.secure_url || val.src || null;
  }
  return null;
};

export const getOpportunityDeadline = (item) => {
  if (!item) return null;
  if (typeof item === "string" || typeof item === "number" || item instanceof Date) {
    return item;
  }
  return (
    item.applicationEndDate ||
    item.applicationDeadline ||
    item.deadline ||
    item.applicationEnd ||
    item.endDate ||
    item.expiryDate ||
    item.expireDate ||
    item.expirationDate ||
    item.lastDateToApply ||
    item.applyBy ||
    item.validTill ||
    item.validThrough ||
    item.closeDate ||
    item.rawJob?.applicationEndDate ||
    item.rawJob?.applicationDeadline ||
    item.rawJob?.deadline ||
    item.rawJob?.applicationEnd ||
    item.rawJob?.endDate ||
    item.rawJob?.expiryDate ||
    item.rawJob?.expireDate ||
    item.rawJob?.expirationDate ||
    item.rawJob?.lastDateToApply ||
    item.rawJob?.applyBy
  );
};

export const parseDeadlineDate = (val) => {
  if (!val) return null;
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? null : val;
  if (typeof val === "number") {
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed || trimmed === "N/A" || trimmed === "Recently" || trimmed === "Invalid Date") return null;

    // ISO format YYYY-MM-DD or YYYY-MM-DDTHH:mm:ss
    if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(trimmed)) {
      const datePart = trimmed.split("T")[0].split(" ")[0];
      const parts = datePart.split(/[-/]/).map(Number);
      const year = parts[0];
      const month = parts[1] - 1;
      const day = parts[2];

      if (trimmed.includes("T") || trimmed.includes(":")) {
        const d = new Date(trimmed);
        if (!Number.isNaN(d.getTime())) return d;
      }
      return new Date(year, month, day, 23, 59, 59, 999);
    }

    // Format DD-MM-YYYY or MM-DD-YYYY or D/M/YYYY
    if (/^\d{1,2}[-/]\d{1,2}[-/]\d{4}/.test(trimmed)) {
      const datePart = trimmed.split("T")[0].split(" ")[0];
      const parts = datePart.split(/[-/]/).map(Number);
      let p1 = parts[0];
      let p2 = parts[1];
      const year = parts[2];

      let day, month;
      if (p2 > 12) {
        // MM/DD/YYYY format e.g. 09/24/2026
        month = p1 - 1;
        day = p2;
      } else {
        // DD/MM/YYYY format e.g. 24/09/2026
        day = p1;
        month = p2 - 1;
      }
      return new Date(year, month, day, 23, 59, 59, 999);
    }

    // Generic Date fallback
    const d = new Date(trimmed);
    if (!Number.isNaN(d.getTime())) {
      if (!trimmed.includes(":") && !trimmed.includes("T")) {
        d.setHours(23, 59, 59, 999);
      }
      return d;
    }
  }
  return null;
};

export const isDeadlineExpired = (deadlineVal) => {
  if (!deadlineVal) return false;

  let val = deadlineVal;
  if (typeof deadlineVal === "object" && !(deadlineVal instanceof Date)) {
    const status = String(deadlineVal.status || deadlineVal.rawJob?.status || "").toUpperCase();
    if (status === "CLOSED" || status === "EXPIRED") {
      return true;
    }
    const isPremiumOrManaged = Boolean(
      deadlineVal.isManaged ||
      deadlineVal.rawJob?.isManaged ||
      deadlineVal.postedByType === "MANAGED_BY_HIRESHALA" ||
      deadlineVal.rawJob?.postedByType === "MANAGED_BY_HIRESHALA" ||
      deadlineVal.isPaid ||
      deadlineVal.rawJob?.isPaid ||
      String(deadlineVal.postingPlan || deadlineVal.plan || deadlineVal.rawJob?.postingPlan || deadlineVal.rawJob?.plan || "").toUpperCase() === "PREMIUM"
    );
    if (isPremiumOrManaged) {
      return false;
    }
    val = getOpportunityDeadline(deadlineVal);
    if (!val) return false;
  }

  const deadlineDate = parseDeadlineDate(val);
  if (!deadlineDate) return false;

  const now = new Date();
  return now > deadlineDate;
};

export const formatDate = (dateVal, fallback = "N/A") => {
  if (!dateVal) return fallback;
  if (typeof dateVal === "string") {
    const trimmed = dateVal.trim();
    if (!trimmed || trimmed === "Recently" || trimmed === "N/A") return fallback;
    const dmyMatch = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (dmyMatch) {
      const day = String(dmyMatch[1]).padStart(2, "0");
      const month = String(dmyMatch[2]).padStart(2, "0");
      const year = dmyMatch[3];
      return `${day}/${month}/${year}`;
    }
    const ymdMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (ymdMatch) {
      const year = ymdMatch[1];
      const month = String(ymdMatch[2]).padStart(2, "0");
      const day = String(ymdMatch[3]).padStart(2, "0");
      return `${day}/${month}/${year}`;
    }
  }

  const d = new Date(dateVal);
  if (!Number.isNaN(d.getTime())) {
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  }

  return fallback;
};

export const resolveCompanyLogo = (item) => {
  if (!item) return null;
  const candidates = [
    item.companyId?.companyLogo,
    item.companyId?.logo,
    item.companyId?.logoUrl,
    item.companyLogo,
    item.logo,
    item.logoUrl,
    item.companyDetails?.companyLogo,
    item.companyDetails?.logo,
    item.companyDetails?.logoUrl,
    item.recruiterId?.companyLogo,
    item.recruiterId?.logo,
    item.recruiterId?.logoUrl,
  ];

  for (const c of candidates) {
    const extracted = extractLogoUrl(c);
    if (extracted && typeof extracted === "string" && extracted.trim()) {
      return extracted.trim();
    }
  }
  return null;
};

const resolveCompanyName = (item) => {
  const companyIdName = item.companyId?.companyName || item.companyId?.organizationName || item.companyId?.name;
  if (companyIdName) return companyIdName;
  if (item.companyName) return item.companyName;
  if (item.company && item.company !== "Hireshala Partner") return item.company;
  if (item.companyDetails?.companyName) return item.companyDetails.companyName;
  if (item.recruiterId?.companyName) return item.recruiterId.companyName;
  if (item.organizationName) return item.organizationName;
  return "";
};

export const buildOpportunityObject = (item, slug, type = "job") => {
  const id = item._id || slug;
  const company = resolveCompanyName(item);
  const logo = resolveCompanyLogo(item);

  const location = formatLocation(item.location || item.companyId?.location);
  const workMode = formatWorkMode(item.workMode, item.workModes);
  const isJob = type === "job" || item.opportunityType === "JOB";
  const compValue = isJob
    ? formatStipendOrSalary(item.package, "", item.internshipType)
    : formatStipendOrSalary(item.stipend, "month", item.internshipType);
  const duration = isJob ? (item.duration || undefined) : (item.internshipDuration || item.duration || undefined);
  const experience = item.experience || undefined;
  const displayType = isJob
    ? item.employmentType === "FULL_TIME" ? "Full-Time" : item.employmentType || ""
    : "Internship";

  const isManaged = String(item.postedByType || "").toUpperCase() === "MANAGED_BY_HIRESHALA";
  const badge = isManaged ? "Managed by Hireshala" : (item.postedByType ? "Posted Directly by Company" : "");
  const skills = item.skills || [];
  const aboutText = item.aboutRole || item.aboutTheRole || item.description || "";
  const responsibilities = toArray(item.rolesAndResponsibilities || item.roleResponsibilities);
  const requirements = toArray(item.requirements);
  const preferred = toArray(item.preferredQualification || item.preferredQualifications);
  const eligibility = toArray(item.eligibility);
  const perks = item.perks || item.employeeBenefits || [];

  const rawPostDate = item.createdAt || item.publishedAt || item.datePosted || item.postedDate || item.postDate || item.created_at;
  const rawDeadline = item.applicationDeadline || item.applicationEndDate || item.deadline;
  const postedDate = formatDate(rawPostDate, "");
  const postDate = postedDate;
  const deadline = formatDate(rawDeadline, "N/A");

  return {
    id,
    _id: id,
    slug: id,
    title: item.title,
    company,
    logo,
    companyLogo: logo,
    location,
    workMode,
    package: isJob ? compValue : undefined,
    stipend: isJob ? undefined : compValue,
    salary: compValue,
    compensation: compValue,
    duration,
    experience,
    type: displayType,
    opportunityType: isJob ? "JOB" : "INTERNSHIP",
    badge,
    isManaged,
    tags: skills,
    skills,
    aboutTheRole: aboutText,
    about: aboutText,
    description: aboutText,
    roleResponsibilities: responsibilities,
    responsibilities,
    requirements,
    preferredQualifications: preferred,
    preferred,
    eligibility,
    employeeBenefits: perks,
    benefits: perks,
    perks,
    additionalEmployeeBenefits: item.additionalPerks || item.additionalEmployeeBenefits || "",
    additionalCompensation: item.additionalCompensation || "",
    additionalInfo: item.additionalInfo || "",
    hiringHighlights: item.hiringHighlights || [],
    numberOfOpenings: item.numberOfOpenings || 1,
    openings: item.numberOfOpenings || 1,
    datePosted: postedDate,
    postedDate,
    postDate,
    applicationDeadline: deadline,
    deadline,
    rawJob: item,
  };
};