import  { memo } from "react";
import managedIcon from "../../../assets/icons/SVG.svg";

const Badge = memo(function Badge({
  type = "workMode", // "workMode" | "managed"
  label = "",
  isManaged = false,
  className = "",
}) {
  if (type === "managed") {
    return (
      <div className={`flex items-center gap-1.5 ${className}`}>
        {isManaged ? (
          <>
            {/* Managed Golden Shield Check Icon */}
            <img src={managedIcon} alt="Managed" loading="lazy" className="w-[16px] h-[16px] shrink-0" decoding="async" width="16" height="16" />
            <span className="font-inter font-semibold text-[11px] text-[#6B7280] uppercase tracking-wide">
              Managed by Hireshala
            </span>
          </>
        ) : (
          <>
            {/* Posted Directly Purple Clipboard Icon */}
            {/* <svg viewBox="0 0 24 24" fill="none" className="w-4.5 h-4.5 flex-shrink-0">
              <rect x="4" y="5" width="16" height="15" rx="2" stroke="#7368C8" strokeWidth="2" />
              <path d="M16 3H8V6H16V3Z" fill="#7368C8" />
              <path d="M8 10H16" stroke="#7368C8" strokeWidth="2" strokeLinecap="round" />
              <path d="M8 14H14" stroke="#7368C8" strokeWidth="2" strokeLinecap="round" />
            </svg> */}
            {/* <span className="font-inter font-bold text-[10px] text-[#7368C8] uppercase tracking-wide">
              Posted Directly by Company
            </span> */}
          </>
        )}
      </div>
    );
  }


  // Work Mode Badge
  return (
    <span
      className={`font-bold text-[#012C95] bg-[#E5F1FF] border border-[#BBD9FF] rounded-md uppercase tracking-wider select-none ${className}`}
    >
      {label}
    </span>
  );
});

export default Badge;
