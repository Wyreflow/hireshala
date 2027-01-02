import { memo } from "react";
import {
  X,
  Building2,
  Briefcase,
  MapPin,
  GraduationCap,
  Users,
  Clock,
  Sparkles,
  CheckCircle2,
  Layers,
  Banknote,
  UserCheck,
} from "lucide-react";

function formatLocation(loc) {
  if (!loc) return "Remote / Pan-India";
  if (typeof loc === "string") {
    const cleaned = loc.replace(/^location:\s*/i, "").trim();
    return cleaned || "Remote / Pan-India";
  }
  if (typeof loc === "object") {
    const parts = [loc.city, loc.state, loc.country].filter(Boolean);
    const uniqueParts = [...new Set(parts)];
    return uniqueParts.join(", ") || loc.address || "Remote / Pan-India";
  }
  return String(loc);
}

function getCompensation(job, isInternship) {
  const val = job.stipend || job.salary;
  if (!val) return isInternship ? "Unpaid / Performance-based" : "Not specified";
  if (typeof val === "object") {
    return val.amount || val.min ? `₹${val.min || val.amount} - ₹${val.max || val.amount}` : "Not specified";
  }
  return String(val);
}

function getWorkMode(job, isInternship) {
  if (!job.workMode) return isInternship ? "Remote" : "Hybrid";
  if (typeof job.workMode === "object") return job.workMode.name || "Hybrid";
  return String(job.workMode);
}

function getLevel(job, isInternship) {
  if (!job.level) return isInternship ? "Internship" : "Fresher / Full-time";
  if (typeof job.level === "object") return job.level.name || (isInternship ? "Internship" : "Fresher / Full-time");
  return String(job.level);
}

function getDuration(job, isInternship) {
  if (!job.duration) return isInternship ? "3 Months" : "Full-Time";
  if (typeof job.duration === "object") return job.duration.text || (job.duration.months ? `${job.duration.months} Months` : "3 Months");
  return String(job.duration);
}

function stripHtmlWithLineBreaks(input) {
  let result = "";
  let i = 0;
  while (i < input.length) {
    if (input[i] === "<") {
      const end = input.indexOf(">", i + 1);
      if (end === -1) break;
      const tag = input.slice(i + 1, end).trim().toLowerCase();
      if (
        tag === "br" ||
        tag === "br/" ||
        tag === "br /" ||
        tag === "/p" ||
        tag === "/li" ||
        tag === "/div" ||
        /^\/h[1-6]$/.test(tag)
      ) {
        result += "\n";
      }
      i = end + 1;
    } else {
      result += input[i];
      i += 1;
    }
  }
  return result;
}

function parseResponsibilityItems(value) {
  if (!value) return [];
  return stripHtmlWithLineBreaks(String(value))
    .replaceAll("&nbsp;", " ")
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .split(/\r?\n/)
    .map((item) => item.replace(/^[\s•*\-–—]+/, "").trim())
    .filter(Boolean);
}

function getResponsibilities(job) {
  if (Array.isArray(job.responsibilities) && job.responsibilities.length > 0) {
    return job.responsibilities.flatMap(parseResponsibilityItems);
  }
  if (typeof job.responsibilities === "string" && job.responsibilities.trim()) {
    return parseResponsibilityItems(job.responsibilities);
  }
  if (job.aboutTheRole) {
    return parseResponsibilityItems(job.aboutTheRole);
  }
  return [];
}

const JobDetailsModal = memo(function JobDetailsModal({
  job,
  isOpen,
  onClose,
}) {
  if (!isOpen || !job) return null;

  const isInternship =
    Boolean(job.category?.toLowerCase().includes("intern")) ||
    Boolean(job.jobTitle?.toLowerCase().includes("intern")) ||
    Boolean(job.stipend && !job.salary);

  // Dynamic Job / Internship Attributes
  const department = typeof job.department === "object" ? (job.department?.name || "General") : (job.department || "General");
  const workMode = getWorkMode(job, isInternship);
  const level = getLevel(job, isInternship);
  const compensation = getCompensation(job, isInternship);
  const duration = getDuration(job, isInternship);
  const location = formatLocation(job.location);
  const openings = typeof job.openings === "object" ? (job.openings?.count || 1) : (job.openings || 1);
  const education = typeof job.education === "object"
    ? (job.education?.degree || job.education?.name || "Bachelor's / Master's Degree")
    : (job.education || "Bachelor's / Master's Degree");

  const skills = Array.isArray(job.skills) ? job.skills : [];
  const responsibilities = getResponsibilities(job);
  const requirements = Array.isArray(job.requirements) ? job.requirements : [];

  const totalApps = Number(job.applicationsReceived) || 0;
  const completed = Number(job.interviewCompleted) || 0;
  const pending = Number(job.pendingInterview) || 0;
  const completionRate = totalApps > 0 ? Math.round((completed / totalApps) * 100) : 0;

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div
        className="w-full max-w-5xl bg-white rounded-2xl border border-slate-200/90 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150 font-['Inter',sans-serif] flex flex-col max-h-[92vh]"
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="p-5 sm:p-6 pb-4 border-b border-slate-100 flex items-start justify-between gap-4 bg-slate-50/40 min-w-0">
          <div className="flex items-start gap-3.5 min-w-0 flex-1">
            <div className="w-11 h-11 rounded-xl bg-blue-50 text-[#005DF6] border border-blue-100 flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap mb-1 min-w-0">
                <h3 className="text-base sm:text-lg font-medium text-slate-800 tracking-tight min-w-0 wrap-anywhere">
                  {job.jobTitle}
                </h3>
                {/* Category Badge */}
                <span className="px-2 py-0.5 rounded-full text-[10px] font-normal bg-blue-50 text-[#005DF6] border border-blue-200/70">
                  {job.category || (isInternship ? "Internships" : "Job")}
                </span>
                {/* Work Mode Badge */}
                <span className="px-2 py-0.5 rounded-full text-[10px] font-normal bg-purple-50 text-purple-600 border border-purple-200/70">
                  {workMode}
                </span>
                {/* Status Badge */}
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-normal border ${job.jobStatus === "Active"
                    ? "bg-emerald-50 text-emerald-600 border-emerald-200/70"
                    : "bg-slate-100 text-slate-500 border-slate-200/70"
                    }`}
                >
                  {job.jobStatus || "Active"}
                </span>
              </div>
              <p className="text-xs text-slate-500 font-normal min-w-0 wrap-anywhere">
                {job.companyName} · <span className="font-mono text-slate-400">{job.jobId}</span> · Assigned HR:{" "}
                <span className="text-slate-700 font-medium">{job.assignedHr || "HR Recruiter"}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 overflow-y-auto overflow-x-hidden space-y-6 flex-1 min-w-0 text-slate-600">
          {/* Key 6 Metric Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <div className="p-3 bg-white rounded-xl border border-slate-200/80 shadow-2xs">
              <div className="flex items-center gap-1.5 text-slate-400 mb-1">
                <Layers className="w-3.5 h-3.5 text-[#005DF6]" />
                <span className="text-[10px] uppercase font-normal tracking-wider">Department</span>
              </div>
              <span className="text-xs font-normal text-slate-700 block truncate" title={department}>
                {department}
              </span>
            </div>

            <div className="p-3 bg-white rounded-xl border border-slate-200/80 shadow-2xs">
              <div className="flex items-center gap-1.5 text-slate-400 mb-1">
                <Briefcase className="w-3.5 h-3.5 text-[#005DF6]" />
                <span className="text-[10px] uppercase font-normal tracking-wider">Level</span>
              </div>
              <span className="text-xs font-normal text-slate-700 block truncate" title={level}>
                {level}
              </span>
            </div>

            <div className="p-3 bg-white rounded-xl border border-slate-200/80 shadow-2xs">
              <div className="flex items-center gap-1.5 text-slate-400 mb-1">
                <MapPin className="w-3.5 h-3.5 text-[#005DF6]" />
                <span className="text-[10px] uppercase font-normal tracking-wider">Work Mode</span>
              </div>
              <span className="text-xs font-normal text-slate-700 block truncate" title={workMode}>
                {workMode}
              </span>
            </div>

            <div className="p-3 bg-white rounded-xl border border-slate-200/80 shadow-2xs">
              <div className="flex items-center gap-1.5 text-slate-400 mb-1">
                <Banknote className="w-3.5 h-3.5 text-emerald-600" />
                <span className="text-[10px] uppercase font-normal tracking-wider">
                  {isInternship ? "Stipend" : "Package"}
                </span>
              </div>
              <span className="text-xs font-normal text-emerald-600 block truncate font-medium">
                {compensation}
              </span>
            </div>

            <div className="p-3 bg-white rounded-xl border border-slate-200/80 shadow-2xs">
              <div className="flex items-center gap-1.5 text-slate-400 mb-1">
                <Clock className="w-3.5 h-3.5 text-[#005DF6]" />
                <span className="text-[10px] uppercase font-normal tracking-wider">Duration</span>
              </div>
              <span className="text-xs font-normal text-slate-700 block truncate" title={duration}>
                {duration}
              </span>
            </div>

            <div className="p-3 bg-white rounded-xl border border-slate-200/80 shadow-2xs">
              <div className="flex items-center gap-1.5 text-slate-400 mb-1">
                <Users className="w-3.5 h-3.5 text-[#005DF6]" />
                <span className="text-[10px] uppercase font-normal tracking-wider">Openings</span>
              </div>
              <span className="text-xs font-normal text-slate-700 block">
                {openings} {openings === 1 ? "Opening" : "Openings"}
              </span>
            </div>
          </div>

          {/* Hiring Funnel / Interview Statistics */}
          <div className="p-4 bg-slate-50/60 rounded-xl border border-slate-200/80">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-2.5">
              <span className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-[#005DF6]" />
                Hiring & Interview Status
              </span>
              <span className="text-xs text-slate-500 font-normal">
                Interview Completion: <span className="text-slate-700 font-medium">{completionRate}%</span>
              </span>
            </div>

            {/* Metric pill counts */}
            <div className="grid grid-cols-3 gap-3 mb-3 text-center">
              <div className="bg-white p-2.5 rounded-lg border border-slate-200/80">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 block mb-0.5">
                  Applications Received
                </span>
                <span className="text-base font-medium text-slate-800">{totalApps}</span>
              </div>
              <div className="bg-white p-2.5 rounded-lg border border-slate-200/80">
                <span className="text-[10px] uppercase tracking-wider text-emerald-600 block mb-0.5">
                  Interview Completed
                </span>
                <span className="text-base font-medium text-emerald-600">{completed}</span>
              </div>
              <div className="bg-white p-2.5 rounded-lg border border-slate-200/80">
                <span className="text-[10px] uppercase tracking-wider text-amber-600 block mb-0.5">
                  Pending Interview
                </span>
                <span className="text-base font-medium text-amber-600">{pending}</span>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="w-full h-1.5 bg-slate-200/70 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#005DF6] rounded-full transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(0, completionRate))}%` }}
              />
            </div>
          </div>

          {/* Job Description */}
          <div className="min-w-0">
            <h4 className="text-xs font-semibold text-slate-800 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Briefcase className="w-3.5 h-3.5 text-[#005DF6]" />
              Role Description
            </h4>
            <div className="p-3.5 bg-[#FAFBFD] rounded-xl border border-slate-200/80 text-xs text-slate-600 leading-relaxed font-normal min-w-0 wrap-anywhere">
              {job.description ||
                "Assist with candidate evaluation, campus drives, and talent pipeline management. Work directly with cross-functional hiring panels."}
            </div>
          </div>

          {/* Key Responsibilities */}
          <div className="min-w-0">
            <h4 className="text-xs font-semibold text-slate-800 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#005DF6]" />
              Key Responsibilities
            </h4>
            <ul className="space-y-2 p-3.5 bg-[#FAFBFD] rounded-xl border border-slate-200/80 text-xs text-slate-600 font-normal min-w-0">
              {responsibilities.map((resp, i) => (
                <li key={i} className="flex items-start gap-2 min-w-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#005DF6] mt-1.5 shrink-0" />
                  <span className="min-w-0 flex-1 wrap-anywhere">{resp}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Skills Required */}
          <div className="min-w-0">
            <h4 className="text-xs font-semibold text-slate-800 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#005DF6]" />
              Skills & Qualifications
            </h4>
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              {skills.map((skill, idx) => (
                <span
                  key={idx}
                  className="px-2.5 py-1 rounded-lg bg-blue-50/70 text-[#005DF6] border border-blue-200/70 text-xs font-normal max-w-full wrap-anywhere"
                >
                  {skill}
                </span>
              ))}
            </div>
          </div>

          {/* Education & Requirements */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
            <div className="p-3.5 bg-[#FAFBFD] rounded-xl border border-slate-200/80 min-w-0">
              <div className="flex items-center gap-2 mb-1.5">
                <GraduationCap className="w-3.5 h-3.5 text-[#005DF6]" />
                <span className="text-xs font-medium text-slate-700">Eligible Education</span>
              </div>
              <p className="text-xs text-slate-500 font-normal min-w-0 wrap-anywhere">{education}</p>
            </div>

            <div className="p-3.5 bg-[#FAFBFD] rounded-xl border border-slate-200/80 min-w-0">
              <div className="flex items-center gap-2 mb-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#005DF6]" />
                <span className="text-xs font-medium text-slate-700">Job Location</span>
              </div>
              <p className="text-xs text-slate-500 font-normal min-w-0 wrap-anywhere">{location}</p>
            </div>
          </div>

          {/* Candidate Requirements */}
          <div className="min-w-0">
            <h4 className="text-xs font-semibold text-slate-800 uppercase tracking-wider mb-2">
              Candidate Requirements
            </h4>
            <ul className="space-y-1.5 p-3.5 bg-[#FAFBFD] rounded-xl border border-slate-200/80 text-xs text-slate-600 font-normal min-w-0">
              {requirements.map((req, i) => (
                <li key={i} className="flex items-start gap-2 min-w-0">
                  <span className="text-emerald-500 mt-0.5 shrink-0">✓</span>
                  <span className="min-w-0 flex-1 wrap-anywhere">{req}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 px-6 border-t border-slate-100 bg-slate-50/60 flex items-center justify-between">
          <div className="text-[11px] text-slate-400 font-normal">
            Job ID: <span className="font-mono text-slate-600">{job.jobId}</span> · Status:{" "}
            <span className="text-slate-600">{job.jobStatus || "Active"}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-white border border-slate-200 text-xs font-normal text-slate-600 hover:bg-slate-50 hover:border-slate-300 transition-colors cursor-pointer shadow-2xs"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
});

export default JobDetailsModal;
