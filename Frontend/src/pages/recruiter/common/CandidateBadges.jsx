import { memo } from "react";

/**
 * Reusable Opportunity Type Badge (Job / Internship)
 */
export const TypeBadge = memo(({ type = "Full Time" }) => {
  const isInternship = (type || "").toLowerCase() === "internship";

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border ${
        isInternship
          ? "bg-purple-50 text-purple-700 border-purple-200/60"
          : "bg-blue-50 text-blue-700 border-blue-200/60"
      }`}
    >
      {isInternship ? "Internship" : "Full Time"}
    </span>
  );
});

TypeBadge.displayName = "TypeBadge";

/**
 * Reusable Candidate Experience Badge
 */
export const ExperienceBadge = memo(({ experience = "Fresher" }) => {
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium text-slate-600 bg-slate-50 border border-slate-200/60">
      {experience || "Fresher"}
    </span>
  );
});

ExperienceBadge.displayName = "ExperienceBadge";

/**
 * Reusable Candidate Status Badge
 */
export const StatusBadge = memo(({ status = "Applied" }) => {
  const normalized = (status || "").toLowerCase().replace(/[\s-]+/g, "_");

  let styles = "bg-blue-50 text-blue-700 border-blue-200/60";
  let dotColor = "bg-blue-600";

  if (normalized === "shortlisted" || normalized === "joining_pending") {
    styles = "bg-amber-50 text-amber-700 border-amber-200/60";
    dotColor = "bg-amber-500";
  } else if (
    normalized === "selected" ||
    normalized === "accepted" ||
    normalized === "offer_accepted" ||
    normalized === "joined"
  ) {
    styles = "bg-emerald-50 text-emerald-700 border-emerald-200/60";
    dotColor = "bg-emerald-500";
  } else if (
    normalized === "rejected" ||
    normalized === "not_joined" ||
    normalized === "offer_declined"
  ) {
    styles = "bg-rose-50 text-rose-700 border-rose-200/60";
    dotColor = "bg-rose-500";
  } else if (
    normalized === "under_review" ||
    normalized === "pending_interview" ||
    normalized === "pending_internview" ||
    normalized === "interview_scheduled"
  ) {
    styles = "bg-purple-50 text-purple-700 border-purple-200/60";
    dotColor = "bg-purple-500";
  }

  const displayLabel = status === "Under Review" ? "Pending Interview" : status;

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border ${styles}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
      <span>{displayLabel}</span>
    </span>
  );
});

StatusBadge.displayName = "StatusBadge";
