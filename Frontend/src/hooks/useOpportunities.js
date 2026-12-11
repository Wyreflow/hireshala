import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { getPublicJobs } from "../services/jobs/publicJobService";
import { formatStipendOrSalary, isDeadlineExpired, getOpportunityDeadline, isManagedOpportunity } from "../utils/helper/opportunityFormatter";
import { subscribeOpportunityRemoved } from "../utils/opportunityEvents";
export { isManagedOpportunity };

function isPublishedStatus(j) {
  if (!j) return false;
  const s = String(j?.status || j?.rawJob?.status || "").toUpperCase();
  const isStatusPublished = !s || s === "PUBLISHED" || s === "ACCEPTED" || s === "ACTIVE" || s === "OPEN";
  if (!isStatusPublished) return false;

  const rawDeadline = getOpportunityDeadline(j);

  if (isDeadlineExpired(rawDeadline)) return false;

  return true;
}

const DEFAULT_SKILLS = ["React.js", "JavaScript", "Node.js", "AWS"];
const DEFAULT_RESPONSIBILITIES = [
  "Design, develop, and maintain scalable web applications.",
  "Collaborate with cross-functional teams to define and ship new features.",
  "Write clean, maintainable code and participate in code reviews.",
];
const DEFAULT_REQUIREMENTS = [
  "Bachelor's degree in Computer Science or related field.",
  "Familiarity with JavaScript, React and Node.js.",
];
const DEFAULT_PREFERRED = [
  "Internship or project experience building web apps.",
];
const DEFAULT_ELIGIBILITY = [
  "Open to freshers and early-career engineers.",
];
const DEFAULT_BENEFITS = [
  "Health Insurance",
  "Flexible Work Hours",
  "Certificate",
];
const DEFAULT_GAINS = [];

function formatOpportunityWorkMode(workMode) {
  if (workMode === "REMOTE") return "Remote";
  if (workMode === "HYBRID") return "Hybrid";
  return "On-site";
}

function formatOpportunitySalary(j, isInternship) {
  if (isInternship) {
    return formatStipendOrSalary(j?.stipend, "month", j?.internshipType);
  }
  return formatStipendOrSalary(j?.package, "", j?.internshipType);
}

function resolveListField(fieldVal, defaultList) {
  if (Array.isArray(fieldVal) && fieldVal.length > 0) return fieldVal;
  if (typeof fieldVal === "string" && fieldVal.trim()) return [fieldVal.trim()];
  return defaultList;
}

function resolveArrayField(val, defaultVal) {
  if (Array.isArray(val) && val.length > 0) return val;
  return defaultVal;
}

function parseCustomDateString(str) {
  const trimmed = str.trim();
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
  return null;
}

function formatItemDate(dateVal, fallbackVal) {
  if (!dateVal) return fallbackVal;
  if (typeof dateVal === "string") {
    if (!dateVal.trim() || dateVal === "Recently" || dateVal === "N/A") return fallbackVal;
    const parsed = parseCustomDateString(dateVal);
    if (parsed) return parsed;
  }
  const d = new Date(dateVal);
  if (!Number.isNaN(d.getTime())) {
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  }
  return fallbackVal;
}

function formatLocationString(location) {
  if (!location) return "India";
  let rawStr;
  if (typeof location === "string") {
    rawStr = location;
  } else {
    const city = location.city || "";
    const state = location.state ? `, ${location.state}` : "";
    rawStr = `${city}${state}`;
  }
  const cleaned = rawStr.replace(/^location:\s*/i, "").trim();
  if (!cleaned) return "India";
  const parts = cleaned.split(",").map((p) => p.trim()).filter(Boolean);
  const unique = parts.filter(
    (p, index) => parts.findIndex((x) => x.toLowerCase() === p.toLowerCase()) === index
  );
  return unique.join(", ") || "India";
}

function resolveBenefits(perks, employeeBenefits) {
  if (Array.isArray(perks) && perks.length > 0) return perks;
  if (Array.isArray(employeeBenefits) && employeeBenefits.length > 0) return employeeBenefits;
  return DEFAULT_BENEFITS;
}

function resolveDisplayType(isInternship, employmentType) {
  if (isInternship) return "Internship";
  if (employmentType === "FULL_TIME") return "Full-Time";
  return employmentType || "Full-Time";
}

function extractRawJobs(data) {
  if (!data) return [];
  if (Array.isArray(data.jobs)) return data.jobs;
  if (Array.isArray(data.internships)) return data.internships;
  if (!data.data) return [];
  if (Array.isArray(data.data.jobs)) return data.data.jobs;
  if (Array.isArray(data.data.internships)) return data.data.internships;
  if (Array.isArray(data.data)) return data.data;
  return [];
}

function checkIsInternship(j, fetchFn, opportunityType) {
  if (opportunityType === "INTERNSHIP") return true;
  if (opportunityType === "JOB") return false;
  if (fetchFn?.name === "getPublicInternships") return true;
  if (j.stipend || j.internshipDuration || j.internshipType) return true;
  return false;
}

function resolveCompanyLogo(j) {
  const candidates = [
    j.companyId?.logo,
    j.companyId?.companyLogo,
    j.companyId?.logoUrl,
    j.companyLogo,
    j.logo,
    j.logoUrl,
    j.companyDetails?.logo,
    j.companyDetails?.companyLogo,
    j.recruiterId?.companyLogo,
    j.recruiterId?.logo,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim()) return c.trim();
    if (c && typeof c === "object") {
      const url = c.url || c.secure_url || c.src;
      if (typeof url === "string" && url.trim()) return url.trim();
    }
  }
  return null;
}

function resolveCompanyDetails(j) {
  const company =
    j.companyId?.companyName ||
    j.companyId?.organizationName ||
    j.companyId?.name ||
    j.companyName ||
    (j.company !== "Hireshala Partner" ? j.company : null) ||
    j.companyDetails?.companyName ||
    j.recruiterId?.companyName ||
    j.organizationName ||
    "Hireshala";
  const isManaged = isManagedOpportunity(j);
  const badge = isManaged ? "Managed by Hireshala" : "Posted Directly by Company";
  return { company, isManaged, badge };
}

function resolveLists(j) {
  const skls = resolveArrayField(j.skills, DEFAULT_SKILLS);
  const resp = resolveListField(j.rolesAndResponsibilities || j.roleResponsibilities, DEFAULT_RESPONSIBILITIES);
  const reqs = resolveListField(j.requirements, DEFAULT_REQUIREMENTS);
  const pref = resolveListField(j.preferredQualification || j.preferredQualifications, DEFAULT_PREFERRED);
  const elig = resolveListField(j.eligibility, DEFAULT_ELIGIBILITY);
  const bnft = resolveBenefits(j.perks, j.employeeBenefits);
  const gns = resolveArrayField(j.gains, DEFAULT_GAINS);
  return { skls, resp, reqs, pref, elig, bnft, gns };
}

function resolveAboutRole(j, isInternship) {
  if (j.aboutRole) return j.aboutRole;
  if (j.aboutTheRole) return j.aboutTheRole;
  return isInternship
    ? "Join our team for an exciting internship experience."
    : "Join our team to build scalable, high-quality software products.";
}

function resolveDatesAndTerms(j, isInternship) {
  const rawPostDate = j.createdAt || j.publishedAt || j.datePosted || j.postedDate || j.postDate || j.created_at;
  const rawDeadline = j.applicationDeadline || j.applicationEndDate || j.deadline;
  const todayStr = formatItemDate(new Date());

  const postedDate = formatItemDate(rawPostDate, todayStr);
  const postDate = postedDate;
  const deadline = formatItemDate(rawDeadline, "N/A");

  let duration;
  let experience;
  if (isInternship) {
    duration = j.internshipDuration || j.duration || "3 Months";
  } else {
    experience = j.experience || "0-1 Years";
  }

  return { postedDate, postDate, deadline, duration, experience };
}

function formatRawOpportunity(j, fetchFn, opportunityType) {
  const isInternship = checkIsInternship(j, fetchFn, opportunityType);
  const wm = formatOpportunityWorkMode(j.workMode);
  const sal = formatOpportunitySalary(j, isInternship);
  const loc = formatLocationString(j.location);
  const { company, isManaged, badge } = resolveCompanyDetails(j);
  const { skls, resp, reqs, pref, elig, bnft, gns } = resolveLists(j);
  const roleAbout = resolveAboutRole(j, isInternship);
  const displayType = resolveDisplayType(isInternship, j.employmentType);
  const { postedDate, postDate, deadline, duration, experience } = resolveDatesAndTerms(j, isInternship);

  const additionalPerks = j.additionalPerks || j.additionalEmployeeBenefits || "";
  const openings = j.numberOfOpenings || 1;

  const companyLogo = resolveCompanyLogo(j);

  return {
    id: j._id,
    _id: j._id,
    slug: j._id,
    title: j.title,
    company,
    companyId: j.companyId,
    logo: companyLogo,
    companyLogo,
    location: loc,
    workMode: wm,
    salary: sal,
    package: isInternship ? undefined : sal,
    stipend: isInternship ? sal : undefined,
    compensation: sal,
    duration,
    experience,
    type: displayType,
    opportunityType: isInternship ? "INTERNSHIP" : "JOB",
    badge,
    isManaged,
    tags: skls,
    skills: skls,
    aboutTheRole: roleAbout,
    about: roleAbout,
    description: roleAbout,
    roleResponsibilities: resp,
    responsibilities: resp,
    requirements: reqs,
    preferredQualifications: pref,
    preferred: pref,
    eligibility: elig,
    employeeBenefits: bnft,
    benefits: bnft,
    perks: bnft,
    gains: gns,
    additionalEmployeeBenefits: additionalPerks,
    additionalCompensation: j.additionalCompensation || "",
    additionalInfo: j.additionalInfo || "",
    hiringHighlights: j.hiringHighlights || [],
    numberOfOpenings: openings,
    openings,
    postedDate,
    postDate,
    deadline,
    rawJob: j,
  };
}



function isWorkModeOnsite(itemMode) {
  return itemMode === "onsite" || itemMode === "work from office" || itemMode === "on-site";
}

function matchesWorkMode(item, workMode) {
  if (workMode === "All") return true;
  if (workMode === "Premium Opportunities" || workMode === "MANAGED") {
    return isManagedOpportunity(item);
  }
  const itemMode = (item.workMode || "").toLowerCase();
  const filterMode = workMode.toLowerCase();
  if (filterMode === "onsite") {
    return isWorkModeOnsite(itemMode);
  }
  return itemMode === filterMode;
}

function isNormalizedOnsite(mode) {
  return mode === "work from office" || mode === "on-site";
}

function matchesSearchQuery(item, query) {
  if (!query) return true;
  const q = query.toLowerCase().trim();
  const itemMode = (item.workMode || "").toLowerCase();
  const normalizedMode = isNormalizedOnsite(itemMode) ? "onsite" : itemMode;

  const searchableFields = [
    item.title,
    item.company,
    item.location,
    normalizedMode,
    itemMode,
  ];

  return searchableFields.some((field) => (field || "").toLowerCase().includes(q));
}

const MAX_OPPORTUNITY_PAGES = 10;

function extractTotalPages(data) {
  const totalPages = data?.data?.pagination?.totalPages ?? data?.pagination?.totalPages;
  const parsed = Number(totalPages);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(parsed, MAX_OPPORTUNITY_PAGES);
}

function dedupeRawItems(items) {
  const seen = new Set();
  return items.filter((item) => {
    const key = item?._id || item?.id;
    if (!key) return true;
    const keyStr = String(key);
    if (seen.has(keyStr)) return false;
    seen.add(keyStr);
    return true;
  });
}

export function useOpportunities({
  mockData,
  fetchFn = getPublicJobs,
  excludeManaged = false,
  opportunityType,
  isManaged,
}) {
  const [apiJobs, setApiJobs] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchVal, setSearchVal] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [workMode, setWorkMode] = useState("All");
  const [visibleCount, setVisibleCount] = useState(8);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const timeoutRef = useRef(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    let isMounted = true;

    const baseParams = { limit: 50 };
    if (typeof isManaged === "boolean") {
      baseParams.isManaged = isManaged;
    }

    const loadAllPages = async ({ silent = false } = {}) => {
      const requestId = ++requestIdRef.current;
      try {
        const res = await fetchFn(baseParams);
        if (!isMounted || requestId !== requestIdRef.current) return;

        if (!res?.success) {
          if (!silent) {
            setApiJobs([]);
            setError(res?.message || "Unable to load opportunities.");
          }
          return;
        }

        const firstPageItems = extractRawJobs(res.data);
        const totalPages = extractTotalPages(res.data);
        let allRawItems = Array.isArray(firstPageItems) ? [...firstPageItems] : [];

        if (totalPages > 1) {
          const extraPages = Array.from({ length: totalPages - 1 }, (_, i) => i + 2);
          const extraResponses = await Promise.all(
            extraPages.map((page) => fetchFn({ ...baseParams, page }).catch(() => null))
          );
          if (!isMounted || requestId !== requestIdRef.current) return;
          for (const pageRes of extraResponses) {
            if (pageRes?.success) {
              const pageItems = extractRawJobs(pageRes.data);
              if (Array.isArray(pageItems)) {
                allRawItems.push(...pageItems);
              }
            }
          }
        }

        const published = dedupeRawItems(allRawItems).filter(isPublishedStatus);
        setApiJobs(published.map((j) => formatRawOpportunity(j, fetchFn, opportunityType)));
      } catch (requestError) {
        if (!isMounted || requestId !== requestIdRef.current) return;
        if (!silent) {
          setApiJobs([]);
          setError(requestError?.message || "Unable to load opportunities.");
        }
      } finally {
        if (isMounted && !silent && requestId === requestIdRef.current) {
          setIsLoading(false);
        }
      }
    };

    void loadAllPages();

    const unsubscribeRemoved = subscribeOpportunityRemoved(({ id }) => {
      if (!isMounted || !id) return;
      const targetId = String(id);
      setApiJobs((prev) =>
        Array.isArray(prev)
          ? prev.filter(
              (item) =>
                String(item.id || "") !== targetId &&
                String(item._id || "") !== targetId &&
                String(item.rawJob?._id || "") !== targetId
            )
          : prev
      );
    });

    const handleVisibilityChange = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        void loadAllPages({ silent: true });
      }
    };
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityChange);
    }

    return () => {
      isMounted = false;
      unsubscribeRemoved();
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      }
    };
  }, [fetchFn, opportunityType, isManaged]);

  const activeData = useMemo(() => {
    const list = apiJobs !== null ? apiJobs : (mockData || []);
    return list.filter(isPublishedStatus);
  }, [apiJobs, mockData]);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchVal);
    }, 300);

    return () => clearTimeout(handler);
  }, [searchVal]);

  const filteredOpportunities = useMemo(() => {
    return activeData.filter((item) => {
      if (excludeManaged && isManagedOpportunity(item)) {
        return false;
      }
      return matchesWorkMode(item, workMode) && matchesSearchQuery(item, debouncedSearch);
    });
  }, [debouncedSearch, workMode, activeData, excludeManaged]);

  const visibleOpportunities = useMemo(() => {
    return filteredOpportunities.slice(0, visibleCount);
  }, [filteredOpportunities, visibleCount]);

  const hasMore = visibleCount < filteredOpportunities.length;

  const loadMore = useCallback(() => {
    if (!hasMore || isLoadingMore) return;

    setIsLoadingMore(true);
    if (timeoutRef.current) clearTimeout(timeoutRef.current);

    timeoutRef.current = setTimeout(() => {
      setVisibleCount((prev) => prev + 8);
      setIsLoadingMore(false);
    }, 600);
  }, [hasMore, isLoadingMore]);

  const handleSearchChange = useCallback((e) => {
    const val = e.target.value;
    setSearchVal(val);
    setVisibleCount(8);
    setIsLoadingMore(false);
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
  }, []);

  const handleWorkModeChange = useCallback((mode) => {
    setWorkMode(mode);
    setVisibleCount(8);
    setIsLoadingMore(false);
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
  }, []);

  return {
    searchVal,
    debouncedSearch,
    workMode,
    visibleOpportunities,
    allOpportunities: activeData,
    filteredCount: filteredOpportunities.length,
    isLoading,
    error,
    hasMore,
    isLoadingMore,
    loadMore,
    handleSearchChange,
    handleWorkModeChange,
  };
}
