import { useNavigate } from "react-router-dom";
import { X } from "lucide-react";
import CompanyLogo from "../../../../features/internships/components/CompanyLogo";

const ApplicationSuccessModal = ({
  isOpen,
  onClose,
  data = {},
  type = "Internship",
  isManaged = false,
  continuePath,
  continueButtonText = "Continue Browsing",
  formattedDate,
}) => {
  const navigate = useNavigate();

  if (!isOpen) return null;

  const isJob = String(type || "").toLowerCase() === "job";
  const resolvedContinuePath =
    continuePath ||
    (isManaged || Boolean(data?.isManaged)
      ? "/student/premium-opportunities"
      : isJob
        ? "/student/opportunities/job-openings"
        : "/student/opportunities/internships");

  const typeLabel = type === "Internship" ? "Internship" : type;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-[2px]"
    >
      <div className="relative w-full max-w-[355px] sm:max-w-[390px] max-h-[90vh] overflow-y-auto overflow-x-hidden bg-white rounded-[20px] border border-[#C3C6D7]/40 shadow-2xl p-5 flex flex-col justify-between min-w-0 break-words [overflow-wrap:anywhere]">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-1 text-gray-400 hover:text-gray-600 transition cursor-pointer"
          aria-label="Close modal"
        >
          <X size={18} />
        </button>

        {/* Party Popper Graphic */}
        <div className="flex justify-center mt-2 mb-3">
          <div className="w-14 h-14 rounded-full bg-[#EEF4FF] flex items-center justify-center text-2xl shadow-2xs">
            🎉
          </div>
        </div>

        {/* Heading */}
        <h2 className="text-[19px] sm:text-[20px] font-bold text-[#111827] text-center leading-snug mb-2">
          Application Submitted Successfully!
        </h2>

        {/* Description */}
        <p className="text-[12px] text-[#6B7280] text-center max-w-[300px] mx-auto leading-relaxed mb-4">
          Your application has been successfully sent to the recruiter. You will receive updates regarding your application status in your dashboard and via email.
        </p>

        {/* Details Card */}
        <div className="w-full rounded-xl bg-[#F8FAFD] border border-[#E2E8F0] p-3.5 mb-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 overflow-hidden">
              <CompanyLogo
                company={data.company}
                logo={data.logo || data.companyLogo}
                item={data}
                className="w-10 h-10 rounded-lg border border-slate-100 shadow-2xs"
              />
            </div>

            <div className="min-w-0 flex-1">
              <h3 className="text-[14px] font-bold text-[#0F172A] break-words [overflow-wrap:anywhere]">
                {data.title}
              </h3>
              <p className="text-[12px] font-medium text-[#64748B] mt-0.5 truncate">
                {data.company} • {typeLabel} • {data.mode}
              </p>
            </div>
          </div>

          <div className="mt-3 pt-2.5 border-t border-[#E2E8F0]/70 text-[11px] text-[#64748B] font-medium">
            Applied Date: {formattedDate}
          </div>
        </div>

        {/* Modal Buttons */}
        <div className="flex flex-col gap-2.5 w-full">
          <button
            type="button"
            onClick={() => {
              onClose();
              navigate(resolvedContinuePath);
            }}
            className="w-full h-10 px-4 rounded-xl border border-[#D1D5DB] bg-white text-[#374151] font-semibold text-[13px] hover:bg-slate-50 transition text-center cursor-pointer"
          >
            {continueButtonText}
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              navigate("/student/applications");
            }}
            className="w-full h-10 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-[13px] transition text-center cursor-pointer shadow-xs"
          >
            View My Applications
          </button>
        </div>
      </div>
    </div>
  );
};

export default ApplicationSuccessModal;