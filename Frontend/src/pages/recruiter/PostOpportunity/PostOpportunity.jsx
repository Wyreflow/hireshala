import { useState, useCallback, useRef } from "react";
import { useLocation } from "react-router-dom";
import {
  getRecruiterBasePath,
  isManagedHiringPortalPath,
} from "../../../utils/helper/recruiterBasePath";
import toast from "react-hot-toast";
import { isRequestCanceled } from "../../../utils/error/errorHandler";
import VerificationPending from "./VerificationPending";
import OpportunityModerationBanners from "../common/OpportunityModerationBanners";
import ListingsTable from "./ListingsTable";
import Applications from "../Applications/Applications";
import {
  getRecruiterPostedJobs,
  updateJob,
  deleteJob,
} from "../../../services/recruiter/recruiter-job";
import {
  getRecruiterPostedInternships,
  updateInternship,
  deleteInternship,
} from "../../../services/recruiter/recruiter-internship";

import { formatWorkMode, isDeadlineExpired } from "../../../utils/helper/opportunityFormatter";
import {
  parseLocationString,
  parseFieldString,
  getItemTimestamp,
  extractModerationFields,
} from "../Dashboard/component/dashboardHelpers";
import { useMountedRef } from "../../../hooks/useMountedRef";
import { useVisibilityOpportunitySync } from "../../../hooks/useVisibilityOpportunitySync";

const STATUS_FILTER_MAP = {
  "Under Review": "UNDER_REVIEW",
  Recheck: "RECHECK",
  "Recheck / Need improvement": "RECHECK",
  Onhold: "ON_HOLD",
  "On Hold": "ON_HOLD",
  Accepted: "PUBLISHED",
  Published: "PUBLISHED",
  Active: "PUBLISHED",
  Inactive: "CLOSED",
  Draft: "DRAFT",
  Closed: "CLOSED",
  Expired: "EXPIRED",
  Rejected: "REJECTED",
  Deleted: "DELETED_BY_RECRUITER",
  "Deleted by Admin": "DELETED_BY_ADMIN",
};


const formatListingItem = (item, isInternship) => {
  if (!item) return null;

  const rawDeadline =
    item.applicationDeadline ||
    item.applicationEndDate ||
    item.deadline;

  const isExpired = isDeadlineExpired(item) || isDeadlineExpired(rawDeadline);
  const rawStatusUpper = String(item.status || "").toUpperCase();
  const isDraft = rawStatusUpper === "DRAFT";
  const isPublishedOrActive = rawStatusUpper === "PUBLISHED" || rawStatusUpper === "ACTIVE";

  const isClosedStatus =
    (isPublishedOrActive && isExpired) ||
    rawStatusUpper === "CLOSED" ||
    rawStatusUpper === "EXPIRED" ||
    rawStatusUpper === "ON_HOLD";

  const isUnderReview = rawStatusUpper === "UNDER_REVIEW" || rawStatusUpper === "UNDER REVIEW";
  const isRecheck = rawStatusUpper === "RECHECK";
  const isPendingPayment = rawStatusUpper === "PENDING_PAYMENT" || rawStatusUpper === "PENDING PAYMENT";
  const isRejected = rawStatusUpper === "REJECTED" || rawStatusUpper === "REJECT";
  const isDeleted = rawStatusUpper === "DELETED" || item.isDeleted === true;
  const deleterRole = String(
    item.deletedBy?.role || item.deletedByRole || ""
  ).trim().toLowerCase();
  const isDeletedByAdmin =
    isDeleted && ["admin", "subadmin", "manager"].includes(deleterRole);

  let displayStatus = "Active";
  if (isDeletedByAdmin) displayStatus = "Deleted by Admin";
  else if (isDeleted) displayStatus = "Deleted";
  else if (isClosedStatus) displayStatus = "Closed";
  else if (isRecheck) displayStatus = "Recheck";
  else if (isUnderReview) displayStatus = "Under Review";
  else if (isPendingPayment) displayStatus = "Pending Payment";
  else if (isDraft) displayStatus = "Draft";
  else if (isRejected) displayStatus = "Rejected";

  const statusKey = isDeleted
    ? "DELETED"
    : rawStatusUpper === "CLOSED"
    ? "CLOSED"
    : rawStatusUpper === "ON_HOLD"
    ? "ON_HOLD"
    : isExpired || rawStatusUpper === "EXPIRED"
    ? "EXPIRED"
    : rawStatusUpper || "UNDER_REVIEW";

  const openings = item.numberOfOpenings ?? null;

  const formatFieldSafe = parseFieldString;

  const department = formatFieldSafe(
    item.department ||
    item.category ||
    item.domain ||
    item.industry,
    "—"
  );

  const rawLocation = item.location || item.city || item.workLocation;
  let location = "—";
  if (item.isRemote) location = "Remote";
  else if (rawLocation) location = parseLocationString(rawLocation);

  const locStrLower = typeof location === "string" ? location.toLowerCase() : "";
  const formattedWorkMode = formatWorkMode(
    item.workMode || item.mode,
    item.workModes,
  );
  const mode = formatFieldSafe(
    formattedWorkMode ||
    item.workMode ||
    item.mode ||
    item.jobType ||
    item.employmentType,
    item.isRemote || locStrLower.includes("remote") ? "Remote" : "Hybrid"
  );

  const applicationsCount =
    item.applicationCount ??
    item.applicationsCount ??
    item.applicantsCount ??
    item.totalApplications ??
    0;

  return {
    id: item._id || item.id,
    _id: item._id || item.id,
    jobId: item.jobId || null,
    internshipId: item.internshipId || null,

    jobTitle:
      item.title ||
      item.jobTitle ||
      item.internshipTitle ||
      item.roleTitle ||
      "Untitled Opportunity",
    openings,
    department,
    location,
    mode,
    applicationsCount,

    status: displayStatus,

    rawStatus: statusKey,

    views: item.views || item.viewsCount || 0,
    uniqueViews: item.uniqueViews || 0,

    datePosted: item.createdAt || item.publishedAt || item.datePosted
      ? new Date(item.createdAt || item.publishedAt || item.datePosted).toISOString().split("T")[0]
      : "N/A",

    applicationDeadline: rawDeadline || null,
    ...extractModerationFields(item),

    rawJob: {
      ...item,
      status: statusKey,
    },

    isInternship,
    isDeletedByAdmin,
    deletedAt: item.deletedAt || null,
    deletionReason: item.deletionReason || "",
    isPaid: Boolean(item.isPaid),
    isManaged: Boolean(item.isManaged),
    paidVisibilityDays: item.paidVisibilityDays ?? null,
    paidExpiresAt: item.paidExpiresAt || null,
    remainingPaidDays: item.remainingPaidDays ?? null,
    closedAt: item.closedAt || null,
    reopenedAt: item.reopenedAt || null,
    reopenHistory: Array.isArray(item.reopenHistory) ? item.reopenHistory : [],
  };
};

const processListingResult = (result) => {
  const resData = result.res?.data;
  let items = [];

  if (Array.isArray(resData)) {
    items = resData;
  } else if (resData && typeof resData === "object") {
    const innerData = resData.data || resData;
    if (Array.isArray(innerData)) {
      items = innerData;
    } else if (innerData && typeof innerData === "object") {
      const candidates =
        innerData.jobs ||
        innerData.internships ||
        innerData.opportunities ||
        innerData.items ||
        innerData.listings ||
        innerData.data;

      if (Array.isArray(candidates)) {
        items = candidates;
      } else if (candidates && typeof candidates === "object" && Array.isArray(candidates.data)) {
        items = candidates.data;
      }
    }
  }

  const isInternship = result.type === "internship";
  const d = resData?.data || resData || {};

  const count =
    d.pagination?.totalJobs ||
    d.pagination?.totalInternships ||
    d.totalJobs ||
    d.totalInternships ||
    d.total ||
    items.length;
  const pages = d.pagination?.totalPages || Math.ceil(count / 10) || 1;

  const formatted = items
    .map((item) => formatListingItem(item, isInternship))
    .filter(Boolean);

  return { formatted, count, pages };
};

const PostOpportunity = ({ listType = "all" }) => {
  const location = useLocation();
  const basePath = getRecruiterBasePath(location.pathname);
  const isManagedPortal = isManagedHiringPortalPath(location.pathname);
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("All");
  const [opportunityTypeFilter, setOpportunityTypeFilter] = useState("All");
  const [currentPage, setCurrentPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
  const [selectedApplicationsItem, setSelectedApplicationsItem] = useState(null);
  const [prevLocationKey, setPrevLocationKey] = useState(location.key);

  if (location.key !== prevLocationKey) {
    setPrevLocationKey(location.key);
    setSelectedApplicationsItem(null);
  }

  const mountedRef = useMountedRef();
  const requestIdRef = useRef(0);
  const silentInFlightRef = useRef(false);

  const fetchJobs = useCallback(async ({ silent = false } = {}) => {
    if (silent && silentInFlightRef.current) return;
    if (silent) {
      silentInFlightRef.current = true;
    }

    const requestId = ++requestIdRef.current;

    if (!silent) {
      setLoading(true);
    }
    const params = { page: currentPage, limit: 50 };

    if (
      statusFilter &&
      statusFilter !== "All"
    ) {
      params.status = STATUS_FILTER_MAP[statusFilter] || statusFilter.toUpperCase();
    }

    try {
      const promises = [];
      const includeJobs =
        (listType === "all" || listType === "jobs") &&
        opportunityTypeFilter !== "Internships";
      const includeInternships =
        (listType === "all" || listType === "internships") &&
        opportunityTypeFilter !== "Jobs";

      if (includeJobs) {
        promises.push(getRecruiterPostedJobs(params).then((res) => ({ type: "job", res })));
      }
      if (includeInternships) {
        promises.push(getRecruiterPostedInternships(params).then((res) => ({ type: "internship", res })));
      }

      const results = await Promise.all(promises);
      if (!mountedRef.current || requestId !== requestIdRef.current) {
        return;
      }
      const combinedListings = [];
      let totalCount = 0;
      let totalPagesCount = 1;

      results.forEach((result) => {
        const { formatted, count, pages } = processListingResult(result);
        totalCount += count;
        totalPagesCount = Math.max(totalPagesCount, pages);
        combinedListings.push(...formatted);
      });

      combinedListings.sort(
        (a, b) => getItemTimestamp(b.rawJob) - getItemTimestamp(a.rawJob)
      );

      if (combinedListings.length === 0) {
        setListings([]);
        setPagination({ total: totalCount, totalPages: totalPagesCount });
      } else {
        setListings(combinedListings);
        setPagination({ total: totalCount, totalPages: totalPagesCount });
      }

    } catch (err) {
      if (isRequestCanceled(err) || !mountedRef.current || requestId !== requestIdRef.current) {
        return;
      }
      console.error("Error fetching recruiter listings:", err);
      setListings([]);
      setPagination({ total: 0, totalPages: 1 });
      toast.error("Failed to load your listings. Please try again.");
    } finally {
      if (silent) {
        silentInFlightRef.current = false;
      }
      if (mountedRef.current && requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [currentPage, statusFilter, opportunityTypeFilter, listType, mountedRef]);

  useVisibilityOpportunitySync(fetchJobs);

  const handleToggleCloseJob = async (jobId, isInternshipItem, currentStatus, newDeadline) => {
    const isIntern = isInternshipItem || listType === "internships";
    const isCurrentlyInactive = ["Closed", "Inactive", "On Hold", "Expired"].includes(currentStatus);
    const newStatus = isCurrentlyInactive ? "PUBLISHED" : "CLOSED";
    const payload = { status: newStatus };
    if (newStatus === "PUBLISHED" && newDeadline) {
      if (isIntern) {
        payload.applicationDeadline = `${newDeadline}T23:59:59`;
      } else {
        payload.applicationEndDate = `${newDeadline}T23:59:59`;
      }
    }

    let res = isIntern
      ? await updateInternship(jobId, payload)
      : await updateJob(jobId, payload);

    if (!res?.success) {
      const altPayload = { status: newStatus };
      if (newStatus === "PUBLISHED" && newDeadline) {
        if (isIntern) {
          altPayload.applicationEndDate = `${newDeadline}T23:59:59`;
        } else {
          altPayload.applicationDeadline = `${newDeadline}T23:59:59`;
        }
      }
      res = isIntern
        ? await updateJob(jobId, altPayload)
        : await updateInternship(jobId, altPayload);
    }

    if (res?.success) {
      toast.success(`Opportunity ${newStatus === "CLOSED" ? "closed" : "reopened"} successfully!`);
      fetchJobs();
    } else {
      toast.error(res?.message || "Failed to update status.");
    }
  };

  const handleDeleteJob = async (jobId, isInternshipItem) => {
    const isIntern = isInternshipItem || listType === "internships";
    let res = isIntern ? await deleteInternship(jobId) : await deleteJob(jobId);

    if (!res?.success) {
      res = isIntern ? await deleteJob(jobId) : await deleteInternship(jobId);
    }

    if (res?.success) {
      toast.success("Opportunity deleted successfully!");
      fetchJobs();
    } else {
      toast.error(res?.message || "Failed to delete item.");
    }
  };

  if (selectedApplicationsItem) {
    return (
      <Applications
        jobId={selectedApplicationsItem.id || selectedApplicationsItem._id}
        postTitle={
          selectedApplicationsItem.jobTitle ||
          selectedApplicationsItem.title ||
          ""
        }
        onBack={() => setSelectedApplicationsItem(null)}
        backLabel="Back to Jobs & Internships"
      />
    );
  }

  return (
    <div className="flex flex-col gap-6 w-full">
      <OpportunityModerationBanners items={listings} basePath={basePath} />
      {!isManagedPortal && (
        <VerificationPending
          underReviewCount={
            listings.filter(
              (item) =>
                item.status === "Under Review" ||
                item.status === "Recheck" ||
                item.status === "Recheck / Need improvement"
            ).length
          }
        />
      )}
      <ListingsTable
        listings={listings}
        loading={loading}
        selectedOpportunityType={opportunityTypeFilter}
        onOpportunityTypeChange={(newType) => {
          setOpportunityTypeFilter(newType);
          setCurrentPage(1);
        }}
        selectedStatus={statusFilter}
        onStatusChange={(newStatus) => {
          setStatusFilter(newStatus);
          setCurrentPage(1);
        }}
        currentPage={currentPage}
        totalPages={pagination.totalPages}
        totalListings={pagination.total}
        onPageChange={setCurrentPage}
        onDeleteJob={handleDeleteJob}
        onToggleCloseJob={handleToggleCloseJob}
        onRefresh={fetchJobs}
        onViewApplications={(item) => setSelectedApplicationsItem(item)}
        newOpportunityPath={listType === "internships" ? `${basePath}/post-internship` : `${basePath}/post-job`}
        listingDetailsPath={listType === "internships" ? `${basePath}/internships/details` : `${basePath}/jobs/details`}
      />
    </div>
  );
};

export default PostOpportunity;