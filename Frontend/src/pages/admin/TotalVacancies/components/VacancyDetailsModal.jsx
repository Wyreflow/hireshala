import { memo } from "react";

import { resolveRecruiterDisplay } from "../../../../utils/helper/adminMapperUtils";
import { sanitizeHtml, stripHtmlTags } from "../../../../utils/helper/sanitizeHtml";

import { FileText, X } from "lucide-react";

import { safeExternalUrl } from "../../../../utils/security/safeExternalUrl";
import { resolvePublicJobUrl } from "../utils/jobUrl";

const isSafeInternalPath = (url) =>
  typeof url === "string" && url.startsWith("/") && !url.startsWith("//");

const renderOptionalLink = (url, { allowInternalPath = false } = {}) => {
  if (!url) {
    return <p className="text-xs font-bold text-[#0F172A]">—</p>;
  }

  const safeHref =
    allowInternalPath && isSafeInternalPath(url) ? url : safeExternalUrl(url);

  if (!safeHref) {
    return <p className="text-xs font-bold text-[#0F172A] break-all">{url}</p>;
  }

  return (
    <a
      href={safeHref}
      target="_blank"
      rel="noopener noreferrer"
      className="text-xs font-semibold text-[#2563EB] hover:underline break-all"
    >
      {url}
    </a>
  );
};

const VacancyDetailsModal = ({ isOpen, onClose, vacancy, hideDescription = false }) => {
  if (!isOpen || !vacancy) return null;

  const jobUrl = resolvePublicJobUrl(vacancy);
  const sanitizedDescription = sanitizeHtml(vacancy.description);
  const descriptionText = stripHtmlTags(sanitizedDescription)
    .replace(/&nbsp;|&#160;/gi, " ")
    .trim();
  const hasDescription =
    descriptionText !== "" && descriptionText !== "—";
  const qualification = vacancy.qualification || "—";
  const skills = vacancy.skills || "—";

  const recruiterEmail = vacancy.recruiterEmail || "—";
  const recruiterMobile = vacancy.recruiterMobile || "—";
  const recruiterWhatsApp = vacancy.recruiterWhatsApp || "—";
  const recruiterDesignation = vacancy.recruiterDesignation || "—";
  const employeeId = vacancy.employeeId || "—";
  const recruiterWorkLocation = vacancy.recruiterLocation || vacancy.location || "—";

  const officialEmail = vacancy.companyEmail || "—";
  const contactNumber = vacancy.companyContact || "—";
  const website = vacancy.companyWebsite || "";
  const linkedin = vacancy.companyLinkedIn || "";
  const instagram = vacancy.companyInstagram || "";
  const yearFounded = vacancy.yearFounded || "—";
  const headquarters = vacancy.headquarters || "—";
  const completeAddress = vacancy.companyAddress || "—";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto font-['Inter',sans-serif]">
      <button
        type="button"
        aria-label="Close modal"
        onClick={onClose}
        className="fixed inset-0 w-full h-full cursor-default"
      />
      <div className="relative z-10 w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden my-6 max-h-[92vh] flex flex-col animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="px-6 py-4 sm:py-5 border-b border-slate-100 flex items-start justify-between gap-3 bg-white shrink-0 min-w-0">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg sm:text-xl font-bold text-[#0F172A] tracking-tight wrap-anywhere">
              {vacancy.profile} · {vacancy.jobId}
            </h2>
            <p className="text-xs text-[#64748B] mt-1 wrap-anywhere">
              {vacancy.companyName} · {vacancy.category}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-[#F8FAFC] hover:bg-slate-100 border border-[#E2E8F0] flex items-center justify-center text-[#64748B] hover:text-[#0F172A] transition cursor-pointer shrink-0"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto overflow-x-hidden space-y-5 flex-1 min-w-0 bg-white">
          {/* 1. Basic Vacancy Information */}
          <div className="border border-[#E2E8F0] rounded-xl overflow-hidden bg-white shadow-2xs min-w-0">
            <div className="bg-[#F8FAFC] px-5 py-3 border-b border-[#F1F5F9] font-bold text-xs text-[#0F172A] select-none">
              1. Basic Vacancy Information
            </div>
            <div className="p-5 space-y-4 min-w-0">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-y-4 gap-x-6 min-w-0">
                {/* Row 1 */}
                <div className="min-w-0">
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Job ID
                  </span>
                  <p className="text-xs font-bold text-[#0F172A] wrap-anywhere">{vacancy.jobId}</p>
                </div>
                <div className="min-w-0">
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Profile
                  </span>
                  <p className="text-xs font-bold text-[#0F172A] wrap-anywhere">{vacancy.profile}</p>
                </div>
                <div className="min-w-0">
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Category
                  </span>
                  <p className="text-xs font-bold text-[#0F172A] wrap-anywhere">{vacancy.category}</p>
                </div>

                {/* Row 2 */}
                <div className="min-w-0">
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Company Name
                  </span>
                  <p className="text-xs font-bold text-[#0F172A] wrap-anywhere">{vacancy.companyName}</p>
                </div>
                <div className="min-w-0">
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Company Type
                  </span>
                  <p className="text-xs font-bold text-[#0F172A] wrap-anywhere">{vacancy.companyType}</p>
                </div>
                <div className="min-w-0">
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Location
                  </span>
                  <p className="text-xs font-bold text-[#0F172A] wrap-anywhere">{vacancy.location}</p>
                </div>

                {/* Row 3 */}
                <div>
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Work Mode
                  </span>
                  <p className="text-xs font-bold text-[#0F172A]">{vacancy.workMode}</p>
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Number of Openings
                  </span>
                  <p className="text-xs font-bold text-[#0F172A]">{vacancy.numberOfOpenings}</p>
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Eligibility
                  </span>
                  <p className="text-xs font-bold text-[#0F172A]">{vacancy.freshersOrExperienced}</p>
                </div>

                {/* Row 4 */}
                <div>
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Experience
                  </span>
                  <p className="text-xs font-bold text-[#0F172A]">{vacancy.minExperience}</p>
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Stipend / Salary
                  </span>
                  <p className="text-xs font-bold text-[#0F172A]">{vacancy.ctc}</p>
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Posted Date
                  </span>
                  <p className="text-xs font-bold text-[#0F172A]">{vacancy.postedDate}</p>
                </div>

                {/* Row 5 */}
                <div>
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Closing Date
                  </span>
                  <p className="text-xs font-bold text-[#0F172A]">{vacancy.closingDate}</p>
                </div>
                <div className="sm:col-span-2">
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Job URL
                  </span>
                  {renderOptionalLink(jobUrl, { allowInternalPath: true })}
                </div>
              </div>

              {/* Sub-sections: Description, Qualification, Skills */}
              <div className="pt-3 border-t border-[#F1F5F9] space-y-3.5 min-w-0">
                <div className="min-w-0">
                  <span className="block text-xs font-bold text-[#0F172A] mb-1.5">
                    Job Description
                  </span>
                  {hideDescription || !hasDescription ? (
                    <div className="flex items-start gap-2.5 rounded-lg border border-[#F1F5F9] bg-[#F8FAFC] px-3.5 py-2.5">
                      <FileText
                        className="w-4 h-4 text-[#94A3B8] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#475569]">
                          No job description available
                        </p>
                        <p className="text-[11px] text-[#64748B] mt-0.5">
                          The employer has not provided a job description for this vacancy.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div
                      className="text-xs text-[#475569] leading-relaxed min-w-0 wrap-anywhere whitespace-pre-line [&_p]:mb-2 [&_strong]:font-bold [&_b]:font-bold [&_em]:italic [&_i]:italic [&_u]:underline [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5"
                      dangerouslySetInnerHTML={{
                        __html: sanitizedDescription,
                      }}
                    />
                  )}
                </div>

                <div className="min-w-0">
                  <span className="block text-xs font-bold text-[#0F172A] mb-1">
                    Qualification
                  </span>
                  <p className="text-xs text-[#475569] min-w-0 wrap-anywhere">{qualification}</p>
                </div>

                <div className="min-w-0">
                  <span className="block text-xs font-bold text-[#0F172A] mb-1">
                    Skills
                  </span>
                  <p className="text-xs text-[#475569] min-w-0 wrap-anywhere">{skills}</p>
                </div>
              </div>
            </div>
          </div>

          {/* 2. Recruiter Information */}
          <div className="border border-[#E2E8F0] rounded-xl overflow-hidden bg-white shadow-2xs">
            <div className="bg-[#F8FAFC] px-5 py-3 border-b border-[#F1F5F9] font-bold text-xs text-[#0F172A] select-none">
              2. Recruiter Information
            </div>
            <div className="p-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-y-4 gap-x-6">
                {/* Row 1 */}
                <div>
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Recruiter Name
                  </span>
                  <p className="text-xs font-bold text-[#0F172A]">{vacancy.recruiterName}</p>
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Recruiter ID
                  </span>
                  <p className="text-xs font-bold text-[#0F172A]">
                    {resolveRecruiterDisplay(vacancy)}
                  </p>
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Email ID
                  </span>
                  <p className="text-xs font-bold text-[#0F172A] break-all">{recruiterEmail}</p>
                </div>

                {/* Row 2 */}
                <div>
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Mobile Number
                  </span>
                  <p className="text-xs font-bold text-[#0F172A]">{recruiterMobile}</p>
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    WhatsApp Number
                  </span>
                  <p className="text-xs font-bold text-[#0F172A]">{recruiterWhatsApp}</p>
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Designation
                  </span>
                  <p className="text-xs font-bold text-[#0F172A]">{recruiterDesignation}</p>
                </div>

                {/* Row 3 */}
                <div>
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Employee ID
                  </span>
                  <p className="text-xs font-bold text-[#0F172A]">{employeeId}</p>
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Work Location
                  </span>
                  <p className="text-xs font-bold text-[#0F172A]">{recruiterWorkLocation}</p>
                </div>
              </div>
            </div>
          </div>

              {/* 3. Company Details */}
          <div className="border border-[#E2E8F0] rounded-xl overflow-hidden bg-white shadow-2xs min-w-0">
            <div className="bg-[#F8FAFC] px-5 py-3 border-b border-[#F1F5F9] font-bold text-xs text-[#0F172A] select-none">
              3. Company Details
            </div>
            <div className="p-5 min-w-0">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-y-4 gap-x-6 min-w-0">
                {/* Row 1 */}
                <div className="min-w-0">
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Company Name
                  </span>
                  <p className="text-xs font-bold text-[#0F172A] wrap-anywhere">{vacancy.companyName}</p>
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Official Email
                  </span>
                  <p className="text-xs font-bold text-[#0F172A] break-all">{officialEmail}</p>
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Contact Number
                  </span>
                  <p className="text-xs font-bold text-[#0F172A]">{contactNumber}</p>
                </div>

                {/* Row 2 */}
                <div className="min-w-0">
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Website
                  </span>
                  {renderOptionalLink(website)}
                </div>
                <div className="min-w-0">
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    LinkedIn
                  </span>
                  {renderOptionalLink(linkedin)}
                </div>
                <div className="min-w-0">
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Instagram
                  </span>
                  {renderOptionalLink(instagram)}
                </div>

                {/* Row 3 */}
                <div className="min-w-0">
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Year Founded
                  </span>
                  <p className="text-xs font-bold text-[#0F172A] wrap-anywhere">{yearFounded}</p>
                </div>
                <div className="min-w-0">
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Headquarters
                  </span>
                  <p className="text-xs font-bold text-[#0F172A] wrap-anywhere">{headquarters}</p>
                </div>
                <div className="min-w-0">
                  <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                    Complete Address
                  </span>
                  <p className="text-xs font-bold text-[#0F172A] leading-relaxed wrap-anywhere">
                    {completeAddress}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default memo(VacancyDetailsModal);
