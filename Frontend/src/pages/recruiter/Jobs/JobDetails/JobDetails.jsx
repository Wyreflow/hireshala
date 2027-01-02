import { useEffect, useState } from "react";
import { useNavigate, useLocation, useParams } from "react-router-dom";
import toast from "react-hot-toast";

// Import local components
import JobHeader from "./Components/JobHeader";
import CandidateStatCards from "./Components/CandidateStatCards";
import JobSummary from "./Components/JobSummary";
import { ConfirmationModal } from "../../common";
import BannerCloseButton from "../../common/BannerCloseButton";
import { useDismissedBanners } from "../../common/dismissedBanners";
import ReopenOpportunityModal from "../../../../components/common/ReopenOpportunityModal";

// Import API services
import {
  getRecruiterPostedJobById,
  deleteJob,
  updateJob,
} from "../../../../services/recruiter/recruiter-job";
import {
  getRecruiterPostedInternshipById,
  deleteInternship,
  updateInternship,
} from "../../../../services/recruiter/recruiter-internship";
import { getRecruiterApplications } from "../../../../services/recruiter/recruiter-candidate&interview";

import {
  cleanText,
  formatArrayText,
  formatLocationStr,
  formatWorkModeStr,
  formatEmploymentTypeStr,
  formatPackageStr,
  formatDateStr,
  getStoredCompanyName,
  extractDatePostedStr,
  extractCompanyName,
} from "../../../../utils/helper/detailsDataHelper";
import { subscribeOpportunityRemoved } from "../../../../utils/opportunityEvents";
import { isDeadlineExpired } from "../../../../utils/helper/opportunityFormatter";
import usePostingQuota from "../../../../hooks/usePostingQuota";

const getAllCandidatesCount = (job) => {
  if (Array.isArray(job.applications)) return job.applications.length;
  if (Array.isArray(job.candidates)) return job.candidates.length;
  if (job.allCandidates != null && !Number.isNaN(Number(job.allCandidates))) return Number(job.allCandidates);
  if (job.totalCandidates != null && !Number.isNaN(Number(job.totalCandidates))) return Number(job.totalCandidates);
  if (job.applicationsCount != null && !Number.isNaN(Number(job.applicationsCount))) return Number(job.applicationsCount);
  if (job.totalApplications != null && !Number.isNaN(Number(job.totalApplications))) return Number(job.totalApplications);
  if (job.applicationsReceived != null && !Number.isNaN(Number(job.applicationsReceived))) return Number(job.applicationsReceived);
  return 0;
};

const getNewCandidatesCount = (job) => {
  if (Array.isArray(job.applications)) {
    return job.applications.filter((app) => {
      const st = String(app.status || app.applicationStatus || "").toUpperCase();
      return st === "UNDER_REVIEW" || st === "APPLIED" || st === "PENDING" || st === "NEW" || Boolean(app.isNew);
    }).length;
  }
  if (Array.isArray(job.candidates)) {
    return job.candidates.filter((c) => {
      const st = String(c.status || c.candidateStatus || "").toUpperCase();
      return st === "UNDER_REVIEW" || st === "APPLIED" || st === "PENDING" || st === "NEW" || Boolean(c.isNew);
    }).length;
  }
  if (job.newCandidates != null && !Number.isNaN(Number(job.newCandidates))) return Number(job.newCandidates);
  if (job.freshApplications != null && !Number.isNaN(Number(job.freshApplications))) return Number(job.freshApplications);
  if (job.newApplicationsCount != null && !Number.isNaN(Number(job.newApplicationsCount))) return Number(job.newApplicationsCount);
  if (job.pendingApplicationsCount != null && !Number.isNaN(Number(job.pendingApplicationsCount))) return Number(job.pendingApplicationsCount);
  if (Array.isArray(job.newApplications)) return job.newApplications.length;
  return 0;
};

const getEstimatedPay = (job) => {
  const pay = formatPackageStr(job.package, job.stipend, job.internshipType);
  if (pay !== "Not Disclosed") return pay;
  if (job.internshipType === "Unpaid") return "Unpaid";
  return "Not Disclosed";
};

const getEmployeeBenefits = (job) => {
  if (Array.isArray(job.employeeBenefits) && job.employeeBenefits.length) {
    return job.employeeBenefits;
  }
  if (Array.isArray(job.perks)) {
    return job.perks;
  }
  return [];
};

const getCompany = (job) => {
  return extractCompanyName(job, getStoredCompanyName()) || "";
};

const buildJobData = (job) => {
  const formattedLocation = formatLocationStr(job.location);
  const formattedWorkMode = formatWorkModeStr(job.workMode || job.mode);
  const allCandidatesCount = getAllCandidatesCount(job);
  const newCandidatesCount = getNewCandidatesCount(job);

  const rawResponsibilities =
    job.rolesAndResponsibilities ||
    job.roleResponsibilities ||
    job.keyResponsibilities ||
    [];
  const keyResponsibilities = Array.isArray(rawResponsibilities)
    ? rawResponsibilities
    : typeof rawResponsibilities === "string" && rawResponsibilities.trim()
      ? [rawResponsibilities]
      : [];

  let empTypeInput = job.employmentType || job.type;
  if (!empTypeInput && job.internshipDuration) {
    empTypeInput = "INTERNSHIP";
  }

  return {
    ...(job || {}),
    allCandidates: allCandidatesCount,
    newCandidates: newCandidatesCount,
    id: job._id || job.id || "",
    title: job.title || "",
    mode: formattedWorkMode,
    locationStr: formattedLocation || "",
    company: getCompany(job),
    aboutRole: cleanText(job.aboutTheRole || job.aboutRole) || "",
    requiredSkills:
      Array.isArray(job.skills) && job.skills.length ? job.skills : [],
    datePosted: extractDatePostedStr(job),
    applicationEndDate: formatDateStr(job.applicationEndDate || job.applicationDeadline) || "",
    estimatedPay: getEstimatedPay(job),
    employmentType: formatEmploymentTypeStr(empTypeInput),
    keyResponsibilities,
    requirements: formatArrayText(job.requirements),
    preferredQualifications: formatArrayText(
      job.preferredQualifications || job.preferredQualification
    ),
    eligibility: formatArrayText(job.eligibility),
    additionalInfo: cleanText(job.additionalInfo || ""),
    employeeBenefits: getEmployeeBenefits(job),
    additionalEmployeeBenefits: cleanText(
      job.additionalEmployeeBenefits || job.additionalPerks || ""
    ),
    additionalCompensation: cleanText(job.additionalCompensation || ""),
    experience: job.experience || "",
    duration: job.internshipDuration || "",
    numberOfOpenings: job.numberOfOpenings || null,
  };
};

/**
 * JobDetails Component
 */
const JobDetails = ({ jobDetails }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { id: paramId } = useParams();
  const basePath = location.pathname.startsWith('/premium-hr-recruiter')
    ? '/premium-hr-recruiter'
    : location.pathname.startsWith('/recruiter-manage-hiring')
    ? '/recruiter-manage-hiring'
    : '/recruiter';

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showReopenModal, setShowReopenModal] = useState(false);
  const [liveJob, setLiveJob] = useState(null);
  const [jobApplications, setJobApplications] = useState([]);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const { dismissedKeys, dismiss } = useDismissedBanners();
  const { quota } = usePostingQuota();

  const searchParams = new URLSearchParams(location.search);
  const queryId = searchParams.get("id") || searchParams.get("jobId");
  const passedData = location.state?.jobData || location.state?.internshipData || jobDetails || {};
  const targetJobId =
    paramId || queryId || location.state?.jobId || location.state?.internshipId || passedData?._id || passedData?.id;

  useEffect(() => {
    if (!paramId && !queryId && targetJobId) {
      const cleanPath = location.pathname.replace(/\/+$/, "");
      if (cleanPath.endsWith("/jobs/details") || cleanPath.endsWith("/internships/details")) {
        navigate(`${cleanPath}/${targetJobId}`, { replace: true, state: location.state });
      }
    }
  }, [paramId, queryId, targetJobId, location.pathname, location.state, navigate]);

  useEffect(() => {
    if (!targetJobId) return;

    let isMounted = true;
    const isInternshipPath =
      location.pathname.includes("internship") ||
      Boolean(passedData?.internshipDuration || passedData?.stipend);
    const fetchPrimary = isInternshipPath
      ? getRecruiterPostedInternshipById
      : getRecruiterPostedJobById;
    const fetchSecondary = isInternshipPath
      ? getRecruiterPostedJobById
      : getRecruiterPostedInternshipById;

    const refreshDetails = () =>
      fetchPrimary(targetJobId)
        .then((res) => {
          if (!isMounted) return;
          const d = res?.data?.data || res?.data;
          if (res?.success && d && (d._id || d.title)) {
            setLiveJob(d);
          } else {
            return fetchSecondary(targetJobId).then((secRes) => {
              if (!isMounted) return;
              const secData = secRes?.data?.data || secRes?.data;
              if (secRes?.success && secData && (secData._id || secData.title)) {
                setLiveJob(secData);
              }
            });
          }
        })
        .catch(() => {});

    void refreshDetails();

    const unsubscribe = subscribeOpportunityRemoved(({ id: removedId }) => {
      if (!isMounted || !removedId) return;
      if (String(removedId) === String(targetJobId)) {
        void refreshDetails();
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [targetJobId, location.pathname, passedData?.internshipDuration, passedData?.stipend]);

  // Combine live API data with passedData / mock fallback
  const rawJobData = liveJob || passedData;
  const rawStatusValue = rawJobData?.status || rawJobData?.rawStatus || "";
  const normalizedRawStatus = String(rawStatusValue).toUpperCase();
  const resolvedStatus =
    normalizedRawStatus === "CLOSED" || normalizedRawStatus === "EXPIRED"
      ? "CLOSED"
      : rawStatusValue;
  const job = {
    ...rawJobData,
    status: resolvedStatus,
    rawStatus: resolvedStatus,
  };
  const data = buildJobData(job);

  const isIntern = Boolean(
    job?.stipend || job?.internshipDuration || location.pathname.includes("internship")
  );
  const jobStatus = String(job?.status || job?.rawStatus || "").toUpperCase();
  const isDraftJob = !isIntern && jobStatus === "DRAFT";
  const isRecheck = jobStatus === "RECHECK";
  const isNoticeStatus = jobStatus === "DELETED" || jobStatus === "REJECTED" || isRecheck;
  const noticeTheme = isRecheck
    ? {
        testId: "recruiter-recheck-reason-banner",
        boxCls: "border-amber-200 bg-amber-50 text-[#92400E]",
        titleCls: "text-[#92400E]",
        bodyCls: "text-amber-800",
        closeCls: "text-amber-600 hover:bg-amber-100/80 hover:text-amber-900",
        heading: `RECHECK REQUIRED — This ${isIntern ? "internship" : "job"} post needs improvement`,
        label: "Improvement comment:",
        reason:
          job.recheckReason ||
          data.recheckReason ||
          job.rejectionReason ||
          data.rejectionReason ||
          "Needs improvement before approval.",
      }
    : {
        testId: jobStatus === "REJECTED" ? "recruiter-rejection-reason-banner" : undefined,
        boxCls: "border-rose-200 bg-rose-50 text-rose-900",
        titleCls: "text-rose-800",
        bodyCls: "text-rose-700",
        closeCls: "text-rose-500 hover:bg-rose-100/80 hover:text-rose-800",
        heading: `This ${isIntern ? "internship" : "job"} post was ${
          jobStatus === "DELETED" ? "deleted" : "rejected"
        } by Admin`,
        label: jobStatus === "DELETED" ? "Reason:" : "Rejection comment:",
        reason:
          jobStatus === "DELETED"
            ? job.deletionReason || data.deletionReason || "Removed by administrator."
            : job.rejectionReason || data.rejectionReason || "Rejected by administrator.",
      };
  const detailNoticeKey = isNoticeStatus
    ? `job-detail-notice:${jobStatus}:${String(targetJobId || data.id || data.title || "")}:${String(noticeTheme.reason)}`
    : "";

  // Fetch applications for status stats
  useEffect(() => {
    if (!targetJobId) return;
    let isMounted = true;
    getRecruiterApplications({ limit: 100, jobId: targetJobId })
      .then((res) => {
        if (!isMounted) return;
        if (res?.success && res?.data) {
          const payload = res.data.data || res.data;
          const apps =
            payload.applications ||
            payload.candidates ||
            (Array.isArray(payload) ? payload : []);
          if (Array.isArray(apps)) {
            const matched = apps.filter((a) => {
              const jId =
                a.jobId ||
                a.job?._id ||
                a.job?.id ||
                a.opportunityId ||
                a.opportunity?._id;
              return (
                String(jId) === String(targetJobId) ||
                (a.role && a.role === data.title)
              );
            });
            if (matched.length > 0) {
              setJobApplications(matched);
            }
          }
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        console.warn("Failed to load application stats for this listing:", err);
        toast.error("Could not load application stats for this listing.");
      });

    return () => {
      isMounted = false;
    };
  }, [targetJobId, data.title]);

  // Calculate status counts for the 5 stat cards
  const candidateCounts = (() => {
    const apps =
      Array.isArray(job.applications) && job.applications.length > 0
        ? job.applications
        : Array.isArray(jobApplications) && jobApplications.length > 0
          ? jobApplications
          : [];

    if (apps.length > 0) {
      let pending = 0;
      let shortlisted = 0;
      let selected = 0;
      let rejected = 0;

      apps.forEach((app) => {
        const st = String(app.status || app.applicationStatus || "").toUpperCase();
        if (st === "SHORTLISTED") {
          shortlisted++;
        } else if (st === "SELECTED" || st === "ACCEPTED" || st === "HIRED") {
          selected++;
        } else if (st === "REJECTED") {
          rejected++;
        } else {
          pending++;
        }
      });

      return {
        total: apps.length,
        pending,
        shortlisted,
        selected,
        rejected,
      };
    }

    return {
      total: data.allCandidates || 0,
      pending: data.newCandidates || 0,
      shortlisted: data.shortlistedCandidates || 0,
      selected: data.selectedCandidates || 0,
      rejected: data.rejectedCandidates || 0,
    };
  })();

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate(isIntern ? `${basePath}/internships` : `${basePath}/jobs`);
    }
  };

  const handleDelete = () => {
    setShowDeleteModal(true);
  };

  const handleEdit = () => {
    const editId = targetJobId || liveJob?._id || job?._id || job?.id || "";
    const editPath = `${basePath}/post-job`;
    const targetUrl = editId ? `${editPath}?edit=${encodeURIComponent(editId)}` : editPath;
    navigate(targetUrl, { state: { editItem: job } });
  };

  const handleDeleteConfirm = async () => {
    if (targetJobId) {
      const isInternshipItem = isIntern;
      let res = isInternshipItem
        ? await deleteInternship(targetJobId)
        : await deleteJob(targetJobId);

      if (!res?.success) {
        res = isInternshipItem
          ? await deleteJob(targetJobId)
          : await deleteInternship(targetJobId);
      }

      setShowDeleteModal(false);
      if (res?.success) {
        toast.success("Listing deleted successfully!");
        navigate(isInternshipItem ? `${basePath}/internships` : `${basePath}/jobs`);
      } else {
        toast.error(res?.message || "Failed to delete item.");
      }
    } else {
      setShowDeleteModal(false);
      navigate(-1);
    }
  };

  const handleDeleteCancel = () => {
    setShowDeleteModal(false);
  };

  // Toggle Close / Reopen Job handler
  const executeReopenWithDeadline = async (newDeadline) => {
    if (!targetJobId) return;
    setIsUpdatingStatus(true);
    const payload = {
      status: "PUBLISHED",
      ...(isIntern
        ? { applicationDeadline: `${newDeadline}T23:59:59` }
        : { applicationEndDate: `${newDeadline}T23:59:59` }),
    };
    let res = isIntern
      ? await updateInternship(targetJobId, payload)
      : await updateJob(targetJobId, payload);

    if (!res?.success) {
      const altPayload = {
        status: "PUBLISHED",
        ...(isIntern
          ? { applicationEndDate: `${newDeadline}T23:59:59` }
          : { applicationDeadline: `${newDeadline}T23:59:59` }),
      };
      res = isIntern
        ? await updateJob(targetJobId, altPayload)
        : await updateInternship(targetJobId, altPayload);
    }

    setIsUpdatingStatus(false);
    if (res?.success) {
      toast.success(`${isIntern ? "Internship" : "Job"} reopened successfully!`);
      setLiveJob((prev) => ({
        ...(prev || job),
        status: "PUBLISHED",
        rawStatus: "PUBLISHED",
        reopenedAt: new Date().toISOString(),
        ...(res.data?.data || res.data || {}),
      }));
      setShowReopenModal(false);
    } else {
      toast.error(res?.message || "Failed to reopen.");
    }
  };

  const handleToggleClose = async () => {
    const isClosedOrExpired = jobStatus === "CLOSED" || jobStatus === "EXPIRED";
    if (isClosedOrExpired && (liveJob?.isPaid || job?.isPaid)) {
      setShowReopenModal(true);
      return;
    }
    if (!targetJobId) {
      // Local state fallback if previewing
      const isCurrentlyClosed = jobStatus === "CLOSED";
      const nextStatus = isCurrentlyClosed ? "PUBLISHED" : "CLOSED";
      setLiveJob((prev) => ({
        ...(prev || job),
        status: nextStatus,
        rawStatus: nextStatus,
      }));
      toast.success(
        `${isIntern ? "Internship" : "Job"} ${nextStatus === "CLOSED" ? "closed" : "reopened"
        } successfully!`
      );
      return;
    }

    const isCurrentlyClosed = jobStatus === "CLOSED";
    const newStatus = isCurrentlyClosed ? "PUBLISHED" : "CLOSED";

    setIsUpdatingStatus(true);
    const isInternshipItem = isIntern;
    let res = isInternshipItem
      ? await updateInternship(targetJobId, { status: newStatus })
      : await updateJob(targetJobId, { status: newStatus });

    if (!res?.success) {
      res = isInternshipItem
        ? await updateJob(targetJobId, { status: newStatus })
        : await updateInternship(targetJobId, { status: newStatus });
    }

    setIsUpdatingStatus(false);
    if (res?.success) {
      toast.success(
        `${isIntern ? "Internship" : "Job"} ${newStatus === "CLOSED" ? "closed" : "reopened"
        } successfully!`
      );
      setLiveJob((prev) => ({
        ...(prev || job),
        status: newStatus,
        rawStatus: newStatus,
      }));
    } else {
      toast.error(res?.message || "Failed to update status.");
    }
  };

  // Applications navigation handlers
  const applicationsPath = targetJobId
    ? `${basePath}/applications?jobId=${encodeURIComponent(targetJobId)}`
    : `${basePath}/applications`;

  const handleViewAll = () => {
    navigate(applicationsPath, {
      state: { jobId: targetJobId, role: data.title },
    });
  };

  const handleViewPending = () => {
    navigate(applicationsPath, {
      state: { filterStatus: "Pending Interview", jobId: targetJobId, role: data.title },
    });
  };

  const handleViewShortlisted = () => {
    const targetUrl = targetJobId
      ? `${basePath}/shortlisted/${targetJobId}`
      : `${basePath}/shortlisted`;
    navigate(targetUrl, {
      state: { jobId: targetJobId, role: data.title },
    });
  };

  const handleViewSelected = () => {
    const targetUrl = targetJobId
      ? `${basePath}/selected/${targetJobId}`
      : `${basePath}/selected`;
    navigate(targetUrl, {
      state: { jobId: targetJobId, role: data.title },
    });
  };

  const handleViewRejected = () => {
    navigate(applicationsPath, {
      state: { filterStatus: "Rejected", jobId: targetJobId, role: data.title },
    });
  };

  const planStr = String(
    job?.postingPlan || job?.plan || job?.planType || ""
  ).toLowerCase().trim();
  const paymentStatusStr = String(job?.paymentStatus || "").toUpperCase().trim();
  const isPaidPlan =
    Boolean(job?.isPaid) ||
    Boolean(job?.isPremium) ||
    ["premium", "starter", "paid", "pro", "featured"].includes(planStr) ||
    ["PAID", "COMPLETED", "SUCCESS", "PENDING_PAYMENT"].includes(paymentStatusStr) ||
    jobStatus === "PENDING_PAYMENT";
  const isManagedPortal =
    basePath === "/premium-hr-recruiter" ||
    basePath === "/recruiter-manage-hiring";
  const planLabel = isManagedPortal
    ? ""
    : isPaidPlan
      ? "Paid Plan"
      : "Free Plan";

  const rawAppLimit =
    job?.applicationLimit ??
    job?.appsPerPost ??
    job?.applicationsPerPost ??
    job?.maxApplications ??
    job?.applicationsLimit ??
    job?.upToApplications;
  const resolveLimitText = (val) => {
    if (val == null || val === "") return null;
    if (String(val).trim().toLowerCase() === "unlimited") return "Unlimited";
    const num = Number(val);
    return Number.isNaN(num) ? String(val) : String(num);
  };
  const applicationLimitLabel = isManagedPortal
    ? ""
    : resolveLimitText(rawAppLimit) ??
      (isPaidPlan ? "Unlimited" : resolveLimitText(quota?.appsPerPost) ?? "50");

  const displayOpportunityId =
    (isIntern
      ? job?.internshipId || job?.jobId
      : job?.jobId || job?.internshipId) ||
    job?.displayId ||
    "";

  const isClosed = jobStatus === "CLOSED" || jobStatus === "EXPIRED";
  const isExpiredListing =
    normalizedRawStatus === "EXPIRED" || isDeadlineExpired(rawJobData);
  const canReopen =
    isManagedPortal &&
    (jobStatus === "CLOSED" || jobStatus === "ON_HOLD") &&
    !isExpiredListing;

  return (
    <div className="flex flex-col gap-6 w-full font-inter">
      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={showDeleteModal}
        type="delete"
        itemName={data.title}
        onClose={handleDeleteCancel}
        onConfirm={handleDeleteConfirm}
      />

      <div className="w-full space-y-6">
        {/* SECTION 1: HEADER & ACTIONS (Matching Image 3) */}
        <JobHeader
          title={data.title}
          mode={data.mode}
          company={data.company}
          location={data.locationStr}
          status={job.status || ""}
          isClosed={jobStatus === "CLOSED" || jobStatus === "EXPIRED"}
          onBack={handleBack}
          onEdit={isDraftJob ? handleEdit : undefined}
          editLabel="Edit Job"
          onDelete={handleDelete}
          deleteLabel={isIntern ? "Delete Internship" : "Delete Job"}
          planLabel={planLabel}
          isPaidPlan={isPaidPlan}
          applicationLimitLabel={applicationLimitLabel}
          opportunityId={displayOpportunityId}
        />

        {isNoticeStatus && !dismissedKeys.has(detailNoticeKey) && (
          <div
            data-testid={noticeTheme.testId}
            className={`rounded-xl border px-5 py-4 text-sm shadow-2xs flex items-start justify-between gap-3 ${noticeTheme.boxCls}`}
          >
            <div className="min-w-0 flex-1">
              <p className={`font-semibold ${noticeTheme.titleCls}`}>
                {noticeTheme.heading}
              </p>
              <p className={`mt-1 text-xs sm:text-sm ${noticeTheme.bodyCls}`}>
                <span className="font-semibold">{noticeTheme.label}</span>{" "}
                {noticeTheme.reason}
              </p>
              {isRecheck && (
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      isIntern ? `${basePath}/post-internship` : `${basePath}/post-job`,
                      { state: { editItem: job } }
                    )
                  }
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#92400E] hover:bg-amber-100/70 transition-colors cursor-pointer shadow-2xs"
                >
                  <span>Update &amp; Resubmit</span>
                </button>
              )}
            </div>
            <BannerCloseButton
              onClick={() => dismiss(detailNoticeKey)}
              className={noticeTheme.closeCls}
            />
          </div>
        )}

        {/* SECTION 2: APPLICATIONS STAT CARDS (5 cards matching Image 3) */}
        <CandidateStatCards
          counts={candidateCounts}
          onViewAll={handleViewAll}
          onViewPending={handleViewPending}
          onViewShortlisted={handleViewShortlisted}
          onViewSelected={handleViewSelected}
          onViewRejected={handleViewRejected}
        />

        {/* SECTION 3: TWO-COLUMN MAIN CONTENT (Matching Images 3 & 4) */}
        <JobSummary
          isIntern={isIntern}
          aboutRole={data.aboutRole}
          requiredSkills={data.requiredSkills}
          datePosted={data.datePosted}
          applicationEndDate={data.applicationEndDate}
          estimatedPay={data.estimatedPay}
          employmentType={data.employmentType}
          numberOfOpenings={data.numberOfOpenings}
          keyResponsibilities={data.keyResponsibilities}
          requirements={data.requirements}
          preferredQualifications={data.preferredQualifications}
          eligibility={data.eligibility}
          additionalInfo={data.additionalInfo}
          employeeBenefits={data.employeeBenefits}
          additionalEmployeeBenefits={data.additionalEmployeeBenefits}
          additionalCompensation={data.additionalCompensation}
          company={data.company}
          mode={data.mode}
          location={data.locationStr}
          status={job.status || ""}
          isClosed={isClosed}
          canReopen={canReopen}
          onToggleClose={handleToggleClose}
          isUpdatingStatus={isUpdatingStatus}
          paidMeta={
            !location.pathname.startsWith("/recruiter-manage-hiring") &&
            !location.pathname.startsWith("/premium-hr-recruiter") &&
            !(liveJob?.isManaged || job?.isManaged)
              ? {
                  isPaid: Boolean(liveJob?.isPaid || job?.isPaid),
                  isManaged: Boolean(liveJob?.isManaged || job?.isManaged),
                  remainingPaidDays:
                    liveJob?.remainingPaidDays ?? job?.remainingPaidDays ?? null,
                  paidExpiresAt: liveJob?.paidExpiresAt || job?.paidExpiresAt || null,
                  closedAt: liveJob?.closedAt || job?.closedAt || null,
                  reopenedAt: liveJob?.reopenedAt || job?.reopenedAt || null,
                  reopenHistory: Array.isArray(liveJob?.reopenHistory)
                    ? liveJob.reopenHistory
                    : Array.isArray(job?.reopenHistory)
                      ? job.reopenHistory
                      : [],
                }
              : null
          }
        />

        {showReopenModal && (
          <ReopenOpportunityModal
            isOpen
            onClose={() => setShowReopenModal(false)}
            title={liveJob?.title || job?.title || job?.jobTitle || "Opportunity"}
            isPaid={Boolean(liveJob?.isPaid || job?.isPaid)}
            isManaged={Boolean(liveJob?.isManaged || job?.isManaged)}
            remainingPaidDays={liveJob?.remainingPaidDays ?? job?.remainingPaidDays ?? null}
            paidExpiresAt={liveJob?.paidExpiresAt || job?.paidExpiresAt || null}
            isSubmitting={isUpdatingStatus}
            onConfirm={executeReopenWithDeadline}
          />
        )}
      </div>
    </div>
  );
};

export default JobDetails;
