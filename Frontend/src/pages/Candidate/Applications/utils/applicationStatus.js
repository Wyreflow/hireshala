// Shared presentation metadata for candidate application statuses.
// Status values mirror the backend enum in `application.model.js`.
import { subscribeLiveSync } from "../../../../utils/opportunityEvents";

const redBadge = (label) => ({
  label,
  className: "bg-[#FEF2F2] text-[#B91C1C] ring-1 ring-inset ring-[#FECACA]",
  dotClassName: "bg-[#EF4444]",
});

const STATUS_META = {
  APPLIED: {
    label: "Applied",
    className: "bg-[#EFF6FF] text-[#1D4ED8] ring-1 ring-inset ring-[#BFDBFE]",
    dotClassName: "bg-[#3B82F6]",
  },
  UNDER_REVIEW: {
    label: "Under Review",
    className: "bg-[#FFFBEB] text-[#B45309] ring-1 ring-inset ring-[#FDE68A]",
    dotClassName: "bg-[#F59E0B]",
  },
  ONHOLD: {
    label: "On Hold",
    className: "bg-[#FFFBEB] text-[#B45309] ring-1 ring-inset ring-[#FDE68A]",
    dotClassName: "bg-[#F59E0B]",
  },
  SHORTLISTED: {
    label: "Shortlisted",
    className: "bg-[#EEF2FF] text-[#4338CA] ring-1 ring-inset ring-[#C7D2FE]",
    dotClassName: "bg-[#6366F1]",
  },
  NOT_SHORTLISTED: redBadge("Not Shortlisted"),
  INTERVIEW_SCHEDULED: {
    label: "Interview Scheduled",
    className: "bg-[#F5F3FF] text-[#6D28D9] ring-1 ring-inset ring-[#DDD6FE]",
    dotClassName: "bg-[#8B5CF6]",
  },
  SELECTED: {
    label: "Selected",
    className: "bg-[#ECFDF5] text-[#047857] ring-1 ring-inset ring-[#A7F3D0]",
    dotClassName: "bg-[#10B981]",
  },
  ACCEPTED: {
    label: "Selected",
    className: "bg-[#ECFDF5] text-[#047857] ring-1 ring-inset ring-[#A7F3D0]",
    dotClassName: "bg-[#10B981]",
  },
  OFFER_ACCEPTED: {
    label: "Offer Accepted",
    className: "bg-[#ECFDF5] text-[#047857] ring-1 ring-inset ring-[#A7F3D0]",
    dotClassName: "bg-[#10B981]",
  },
  JOINING_PENDING: {
    label: "Joining Pending",
    className: "bg-[#ECFDF5] text-[#047857] ring-1 ring-inset ring-[#A7F3D0]",
    dotClassName: "bg-[#10B981]",
  },
  JOINED: {
    label: "Joined",
    className: "bg-[#ECFDF5] text-[#047857] ring-1 ring-inset ring-[#A7F3D0]",
    dotClassName: "bg-[#10B981]",
  },
  REJECTED: {
    label: "Rejected",
    className: "bg-[#FEF2F2] text-[#B91C1C] ring-1 ring-inset ring-[#FECACA]",
    dotClassName: "bg-[#EF4444]",
  },
  NOT_JOINED: {
    label: "Not Joined",
    className: "bg-[#FEF2F2] text-[#B91C1C] ring-1 ring-inset ring-[#FECACA]",
    dotClassName: "bg-[#EF4444]",
  },
  WITHDRAWN: {
    label: "Withdrawn",
    className: "bg-[#F1F5F9] text-[#475569] ring-1 ring-inset ring-[#CBD5E1]",
    dotClassName: "bg-[#94A3B8]",
  },
  OFFER_DECLINED: {
    label: "Offer Declined",
    className: "bg-[#F1F5F9] text-[#475569] ring-1 ring-inset ring-[#CBD5E1]",
    dotClassName: "bg-[#94A3B8]",
  },
  JOB_DELETED: redBadge("Job Deleted"),
  INTERNSHIP_DELETED: redBadge("Internship Deleted"),
};

const FALLBACK_META = STATUS_META.APPLIED;

/**
 * Normalize a raw backend status into a presentable label + badge styles.
 * Works with "INTERVIEW_SCHEDULED", "interview scheduled" and undefined values.
 */
export const getApplicationStatus = (status) => {
  const normalized = String(status ?? "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");

  if (!normalized) return { key: "APPLIED", ...FALLBACK_META };

  const meta = STATUS_META[normalized];
  if (meta) return { key: normalized, ...meta };

  // Unknown status: show a readable label instead of the raw enum value.
  const label = String(status)
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/^\w/, (c) => c.toUpperCase());

  return {
    key: normalized,
    label,
    className: FALLBACK_META.className,
    dotClassName: FALLBACK_META.dotClassName,
  };
};

const UNAVAILABLE_OPPORTUNITY_STATUSES = new Set(["DELETED", "REJECTED"]);

export const isOpportunityUnavailableStatus = (opportunityStatus) =>
  UNAVAILABLE_OPPORTUNITY_STATUSES.has(
    String(opportunityStatus ?? "")
      .trim()
      .toUpperCase()
  );

const hasMissingPopulatedOpportunity = (container) => {
  if (!container || typeof container !== "object") return false;
  const typeUpper = String(container.type || container.applicationType || "")
    .trim()
    .toUpperCase();
  if (typeUpper === "INTERNSHIP") {
    return "internshipId" in container && !container.internshipId;
  }
  if (typeUpper === "JOB") {
    return "jobId" in container && !container.jobId;
  }
  return (
    ("jobId" in container && !container.jobId && !container.internshipId) ||
    ("internshipId" in container && !container.internshipId && !container.jobId)
  );
};

/**
 * Returns true when an application's underlying job or internship was deleted
 * either by Admin or by the Recruiter (soft-delete via status/isDeleted/deletedAt
 * or hard-delete resulting in a null populated reference).
 */
export const isApplicationOpportunityDeleted = (application) => {
  if (!application || typeof application !== "object") return false;
  const raw = application.rawApplication;
  if (application.isOpportunityDeleted === true || raw?.isOpportunityDeleted === true) {
    return true;
  }
  if (hasMissingPopulatedOpportunity(raw) || hasMissingPopulatedOpportunity(application)) {
    return true;
  }
  const opp = raw?.jobId || raw?.internshipId || application.jobId || application.internshipId;
  if (opp && typeof opp === "object") {
    const oppStatus = String(opp.status || "").trim().toUpperCase();
    if (oppStatus !== "PUBLISHED" && (opp.isDeleted === true || Boolean(opp.deletedAt))) {
      return true;
    }
  }
  return false;
};

/**
 * Resolves the effective display status for a candidate's application.
 * Shows "Job Deleted" / "Internship Deleted" whenever the underlying listing
 * is DELETED, REJECTED, or removed by the recruiter, and restores the saved
 * application status (e.g. "Applied") if the post is later re-approved to PUBLISHED.
 */
export const resolveCandidateApplicationStatus = (application) => {
  const oppStatus =
    application?.opportunityStatus ??
    application?.rawApplication?.jobId?.status ??
    application?.rawApplication?.internshipId?.status ??
    application?.jobId?.status ??
    application?.internshipId?.status ??
    "";
  const isDeletedByFlagOrNullRef = isApplicationOpportunityDeleted(application);
  const normalizedOppStatus =
    isDeletedByFlagOrNullRef && !oppStatus
      ? "DELETED"
      : String(oppStatus).trim().toUpperCase();

  if (isDeletedByFlagOrNullRef || isOpportunityUnavailableStatus(normalizedOppStatus)) {
    const isInternship =
      String(application?.type || application?.applicationType || "")
        .trim()
        .toLowerCase()
        .includes("intern") ||
      Boolean(application?.internshipId || application?.rawApplication?.internshipId);
    const key = isInternship ? "INTERNSHIP_DELETED" : "JOB_DELETED";
    return {
      ...getApplicationStatus(key),
      isOpportunityUnavailable: true,
      opportunityStatus: normalizedOppStatus || "DELETED",
    };
  }

  return {
    ...getApplicationStatus(application?.status),
    isOpportunityUnavailable: false,
    opportunityStatus: normalizedOppStatus,
  };
};

const extractRefId = (ref) => {
  if (!ref) return "";
  if (typeof ref === "string") return ref;
  return ref?._id ? String(ref._id) : ref?.id ? String(ref.id) : "";
};

export const getApplicationOpportunityId = (application) => {
  if (!application || typeof application !== "object") return "";
  if (application.opportunityId) return String(application.opportunityId);
  return (
    extractRefId(application.rawApplication?.jobId) ||
    extractRefId(application.rawApplication?.internshipId) ||
    extractRefId(application.jobId) ||
    extractRefId(application.internshipId) ||
    ""
  );
};

const patchOpportunityContainer = (container, normalizedStatus) => {
  if (!container || typeof container !== "object") return container;
  let updated = null;
  ["jobId", "internshipId"].forEach((key) => {
    if (container[key] && typeof container[key] === "object") {
      updated = updated || { ...container };
      updated[key] = { ...container[key], status: normalizedStatus };
    }
  });
  return updated || container;
};

export const applyOpportunityStatusToRecord = (application, targetId, nextStatus) => {
  if (!application || !targetId || !nextStatus) return application;
  if (getApplicationOpportunityId(application) !== String(targetId)) {
    return application;
  }

  const normalized = String(nextStatus).trim().toUpperCase();
  const nextRecord = {
    ...patchOpportunityContainer(application, normalized),
    opportunityStatus: normalized,
  };
  if (nextRecord.rawApplication) {
    nextRecord.rawApplication = patchOpportunityContainer(nextRecord.rawApplication, normalized);
  }
  return nextRecord;
};

const SNAPSHOT_STORAGE_KEY = "hireshala_candidate_app_snapshots_v1";
const memorySnapshotCache = new Map();

const readSnapshotStore = () => {
  if (typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(SNAPSHOT_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
};

export const getApplicationSnapshot = (applicationId) => {
  if (!applicationId) return null;
  const key = String(applicationId);
  if (memorySnapshotCache.has(key)) return memorySnapshotCache.get(key);
  const store = readSnapshotStore();
  if (store[key]) {
    memorySnapshotCache.set(key, store[key]);
    return store[key];
  }
  return null;
};

export const rememberApplicationSnapshot = (applicationId, snapshot) => {
  if (!applicationId || !snapshot?.title) return;
  const key = String(applicationId);
  const cleanSnapshot = {
    title: snapshot.title,
    companyName: snapshot.companyName || "",
    logo: snapshot.logo || "",
    location: snapshot.location || "",
    salary: snapshot.salary || "",
    employmentType: snapshot.employmentType || "",
    opportunityId: snapshot.opportunityId || "",
  };
  memorySnapshotCache.set(key, cleanSnapshot);
  if (typeof localStorage === "undefined") return;
  try {
    const store = readSnapshotStore();
    store[key] = cleanSnapshot;
    localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota / privacy mode errors cleanly.
  }
};

export const rememberSubmittedApplicationSnapshot = (apiResponse, snapshot) => {
  const createdApp =
    apiResponse?.data?.data?.application ||
    apiResponse?.data?.application ||
    apiResponse?.data?.data ||
    apiResponse?.data;
  const createdId = createdApp?._id || createdApp?.id;
  if (createdId && snapshot?.title) {
    rememberApplicationSnapshot(createdId, snapshot);
  }
};

const isPlaceholderCompany = (name) => {
  const normalized = String(name || "").trim().toLowerCase();
  return !normalized || normalized === "hireshala" || normalized === "hireshala partner";
};

export const mergeCachedApplicationMeta = (appKey, liveMeta) => {
  const cached = appKey ? getApplicationSnapshot(appKey) : null;
  const liveTitle = liveMeta?.title || "";
  const liveCompany = liveMeta?.companyName || "";
  const cachedCompany = cached?.companyName || "";
  const resolvedCompanyName =
    liveTitle && !isPlaceholderCompany(liveCompany)
      ? liveCompany
      : (!isPlaceholderCompany(cachedCompany) ? cachedCompany : liveCompany || cachedCompany);
  const resolved = {
    title: liveTitle || cached?.title || liveMeta?.fallbackTitle || "",
    companyName: resolvedCompanyName,
    logo: liveMeta.logo || cached?.logo || "",
    location:
      (liveMeta.hasLocation ? liveMeta.location : cached?.location) || liveMeta.location || "India",
    salary: (liveMeta.hasSalary ? liveMeta.salary : cached?.salary) || liveMeta.salary || "",
    employmentType: liveMeta.employmentType || cached?.employmentType || "",
    opportunityId: liveMeta.opportunityId || cached?.opportunityId || "",
  };
  if (appKey && liveTitle) {
    rememberApplicationSnapshot(appKey, resolved);
  }
  return resolved;
};

export const subscribeApplicationLiveSync = ({
  isActive,
  matchesOpportunityId,
  onPatchStatus,
  onRefresh,
}) =>
  subscribeLiveSync({
    onRefresh: () => {
      if (isActive()) onRefresh();
    },
    onOpportunityChange: ({ id: changedId, status: nextStatus } = {}) => {
      if (!isActive() || !changedId) return;
      const targetId = String(changedId);
      if (matchesOpportunityId && !matchesOpportunityId(targetId)) return;
      if (nextStatus) onPatchStatus(targetId, nextStatus);
      onRefresh();
    },
  });

export default getApplicationStatus;
