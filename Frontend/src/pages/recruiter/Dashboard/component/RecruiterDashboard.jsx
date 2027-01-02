import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  getRecruiterBasePath,
  isManagedHiringPortalPath,
} from "../../../../utils/helper/recruiterBasePath";
import toast from "react-hot-toast";
import { isRequestCanceled } from "../../../../utils/error/errorHandler";

import {
  getRecruiterPostedJobs,
  updateJob,
  deleteJob,
  RecruiterDashboardStats,
} from "../../../../services/recruiter/recruiter-job";
import {
  getRecruiterPostedInternships,
  updateInternship,
  deleteInternship,
} from "../../../../services/recruiter/recruiter-internship";
import { getRecruiterApplicationStats } from "../../../../services/recruiter/recruiter-candidate&interview";

import DashboardHeader from "./DashboardHeader";
import VerificationBanner from "./VerificationBanner";
import OpportunityModerationBanners from "../../common/OpportunityModerationBanners";
import DashboardStats from "./DashboardStats";
import FreePlanUsageCard from "./FreePlanUsageCard";
import RecentOpportunities from "./RecentOpportunities";
import ConfirmationModal from "./ConfirmationModal";
import usePostingQuota from "../../../../hooks/usePostingQuota";
import useProgramPricing from "../../../../hooks/useProgramPricing";
import { useMountedRef } from "../../../../hooks/useMountedRef";
import { useVisibilityOpportunitySync } from "../../../../hooks/useVisibilityOpportunitySync";
import { tokenStorage } from "../../../../utils/helper/tokenStorage";

import { isDeadlineExpired } from "../../../../utils/helper/opportunityFormatter";
import {
  parseLocationString,
  parseFieldString,
  getItemTimestamp,
  extractModerationFields,
} from "./dashboardHelpers";

const getOpportunityStatus = (item) => {
  const raw = String(item.status || "").toUpperCase();
  if (raw === "DELETED") return "Deleted by Admin";
  if (raw === "CLOSED" || raw === "EXPIRED") return "Closed";
  if (raw === "RECHECK") return "Recheck";
  if (raw.includes("REVIEW")) return "Under Review";
  if (raw === "DRAFT") return "Draft";
  if (raw.includes("REJECT")) return "Rejected";
  const rawDeadline =
    item.applicationDeadline || item.applicationEndDate || item.deadline;
  if (
    (raw === "PUBLISHED" || raw === "ACTIVE") &&
    (isDeadlineExpired(item) || isDeadlineExpired(rawDeadline))
  ) {
    return "Closed";
  }
  return "Active";
};

const extractList = (result, key) => {
  if (result.status !== "fulfilled" || !result.value?.success) return [];
  const data = result.value.data?.data || result.value.data || {};
  if (Array.isArray(data[key])) return data[key];
  return Array.isArray(data) ? data : [];
};

const extractStats = (result) => {
  if (result.status !== "fulfilled" || !result.value?.success) return null;
  return result.value.data?.data || result.value.data || null;
};

const mapOpportunity = (item, isInternship) => ({
  id: item._id || item.id,
  _id: item._id || item.id,
  title: parseFieldString(
    item.title || (isInternship ? item.roleTitle : item.jobTitle),
    "Untitled Opportunity"
  ),
  type: isInternship ? "Internship" : "Job",
  status: getOpportunityStatus(item),
  rawStatus: String(item.status || "").toUpperCase(),
  department: parseFieldString(item.department || item.category, ""),
  location: parseLocationString(item.location),
  workMode: parseFieldString(item.workMode || item.mode, isInternship ? "Remote" : "Hybrid"),
  applicationsCount:
    item.applicationsCount ??
    item.applicationCount ??
    item.applicantsCount ??
    item.totalApplicants ??
    0,
  views: item.views ?? item.viewsCount ?? 0,
  uniqueViews: item.uniqueViews ?? 0,
  isInternship,
  plan: item.plan || item.postingPlan,
  isPaid: Boolean(item.isPaid),
  ...extractModerationFields(item),
  rawItem: item,
  createdAt: item.createdAt || item.datePosted || item.updatedAt,
});

const buildDashboardStats = (opportunities, appStats, dashboardStats) => ({
  activeOpportunities: opportunities.filter(
    (o) => String(o.status || "").toLowerCase() === "active"
  ).length,
  totalApplications:
    appStats?.totalApplicant ??
    appStats?.totalApplicants ??
    appStats?.totalApplications ??
    opportunities.reduce((acc, curr) => acc + (curr.applicationsCount || 0), 0),
  shortlisted: appStats?.shortlisted ?? appStats?.shortlistedApplicants ?? 0,
  selected: appStats?.selected ?? appStats?.hired ?? appStats?.interview ?? 0,
  deletedOpportunities: dashboardStats?.deletedOpportunities ?? 0,
});

const StandardRecruiterQuotaBanner = ({ basePath }) => {
  const navigate = useNavigate();
  const postingQuota = usePostingQuota();
  const { paidJobPost } = useProgramPricing();

  const dynamicPaidPrice = paidJobPost?.price
    ? `₹${Number(paidJobPost.price).toLocaleString("en-IN")}`
    : postingQuota.paidPrice || "₹2,999";

  return (
    <FreePlanUsageCard
      used={postingQuota.used}
      total={postingQuota.total}
      paidPrice={dynamicPaidPrice}
      planType={postingQuota.planType}
      isQuotaDisabled={postingQuota.isQuotaDisabled}
      disabledNote={postingQuota.disabledNote}
      onPaidPostClick={() => navigate(`${basePath}/post-job`, { state: { plan: "starter" } })}
    />
  );
};

const RecruiterDashboard = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const basePath = getRecruiterBasePath(location.pathname);
  const isManagedPortal = isManagedHiringPortalPath(location.pathname);

  // Opportunities are sourced from the backend only
  const [opportunities, setOpportunities] = useState([]);

  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [stats, setStats] = useState({
    activeOpportunities: 0,
    totalApplications: 0,
    shortlisted: 0,
    selected: 0,
  });

  // Dynamic Unified Modal State: { type: 'edit' | 'close' | 'reopen' | 'delete', item }
  const [activeModal, setActiveModal] = useState(null);
  const [isModalLoading, setIsModalLoading] = useState(false);

  // Fetch real recruiter data
  const mountedRef = useMountedRef();
  const controllerRef = useRef(null);
  const requestIdRef = useRef(0);
  const silentInFlightRef = useRef(false);

  useEffect(() => () => {
    controllerRef.current?.abort();
  }, []);

  const fetchDashboardData = useCallback(async (isManual = false, { silent = false } = {}) => {
    if (silent && silentInFlightRef.current) return;
    if (silent) {
      silentInFlightRef.current = true;
    } else {
      controllerRef.current?.abort();
    }

    const controller = new AbortController();
    controllerRef.current = controller;
    const requestId = ++requestIdRef.current;

    try {
      const verifiedUser = isManagedPortal ? null : tokenStorage.getVerifiedUser?.();
      const rawStatus = verifiedUser?.accountStatus
        ? String(verifiedUser.accountStatus).toLowerCase()
        : null;
      if (!isManagedPortal && rawStatus === "rejected") {
        setOpportunities([]);
        setStats({
          activeOpportunities: 0,
          totalApplications: 0,
          shortlisted: 0,
          selected: 0,
          deletedOpportunities: 0,
        });
        setLoading(false);
        setIsRefreshing(false);
        return;
      }

      if (isManual) {
        setIsRefreshing(true);
      } else if (!silent) {
        setLoading(true);
      }

      const results = await Promise.allSettled([
        getRecruiterPostedJobs({ limit: 20 }, { signal: controller.signal }),
        getRecruiterPostedInternships({ limit: 20 }, { signal: controller.signal }),
        getRecruiterApplicationStats({}, { signal: controller.signal }),
        isManagedPortal
          ? Promise.resolve(null)
          : RecruiterDashboardStats({ signal: controller.signal }),
      ]);
      if (!mountedRef.current || controller.signal.aborted || requestId !== requestIdRef.current) {
        return;
      }
      const jobs = extractList(results[0], "jobs");
      const internships = extractList(results[1], "internships");
      const opportunities = [
        ...jobs.map((item) => mapOpportunity(item, false)),
        ...internships.map((item) => mapOpportunity(item, true)),
      ].sort((a, b) => getItemTimestamp(b) - getItemTimestamp(a));

      setOpportunities(opportunities);
      setStats(
        buildDashboardStats(
          opportunities,
          extractStats(results[2]),
          extractStats(results[3])
        )
      );

      if (isManual) {
        toast.success("Dashboard data updated");
      }
    } catch (error) {
      if (isRequestCanceled(error) || controller.signal.aborted || !mountedRef.current || requestId !== requestIdRef.current) {
        return;
      }
      console.error("Dashboard fetch error:", error);
      setOpportunities([]);
      setStats({
        activeOpportunities: 0,
        totalApplications: 0,
        shortlisted: 0,
        selected: 0,
        deletedOpportunities: 0,
      });
      if (isManual) {
        toast.error("Failed to refresh data");
      }
    } finally {
      if (silent) {
        silentInFlightRef.current = false;
      }
      if (mountedRef.current && !controller.signal.aborted && requestId === requestIdRef.current) {
        setLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [isManagedPortal, mountedRef]);

  const syncDashboard = useCallback(
    (opts) => fetchDashboardData(false, opts),
    [fetchDashboardData]
  );

  useVisibilityOpportunitySync(syncDashboard);

  useEffect(() => {
    if (isManagedPortal || typeof window === "undefined") return undefined;
    const handleAuthVerified = () => {
      const user = tokenStorage.getVerifiedUser?.();
      const status = String(user?.accountStatus || "").toLowerCase();
      if (status && status !== "rejected") {
        void fetchDashboardData(false, { silent: true });
      }
    };
    window.addEventListener("hireshala:auth-verified", handleAuthVerified);
    return () => {
      window.removeEventListener("hireshala:auth-verified", handleAuthVerified);
    };
  }, [isManagedPortal, fetchDashboardData]);

  // Handlers
  const handleApplicationsClick = useCallback(
    (item) => {
      const jobId = item?.id || item?._id;
      if (jobId) {
        navigate(`${basePath}/applications?jobId=${jobId}`);
      } else {
        navigate(`${basePath}/applications`);
      }
    },
    [navigate, basePath]
  );

  // Dynamic Modal Trigger Handlers
  const handleOpenClose = useCallback((item) => {
    setActiveModal({ type: "close", item });
  }, []);

  const handleOpenReopen = useCallback((item) => {
    setActiveModal({ type: "reopen", item });
  }, []);

  const handleOpenDelete = useCallback((item) => {
    setActiveModal({ type: "delete", item });
  }, []);

  // Unified Modal Confirm Execution
  const handleModalConfirm = useCallback(async () => {
    if (!activeModal?.item) return;
    const { type, item } = activeModal;
    const targetId = item._id || item.id;
    const rawData = item.rawItem || item;

    if (type === "edit") {
      setActiveModal(null);
      if (item.isInternship) {
        void navigate(`${basePath}/post-internship`, { state: { editItem: rawData } });
      } else {
        void navigate(`${basePath}/post-job`, { state: { editItem: rawData } });
      }
      return;
    }

    setIsModalLoading(true);

    try {
      if (type === "close") {
        if (!targetId) {
          toast.error("Cannot close this opportunity: missing listing ID.");
          setActiveModal(null);
          setIsModalLoading(false);
          return;
        }
        let res;
        if (item.isInternship) {
          res = await updateInternship(targetId, { status: "CLOSED" });
          if (!res?.success) res = await updateInternship(targetId, { status: "EXPIRED" });
        } else {
          res = await updateJob(targetId, { status: "CLOSED" });
          if (!res?.success) res = await updateJob(targetId, { status: "EXPIRED" });
        }

        if (!res?.success) {
          toast.error(res?.message || "Failed to close opportunity");
          setActiveModal(null);
          setIsModalLoading(false);
          return;
        }

        setOpportunities((prev) =>
          prev.map((o) =>
            o.id === item.id || (o._id && o._id === targetId)
              ? { ...o, status: "Closed" }
              : o
          )
        );

        setStats((prev) => ({
          ...prev,
          activeOpportunities: Math.max(0, prev.activeOpportunities - 1),
        }));

        toast.success("Opportunity closed successfully");
      } else if (type === "reopen") {
        if (!targetId) {
          toast.error("Cannot reopen this opportunity: missing listing ID.");
          setActiveModal(null);
          setIsModalLoading(false);
          return;
        }
        let res;
        if (item.isInternship) {
          res = await updateInternship(targetId, { status: "PUBLISHED" });
          if (!res?.success) res = await updateInternship(targetId, { status: "ACTIVE" });
        } else {
          res = await updateJob(targetId, { status: "PUBLISHED" });
          if (!res?.success) res = await updateJob(targetId, { status: "ACTIVE" });
        }

        if (!res?.success) {
          toast.error(res?.message || "Failed to reopen opportunity");
          setActiveModal(null);
          setIsModalLoading(false);
          return;
        }

        setOpportunities((prev) =>
          prev.map((o) =>
            o.id === item.id || (o._id && o._id === targetId)
              ? { ...o, status: "Active" }
              : o
          )
        );

        setStats((prev) => ({
          ...prev,
          activeOpportunities: prev.activeOpportunities + 1,
        }));

        toast.success("Opportunity reopened successfully");
      } else if (type === "delete") {
        if (!targetId) {
          toast.error("Cannot delete this opportunity: missing listing ID.");
          setActiveModal(null);
          setIsModalLoading(false);
          return;
        }
        let res;
        if (item.isInternship) {
          res = await deleteInternship(targetId);
          if (!res?.success) res = await deleteJob(targetId);
        } else {
          res = await deleteJob(targetId);
          if (!res?.success) res = await deleteInternship(targetId);
        }

        if (!res?.success) {
          toast.error(res?.message || "Failed to delete opportunity");
          setActiveModal(null);
          setIsModalLoading(false);
          return;
        }

        const wasActive =
          String(item.status || "").toLowerCase() === "active";

        setOpportunities((prev) =>
          prev.filter(
            (o) => o.id !== item.id && (!targetId || o._id !== targetId)
          )
        );

        setStats((prev) => ({ ...prev, deletedOpportunities: (prev.deletedOpportunities ?? 0) + 1, activeOpportunities: wasActive ? Math.max(0, prev.activeOpportunities - 1) : prev.activeOpportunities }));

        toast.success("Opportunity deleted successfully");
      }

      setActiveModal(null);
    } catch (err) {
      console.error(`Error performing ${type} action:`, err);
      toast.error(`Failed to ${type} opportunity`);
    } finally {
      setIsModalLoading(false);
    }
  }, [activeModal, navigate, basePath]);

  return (
    <div className="flex flex-col gap-4 sm:gap-6 w-full max-w-7xl mx-auto pb-8 sm:pb-12">
      {/* 1. Header with Live Refresh */}
      <DashboardHeader
        onRefresh={() => fetchDashboardData(true)}
        isRefreshing={isRefreshing}
      />

      {/* 2. Enterprise Verification Banner (Standard Recruiter Portal only) */}
      {!isManagedPortal && <VerificationBanner />}

      {/* Admin-deleted and rejected posts banners with reasons */}
      <OpportunityModerationBanners items={opportunities} basePath={basePath} />

      {/* 3. Top Stats Cards */}
      <DashboardStats stats={stats} loading={loading} />

      {/* 4. Free Plan Monthly Usage Banner (Excluded in Manage Hiring portal) */}
      {!isManagedPortal && <StandardRecruiterQuotaBanner basePath={basePath} />}

      {/* 5. Recent Jobs & Internships List (Full Width Clean Layout) */}
      <div id="recent-opportunities-section">
        <RecentOpportunities
          opportunities={opportunities}
          loading={loading}
          onApplications={handleApplicationsClick}
          onClose={handleOpenClose}
          onReopen={isManagedPortal ? handleOpenReopen : undefined}
          onDelete={handleOpenDelete}
        />
      </div>

      {/* 5. Fully Dynamic Reusable Confirmation Modal */}
      <ConfirmationModal
        isOpen={Boolean(activeModal)}
        type={activeModal?.type}
        itemName={parseFieldString(activeModal?.item?.title, "Opportunity")}
        isLoading={isModalLoading}
        onClose={() => !isModalLoading && setActiveModal(null)}
        onConfirm={handleModalConfirm}
      />
    </div>
  );
};

export default RecruiterDashboard;
