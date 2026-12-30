import { useState, useEffect, lazy, Suspense } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import ResumeUpload from "./ResumeUpload";
import { sanitizeAndValidateUrl } from "../../../../utils/helper/resumeUrlValidator";
import ConfirmationCheckboxes from "./ConfirmationCheckboxes";
import ActionButtons from "./ActionButtons";
import ApplicationSuccessModal from "./ApplicationSuccessModal";
import PremiumOpportunityApplyBanner from "./PremiumOpportunityApplyBanner";
import { createApplication } from "../../../../services/candidate/applicationServices";
import { getCandidateProfile } from "../../../../services/candidate/candidateServices";
import { rememberSubmittedApplicationSnapshot } from "../../Applications/utils/applicationStatus";

const ConfirmManagedHiringModal = lazy(() =>
  import("../../../../components/Common_ui/Modal/ConfirmManagedHiringModal"),
);

const isMongoId = (id) => Boolean(id && /^[0-9a-fA-F]{24}$/.test(String(id)));

const processResumeUpload = async (resume) => {
  const rawUrl = typeof resume === "string" ? resume : (resume?.url || resume?.secureUrl || "");
  const validation = sanitizeAndValidateUrl(rawUrl);

  if (validation.isValid) {
    return {
      success: true,
      data: {
        url: validation.formatted,
        fileName: resume?.fileName || "Resume Link",
        fileType: "link",
      },
    };
  }

  return {
    success: false,
    error: validation.message || "Please provide a valid resume URL (e.g. Google Drive link).",
  };
};

const buildApplicationPayload = (targetId, type, applicationResume) => {
  const isJobType = type?.toLowerCase() === "job";
  const payload = isJobType
    ? { jobId: targetId, applicationType: "JOB" }
    : { internshipId: targetId, applicationType: "INTERNSHIP" };

  if (applicationResume) {
    payload.resume = applicationResume;
  }
  return payload;
};

const ApplyOpportunityPage = ({
  infoCard,
  data,
  type = "Internship",
  isManaged = false,
  cancelPath,
  returnPath,
  continuePath,
  continueButtonText,
}) => {
  const location = useLocation();
  const navigate = useNavigate();

  const [resume, setResume] = useState(null);
  const [confirmInfo, setConfirmInfo] = useState(false);
  const [shareProfile, setShareProfile] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [profileProgress, setProfileProgress] = useState(null);

  useEffect(() => {
    void getCandidateProfile().then((res) => {
      if (res?.success) {
        const p = res.data?.data || res.data;
        const pct = p?.profileCompletionPercentage ?? p?.completionPercentage;
        if (typeof pct === "number") {
          setProfileProgress(pct);
        }
        const existingUrl = typeof p?.resume === "string" ? p.resume : (p?.resume?.url || p?.resume?.secureUrl || "");
        const existingValidation = sanitizeAndValidateUrl(existingUrl);
        if (existingValidation.isValid) {
          setResume({
            url: existingValidation.formatted,
            name: "Resume Link",
            isExisting: true,
          });
        }
      }
    });
  }, []);

  const isProfileComplete = profileProgress === null || profileProgress >= 100;
  const canSubmit = resume !== null && confirmInfo && shareProfile && !isSubmitting && isProfileComplete;

  const [isConfirmManagedOpen, setIsConfirmManagedOpen] = useState(false);

  const workModeStr = String(
  data?.workMode || infoCard?.mode || infoCard?.workMode || ""
).toLowerCase();

const postedByType = String(
  data?.postedByType ||
  data?.rawJob?.postedByType ||
  infoCard?.postedByType ||
  ""
).toUpperCase();

const managedBy = String(
  data?.managedBy || data?.rawJob?.managedBy || ""
).toLowerCase();

const isManagedHiring =
  postedByType.includes("MANAGED") ||
  managedBy.includes("managed by hireshala") ||
  workModeStr.includes("managed") ||
  Boolean(data?.isManaged || data?.rawJob?.isManaged) ||
  String(data?.badge || "").toLowerCase().includes("managed") ||
  String(type || "").toLowerCase().includes("managed");

  const executeApplicationSubmission = async () => {
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const uploadResult = await processResumeUpload(resume);
      if (!uploadResult.success) {
        setErrorMessage(uploadResult.error);
        return;
      }

      const targetId = data?._id || data?.id;
      if (isMongoId(targetId)) {
        const payload = buildApplicationPayload(targetId, type, uploadResult.data);
        const res = await createApplication(payload);
        if (!res.success) {
          const errCode = res.code || res.data?.code;
          const status = res.status || res.statusCode;
          const msg = res.message || res.error || "";
          if (
            errCode === "PAYMENT_REQUIRED" ||
            status === 402 ||
            msg.toLowerCase().includes("payment is required") ||
            msg.toLowerCase().includes("payment required")
          ) {
            setIsConfirmManagedOpen(true);
            return;
          }
          setErrorMessage(msg || "Failed to submit application. Please check details or try again.");
          return;
        }
        rememberSubmittedApplicationSnapshot(res, {
          title: data?.title || data?.jobTitle || data?.roleTitle || "",
          companyName: data?.company || data?.companyName || "",
          logo: data?.logo || data?.companyLogo || "",
          location: typeof data?.location === "string" ? data.location : "",
          salary: data?.salary || data?.package || data?.stipend || "",
          employmentType: data?.type || (String(type).toLowerCase() === "job" ? "Full-Time" : "Internship"),
          opportunityId: String(targetId),
        });
      }

      setIsSubmitted(true);
    } catch (err) {
      console.error("Application error:", err);
      setErrorMessage(err?.response?.data?.message || err?.message || "An error occurred while submitting your application.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async () => {
    if (!canSubmit) return;
    if (profileProgress !== null && profileProgress < 100) {
      setErrorMessage(
        isManagedHiring
          ? `Your profile completion is ${profileProgress}%. You must have 100% profile completion to apply for Premium Opportunities.`
          : `Your profile completion is ${profileProgress}%. You must have at least 80% profile completion to apply for opportunities.`
      );
      return;
    }

    if (isManagedHiring) {
      setIsConfirmManagedOpen(true);
      return;
    }

    await executeApplicationSubmission();
  };

  const isJob = String(type || "").toLowerCase() === "job";
  const isManagedTarget =
    isManaged ||
    isManagedHiring ||
    location.pathname.includes("premium-opportunities");
  const showPremiumOpportunityBanner = location.pathname.includes("/premium-opportunities/");
  const defaultReturnPath = isManagedTarget
    ? "/student/premium-opportunities"
    : isJob
      ? "/student/opportunities/job"
      : "/student/opportunities/internship";

  const handleCancel = () => {
    setResume(null);
    setConfirmInfo(false);
    setShareProfile(false);
    setErrorMessage(null);

    if (typeof window !== "undefined" && window.history?.state?.idx > 0) {
      navigate(-1);
      return;
    }

    navigate(cancelPath || returnPath || defaultReturnPath);
  };

  const formattedDate = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  });

  return (
    <div className="p-3 sm:p-6 lg:p-8 flex justify-center items-start w-full bg-[#F4F6FB] min-h-screen">
      <div
        style={{ background: "linear-gradient(180deg, #BFDBFE 0%, #FFFFFF 100%)" }}
        className="relative w-full max-w-[1040px] rounded-[20px] sm:rounded-[28px] border border-[#CBDDF8] shadow-xs p-4 sm:p-7 md:p-9"
      >
        {profileProgress !== null && profileProgress < 100 && (
          <div className="mb-5 p-4 bg-amber-50 border-2 border-amber-300 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-500 text-white font-extrabold flex items-center justify-center text-sm shrink-0 shadow-xs">
                {profileProgress}%
              </div>
              <div>
                <h4 className="font-bold text-amber-900 text-sm">100% Profile Completion Required</h4>
                <p className="text-xs text-amber-700 mt-0.5">
                  Your profile completion is currently {profileProgress}%. You must have 100% profile completion to apply for jobs and internships.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate("/personal-info")}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl transition whitespace-nowrap cursor-pointer shrink-0"
            >
              Complete Profile Now
            </button>
          </div>
        )}

        {errorMessage && (
          <div className="mb-4 p-3.5 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm font-semibold flex items-center justify-between shadow-xs">
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-red-500 hover:text-red-800 font-bold ml-3 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {infoCard}

        {showPremiumOpportunityBanner && <PremiumOpportunityApplyBanner />}

        <h2 className="mt-5 sm:mt-7 mb-3 sm:mb-4 text-[15px] sm:text-[17px] font-bold text-[#0D1B3E]">
          Quick Apply with Resume
        </h2>

        <ResumeUpload resume={resume} setResume={setResume} />

        <ConfirmationCheckboxes
          confirmInfo={confirmInfo}
          setConfirmInfo={setConfirmInfo}
          shareProfile={shareProfile}
          setShareProfile={setShareProfile}
        />

        <ActionButtons
          canSubmit={canSubmit}
          isSubmitting={isSubmitting}
          onSubmit={handleSubmit}
          onCancel={handleCancel}
        />
      </div>

      <ApplicationSuccessModal
        isOpen={isSubmitted}
        onClose={() => setIsSubmitted(false)}
        data={data}
        type={type}
        isManaged={isManagedTarget}
        continuePath={continuePath}
        continueButtonText={continueButtonText}
        formattedDate={formattedDate}
      />

      {isConfirmManagedOpen && (
        <Suspense fallback={null}>
          <ConfirmManagedHiringModal
            isOpen={isConfirmManagedOpen}
            onClose={() => setIsConfirmManagedOpen(false)}
            opportunity={data || infoCard}
            opportunityType={String(type || "").toLowerCase() === "job" ? "JOB" : "INTERNSHIP"}
            onConfirmSuccess={executeApplicationSubmission}
          />
        </Suspense>
      )}
    </div>
  );
};

export default ApplyOpportunityPage;
