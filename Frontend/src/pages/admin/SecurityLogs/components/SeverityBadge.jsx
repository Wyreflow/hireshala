import { memo } from "react";

const BADGE_THEMES = {
  CRITICAL: "bg-rose-50 text-rose-700 border-rose-200 font-medium",
  HIGH: "bg-orange-50 text-orange-700 border-orange-200 font-medium",
  ELEVATED: "bg-amber-50 text-amber-700 border-amber-200",
  MEDIUM: "bg-amber-50 text-amber-700 border-amber-200",
  GUARDED: "bg-sky-50 text-sky-700 border-sky-200",
  LOW: "bg-slate-50 text-slate-600 border-slate-200",

  OPEN: "bg-rose-50 text-rose-700 border-rose-200 font-medium",
  INVESTIGATING: "bg-blue-50 text-blue-700 border-blue-200 font-medium",
  MITIGATED: "bg-indigo-50 text-indigo-700 border-indigo-200",
  RESOLVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  FALSE_POSITIVE: "bg-slate-100 text-slate-600 border-slate-200",

  VERIFIED: "bg-emerald-50 text-emerald-700 border-emerald-200 font-medium",
  TAMPERED: "bg-rose-50 text-rose-700 border-rose-200 font-medium",
  UNVERIFIED: "bg-amber-50 text-amber-700 border-amber-200 font-medium",
};

function SeverityBadgeComponent({ value, label, className = "" }) {
  const key = String(value || "").trim().toUpperCase();
  const theme = BADGE_THEMES[key] || "bg-slate-50 text-slate-600 border-slate-200";
  const text = label || (key ? key.replaceAll("_", " ") : "UNKNOWN");

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] border whitespace-nowrap ${theme} ${className}`}
    >
      {text}
    </span>
  );
}

const SeverityBadge = memo(SeverityBadgeComponent);
export default SeverityBadge;
