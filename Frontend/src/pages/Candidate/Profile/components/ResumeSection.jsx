import { FileText, Upload, ExternalLink, Link2, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import CandidateProfileSection from "./CandidateProfileSection";

const ResumeSection = ({ profileData }) => {
  const resume = profileData?.resume;
  const savedSkills = Array.isArray(profileData?.preferences?.skills)
    ? profileData.preferences.skills.map((s) => String(s || "").trim()).filter(Boolean)
    : [];

  const rawResumeUrl =
    (typeof resume === "string" ? resume : null) ||
    resume?.url ||
    resume?.secureUrl ||
    resume?.fileUrl ||
    profileData?.resumeUrl ||
    "";

  const resumeUrl =
    rawResumeUrl && typeof rawResumeUrl === "string" && rawResumeUrl.trim() && rawResumeUrl.trim() !== "#"
      ? (/^https?:\/\//i.test(rawResumeUrl.trim()) ? rawResumeUrl.trim() : `https://${rawResumeUrl.trim()}`)
      : null;

  const hasResume = Boolean(resumeUrl || (resume && (resume.fileName || resume.url || resume.secureUrl)));

  const isPdf = Boolean(
    (resumeUrl && /\.pdf($|\?)/i.test(resumeUrl)) ||
    (resume?.fileName && /\.pdf$/i.test(resume.fileName)) ||
    resume?.fileType === "application/pdf"
  );

  const resumeDisplayText =
    resumeUrl ||
    (resume?.fileName && resume.fileName !== "Resume.url" ? resume.fileName : null) ||
    resume?.name ||
    "Resume Link";

  return (
    <CandidateProfileSection
      title="Resume Link"
      icon={FileText}
      editPath="/resume-upload"
    >
      {/* Body */}
      <div className="px-3 sm:px-6 py-3 sm:py-3.5">
        {hasResume ? (
          /* Resume Card */
          <div className="w-full rounded-xl border border-slate-200 bg-white p-2.5 sm:p-3">
            <div className="flex items-center gap-2.5 sm:gap-3 w-full">
              {/* Icon */}
              {isPdf ? (
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#FFF5F5] flex flex-col items-center justify-center flex-shrink-0">
                  <FileText size={14} className="text-red-500 sm:hidden" />
                  <FileText size={16} className="text-red-500 hidden sm:block" />

                </div>
              ) : (
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#EEF4FF] flex items-center justify-center flex-shrink-0 text-[#2563EB]">
                  <Link2 size={16} />
                </div>
              )}

              {/* Resume Details */}
              <div className="flex-1 min-w-0">
                {/* File Name / Link & Badge */}
                <div className="flex items-center justify-between gap-1.5">
                  {resumeUrl ? (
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
                  ) : (
                    <span className="text-[12px] sm:text-[13px] font-semibold text-slate-700 truncate min-w-0 flex-1">
                      {resumeDisplayText}
                    </span>
                  )}

                  <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 border border-emerald-200 px-1.5 sm:px-2 py-0.5 text-[9px] font-medium text-emerald-700 shrink-0">
                    Uploaded ✓
                  </span>
                </div>

                {/* Upload Date & View Action */}
                <div className="mt-1 flex items-center justify-between">
                  <p className="text-[10px] sm:text-[11px] text-gray-400">
                    {resume?.updatedAt || profileData?.updatedAt
                      ? `Updated on ${new Date(resume?.updatedAt || profileData?.updatedAt).toLocaleDateString("en-GB")}`
                      : "Uploaded"}
                  </p>

                </div>
              </div>
            </div>
          </div>
        ) : (
          /* No Resume State */
          <div className="flex items-center justify-between p-3.5 rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC]">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-slate-100 text-slate-500">
                <FileText size={20} />
              </div>
              <div>
                <p className="text-[13px] font-medium text-slate-700">No resume uploaded yet</p>
                <p className="text-[11px] text-slate-400">Upload your resume link to increase visibility to recruiters.</p>
              </div>
            </div>
            <Link
              to="/resume-upload"
              state={{ from: "/profile" }}
              className="flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-semibold text-blue-600 border border-blue-200 rounded-lg bg-white hover:bg-blue-50 transition-colors"
            >
              <Upload size={14} />
              <span>Upload</span>
            </Link>
          </div>
        )}

        {/* Skills (moved from Career Preferences) */}
        <div className="mt-3.5 pt-3.5 border-t border-[#E2E8F0]">
          <div className="flex items-center gap-1.5 text-[11px] sm:text-[12px] text-gray-400 mb-2">
            <Sparkles size={13} className="text-[#2563EB]" />
            <span>Skills</span>
          </div>

          {savedSkills.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {savedSkills.map((skill) => (
                <span
                  key={skill}
                  className="inline-flex items-center px-2.5 py-1 rounded-lg bg-blue-50 text-[#155EEF] border border-blue-200/80 text-xs font-medium"
                >
                  {skill}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-[12px] sm:text-[13px] font-medium text-slate-500">
              No skills added yet
            </p>
          )}
        </div>
      </div>
    </CandidateProfileSection>
  );
};

export default ResumeSection;
