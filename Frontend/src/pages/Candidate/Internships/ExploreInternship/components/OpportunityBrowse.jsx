import { useMemo, useState, useEffect, useRef, useCallback } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { workModeBucket } from "../data/Internships";
import SearchFilter from "./SearchFilter";
import InternshipListPanel from "./InternshipListPanel";
import OpportunityDetailPanel from "./OpportunityDetailPanel";
import { getPublicJobById } from "../../../../../services/jobs/publicJobService"
import { getPublicInternshipById } from "../../../../../services/internship/publicInternshipService";
import { subscribeOpportunityRemoved } from "../../../../../utils/opportunityEvents";
import {
  formatLocation,
  formatStipendOrSalary,
  isDeadlineExpired,
  isManagedOpportunity,
  isJobOpportunity,
  matchesWorkModeFilter,
} from "../../../../../utils/helper/opportunityFormatter";

// --- HELPER UTILITIES ---
const matchesSearchFilter = (entry, filter, search, searchFields = []) => {
  if (!entry) return false;
  if (isDeadlineExpired(entry)) return false;

  let matchesFilter = true;
  if (filter && filter !== "all") {
    const fLower = String(filter).toLowerCase();
    if (fLower === "internship" || fLower === "all internships") {
      matchesFilter = !isJobOpportunity(entry);
    } else if (fLower === "job" || fLower === "all jobs") {
      matchesFilter = isJobOpportunity(entry);
    } else {
      const bucket = workModeBucket(entry?.workMode);
      const modeStr = String(entry?.workMode || "").toLowerCase();
      matchesFilter =
        matchesWorkModeFilter(entry?.workMode, fLower, entry?.rawJob?.workModes) ||
        bucket.toLowerCase() === fLower ||
        modeStr === fLower ||
        modeStr.includes(fLower);
    }
  }

  const rawQuery = (search || "").trim().toLowerCase();
  if (!rawQuery) return matchesFilter;

  const searchTerms = rawQuery.split(/\s+/);
  const searchableText = (searchFields || [])
    .map((field) => entry[field])
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  const matchesSearch = searchTerms.every((term) => searchableText.includes(term));
  return matchesFilter && matchesSearch;
};

const findSelectedEntry = (filtered, selectedSlug) => {
  if (!filtered || filtered.length === 0) return null;
  const validFiltered = filtered.filter(Boolean);
  if (validFiltered.length === 0) return null;
  if (!selectedSlug) return validFiltered[0];

  const slugStr = String(selectedSlug);
  const matched = validFiltered.find((entry) => {
    if (!entry) return false;
    const entryId = String(entry._id || entry.id || entry.slug || "");
    if (entryId === slugStr || entry.slug === selectedSlug || String(entry.id) === slugStr) return true;
    const prefix = slugStr.split("-")[0];
    return prefix && entry.title?.toLowerCase().includes(prefix.toLowerCase());
  });

  return matched || validFiltered[0] || null;
};

const formatSalaryPackage = (pkg) => {
  return formatStipendOrSalary(pkg, "");
};

const formatStipendString = (stipend, internshipType = "") => {
  return formatStipendOrSalary(stipend, "month", internshipType);
};

const formatLocationStr = (location, fallback = "India") => {
  return formatLocation(location) || fallback;
};

const resolveArrayField = (primaryArr, secondaryArr, defaultArr) => {
  if (Array.isArray(primaryArr) && primaryArr.length > 0) return primaryArr;
  if (Array.isArray(secondaryArr) && secondaryArr.length > 0) return secondaryArr;
  return defaultArr;
};

const formatFormattedDate = (dateVal, fallbackVal) => {
  if (!dateVal) return fallbackVal;
  if (typeof dateVal === "string") {
    const trimmed = dateVal.trim();
    if (!trimmed || trimmed === "Recently" || trimmed === "N/A") return fallbackVal;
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

  return fallbackVal;
};

const mapJobWorkMode = (mode) => {
  if (mode === "REMOTE") return "Remote";
  if (mode === "HYBRID") return "Hybrid";
  return "On-site";
};

const formatEmploymentTypeDisplay = (empType, fallbackType) => {
  if (!empType) return fallbackType || "Full-Time";
  return empType === "FULL_TIME" ? "Full-Time" : empType;
};

const DEFAULT_JOB_DEFAULTS = {
  skills: [],
  responsibilities: [],
  requirements: [],
  preferred: [],
  eligibility: [],
  benefits: [],
  gains: [],
};

const buildDetailedJobItem = (j, selected) => {
  if (!j) return selected || null;
  const wm = mapJobWorkMode(j?.workMode);
  const sal = formatSalaryPackage(j?.package);
  const loc = formatLocationStr(j.location, selected?.location);
  const compName =
    j.companyId?.companyName ||
    j.companyId?.organizationName ||
    j.companyId?.name ||
    j.companyName ||
    (j.company !== "Hireshala Partner" ? j.company : null) ||
    j.companyDetails?.companyName ||
    j.recruiterId?.companyName ||
    j.organizationName ||
    (selected?.company !== "Hireshala Partner" ? selected?.company : null) ||
    "Hireshala";
  const isManaged = isManagedOpportunity(j) || isManagedOpportunity(selected);
  const badgeText = isManaged ? "Managed by Hireshala" : "Posted Directly by Company";

  const resp = resolveArrayField(j.roleResponsibilities, selected?.roleResponsibilities, DEFAULT_JOB_DEFAULTS.responsibilities);
  const reqs = resolveArrayField(j.requirements, selected?.requirements, DEFAULT_JOB_DEFAULTS.requirements);
  const pref = resolveArrayField(
    j.preferredQualification || j.preferredQualifications,
    selected?.preferredQualification || selected?.preferredQualifications,
    [],
  );
  const elig = resolveArrayField(j.eligibility, selected?.eligibility, DEFAULT_JOB_DEFAULTS.eligibility);
  const skls = resolveArrayField(j.skills, selected?.skills, DEFAULT_JOB_DEFAULTS.skills);
  const bnft = resolveArrayField(j.employeeBenefits, selected?.employeeBenefits, DEFAULT_JOB_DEFAULTS.benefits);
  const gns = resolveArrayField(j.gains, selected?.gains, DEFAULT_JOB_DEFAULTS.gains);

  const postedDate = formatFormattedDate(j.createdAt || j.publishedAt, selected?.postedDate || "Recently");
  const postDate = formatFormattedDate(j.publishedAt || j.createdAt, selected?.postDate || "Recently");
  const deadline = formatFormattedDate(j.applicationEndDate, selected?.deadline || "Not specified by company");
  const displayType = formatEmploymentTypeDisplay(j.employmentType, selected?.type);
  const aboutText = j.aboutTheRole || j.aboutRole || selected?.aboutTheRole || selected?.aboutRole || selected?.about || selected?.description || "";

  return {
    ...selected,
    id: j._id,
    _id: j._id,
    slug: j._id,
    jobId: j.jobId || selected?.jobId || "",
    title: j.title || selected?.title,
    company: compName,
    companyDescription: j.companyId?.companyDescription || selected?.companyDescription || "",
    companyWebsite: j.companyId?.website || selected?.companyWebsite || "",
    companyLocation: j.companyId?.location || selected?.companyLocation || "",
    location: loc,
    workMode: wm,
    salary: sal,
    package: sal,
    stipend: undefined,
    compensation: sal,
    experience: j.experience || selected?.experience || "0-1 Years",
    duration: undefined,
    badge: badgeText,
    isManaged,
    aboutTheRole: aboutText,
    about: aboutText,
    description: aboutText,
    roleResponsibilities: resp,
    responsibilities: resp,
    requirements: reqs,
    preferredQualifications: pref,
    preferred: pref,
    eligibility: elig,
    skills: skls,
    employeeBenefits: bnft,
    benefits: bnft,
    gains: gns,
    additionalEmployeeBenefits: j.additionalEmployeeBenefits || selected?.additionalEmployeeBenefits || "",
    additionalCompensation: j.additionalCompensation || selected?.additionalCompensation || "",
    additionalInfo: j.additionalInfo || selected?.additionalInfo || "",
    hiringHighlights: j.hiringHighlights || selected?.hiringHighlights || [],
    numberOfOpenings: j.numberOfOpenings || selected?.numberOfOpenings || 1,
    openings: j.numberOfOpenings || selected?.openings || 1,
    postedDate,
    postDate,
    postedAt: j.postedAt || selected?.postedAt,
    deadline,
    department: j.department || selected?.department || "",
    jobCategory: j.category || selected?.jobCategory || "",
    employmentType: j.employmentType || selected?.employmentType || "FULL_TIME",
    type: displayType,
    opportunityType: "JOB",
    rawJob: j,
  };
};

const buildDetailedInternshipItem = (item, selected) => {
  if (!item) return selected || null;
  const stipendStr = formatStipendString(item?.stipend);
  const loc = formatLocationStr(item?.location, selected?.location);
  const compName = item?.companyId?.companyName || item?.companyName || selected?.company || "Hireshala Partner";
  const isManaged = isManagedOpportunity(item) || isManagedOpportunity(selected);
  const badgeText = isManaged ? "Managed by Hireshala" : "Posted Directly by Company";

  const resp = item.rolesAndResponsibilities
    ? [item.rolesAndResponsibilities]
    : resolveArrayField(selected?.roleResponsibilities, null, []);

  const reqs = item.requirements
    ? [item.requirements]
    : resolveArrayField(selected?.requirements, null, []);

  const pref = item.preferredQualification || item.preferredQualifications
    ? (Array.isArray(item.preferredQualification || item.preferredQualifications)
      ? (item.preferredQualification || item.preferredQualifications)
      : [item.preferredQualification || item.preferredQualifications])
    : resolveArrayField(
      selected?.preferredQualification || selected?.preferredQualifications,
      null,
      [],
    );

  const elig = item.eligibility
    ? [item.eligibility]
    : resolveArrayField(selected?.eligibility, null, []);

  const skls = item.skills || selected?.skills || [];
  const bnft = item.perks || selected?.employeeBenefits || selected?.perks || [];
  const postedDate = formatFormattedDate(item.createdAt, selected?.postedDate || "Recently");
  const postDate = formatFormattedDate(item.createdAt, selected?.postDate || "Recently");
  const deadline = formatFormattedDate(item.applicationDeadline, selected?.deadline || "Not specified by company");
  const workMode = mapJobWorkMode(item.workMode);
  const aboutText = item.aboutRole || selected?.aboutTheRole || selected?.about || selected?.description || "";

  return {
    ...selected,
    id: item._id,
    _id: item._id,
    slug: item._id,
    internshipId: item.internshipId || selected?.internshipId || "",
    title: item.title || selected?.title,
    company: compName,
    companyDescription: item.companyId?.companyDescription || selected?.companyDescription || "",
    companyWebsite: item.companyId?.website || selected?.companyWebsite || "",
    companyLocation: item.companyId?.location || selected?.companyLocation || "",
    location: loc,
    workMode,
    salary: stipendStr,
    package: undefined,
    stipend: stipendStr,
    compensation: stipendStr,
    duration: item.internshipDuration || selected?.duration || "",
    experience: selected?.experience || undefined,
    badge: badgeText,
    isManaged,
    aboutTheRole: aboutText,
    about: aboutText,
    description: aboutText,
    roleResponsibilities: resp,
    responsibilities: resp,
    requirements: reqs,
    preferredQualifications: pref,
    preferred: pref,
    eligibility: elig,
    skills: skls,
    employeeBenefits: bnft,
    benefits: bnft,
    perks: bnft,
    additionalEmployeeBenefits: item.additionalPerks || selected?.additionalEmployeeBenefits || "",
    additionalInfo: item.additionalInfo || selected?.additionalInfo || "",
    numberOfOpenings: item.numberOfOpenings || selected?.numberOfOpenings || 1,
    openings: item.numberOfOpenings || selected?.openings || 1,
    postedDate,
    postDate,
    deadline,
    department: item.department || selected?.department || "",
    internshipType: item.internshipType || selected?.internshipType || "FULL_TIME",
    type: "Internship",
    opportunityType: "INTERNSHIP",
    rawJob: item,
  };
};

export default function OpportunityBrowse({
  type = "internship",
  items = [],
  isLoading = false,
  error = null,
  filters = [],
  navigatePath,
  searchFields = ["title", "company", "location", "workMode"],
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [detailedItem, setDetailedItem] = useState(() => {
    if (location.state?.opportunity) {
      const opp = location.state.opportunity;
      const isJobOpp =
        opp.opportunityType === "JOB" ||
        Boolean(opp.package || opp.experience || opp.salary) ||
        type === "job";
      return isJobOpp
        ? buildDetailedJobItem(opp, opp)
        : buildDetailedInternshipItem(opp, opp);
    }
    return null;
  });

  const { id: paramId, slug: paramSlug } = useParams();
  const urlId = paramId || paramSlug || searchParams.get("id") || searchParams.get("slug");
  const selectedSlug = urlId || location.state?.selectedSlug;

  // Helper to determine if an opportunity is a Job
  const checkIsJob = isJobOpportunity;

  const isPremiumSection =
    location.pathname.includes("premium-opportunities") ||
    Boolean(navigatePath && navigatePath.includes("premium-opportunities"));

  const getBasePath = useCallback(
    (entry) => {
      const isJobItem = entry ? checkIsJob(entry) : type === "job";
      if (isPremiumSection) {
        return `/student/premium-opportunities/${isJobItem ? "job" : "internship"}`;
      }
      return isJobItem ? "/student/opportunities/job" : "/student/opportunities/internship";
    },
    [checkIsJob, isPremiumSection, type]
  );

  const filtered = useMemo(() => {
    return (items || []).filter((entry) =>
      matchesSearchFilter(entry, filter, search, searchFields)
    );
  }, [items, search, filter, searchFields]);

  // If detailedItem was fetched for this ID and is not in filtered, include it when it matches active filters
  const displayItems = useMemo(() => {
    if (!detailedItem || !matchesSearchFilter(detailedItem, filter, search, searchFields)) return filtered;
    const rawStatus = String(detailedItem.rawJob?.status || detailedItem.status || "").toUpperCase();
    if (rawStatus && rawStatus !== "PUBLISHED" && rawStatus !== "ACTIVE" && rawStatus !== "ACCEPTED") {
      return filtered;
    }
    if (isPremiumSection && !isManagedOpportunity(detailedItem)) return filtered;
    const itemMatchId = String(detailedItem.id || detailedItem._id || "");
    const exists = filtered.some((e) => String(e?.id || e?._id || "") === itemMatchId);
    if (!exists && itemMatchId) {
      return [detailedItem, ...filtered];
    }
    return filtered;
  }, [filtered, detailedItem, filter, search, searchFields, isPremiumSection]);

  const selected = useMemo(() => {
    return findSelectedEntry(displayItems, selectedSlug);
  }, [displayItems, selectedSlug]);

  // When filter or search changes, update selected item if current selectedSlug is filtered out
  const isFilterMounted = useRef(false);
  useEffect(() => {
    const hasActiveFilter = filter !== "all" || Boolean(search && search.trim());
    if (!isFilterMounted.current) {
      isFilterMounted.current = true;
      if (!hasActiveFilter) return;
    }
    if (!hasActiveFilter) return;
    if (!filtered || filtered.length === 0) return;
    const currentId = String(urlId || selectedSlug || "");
    const isCurrentInFiltered = filtered.some(
      (e) => String(e?._id || e?.id || e?.slug) === currentId
    );
    let active = true;
    if (!isCurrentInFiltered && filtered[0]) {
      const firstItem = filtered[0];
      const targetId = firstItem._id || firstItem.id || firstItem.slug;
      const isJobItem = checkIsJob(firstItem);
      const basePath = getBasePath(firstItem);
      navigate(`${basePath}/${targetId}`, {
        replace: true,
        state: { selectedSlug: targetId, opportunity: firstItem },
      });
      void Promise.resolve().then(() => {
        if (!active) return;
        setDetailedItem(
          isJobItem
            ? buildDetailedJobItem(firstItem, firstItem)
            : buildDetailedInternshipItem(firstItem, firstItem)
        );
      });
    }
    return () => {
      active = false;
    };
  }, [filter, search, filtered, checkIsJob, getBasePath, navigate, selectedSlug, urlId]);

  const recordedViewIdsRef = useRef(new Set());

  // 1. Cross-type auto-detection & detail fetching:
  // Query primary service first to avoid 500 "Job opportunity not found" / "Internship not found" errors
  useEffect(() => {
    if (!urlId) return;

    const idStr = String(urlId);
    const inCurrentItems = (items || []).find(
      (entry) => String(entry._id || entry.id || entry.slug) === idStr
    );

    let isMounted = true;

    if (inCurrentItems) {
      const isJobItem = checkIsJob(inCurrentItems);
      const isManaged = isManagedOpportunity(inCurrentItems);

      if (isPremiumSection) {
        if (!isManaged) {
          navigate(`/student/opportunities/${isJobItem ? "job" : "internship"}/${idStr}`, { replace: true });
          return;
        }
        const targetType = isJobItem ? "job" : "internship";
        void Promise.resolve().then(() => {
          if (!isMounted) return;
          setDetailedItem((prev) => {
            if (prev && String(prev._id || prev.id) === idStr && (prev.aboutTheRole || prev.aboutRole || prev.skills?.length > 0)) {
              return prev;
            }
            return isJobItem
              ? buildDetailedJobItem(inCurrentItems, inCurrentItems)
              : buildDetailedInternshipItem(inCurrentItems, inCurrentItems);
          });
        });
        if (!location.pathname.includes(`/premium-opportunities/${targetType}/${idStr}`)) {
          navigate(`/student/premium-opportunities/${targetType}/${idStr}`, { replace: true });
          return () => {
            isMounted = false;
          };
        }
      } else if (isManaged) {
        navigate(`/student/premium-opportunities/${isJobItem ? "job" : "internship"}/${idStr}`, { replace: true });
        return;
      } else if (type === "internship" && isJobItem) {
        navigate(`/student/opportunities/job/${idStr}`, { replace: true });
        return;
      } else if (type === "job" && !isJobItem) {
        navigate(`/student/opportunities/internship/${idStr}`, { replace: true });
        return;
      } else {
        void Promise.resolve().then(() => {
          if (!isMounted) return;
          setDetailedItem((prev) => {
            if (prev && String(prev._id || prev.id) === idStr && (prev.aboutTheRole || prev.aboutRole || prev.skills?.length > 0)) {
              return prev;
            }
            return isJobItem
              ? buildDetailedJobItem(inCurrentItems, inCurrentItems)
              : buildDetailedInternshipItem(inCurrentItems, inCurrentItems);
          });
        });
      }
    }

    const isHexId = /^[0-9a-fA-F]{24}$/.test(idStr);
    if (!isHexId) {
      return () => {
        isMounted = false;
      };
    }

    const handleResolvedItem = (item, isJob) => {
      if (!isMounted) return;
      const isManaged = isManagedOpportunity(item);

      if (isPremiumSection) {
        if (!isManaged) {
          navigate(`/student/opportunities/${isJob ? "job" : "internship"}/${idStr}`, { replace: true });
          return;
        }
        const targetType = isJob ? "job" : "internship";
        setDetailedItem(
          isJob
            ? buildDetailedJobItem(item, inCurrentItems || selected)
            : buildDetailedInternshipItem(item, inCurrentItems || selected)
        );
        if (!location.pathname.includes(`/premium-opportunities/${targetType}/${idStr}`)) {
          navigate(`/student/premium-opportunities/${targetType}/${idStr}`, { replace: true });
        }
        return;
      }

      if (isManaged) {
        navigate(`/student/premium-opportunities/${isJob ? "job" : "internship"}/${idStr}`, { replace: true });
        return;
      }

      if (type === "internship" && isJob) {
        navigate(`/student/opportunities/job/${idStr}`, { replace: true });
        return;
      }
      if (type === "job" && !isJob) {
        navigate(`/student/opportunities/internship/${idStr}`, { replace: true });
        return;
      }

      setDetailedItem(
        isJob
          ? buildDetailedJobItem(item, inCurrentItems || selected)
          : buildDetailedInternshipItem(item, inCurrentItems || selected)
      );
    };

    const handleMissingOpportunity = () => {
      if (!isMounted || inCurrentItems) return;
      setDetailedItem(null);
      toast.error("This opportunity is no longer available.", { id: `missing-${idStr}` });
      const fallbackBase =
        navigatePath ||
        (isPremiumSection
          ? `/student/premium-opportunities/${type === "job" ? "job" : "internship"}`
          : `/student/opportunities/${type === "job" ? "job" : "internship"}`);
      if (location.pathname !== fallbackBase) {
        navigate(fallbackBase, { replace: true });
      }
    };

    const isAlreadyRecorded = recordedViewIdsRef.current.has(idStr);
    if (!isAlreadyRecorded) {
      recordedViewIdsRef.current.add(idStr);
    }
    const probeConfig = isAlreadyRecorded
      ? { suppressErrorToast: true, params: { skipView: "1" } }
      : { suppressErrorToast: true };
    const preferJobQuery =
      type === "job" ||
      location.pathname.includes("/job") ||
      Boolean(selected && checkIsJob(selected));
    if (preferJobQuery) {
      getPublicJobById(idStr, probeConfig)
        .then((res) => {
          if (!isMounted) return;
          const j = res.data?.data?.job || res.data?.data?.data || res.data?.data || res.data;
          if (res.success && j && String(j._id || j.id || "") === idStr) {
            handleResolvedItem(j, true);
          } else {
            getPublicInternshipById(idStr, probeConfig)
              .then((internRes) => {
                if (!isMounted) return;
                const item = internRes.data?.data?.internship || internRes.data?.data?.data || internRes.data?.data || internRes.data;
                if (internRes.success && item && String(item._id || item.id || "") === idStr) {
                  handleResolvedItem(item, false);
                } else {
                  handleMissingOpportunity();
                }
              })
              .catch(handleMissingOpportunity);
          }
        })
        .catch(() => {
          if (!isMounted) return;
          getPublicInternshipById(idStr, probeConfig)
            .then((internRes) => {
              if (!isMounted) return;
              const item = internRes.data?.data?.internship || internRes.data?.data?.data || internRes.data?.data || internRes.data;
              if (internRes.success && item && String(item._id || item.id || "") === idStr) {
                handleResolvedItem(item, false);
              } else {
                handleMissingOpportunity();
              }
            })
            .catch(handleMissingOpportunity);
        });
    } else {
      getPublicInternshipById(idStr, probeConfig)
        .then((res) => {
          if (!isMounted) return;
          const item = res.data?.data?.internship || res.data?.data?.data || res.data?.data || res.data;
          if (res.success && item && String(item._id || item.id || "") === idStr) {
            handleResolvedItem(item, false);
          } else {
            getPublicJobById(idStr, probeConfig)
              .then((jobRes) => {
                if (!isMounted) return;
                const j = jobRes.data?.data?.job || jobRes.data?.data?.data || jobRes.data?.data || jobRes.data;
                if (jobRes.success && j && String(j._id || j.id || "") === idStr) {
                  handleResolvedItem(j, true);
                } else {
                  handleMissingOpportunity();
                }
              })
              .catch(handleMissingOpportunity);
          }
        })
        .catch(() => {
          if (!isMounted) return;
          getPublicJobById(idStr, probeConfig)
            .then((jobRes) => {
              if (!isMounted) return;
              const j = jobRes.data?.data?.job || jobRes.data?.data?.data || jobRes.data?.data || jobRes.data;
              if (jobRes.success && j && String(j._id || j.id || "") === idStr) {
                handleResolvedItem(j, true);
              } else {
                handleMissingOpportunity();
              }
            })
            .catch(handleMissingOpportunity);
        });
    }

    return () => {
      isMounted = false;
    };
  }, [urlId, type, items, navigate, location.pathname, isPremiumSection, navigatePath, checkIsJob, selected]);

  // Real-time removal: drop detailedItem and navigate off deleted IDs immediately
  useEffect(() => {
    return subscribeOpportunityRemoved(({ id: removedId }) => {
      if (!removedId) return;
      const targetId = String(removedId);
      setDetailedItem((prev) => {
        if (!prev) return prev;
        const prevId = String(prev._id || prev.id || prev.slug || "");
        return prevId === targetId ? null : prev;
      });
      if (urlId && String(urlId) === targetId) {
        const fallbackBase =
          navigatePath ||
          (isPremiumSection
            ? `/student/premium-opportunities/${type === "job" ? "job" : "internship"}`
            : `/student/opportunities/${type === "job" ? "job" : "internship"}`);
        toast.error("This opportunity was removed.", { id: `removed-${targetId}` });
        navigate(fallbackBase, { replace: true });
      }
    });
  }, [urlId, navigate, navigatePath, isPremiumSection, type]);

  // 2. Normalize query params (?id=...) to path params (/job/:id or /internship/:id)
  useEffect(() => {
    const queryId = searchParams.get("id") || searchParams.get("slug");
    if (queryId && !paramId) {
      const basePath = getBasePath(selected);
      navigate(`${basePath}/${queryId}`, { replace: true });
    }
  }, [searchParams, paramId, type, navigate, selected, isPremiumSection, getBasePath]);

  const hasAutoNavigatedRef = useRef(false);

  // 3. Set path param if none provided and selected item is ready
  useEffect(() => {
    if (!paramId && selected) {
      const targetId = selected?._id || selected?.id || selected?.slug;
      if (targetId) {
        const basePath = getBasePath(selected);
        hasAutoNavigatedRef.current = true;
        navigate(`${basePath}/${targetId}`, { replace: true, state: { selectedSlug: targetId } });
      }
    }
  }, [paramId, selected, type, navigate, isPremiumSection, getBasePath]);

  // 4. Fallback detail loader when no urlId is set yet
  useEffect(() => {
    if (urlId) return;

    const targetId = selected?.id || selected?._id;
    const targetIdStr = targetId ? String(targetId) : "";
    const isValidId = Boolean(targetIdStr && /^[0-9a-fA-F]{24}$/.test(targetIdStr));
    if (!isValidId) {
      let active = true;
      void Promise.resolve().then(() => {
        if (active) setDetailedItem(null);
      });
      return () => {
        active = false;
      };
    }

    const isAlreadyRecorded = recordedViewIdsRef.current.has(targetIdStr);
    if (!isAlreadyRecorded) {
      recordedViewIdsRef.current.add(targetIdStr);
    }
    const fallbackConfig = isAlreadyRecorded
      ? { suppressErrorToast: true, params: { skipView: "1" } }
      : { suppressErrorToast: true };

    let isMounted = true;
    const preferJobQuery =
      type === "job" ||
      location.pathname.includes("/job") ||
      Boolean(selected && checkIsJob(selected));
    if (preferJobQuery) {
      getPublicJobById(targetId, fallbackConfig)
        .then((res) => {
          if (!isMounted) return;
          const j = res.data?.data?.job || res.data?.data?.data || res.data?.data || res.data;
          if (res.success && j && String(j._id || j.id || targetId) === String(targetId)) {
            setDetailedItem(buildDetailedJobItem(j, selected));
          }
        })
        .catch(() => { });
    } else {
      getPublicInternshipById(targetId, fallbackConfig)
        .then((res) => {
          if (!isMounted) return;
          const item = res.data?.data?.internship || res.data?.data?.data || res.data?.data || res.data;
          if (res.success && item && String(item._id || item.id || targetId) === String(targetId)) {
            setDetailedItem(buildDetailedInternshipItem(item, selected));
          }
        })
        .catch(() => { });
    }

    return () => {
      isMounted = false;
    };
  }, [type, selected, urlId, checkIsJob, location.pathname]);

  const [mobileTab, setMobileTab] = useState("list");

  useEffect(() => {
    if (urlId) {
      if (hasAutoNavigatedRef.current) {
        hasAutoNavigatedRef.current = false;
        return;
      }
      let active = true;
      void Promise.resolve().then(() => {
        if (active) setMobileTab("detail");
      });
      return () => {
        active = false;
      };
    }
  }, [urlId]);

  const handleSelect = (selectedId) => {
    const nextSelected = (displayItems || filtered).find(
      (entry) =>
        String(entry.id) === String(selectedId) ||
        String(entry._id) === String(selectedId) ||
        String(entry.slug) === String(selectedId)
    );
    if (!nextSelected) return;
    const targetId = nextSelected._id || nextSelected.id || nextSelected.slug;

    const basePath = getBasePath(nextSelected);
    navigate(`${basePath}/${targetId}`, { replace: false, state: { selectedSlug: targetId, opportunity: nextSelected } });
    setMobileTab("detail");
  };

  const currentActiveId = String(urlId || selected?._id || selected?.id || selected?.slug || "");
  const detailedId = String(detailedItem?._id || detailedItem?.id || detailedItem?.slug || "");
  const isDetailedMatching = Boolean(
    detailedItem &&
    currentActiveId &&
    detailedId === currentActiveId
  );
  const isEmptyResults = !isLoading && displayItems.length === 0;
  const itemToDisplay = isEmptyResults
    ? null
    : isDetailedMatching
      ? detailedItem
      : (selected || detailedItem);

  return (
    <main className="flex-1 bg-[#F4F7FB] w-full min-h-screen lg:min-h-0 lg:h-[calc(100vh-80px)] lg:max-h-[calc(100vh-80px)] lg:overflow-hidden px-3 sm:px-6 lg:px-8 py-4 sm:py-5 flex flex-col gap-3.5 sm:gap-4 font-sans">
      <div className={`shrink-0 w-full ${mobileTab === "detail" ? "hidden lg:block" : "block"}`}>
        <SearchFilter
          type={type}
          search={search}
          onSearchChange={setSearch}
          filters={filters}
          activeFilter={filter}
          onFilterChange={setFilter}
        />
      </div>

      <div className="flex-1 min-h-0 w-full lg:h-full">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(340px,400px)_minmax(0,1fr)] gap-4 sm:gap-5 items-stretch lg:h-full lg:min-h-0">
          <div className={`lg:h-full lg:min-h-0 ${mobileTab === "detail" ? "hidden lg:block" : "block"}`}>
            <InternshipListPanel
              type={type}
              items={displayItems}
              isLoading={isLoading}
              error={error}
              selectedId={selected?._id || selected?.id || detailedItem?._id || detailedItem?.id}
              onSelect={handleSelect}
            />
          </div>

          <div className={`min-w-0 lg:h-full lg:min-h-0 ${mobileTab === "list" ? "hidden lg:block" : "block"}`}>
            <OpportunityDetailPanel
              item={itemToDisplay}
              isEmpty={isEmptyResults}
              type={itemToDisplay ? (checkIsJob(itemToDisplay) ? "job" : "internship") : type}
              onBack={() => {
                if (window.innerWidth >= 1024 && navigatePath) {
                  navigate(navigatePath);
                } else {
                  setMobileTab("list");
                }
              }}
            />
          </div>
        </div>
      </div>
    </main>
  );
}
