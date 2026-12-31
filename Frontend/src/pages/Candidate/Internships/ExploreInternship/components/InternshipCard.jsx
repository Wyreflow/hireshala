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
      className={`w-full rounded-[12px] border p-3 transition-all text-left flex items-start gap-3.5 group cursor-pointer ${active
        ? " border-blue-300 ring-1 ring-blue-200"
        : "border border-gray-200/90 hover:border-blue-300 hover:shadow-xs"
        }`}
      style={{
        background: "linear-gradient(90deg, #DBEAFE 0%, #FFFFFF 100%)",
        fontFamily:
          'Inter, system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif',
      }}
    >
      <LogoAvatar
        item={item}
        size={50}
        className="rounded-[12px] flex-shrink-0"
      />

      {/* Info Content */}
      <div className="flex flex-col justify-center flex-1 min-w-0">
        <span
          className="text-[8px] font-bold uppercase tracking-wider"
          style={{
            color: isManaged ? "#D97706" : "#A855F7",
          }}
        >
          {isManaged ? "MANAGED BY Hireshala" : item.badge || "POSTED DIRECTLY BY COMPANY"}
        </span>

        <h3 className="text-[14px]  font-semibold text-gray-900 truncate leading-snug mt-0.5 ">
          {item.title}
        </h3>

        <p className="text-xs text-gray-500 truncate mt-0.5">
          {item.company}
        </p>

        <div className="flex items-center gap-2.5 mt-2 flex-wrap">
          <span
            className="rounded font-semibold text-[11px] px-2.5 py-0.5"
            style={{
              background: "#EFF6FF",
              color: "#0369A1",
            }}
          >
            {item.workMode || "On-site"}
          </span>

          <div className="flex items-center gap-1 text-gray-400 min-w-0">
            <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <span className="truncate text-[10px] text-gray-500 font-medium">
              {item.location}
            </span>
          </div>

          {termText && (
            <span className="text-[10px] text-gray-500 font-medium">
              {termText}
            </span>
          )}
          {postedTime && (
            <span className="inline-flex items-center gap-1 text-[10px] text-gray-500 font-medium">
              <Clock className="w-3 h-3 text-gray-400 shrink-0" />
              {postedTime}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}
