import { useState } from "react";
import Modal from "../../../Common_ui/Modal/Modal";
import Input from "../../../Common_ui/Input/Input";
import Button from "../../../Common_ui/Button/Button";
import { createApplication } from "../../../../services/candidate/applicationServices";
import { sanitizeAndValidateUrl } from "../../../../utils/helper/resumeUrlValidator";
import { rememberSubmittedApplicationSnapshot } from "../../../../pages/Candidate/Applications/utils/applicationStatus";

const isMongoId = (id) => Boolean(id && /^[0-9a-fA-F]{24}$/.test(String(id)));

const processResumeUpload = async (formResume) => {
  const rawUrl = typeof formResume === "string" ? formResume : (formResume?.url || "");
  const validation = sanitizeAndValidateUrl(rawUrl);

  if (validation.isValid) {
    return {
      success: true,
      data: {
        url: validation.formatted,
        fileName: "Resume Link",
        fileType: "link",
      },
    };
  }

  return {
    success: false,
    error: validation.message || "Please provide a valid resume URL (e.g. Google Drive link).",
  };
};

const buildApplicationPayload = (opportunityId, type, applicationResume) => {
  const isJob = type?.toLowerCase() === "job";
  const payload = isJob
    ? { jobId: opportunityId, applicationType: "JOB" }
    : { internshipId: opportunityId, applicationType: "INTERNSHIP" };

  if (applicationResume) {
    payload.resume = applicationResume;
  }
  return payload;
};

export default function ApplyModal({ isOpen, onClose, title, company, opportunityId, type = "job" }) {
  const [formName, setFormName] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formResume, setFormResume] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  const handleApplySubmit = async (e) => {
    e.preventDefault();
    if (!formName || !formEmail) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const uploadResult = await processResumeUpload(formResume);
      if (!uploadResult.success) {
        setErrorMessage(uploadResult.error);
        return;
      }

      if (isMongoId(opportunityId)) {
        const payload = buildApplicationPayload(opportunityId, type, uploadResult.data);
        const res = await createApplication(payload);
        if (!res.success) {
          setErrorMessage(res.message || res.error || "Failed to submit application.");
          return;
        }
        rememberSubmittedApplicationSnapshot(res, {
          title: title || "",
          companyName: company || "",
          opportunityId: String(opportunityId),
        });
      }

      setIsSubmitted(true);
      setFormName("");
      setFormEmail("");
      setFormResume(null);
    } catch (err) {
      console.error("ApplyModal submit error:", err);
      setErrorMessage(err?.response?.data?.message || err?.message || "An unexpected error occurred.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    if (!isSubmitting) {
      onClose();
      setIsSubmitted(false);
      setErrorMessage(null);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      maxWidth="max-w-md"
      className="border border-[#BBD9FF]/40"
      ariaLabelledby="apply-modal-title"
    >
      {/* Modal Header */}
      <div className="bg-[#012C95] text-white p-6 relative min-w-0">
        <h3 id="apply-modal-title" className="text-lg font-bold leading-tight pr-8">Apply for Position</h3>
        <p className="text-xs text-white/80 font-medium mt-1 pr-8 wrap-anywhere">
          {title} at {company}
        </p>

        {!isSubmitting && (
          <button
            onClick={handleClose}
            className="absolute top-5 right-5 text-white/80 hover:text-white cursor-pointer"
            aria-label="Close apply modal"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="w-5 h-5">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        )}
      </div>

      {/* Modal Body */}
      <div className="p-6">
        {isSubmitted ? (
          /* Success Layout */
          <div className="flex flex-col items-center justify-center py-6 text-center">
            <div className="w-16 h-16 bg-emerald-50 text-emerald-500 rounded-full flex items-center justify-center border border-emerald-200 mb-4 animate-scale-up">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="w-8 h-8">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
            <h4 className="text-lg font-bold text-slate-800 mb-1">Application Submitted!</h4>
            <p className="text-sm text-slate-500 max-w-xs mb-6 leading-relaxed">
              Your details and resume have been successfully forwarded to {company}'s recruiting desk.
            </p>
            <Button
              onClick={handleClose}
              className="px-6 h-11 text-sm w-full"
            >
              Done
            </Button>
          </div>
        ) : (
          /* Application Form */
          <form onSubmit={handleApplySubmit} className="space-y-4.5">
            {errorMessage && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg font-medium flex items-center justify-between">
                <span>{errorMessage}</span>
                <button type="button" onClick={() => setErrorMessage(null)} className="text-red-500 font-bold ml-2">✕</button>
              </div>
            )}
            <Input
              label="Full Name"
              type="text"
              required
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder="Enter your full name"
            />

            <Input
              label="Email Address"
              type="email"
              required
              value={formEmail}
              onChange={(e) => setFormEmail(e.target.value)}
              placeholder="you@example.com"
            />

            <Input
              label="Resume URL (Google Drive / Public Link)"
              type="url"
              required
              value={formResume}
              onChange={(e) => setFormResume(e.target.value)}
              placeholder="https://drive.google.com/file/d/... or https://..."
            />

            <div className="pt-2">
              <Button
                type="submit"
                variant="gradient"
                disabled={isSubmitting}
                loading={isSubmitting}
                className="w-full h-12 text-sm font-extrabold"
              >
                Submit My Profile
              </Button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
