import { useEffect } from "react";
import { createPortal } from "react-dom";
import {
  X,
  MapPin,
  User,
  Calendar,
  Briefcase,
  Star,
  Mail,
  FileText,
  ExternalLink,
  Link2,
} from "lucide-react";
import toast from "react-hot-toast";
import { safeExternalUrl } from "../../../utils/security/safeExternalUrl";
import { StatusBadge, formatOpportunityCompensation, normalizeStatus } from "../common";

const formatExperienceDuration = (experience) => {
  if (!experience.startDate) {
    return experience.duration || "Not specified";
  }

  const startDate = new Date(experience.startDate);
  const isCurrent = experience.currentlyWorking || !experience.endDate;
  const endDate = isCurrent
    ? new Date()
    : new Date(experience.endDate);

  if (
    Number.isNaN(startDate.getTime()) ||
    !endDate ||
    Number.isNaN(endDate.getTime())
  ) {
    return experience.duration || "Not specified";
  }

  if (endDate < startDate) {
    return experience.duration || "Not specified";
  }

  let totalMonths =
    (endDate.getUTCFullYear() - startDate.getUTCFullYear()) * 12 +
    endDate.getUTCMonth() -
    startDate.getUTCMonth();

  if (endDate.getUTCDate() < startDate.getUTCDate()) {
    totalMonths -= 1;
  }

  if (totalMonths <= 0) {
    return "Less than 1 month";
  }

  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;
  const durationParts = [];

  if (years > 0) durationParts.push(`${years} ${years === 1 ? "year" : "years"}`);
  if (months > 0) durationParts.push(`${months} ${months === 1 ? "month" : "months"}`);

  return durationParts.join(" ");
};

const formatExperiencePeriod = (experience) => {
  const formatDate = (date) => {
    if (!date) return "";
    const parsedDate = new Date(date);
    if (Number.isNaN(parsedDate.getTime())) return "";
    return parsedDate.toLocaleDateString("en-US", {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  };

  const startDate = formatDate(experience.startDate);
  const endDate =
    experience.currentlyWorking || !experience.endDate
      ? "Present"
      : formatDate(experience.endDate);

  return startDate && endDate
    ? `${startDate} - ${endDate}`
    : startDate || endDate || "Not specified";
};

const CandidateProfilePanel = ({
  candidate,
  isOpen,
  loading = false,
  onClose,
  onScheduleInterview,
  onUpdateStatus,
  onSelectCandidate,
  onRejectCandidate,
  onShortlistCandidate,
}) => {
  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        onClose?.();
      }
    };
    if (isOpen !== false && candidate) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, candidate, onClose]);

  if (!candidate || isOpen === false) return null;

  // Extract candidate data from the API payload (no fabricated placeholder PII)
  const candidateName =
    candidate.name ||
    candidate.fullName ||
    candidate.candidateName ||
    "Candidate";

  const initials =
    candidateName
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w.charAt(0))
      .join("")
      .toUpperCase() || "C";

  const rawStatus = candidate.joiningStatus || candidate.status || "Pending Interview";
  const normalizedStatus = normalizeStatus(rawStatus);
  const isShortlisted =
    String(normalizedStatus || "").trim().toLowerCase() === "shortlisted";

  const role =
    candidate.role ||
    candidate.appliedPosition ||
    candidate.jobTitle ||
    candidate.position ||
    "";

  const department =
    candidate.department ||
    candidate.jobDepartment ||
    "";

  const roleDepartmentText = [role, department].filter(Boolean).join(" · ");

  const passoutYear =
    candidate.passoutYear ||
    candidate.graduationYear ||
    candidate.batch ||
    "";

  const experienceText =
    candidate.experience ||
    (candidate.totalExperience ? `${candidate.totalExperience} Exp` : "");

  const locationText =
    candidate.location ||
    candidate.resume?.location ||
    candidate.city ||
    "";

  // Application details
  const appliedOnDate = candidate.appliedOn || candidate.appliedDate || candidate.shortlistedOn || candidate.selectedOn || "";
  const profileType = candidate.type || "Full-Time";
  const isIntern =
    profileType.toLowerCase().includes("intern") ||
    candidate.applicationType === "INTERNSHIP" ||
    Boolean(candidate.internshipId || candidate.internship);
  const oppInfo = isIntern
    ? candidate.internship ||
      candidate.internshipId ||
      candidate.opportunity ||
      candidate.opportunityId ||
      candidate.rawItem?.internship ||
      candidate.rawItem?.internshipId
    : candidate.job ||
      candidate.jobId ||
      candidate.opportunity ||
      candidate.opportunityId ||
      candidate.rawItem?.job ||
      candidate.rawItem?.jobId;

  const stipendOrSalaryValue =
    candidate.salary ||
    formatOpportunityCompensation(oppInfo, isIntern, "") ||
    "—";

  // Skills
  const rawSkills =
    (Array.isArray(candidate.skills) && candidate.skills.length > 0
      ? candidate.skills
      : null) ||
    (typeof candidate.skills === "string" && candidate.skills.trim()
      ? candidate.skills
      : null) ||
    (Array.isArray(candidate.candidate?.skills) &&
    candidate.candidate.skills.length > 0
      ? candidate.candidate.skills
      : null) ||
    (Array.isArray(candidate.preferences?.skills) &&
    candidate.preferences.skills.length > 0
      ? candidate.preferences.skills
      : null) ||
    (Array.isArray(candidate.candidate?.preferences?.skills) &&
    candidate.candidate.preferences.skills.length > 0
      ? candidate.candidate.preferences.skills
      : null) ||
    [];
  const skillsList = Array.isArray(rawSkills)
    ? rawSkills
        .map((s) => (typeof s === "string" ? s : s?.name || s?.label || "").trim())
        .filter(Boolean)
    : typeof rawSkills === "string"
      ? rawSkills.split(",").map((s) => s.trim()).filter(Boolean)
      : [];

  // Contact
  const resume = candidate.resume || {};
  const candidateEmail = candidate.email || candidate.candidate?.email || resume.email || "";
  const candidatePhone =
    candidate.phone ||
    candidate.mobile ||
    candidate.contactNumber ||
    candidate.personal?.contactNumber ||
    candidate.personal?.whatsappNumber ||
    candidate.candidate?.phone ||
    candidate.candidate?.mobile ||
    candidate.candidate?.contactNumber ||
    candidate.candidate?.personal?.contactNumber ||
    candidate.candidate?.personal?.whatsappNumber ||
    resume.phone ||
    "";

  // Resume URL resolution
  const rawResumeUrl =
    candidate.resumeUrl ||
    candidate.resumeLink ||
    (typeof candidate.resume === "string" ? candidate.resume : null) ||
    resume?.url ||
    resume?.secureUrl ||
    resume?.fileUrl ||
    resume?.filePath ||
    resume?.link ||
    (typeof candidate.resumeId === "string" ? candidate.resumeId : null) ||
    candidate.resumeId?.url ||
    candidate.resumeId?.secureUrl ||
    candidate.rawItem?.resumeUrl ||
    candidate.rawItem?.resumeLink ||
    (typeof candidate.rawItem?.resume === "string" ? candidate.rawItem.resume : null) ||
    candidate.rawItem?.resume?.url ||
    candidate.rawItem?.resume?.secureUrl ||
    candidate.rawItem?.resume?.fileUrl ||
    candidate.rawItem?.resume?.link ||
    (typeof candidate.rawItem?.resumeId === "string" ? candidate.rawItem.resumeId : null) ||
    candidate.rawItem?.resumeId?.url ||
    candidate.rawItem?.resumeId?.secureUrl ||
    null;

  const resumeUrl = safeExternalUrl(rawResumeUrl);

  const hasResume = Boolean(resumeUrl || (resume && (resume.fileName || resume.url || resume.secureUrl)));

  const isPdf = Boolean(
    (resumeUrl && /\.pdf($|\?)/i.test(resumeUrl)) ||
    (resume?.fileName && /\.pdf$/i.test(resume.fileName)) ||
    resume?.fileType === "application/pdf" ||
    (typeof resumeUrl === "string" && resumeUrl.toLowerCase().includes(".pdf"))
  );

  const resumeDisplayText =
    resumeUrl ||
    (resume?.fileName && resume.fileName !== "Resume.url" ? resume.fileName : null) ||
    "Resume Link";

  const resumeDateVal =
    candidate.resume?.updatedAt ||
    candidate.resumeUpdatedAt ||
    candidate.updatedAt ||
    candidate.appliedOn ||
    candidate.shortlistedOn ||
    candidate.selectedOn ||
    null;

  const resumeDateText = (() => {
    if (!resumeDateVal) return "Upload date unavailable";
    try {
      const d = new Date(resumeDateVal);
      if (!Number.isNaN(d.getTime())) {
        return `Updated on ${d.toLocaleDateString("en-GB")}`;
      }
      return `Updated on ${resumeDateVal}`;
    } catch {
      return `Updated on ${resumeDateVal}`;
    }
  })();

  // Status Action Handlers
  const handleReject = async () => {
    if (onRejectCandidate) {
      await onRejectCandidate(candidate);
      onClose?.();
    } else if (onUpdateStatus) {
      await onUpdateStatus(candidate, "REJECTED", "Rejected");
      onClose?.();
    } else {
      toast.success(`${candidateName} marked as Rejected`);
      onClose?.();
    }
  };

  const handleShortlist = async () => {
    if (isShortlisted) return;
    if (onShortlistCandidate) {
      await onShortlistCandidate(candidate);
      onClose?.();
    } else if (onUpdateStatus) {
      await onUpdateStatus(candidate, "SHORTLISTED", "Shortlisted");
      onClose?.();
    } else {
      toast.success(`${candidateName} marked as Shortlisted`);
      onClose?.();
    }
  };

  const handleSelect = async () => {
    if (onSelectCandidate) {
      await onSelectCandidate(candidate);
      onClose?.();
    } else if (onUpdateStatus) {
      await onUpdateStatus(candidate, "ACCEPTED", "Selected");
      onClose?.();
    } else {
      toast.success(`${candidateName} marked as Selected`);
      onClose?.();
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end animate-in fade-in duration-200">
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close candidate profile"
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default bg-black/40 backdrop-blur-[1px] transition-opacity"
      />

      {/* Drawer Container */}
      <div className="relative flex h-full w-full flex-col bg-[#F8FAFC] shadow-2xl sm:max-w-[680px] md:max-w-[740px] lg:max-w-[780px] animate-in slide-in-from-right duration-250 z-10 overflow-hidden">
        
        {/* Drawer Sticky Top Header */}
        <div className="shrink-0 bg-white border-b border-slate-200 px-5 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Candidate Application
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5">
          
          {/* 1. TOP CANDIDATE SUMMARY CARD */}
          <div className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 shadow-2xs">
            <div className="flex items-start gap-3.5">
              {/* Avatar Box with Initials */}
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-[#DBEAFE] text-[#1D4ED8] flex items-center justify-center shrink-0 font-bold text-lg sm:text-xl shadow-xs">
                {initials}
              </div>

              {/* Name, Status, Role & Meta */}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900 truncate">
                    {candidateName}
                  </h2>

                  {/* Status Badge */}
                  <StatusBadge status={normalizedStatus} />
                </div>

                <p className="text-xs sm:text-[13px] text-slate-500 font-medium mt-0.5 truncate">
                  {roleDepartmentText}
                </p>

                {/* Metadata Row */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-2.5 text-[11px] sm:text-xs text-slate-500 font-normal">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="size-3.5 text-slate-400 shrink-0" />
                    <span>{passoutYear}</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <User className="size-3.5 text-slate-400 shrink-0" />
                    <span>{experienceText}</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <MapPin className="size-3.5 text-slate-400 shrink-0" />
                    <span>{locationText}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 2. APPLICATION DETAILS CARD */}
          <div className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 shadow-2xs">
            <div className="flex items-center gap-2.5 mb-3.5">
              <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100/60">
                <Briefcase size={15} strokeWidth={2} />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-semibold text-slate-900 leading-snug">
                  Application Details
                </h3>
                <p className="text-[11px] text-slate-400 leading-none">
                  Position and application information
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 pt-1">
              <div className="min-w-0">
                <p className="text-[11px] sm:text-xs text-slate-400 font-medium mb-0.5 truncate">
                  Applied Position
                </p>
                <p className="text-xs sm:text-[13px] font-semibold text-slate-800 leading-snug break-words">
                  {role}
                </p>
              </div>

              <div className="min-w-0">
                <p className="text-[11px] sm:text-xs text-slate-400 font-medium mb-0.5 truncate">
                  Applied On
                </p>
                <p className="text-xs sm:text-[13px] font-semibold text-slate-800 leading-snug break-words">
                  {appliedOnDate}
                </p>
              </div>

              <div className="min-w-0">
                <p className="text-[11px] sm:text-xs text-slate-400 font-medium mb-0.5 truncate">
                  Profile Type
                </p>
                <p className="text-xs sm:text-[13px] font-semibold text-slate-800 leading-snug break-words">
                  {profileType}
                </p>
              </div>

              <div className="min-w-0">
                <p className="text-[11px] sm:text-xs text-slate-400 font-medium mb-0.5 truncate">
                  {isIntern ? "Monthly Stipend" : "Salary / CTC"}
                </p>
                <p className="text-xs sm:text-[13px] font-semibold text-slate-800 leading-snug break-words">
                  {stipendOrSalaryValue}
                </p>
              </div>
            </div>
          </div>

          {/* 3. SKILLS & EXPERTISE CARD */}
          <div className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 shadow-2xs">
            <div className="flex items-center gap-2.5 mb-3">
              <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100/60">
                <Star size={15} strokeWidth={2} />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-semibold text-slate-900 leading-snug">
                  Skills & Expertise
                </h3>
                <p className="text-[11px] text-slate-400 leading-none">
                  Candidate's listed skills
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {skillsList.map((skill, index) => (
                <span
                  key={index}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-medium border border-slate-200/60"
                >
                  {skill}
                </span>
              ))}
            </div>
          </div>

          {/* 4. WORK EXPERIENCE CARD */}
          <div className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 shadow-2xs">
            <div className="flex items-center gap-2.5 mb-3">
              <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100/60">
                <Briefcase size={15} strokeWidth={2} />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-semibold text-slate-900 leading-snug">
                  Work Experience
                </h3>
                <p className="text-[11px] text-slate-400 leading-none">
                  Employment and internship history
                </p>
              </div>
            </div>

            {candidate.workExperience && candidate.workExperience.length > 0 ? (
              <div className="space-y-2.5">
                {candidate.workExperience.map((exp, idx) => (
                  <div
                    key={idx}
                    className="border border-slate-100 rounded-lg p-3 bg-slate-50/50"
                  >
                    <p className="text-[11px] font-medium text-blue-700">
                      {exp.experienceType || "Work Experience"}
                    </p>
                    <p className="text-xs sm:text-[13px] font-semibold text-slate-900">{exp.title}</p>
                    <p className="text-xs text-slate-500">{exp.company}</p>
                    <p className="text-xs text-slate-500">
                      Period: {formatExperiencePeriod(exp)}
                    </p>
                    <p className="text-xs text-slate-500">
                      Experience: {formatExperienceDuration(exp)}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="border border-dashed border-slate-200 rounded-lg p-3.5 sm:p-4 bg-slate-50/50 text-center sm:text-left">
                <p className="text-xs text-slate-400 font-normal">
                  No work experience added by this candidate.
                </p>
              </div>
            )}
          </div>

          {/* 5. CONTACT DETAILS CARD */}
          <div className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 shadow-2xs">
            <div className="flex items-center gap-2.5 mb-3">
              <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100/60">
                <Mail size={15} strokeWidth={2} />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-semibold text-slate-900 leading-snug">
                  Contact Details
                </h3>
                <p className="text-[11px] text-slate-400 leading-none">
                  Candidate's contact information
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="border border-slate-200/80 rounded-xl p-3 sm:p-3.5 bg-white min-w-0">
                <p className="text-[11px] text-slate-400 font-medium mb-0.5">
                  Email address
                </p>
                <p className="text-xs sm:text-[13px] font-semibold text-slate-900 break-words">
                  {candidateEmail || "—"}
                </p>
              </div>

              <div className="border border-slate-200/80 rounded-xl p-3 sm:p-3.5 bg-white min-w-0">
                <p className="text-[11px] text-slate-400 font-medium mb-0.5">
                  Phone number
                </p>
                <p className="text-xs sm:text-[13px] font-semibold text-slate-900 break-words">
                  {candidatePhone || "—"}
                </p>
              </div>
            </div>
          </div>

          {/* 6. RESUME LINK CARD */}
          <div className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 shadow-2xs">
            <div className="flex items-center gap-2.5 mb-3">
              <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100/60">
                <FileText size={15} strokeWidth={2} />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-semibold text-slate-900 leading-snug">
                  Resume Link
                </h3>
                <p className="text-[11px] text-slate-400 leading-none">
                  Candidate's uploaded document
                </p>
              </div>
            </div>

            {hasResume && resumeUrl ? (
              /* Resume Card matching Image 1 */
              <div className="w-full rounded-xl border border-slate-200 bg-white p-2.5 sm:p-3">
                <div className="flex items-center gap-2.5 sm:gap-3 w-full">
                  {/* File Type Icon */}
                  {isPdf ? (
                    <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#FFF5F5] border border-red-100/60 flex items-center justify-center shrink-0 text-red-500">
                      <FileText size={16} className="text-red-500" />
                    </div>
                  ) : (
                    <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#EEF4FF] border border-blue-100/60 flex items-center justify-center shrink-0 text-[#2563EB]">
                      <Link2 size={16} />
                    </div>
                  )}

                  {/* Resume Details */}
                  <div className="flex-1 min-w-0">
                    {/* Link & Uploaded Badge */}
                    <div className="flex items-center justify-between gap-1.5">
                      <a
                        href={resumeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={resumeUrl}
                        className="text-[12px] sm:text-[13px] font-semibold text-[#2563EB] hover:underline truncate inline-flex items-center gap-1 min-w-0 flex-1"
                      >
                        <span className="truncate">{resumeDisplayText}</span>
                        <ExternalLink size={12} className="shrink-0" />
                      </a>

                      <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 border border-emerald-200 px-1.5 sm:px-2 py-0.5 text-[9px] sm:text-[10px] font-medium text-emerald-700 shrink-0">
                        Uploaded ✓
                      </span>
                    </div>

                    {/* Upload Date */}
                    <div className="mt-1 flex items-center justify-between">
                      <p className="text-[10px] sm:text-[11px] text-gray-400">
                        {resumeDateText}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* No Resume State */
              <div className="border border-dashed border-slate-200 rounded-xl p-3 sm:p-3.5 bg-slate-50/50 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 text-slate-400">
                    <FileText size={16} />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-xs sm:text-[13px] font-semibold text-slate-700 truncate">
                      Resume not uploaded
                    </h4>
                    <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                      No resume is available for this application.
                    </p>
                  </div>
                </div>
                <span className="text-xs font-medium text-slate-400 shrink-0">
                  Unavailable
                </span>
              </div>
            )}
          </div>

        </div>

      </div>
    </div>,
    document.body
  );
};

export default CandidateProfilePanel;
