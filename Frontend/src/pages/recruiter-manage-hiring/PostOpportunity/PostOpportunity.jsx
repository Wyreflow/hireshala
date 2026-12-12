import { useEffect, useState, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import ListingsTable from "./ListingsTable";
import DeletedOpportunitiesBanner from "../../recruiter/common/DeletedOpportunitiesBanner";
import RejectedOpportunitiesBanner from "../../recruiter/common/RejectedOpportunitiesBanner";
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
import { getRecruiterBasePath } from "../../../utils/helper/recruiterBasePath";
import {
  addStoredDeletedId,
  getStoredDeletedIds,
  parseLocationString,
  parseFieldString,
} from "../Dashboard/component/dashboardHelpers";

const CLIENT_SIDE_FILTERS = new Set([
  "All",
  "Jobs",
  "Internships",
  "Active",
  "Closed",
  "Expired",
]);

const STATUS_FILTER_MAP = {
  "Under Review": "UNDER_REVIEW",
  Onhold: "ON_HOLD",
  Accepted: "PUBLISHED",
  Published: "PUBLISHED",
  Draft: "DRAFT",
  Closed: "CLOSED",
  Expired: "EXPIRED",
  Rejected: "REJECTED",
};

const DISPLAY_STATUS_MAP = {
  PUBLISHED: "Active",
  ACCEPTED: "Active",
  ON_HOLD: "Onhold",
  ONHOLD: "Onhold",
  REJECTED: "Rejected",
  DRAFT: "Draft",
  CLOSED: "Closed",
  EXPIRED: "Closed",
  UNDER_REVIEW: "Under Review",
};

const extractList = (res, key) => {
  const data = res?.data?.data || res?.data || {};
  if (Array.isArray(data[key])) return { items: data[key], pagination: data.pagination };
  if (Array.isArray(data)) return { items: data, pagination: null };
  return { items: [], pagination: data.pagination || null };
};

const formatListingItem = (item, isInternship) => {
  if (!item) return null;

  const rawDeadline =
    item.applicationDeadline ||
    item.applicationEndDate ||
    item.deadline;

  const isExpired = isDeadlineExpired(item) || isDeadlineExpired(rawDeadline);
  const rawStatusUpper = String(item.status || "").toUpperCase();

  const isClosedStatus =
    isExpired ||
    rawStatusUpper === "CLOSED" ||
    rawStatusUpper === "EXPIRED";

  const isUnderReviewStatus =
    rawStatusUpper.includes("REVIEW") ||
    rawStatusUpper === "UNDER_REVIEW" ||
    rawStatusUpper === "PENDING";

  const isDraftStatus = rawStatusUpper === "DRAFT";
  const isRejectedStatus =
    rawStatusUpper.includes("REJECT") ||
    rawStatusUpper === "REJECTED";

  let displayStatus = "Active";
  if (isClosedStatus) displayStatus = "Closed";
  else if (isUnderReviewStatus) displayStatus = "Under Review";
  else if (isDraftStatus) displayStatus = "Draft";
  else if (isRejectedStatus) displayStatus = "Rejected";
  else if (DISPLAY_STATUS_MAP[rawStatusUpper]) {
    displayStatus = DISPLAY_STATUS_MAP[rawStatusUpper];
  }

  let applicantsCount = 0;
  if (item.applicationCount != null) applicantsCount = Number(item.applicationCount);
  else if (item.applicationsCount != null) applicantsCount = Number(item.applicationsCount);
  else if (item.applicantsCount != null) applicantsCount = Number(item.applicantsCount);
  else if (item.totalApplicants != null) applicantsCount = Number(item.totalApplicants);
  else if (Array.isArray(item.applications)) applicantsCount = item.applications.length;

  const rawLocation = item.location || item.city || item.workLocation;
  let location = "—";
  if (item.isRemote) location = "Remote";
  else if (rawLocation) location = parseLocationString(rawLocation);

  const locStrLower = typeof location === "string" ? location.toLowerCase() : "";
  const mode = parseFieldString(
    item.workMode || item.mode || item.jobType || item.employmentType,
    item.isRemote || locStrLower.includes("remote") ? "Remote" : "—"
  );

  return {
    id: item._id || item.id,
    _id: item._id || item.id,
    jobTitle: item.title || item.jobTitle || item.internshipTitle || "Untitled Opportunity",
    openings: item.numberOfOpenings || item.openings || 1,
    isInternship: Boolean(isInternship),
    location,
    mode,
    applicationsCount: applicantsCount,
    status: displayStatus,
    rawStatus: item.status,
    datePosted: item.createdAt || item.publishedAt || item.datePosted || null,
    applicationDeadline: rawDeadline || null,
    deletionReason: item.deletionReason || "",
    deletedAt: item.deletedAt || null,
    rejectionReason: item.rejectionReason || "",
    rejectedAt: item.rejectedAt || null,
    rawJob: item,
  };
};

const PostOpportunity = ({ listType = "all" }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const basePath = getRecruiterBasePath(location.pathname);
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("All");
  const [currentPage, setCurrentPage] = useState(1);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 50,
    totalPages: 1,
  });

  const serverStatusFilter =
    statusFilter && !CLIENT_SIDE_FILTERS.has(statusFilter)
      ? STATUS_FILTER_MAP[statusFilter] || statusFilter.toUpperCase()
      : null;

  const fetchJobs = useCallback(async () => {
    try {
      setLoading(true);

      const params = {
        page: currentPage,
        limit: 50,
      };

      if (serverStatusFilter) {
        params.status = serverStatusFilter;
      }

      const deletedSet = new Set(getStoredDeletedIds().map(String));

      const [jobsRes, internRes] = await Promise.allSettled([
        listType === "internships" ? Promise.resolve(null) : getRecruiterPostedJobs(params),
        listType === "jobs" ? Promise.resolve(null) : getRecruiterPostedInternships(params),
      ]);

      const combined = [];
      let totalCount = 0;

      if (jobsRes.status === "fulfilled" && jobsRes.value?.success) {
        const { items, pagination: jPage } = extractList(jobsRes.value, "jobs");
        const formatted = items
          .map((item) => formatListingItem(item, false))
          .filter((item) => item && !deletedSet.has(String(item.id)));
        combined.push(...formatted);
        totalCount += jPage?.totalJobs ?? jPage?.total ?? formatted.length;
      }

      if (internRes.status === "fulfilled" && internRes.value?.success) {
        const { items, pagination: iPage } = extractList(internRes.value, "internships");
        const formatted = items
          .map((item) => formatListingItem(item, true))
          .filter((item) => item && !deletedSet.has(String(item.id)));
        combined.push(...formatted);
        totalCount += iPage?.totalInternships ?? iPage?.total ?? formatted.length;
      }

      combined.sort((a, b) => {
        const timeA = new Date(a.rawJob?.createdAt || a.rawJob?.publishedAt || 0).getTime();
        const timeB = new Date(b.rawJob?.createdAt || b.rawJob?.publishedAt || 0).getTime();
        return timeB - timeA;
      });

      setListings(combined);
      setPagination({
        total: totalCount,
        page: currentPage,
        limit: 50,
        totalPages: Math.max(1, Math.ceil(totalCount / 50)),
      });
    } catch (err) {
      console.error("Error fetching opportunities:", err);
      toast.error("Failed to load opportunities. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [currentPage, serverStatusFilter, listType]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) {
        return fetchJobs();
      }
      return undefined;
    });
    return () => {
      active = false;
    };
  }, [fetchJobs]);

  const handleDeleteJob = async (id, isInternship) => {
    try {
      addStoredDeletedId(id);
      const res = isInternship ? await deleteInternship(id) : await deleteJob(id);

      if (res?.success) {
        toast.success("Opportunity deleted successfully");
        fetchJobs();
      } else {
        toast.error(res?.message || "Failed to delete opportunity");
      }
    } catch {
      toast.error("Failed to delete opportunity");
    }
  };

  const handleToggleCloseJob = async (id, isInternship, currentStatus) => {
    try {
      const newStatus = currentStatus === "Closed" ? "PUBLISHED" : "CLOSED";
      const res = isInternship
        ? await updateInternship(id, { status: newStatus })
        : await updateJob(id, { status: newStatus });

      if (res?.success) {
        toast.success(
          newStatus === "CLOSED" ? "Opportunity closed" : "Opportunity reopened as active"
        );
        fetchJobs();
      } else {
        toast.error(res?.message || "Failed to update status");
      }
    } catch {
      toast.error("Failed to update status");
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
        newOpportunityPath={
          listType === "internships"
            ? `${basePath}/post-internship`
            : `${basePath}/post-job`
        }
        listingDetailsPath={
          listType === "internships"
            ? `${basePath}/internships/details`
            : `${basePath}/jobs/details`
        }
      />
    </div>
  );
};

export default PostOpportunity;
