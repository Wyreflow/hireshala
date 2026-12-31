import { memo } from "react";
import { Building2, MapPin, CircleDot, Eye } from "lucide-react";
import { isDeadlineExpired } from "../../../../utils/helper/opportunityFormatter";
import {
  parseLocationString,
  parseFieldString,
  extractModerationFields,
} from "./dashboardHelpers";

const OpportunityCard = ({
  item,
  onApplications,
  onClose,
  onReopen,
  onDelete,
}) => {
  if (!item) return null;
  const displayTitle = parseFieldString(item.title, "Untitled Opportunity");
  const displayLocation = parseLocationString(item.location);
  const rawWorkMode = parseFieldString(item.workMode, "Remote");

        const displayWorkMode =
        rawWorkMode.toUpperCase().replace(/[\s-]+/g, "_") === "WORK_FROM_OFFICE"
        ? "On-Site"
        : rawWorkMode;

  const statusStr = String(item.status || item.rawStatus || "").toLowerCase();
  const isItemDeleted = statusStr === "deleted" || statusStr.includes("deleted");
  const isItemRecheck = statusStr.includes("recheck");
  const isItemUnderReview = statusStr.includes("review");
  const isItemDraft = statusStr === "draft";
  const isItemRejected = statusStr.includes("reject");
  const isItemActive = !isItemDeleted && !isItemRecheck && !isItemUnderReview && !isItemDraft && !isItemRejected && (statusStr === "active" || statusStr === "published");
  const rawItemStatus = String(item.rawStatus || item.rawItem?.status || "").toUpperCase();
  const isItemExpired =
    rawItemStatus === "EXPIRED" || isDeadlineExpired(item.rawItem || item);
  const isItemReopenable =
    !isItemDeleted &&
    !isItemRecheck &&
    !isItemUnderReview &&
    !isItemDraft &&
    !isItemRejected &&
    !isItemActive &&
    !isItemExpired &&
    (statusStr === "closed" || statusStr === "inactive" || statusStr === "on hold");
  const { deletionReason, rejectionReason, recheckReason: rawRecheck } = extractModerationFields(item);
  const recheckReason = rawRecheck || rejectionReason;
  const noticeBox = isItemDeleted && deletionReason
    ? { prefix: "Deleted by Admin — Reason:", text: deletionReason, cls: "bg-rose-50 border-rose-200/80 text-rose-800" }
    : isItemRejected && rejectionReason
      ? { prefix: "Rejected — Reason:", text: rejectionReason, cls: "bg-rose-50 border-rose-200/80 text-rose-800" }
      : isItemRecheck && recheckReason
        ? { prefix: "Recheck — Reason:", text: recheckReason, cls: "bg-amber-50 border-amber-200 text-[#92400E]" }
        : null;

  const displayType =
    item.type?.toLowerCase() === "internship" || item.isInternship
        ? "Internship"
        : "Job";

  const applicationsCount =
    item.applicationsCount ??
    item.applicantsCount ??
    item.totalApplicants ??
    (Array.isArray(item.applications) ? item.applications.length : 0);

  const viewsCount = item.views ?? item.viewsCount ?? 0;

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-2xs hover:shadow-xs hover:border-slate-300 transition-all duration-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4 group">
      {/* Left Column: Details */}
      <div className="flex flex-col min-w-0 flex-1">
        {/* Title */}
        <h3
          title={displayTitle}
          className="text-base font-semibold text-slate-900 tracking-tight max-w-[360px] truncate"
        >
          {displayTitle}
        </h3>

        {/* Badges Row */}
        <div className="flex items-center gap-2 mt-1.5">
          {/* Status Badge */}
          {isItemDeleted ? (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-50 text-rose-700 border border-rose-200/60">
              Deleted by Admin
            </span>
          ) : isItemUnderReview ? (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200/60">
              Under Review
            </span>
          ) : isItemDraft ? (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200/60">
              Draft
            </span>
          ) : isItemRecheck ? (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#FEF3C7] text-[#92400E] border border-amber-200">
              RECHECK REQUIRED
            </span>
          ) : isItemRejected ? (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-50 text-rose-700 border border-rose-200/60">
              Rejected
            </span>
          ) : isItemActive ? (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#E8F8F0] text-[#16A34A]">
              Active
            </span>
          ) : (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
              Closed
            </span>
          )}

          {/* Type Badge */}
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#EEF4FF] text-[#2563EB]">
            {displayType}
          </span>

          {/* Plan Badge */}
          {(String(item.plan || item.postingPlan || "").toUpperCase() === "PREMIUM" || item.isPaid) && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/60">
              Starter
            </span>
          )}
        </div>

        {/* Meta Row: Department, Location, Work Mode, Applications */}
        <div className="flex flex-wrap items-center gap-x-4 sm:gap-x-5 gap-y-1.5 text-xs text-slate-500 font-normal mt-2.5">

          <div className="flex items-center gap-1.5">
            <MapPin size={13} className="text-slate-400 shrink-0" />
            <span>{displayLocation}</span>
          </div>

          <div className="flex items-center gap-1.5">
            <CircleDot size={13} className="text-slate-400 shrink-0" />
            <span>{displayWorkMode}</span>
          </div>

          <button
            type="button"
            onClick={() => onApplications && onApplications(item)}
            className="hover:text-blue-600 transition-colors cursor-pointer text-slate-500 font-normal"
            title="View Applications"
          >
            {applicationsCount} Applications
          </button>

          <div
            className="inline-flex items-center gap-1.5 text-slate-500 font-normal tabular-nums"
            title="Total Views"
          >
            <Eye size={13} className="text-[#2563EB]/75 shrink-0" />
            <span>
              <span className="font-medium text-slate-700">{viewsCount}</span>{" "}
              {viewsCount === 1 ? "View" : "Views"}
            </span>
          </div>
        </div>

        {noticeBox && (
          <div className={`mt-2.5 rounded-lg border px-3 py-1.5 text-xs ${noticeBox.cls}`}>
            <span className="font-semibold">{noticeBox.prefix}</span> {noticeBox.text}
          </div>
        )}
      </div>

      {/* Right Column: Action Buttons */}
      <div className="flex items-center gap-2 shrink-0 w-full lg:w-auto justify-end pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100 flex-wrap sm:flex-nowrap">
        {/* Candidates Button */}
        <button
          type="button"
          onClick={() => onApplications && onApplications(item)}
          className="flex-1 sm:flex-initial text-center justify-center border border-blue-200/70 bg-blue-50/80 hover:bg-blue-100 text-blue-700 font-medium text-xs py-1.5 px-3 rounded-lg transition-all cursor-pointer whitespace-nowrap"
        >
          Application
        </button>

        {/* Close (if active) */}
        {isItemActive && (
          <button
            type="button"
            onClick={() => onClose && onClose(item)}
            className="flex-1 sm:flex-initial text-center justify-center border border-amber-200/70 bg-amber-50/70 hover:bg-amber-100 text-amber-800 font-medium text-xs py-1.5 px-3 rounded-lg transition-all cursor-pointer"
          >
            Close
          </button>
        )}

        {/* Set Active (if closed/inactive in managed portal) */}
        {isItemReopenable && onReopen && (
          <button
            type="button"
            onClick={() => onReopen(item)}
            className="flex-1 sm:flex-initial text-center justify-center border border-emerald-200/80 bg-emerald-50/70 hover:bg-emerald-100 text-emerald-700 font-medium text-xs py-1.5 px-3 rounded-lg transition-all cursor-pointer whitespace-nowrap"
          >
            Set Active
          </button>
        )}

        {/* Delete */}
        <button
          type="button"
          onClick={() => onDelete && onDelete(item)}
          className="flex-1 sm:flex-initial text-center justify-center border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 text-slate-500 hover:text-rose-600 font-medium text-xs py-1.5 px-3 rounded-lg transition-all cursor-pointer"
        >
          Delete
        </button>
      </div>
    </div>
  );
};

export default memo(OpportunityCard);
