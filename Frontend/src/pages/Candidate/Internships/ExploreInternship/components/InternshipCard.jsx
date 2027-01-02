import { Clock, MapPin } from "lucide-react";
import LogoAvatar from "./LogoAvatar";
import { isJobOpportunity, isManagedOpportunity } from "../../../../../utils/helper/opportunityFormatter";
import { formatPostedTime } from "../../../../../utils/helper/formatPostedTime";

export default function InternshipCard({ item, active = false, onClick }) {
  if (!item) {
    return null;
  }

  const isManaged = isManagedOpportunity(item);
  const termText = isJobOpportunity(item)
    ? item.experience || item.duration
    : item.duration || item.experience;
  const postedTime = !isManaged && isJobOpportunity(item) ? formatPostedTime(item.postedAt) : "";

  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full rounded-2xl border p-3.5 transition-all duration-200 text-left flex items-start gap-3.5 group cursor-pointer ${
        active
          ? "bg-gradient-to-r from-[#EFF5FF] via-[#F7FAFF] to-white border-[#0046BD]/35 ring-2 ring-[#0046BD]/10 shadow-[0_8px_20px_-8px_rgba(0,70,189,0.22)]"
          : "bg-white border-slate-200/80 hover:border-blue-300/80 hover:bg-slate-50/40 hover:shadow-[0_6px_18px_-8px_rgba(15,23,42,0.12)]"
      }`}
      style={{
        fontFamily:
          'Inter, system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif',
      }}
    >
      <LogoAvatar
        item={item}
        size={48}
        className={`rounded-xl flex-shrink-0 transition-transform duration-200 group-hover:scale-[1.02] ${
          active ? "ring-2 ring-blue-100 border-blue-200/80" : "border-slate-200/80"
        }`}
      />

      {/* Info Content */}
      <div className="flex flex-col justify-center flex-1 min-w-0">
        <span
          className="text-[9px] font-bold uppercase tracking-wider"
          style={{
            color: isManaged ? "#D97706" : "#7C3AED",
          }}
        >
          {isManaged ? "MANAGED BY Hireshala" : item.badge || "POSTED DIRECTLY BY COMPANY"}
        </span>

        <h3 className={`text-[14px] font-semibold truncate leading-snug mt-0.5 transition-colors ${
          active ? "text-[#003796]" : "text-slate-900 group-hover:text-[#0046BD]"
        }`}>
          {item.title}
        </h3>

        <p className="text-xs text-slate-500 font-medium truncate mt-0.5">
          {item.company}
        </p>

        <div className="flex items-center gap-2 mt-2.5 flex-wrap">
          <span className="rounded-lg font-semibold text-[11px] px-2.5 py-0.5 bg-blue-50/90 text-[#0052CC] border border-blue-100/80">
            {item.workMode || "On-site"}
          </span>

          <div className="flex items-center gap-1 text-slate-400 min-w-0">
            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="truncate text-[11px] text-slate-500 font-medium">
              {item.location}
            </span>
          </div>

          {termText && (
            <span className="text-[11px] text-slate-500 font-medium">
              {termText}
            </span>
          )}
          {postedTime && (
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 font-medium">
              <Clock className="w-3 h-3 text-slate-400 shrink-0" />
              {postedTime}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}
