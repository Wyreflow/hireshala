import { useState } from "react";
import { Trash2, ArrowRight, X } from "lucide-react";

/**
 * Displays a prominent alert banner in the Recruiter Portal when Admin has
 * deleted one or more of the recruiter's job/internship posts, including the reason.
 */
const DeletedOpportunitiesBanner = ({ deletedItems = [], onViewItem }) => {
  const [dismissedSignature, setDismissedSignature] = useState(null);

  if (!Array.isArray(deletedItems) || deletedItems.length === 0) return null;

  const signature = deletedItems
    .map((item) => String(item.id || item._id || item.title || ""))
    .join("|");

  if (dismissedSignature === signature) return null;

  return (
    <section
      data-testid="deleted-opportunities-banner"
      className="w-full rounded-xl border border-rose-200 border-l-4 border-l-rose-500 bg-rose-50/75 px-4 py-3.5 sm:px-5 shadow-2xs space-y-2.5"
    >
      <div className="flex items-start gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-white text-rose-600 shadow-2xs">
          <Trash2 className="size-5" strokeWidth={1.8} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm sm:text-base font-semibold text-rose-900 leading-5">
              {deletedItems.length === 1
                ? "1 Post Deleted by Admin"
                : `${deletedItems.length} Posts Deleted by Admin`}
            </h2>
            <span className="inline-flex items-center rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
              Action Notice
            </span>
          </div>
          <p className="text-xs sm:text-sm text-rose-800/90 mt-0.5">
            Removed from candidate listings. Review the reason provided by Admin below:
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDismissedSignature(signature)}
          aria-label="Close banner"
          title="Hide banner"
          className="shrink-0 rounded-lg p-1.5 text-rose-600 hover:bg-rose-100 hover:text-rose-800 transition-colors cursor-pointer"
        >
          <X size={16} />
        </button>
      </div>

      <ul className="space-y-2 pl-0 sm:pl-[52px]">
        {deletedItems.map((item) => {
          const itemId = item.id || item._id;
          const title = item.jobTitle || item.title || "Untitled Opportunity";
          const typeLabel = item.isInternship || item.type === "Internship" ? "Internship" : "Job";
          const reason =
            item.deletionReason ||
            item.rawJob?.deletionReason ||
            item.rawItem?.deletionReason ||
            "Removed by administrator.";

          return (
            <li
              key={itemId || title}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-rose-200/80 bg-white/90 px-3 py-2 text-xs text-slate-700"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-slate-900">{title}</span>
                  <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-medium text-rose-700">
                    {typeLabel}
                  </span>
                </div>
                <p className="mt-0.5 text-rose-700">
                  <span className="font-semibold">Reason:</span> {reason}
                </p>
              </div>
              {onViewItem && (
                <button
                  type="button"
                  onClick={() => onViewItem(item)}
                  className="inline-flex items-center gap-1 self-start sm:self-center shrink-0 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                >
                  <span>View Post</span>
                  <ArrowRight size={12} />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
};

export default DeletedOpportunitiesBanner;
