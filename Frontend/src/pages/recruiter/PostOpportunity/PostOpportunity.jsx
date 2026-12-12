import { useEffect, useState, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { getRecruiterBasePath } from "../../../utils/helper/recruiterBasePath";
import toast from "react-hot-toast";
import VerificationPending from "./VerificationPending";
import DeletedOpportunitiesBanner from "../common/DeletedOpportunitiesBanner";
import RejectedOpportunitiesBanner from "../common/RejectedOpportunitiesBanner";
import ListingsTable from "./ListingsTable";
import {
  getRecruiterPostedJobs,
  updateJob,
  deleteJob,
} from "../../../services/recuriter/recruiter-job";
import {
  getRecruiterPostedInternships,
  updateInternship,
  deleteInternship,
} from "../../../services/recuriter/recruiter-internship";

import { isDeadlineExpired } from "../../../utils/helper/opportunityFormatter";
import {
  parseLocationString,
  parseFieldString,
} from "../Dashboard/component/dashboardHelpers";
import { subscribeOpportunityRemoved } from "../../../utils/opportunityEvents";

const STATUS_FILTER_MAP = {
  "Under Review": "UNDER_REVIEW",
  Onhold: "ON_HOLD",
  Accepted: "PUBLISHED",
  Published: "PUBLISHED",
  Draft: "DRAFT",
  Closed: "EXPIRED",
  Expired: "EXPIRED",
  Rejected: "REJECTED",
  Deleted: "DELETED",
  "Deleted by Admin": "DELETED",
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

  const isClosedStatus =
    (!(isInternship && isDraft) && isExpired) ||
    rawStatusUpper === "CLOSED" ||
    rawStatusUpper === "EXPIRED";

  const isUnderReview = rawStatusUpper === "UNDER_REVIEW" || rawStatusUpper === "UNDER REVIEW";
  const isPendingPayment = rawStatusUpper === "PENDING_PAYMENT" || rawStatusUpper === "PENDING PAYMENT";
  const isRejected = rawStatusUpper === "REJECTED" || rawStatusUpper === "REJECT";
  const isDeleted = rawStatusUpper === "DELETED";

  let displayStatus = "Active";
  if (isDeleted) displayStatus = "Deleted by Admin";
  else if (isClosedStatus) displayStatus = "Closed";
  else if (isUnderReview) displayStatus = "Under Review";
  else if (isPendingPayment) displayStatus = "Pending Payment";
  else if (isDraft) displayStatus = "Draft";
  else if (isRejected) displayStatus = "Rejected";

  const statusKey = isDeleted ? "DELETED" : isClosedStatus ? "EXPIRED" : (rawStatusUpper || "UNDER_REVIEW");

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
  const mode = formatFieldSafe(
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

    jobTitle: item.title || item.jobTitle || item.roleTitle || "Untitled Opportunity",
    openings,
    department,
    location,
    mode,
    applicationsCount,

    status: displayStatus,

    rawStatus: statusKey,

    views: item.views || item.viewsCount || 0,

    datePosted: item.createdAt || item.publishedAt || item.datePosted
      ? new Date(item.createdAt || item.publishedAt || item.datePosted).toISOString().split("T")[0]
      : "N/A",

    applicationDeadline: rawDeadline || null,
    deletionReason: item.deletionReason || "",
    deletedAt: item.deletedAt || null,
    rejectionReason: item.rejectionReason || "",
    rejectedAt: item.rejectedAt || null,

    rawJob: {
      ...item,
      status: statusKey,
    },

    isInternship,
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
  const navigate = useNavigate();
  const basePath = getRecruiterBasePath(location.pathname);
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("All");
  const [currentPage, setCurrentPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  const fetchJobs = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
    }
    const params = { page: currentPage, limit: 50 };

    if (
      statusFilter &&
      statusFilter !== "All" &&
      statusFilter !== "Jobs" &&
      statusFilter !== "Internships" &&
      statusFilter !== "Active" &&
      statusFilter !== "Closed" &&
      statusFilter !== "Expired" &&
      statusFilter !== "Deleted"
    ) {
      params.status = STATUS_FILTER_MAP[statusFilter] || statusFilter.toUpperCase();
    }

    try {
      const promises = [];
      if (listType === "all" || listType === "jobs") {
        promises.push(getRecruiterPostedJobs(params).then((res) => ({ type: "job", res })));
      }
      if (listType === "all" || listType === "internships") {
        promises.push(getRecruiterPostedInternships(params).then((res) => ({ type: "internship", res })));
      }

      const results = await Promise.all(promises);
      const combinedListings = [];
      let totalCount = 0;
      let totalPagesCount = 1;

      results.forEach((result) => {
        const { formatted, count, pages } = processListingResult(result);
        totalCount += count;
        totalPagesCount = Math.max(totalPagesCount, pages);
        combinedListings.push(...formatted);
      });

      if (combinedListings.length === 0) {
        setListings([]);
        setPagination({ total: totalCount, totalPages: totalPagesCount });
      } else {
        setListings(combinedListings);
        setPagination({ total: totalCount, totalPages: totalPagesCount });
      }

    } catch (err) {
      console.error("Error fetching recruiter listings:", err);
      setListings([]);
      setPagination({ total: 0, totalPages: 1 });
      toast.error("Failed to load your listings. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [currentPage, statusFilter, listType]);

  useEffect(() => {
    fetchJobs();

    const unsubscribe = subscribeOpportunityRemoved(() => {
      void fetchJobs({ silent: true });
    });

    const handleVisibilityChange = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        void fetchJobs({ silent: true });
      }
    };
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityChange);
    }

    return () => {
      unsubscribe();
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      }
    };
  }, [fetchJobs]);

  const handleToggleCloseJob = async (jobId, isInternshipItem, currentStatus) => {
    const isIntern = isInternshipItem || listType === "internships";
    const newStatus = currentStatus === "Closed" ? "PUBLISHED" : "CLOSED";

    let res = isIntern
      ? await updateInternship(jobId, { status: newStatus })
      : await updateJob(jobId, { status: newStatus });

    if (!res?.success) {
      res = isIntern
        ? await updateJob(jobId, { status: newStatus })
        : await updateInternship(jobId, { status: newStatus });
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

  const handleViewBannerItem = (item) => {
    const targetId = item.id || item._id;
    const targetPath = item.isInternship
      ? `${basePath}/internships/details`
      : `${basePath}/jobs/details`;
    navigate(targetPath, {
      state: {
        jobData: item.rawJob || item,
        jobId: targetId,
        internshipData: item.rawJob || item,
        internshipId: targetId,
      },
    });
  };

  return (
    <div className="flex flex-col gap-6 w-full">
      <DeletedOpportunitiesBanner
        deletedItems={listings.filter(
          (item) => item.status === "Deleted by Admin" || item.rawStatus === "DELETED"
        )}
        onViewItem={handleViewBannerItem}
      />
      <RejectedOpportunitiesBanner
        rejectedItems={listings.filter(
          (item) => item.status === "Rejected" || item.rawStatus === "REJECTED"
        )}
        onViewItem={handleViewBannerItem}
      />
      <VerificationPending
        underReviewCount={
          listings.filter((item) => item.status === "Under Review").length
        }
      />
      <ListingsTable
        listings={listings}
        loading={loading}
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
        newOpportunityPath={listType === "internships" ? `${basePath}/post-internship` : `${basePath}/post-job`}
        listingDetailsPath={listType === "internships" ? `${basePath}/internships/details` : `${basePath}/jobs/details`}
      />
    </div>
  );
};

export default PostOpportunity;