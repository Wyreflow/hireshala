import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import toast from "react-hot-toast";

// Import local components
import JobHeader from "./Components/JobHeader";
import CandidateStatCards from "./Components/CandidateStatCards";
import JobSummary from "./Components/JobSummary";
import { ConfirmationModal } from "../../common";

// Import API services
import {
  getRecruiterPostedJobById,
  deleteJob,
  updateJob,
} from "../../../../services/recuriter/recruiter-job";
import {
  getRecruiterPostedInternshipById,
  deleteInternship,
  updateInternship,
} from "../../../../services/recuriter/recruiter-internship";
import { getRecruiterApplications } from "../../../../services/recuriter/recruiter-candidate&interview";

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

  const respText = formatArrayText(
    job.rolesAndResponsibilities || job.roleResponsibilities || job.keyResponsibilities
  );
  const keyResponsibilities = respText;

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
    category: job.category || "",
    department: job.department || "",
  };
};

/**
 * JobDetails Component
 */
const JobDetails = ({ jobDetails }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const basePath = location.pathname.startsWith('/premium-hr-recruiter')
    ? '/premium-hr-recruiter'
    : location.pathname.startsWith('/recruiter-manage-hiring')
    ? '/recruiter-manage-hiring'
    : '/recruiter';

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [liveJob, setLiveJob] = useState(null);
  const [jobApplications, setJobApplications] = useState([]);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  const searchParams = new URLSearchParams(location.search);
  const queryId = searchParams.get("id") || searchParams.get("jobId");
  const passedData = location.state?.jobData || location.state?.internshipData || jobDetails || {};
  const targetJobId =
    queryId || location.state?.jobId || location.state?.internshipId || passedData?._id || passedData?.id;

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
  // Always keep listing Active by default (no automatic expired/closed override)
  const job = {
    ...rawJobData,
    status: rawJobData?.status === "CLOSED" ? "CLOSED" : (rawJobData?.status || "ACTIVE"),
    rawStatus: rawJobData?.rawStatus === "CLOSED" ? "CLOSED" : (rawJobData?.rawStatus || "ACTIVE"),
  };
  const data = buildJobData(job);

  const isIntern = Boolean(
    job?.stipend || job?.internshipDuration || location.pathname.includes("internship")
  );
  const jobStatus = String(job?.status || job?.rawStatus || "ACTIVE").toUpperCase();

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
  const handleToggleClose = async () => {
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
  const handleViewAll = () => {
    navigate(`${basePath}/applications`, {
      state: { jobId: targetJobId, role: data.title },
    });
  };

  const handleViewPending = () => {
    navigate(`${basePath}/applications`, {
      state: { filterStatus: "Pending", jobId: targetJobId, role: data.title },
    });
  };

  const handleViewShortlisted = () => {
    navigate(`${basePath}/shortlisted`, {
      state: { jobId: targetJobId, role: data.title },
    });
  };

  const handleViewSelected = () => {
    navigate(`${basePath}/selected`, {
      state: { jobId: targetJobId, role: data.title },
    });
  };

  const handleViewRejected = () => {
    navigate(`${basePath}/applications`, {
      state: { filterStatus: "Rejected", jobId: targetJobId, role: data.title },
    });
  };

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
          status={job.status || "Active"}
          isClosed={jobStatus === "CLOSED"}
          onBack={handleBack}
          onDelete={handleDelete}
          deleteLabel={isIntern ? "Delete Internship" : "Delete Job"}
        />

        {jobStatus === "DELETED" && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-900 shadow-2xs">
            <p className="font-semibold text-rose-800">
              This {isIntern ? "internship" : "job"} post was deleted by Admin
            </p>
            <p className="mt-1 text-xs sm:text-sm text-rose-700">
              <span className="font-semibold">Reason:</span>{" "}
              {job.deletionReason || data.deletionReason || "Removed by administrator."}
            </p>
          </div>
        )}

        {jobStatus === "REJECTED" && (
          <div
            data-testid="recruiter-rejection-reason-banner"
            className="rounded-xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-900 shadow-2xs"
          >
            <p className="font-semibold text-rose-800">
              This {isIntern ? "internship" : "job"} post was rejected by Admin
            </p>
            <p className="mt-1 text-xs sm:text-sm text-rose-700">
              <span className="font-semibold">Rejection comment:</span>{" "}
              {job.rejectionReason || data.rejectionReason || "Rejected by administrator."}
            </p>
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
          status={job.status || "Active"}
          isClosed={jobStatus === "CLOSED"}
          onToggleClose={handleToggleClose}
          isUpdatingStatus={isUpdatingStatus}
        />
      </div>
    </div>
  );
};

export default JobDetails;
