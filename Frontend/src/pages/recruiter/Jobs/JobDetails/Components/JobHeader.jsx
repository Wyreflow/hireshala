import { ArrowLeft, Pencil } from "lucide-react";

/**
 * JobHeader Component
 * Matches design in Image 3:
 * - Top back link: '← Back to Jobs & Internships'
 * - Clean white card header with Job Title, Company · WorkMode · Location
 * - Active badge with continuous blinking/pulsing green beacon + Live badge
 * - Delete button on top right with red border and red text
 */
const JobHeader = ({
  title = "AI Full Stack Developer",
  mode = "Remote",
  company = "edunova",
  location = "",
  status = "Active",
  isClosed = false,
  onBack = () => {},
  onEdit,
  editLabel = "Edit Job",
  onDelete = () => {},
  deleteLabel = "Delete Job",
  planLabel = "",
  isPaidPlan = false,
  applicationLimitLabel = "",
  opportunityId = "",
}) => {
  const displayTitle = title || "AI Full Stack Developer";
  const displayMode = mode || "Remote";
  const displayCompany = company || "edunova";
  const displayLocation = location || "";

  const normalizedStatus = String(status || "").toUpperCase();
  const isDeleted = normalizedStatus === "DELETED";
  const isRecheck = normalizedStatus === "RECHECK" || normalizedStatus.includes("RECHECK");
  const isRejected = normalizedStatus === "REJECTED";
  const isUnderReview = normalizedStatus.includes("REVIEW");
  const isDraft = normalizedStatus === "DRAFT";
  const isCurrentlyClosed =
    isClosed ||
    isDeleted ||
    isRejected ||
    isRecheck ||
    normalizedStatus === "CLOSED" ||
    normalizedStatus === "EXPIRED";
  const isStatusLoading = !normalizedStatus && !isClosed;

  return (
    <div className="w-full">
      {/* Top Back Button */}
      <button
        type="button"
        onClick={onBack}
        className="group inline-flex items-center gap-2 px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-lg sm:rounded-xl bg-white border border-slate-200/90 hover:border-blue-300 hover:bg-blue-50/40 text-slate-700 hover:text-blue-600 shadow-2xs hover:shadow-xs text-xs sm:text-sm font-semibold transition-all cursor-pointer mb-3.5 active:scale-[0.98]"
      >
        <ArrowLeft className="w-4 h-4 text-slate-500 group-hover:text-blue-600 transition-colors" />
        <span>Back to Jobs &amp; Internships</span>
      </button>

      {/* Main Header Card */}
      <div className="w-full bg-white rounded-xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
        {/* Left Side: Title, Subtitle, Badges */}
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl sm:text-[26px] font-bold text-slate-900 tracking-tight leading-tight wrap-anywhere">
            {displayTitle}
          </h1>

          {/* Subtitle: company · mode · location */}
          <div className="flex flex-wrap items-center gap-2 text-sm text-slate-500 font-normal mt-1.5 min-w-0">
            <span className="min-w-0 wrap-anywhere">{displayCompany}</span>
            <span className="text-slate-400">·</span>
            <span className="min-w-0 wrap-anywhere">{displayMode}</span>
            {displayLocation && (
              <>
                <span className="text-slate-400">·</span>
                <span className="min-w-0 wrap-anywhere">{displayLocation}</span>
              </>
            )}
          </div>

          {/* Badges: Active (Green with blinking dot) */}
          <div className="flex flex-wrap items-center gap-2 mt-3">
            {isDeleted ? (
              <span className="px-3 py-0.5 rounded-full text-xs font-semibold border bg-rose-50 text-rose-700 border-rose-200">
                Deleted by Admin
              </span>
            ) : isRecheck ? (
              <span className="px-3 py-0.5 rounded-full text-xs font-semibold border bg-[#FEF3C7] text-[#92400E] border-amber-200">
                RECHECK REQUIRED
              </span>
            ) : isRejected ? (
              <span className="px-3 py-0.5 rounded-full text-xs font-semibold border bg-rose-50 text-rose-700 border-rose-200">
                Rejected
              </span>
            ) : isUnderReview ? (
              <span className="px-3 py-0.5 rounded-full text-xs font-semibold border bg-amber-50 text-amber-700 border-amber-200">
                Under Review
              </span>
            ) : isDraft ? (
              <span className="px-3 py-0.5 rounded-full text-xs font-semibold border bg-slate-100 text-slate-700 border-slate-200">
                Draft
              </span>
            ) : isStatusLoading ? (
              <span className="px-3 py-0.5 rounded-full text-xs font-medium border bg-slate-100 text-slate-500 border-slate-200 animate-pulse">
                Loading...
              </span>
            ) : isCurrentlyClosed ? (
              <span className="px-3 py-0.5 rounded-full text-xs font-medium border bg-slate-100 text-slate-600 border-slate-200">
                Closed
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-semibold border bg-[#ECFDF5] text-[#059669] border-[#A7F3D0]">
                <span className="relative flex h-2 w-2 items-center justify-center">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500 animate-pulse"></span>
                </span>
                <span>Active</span>
              </span>
            )}

            {planLabel && (
              <span
                className={`px-3 py-0.5 rounded-full text-xs font-semibold border ${
                  isPaidPlan
                    ? "bg-amber-50 text-amber-700 border-amber-200"
                    : "bg-slate-100 text-slate-700 border-slate-200"
                }`}
              >
                {planLabel}
              </span>
            )}

            {applicationLimitLabel && (
              <span className="px-3 py-0.5 rounded-full text-xs font-semibold border bg-blue-50 text-blue-700 border-blue-200">
                Application Limit: {applicationLimitLabel}
              </span>
            )}

            {opportunityId && (
              <span className="px-3 py-0.5 rounded-full text-xs font-semibold border bg-indigo-50 text-indigo-700 border-indigo-200">
                ID: {opportunityId}
              </span>
            )}
          </div>
        </div>

        {/* Right Side: Edit & Delete Actions */}
        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-center shrink-0">
          {typeof onEdit === "function" && (
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-blue-200 bg-white hover:bg-blue-50 text-[#155EEF] hover:text-blue-700 text-xs sm:text-sm font-medium transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5 shrink-0" />
              <span>{editLabel}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onDelete}
            className="px-4 py-2 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-500 hover:text-red-600 text-xs sm:text-sm font-medium transition-colors cursor-pointer"
          >
            {deleteLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export default JobHeader;
