import durationIcon from "../../../../assets/icons/duration_icons.svg";
import locationIcon from "../../../../assets/icons/location_icon.svg";
import packageIcon from "../../../../assets/icons/pacakage_icon.svg";
import openingsIcon from "../../../../assets/icons/openingsicon.svg";

export default function MetaInformation({
  labelDurationOrExperience,
  durationOrExperience,
  location,
  labelStipendOrPackage,
  stipendOrPackage,
  numberOfOpenings,
}) {
  return (
    <div className="w-full bg-[#FFFFFF80] border border-[#C6E2FF] rounded-2xl p-4 sm:p-5 mt-2 shadow-sm">
      <div className="grid grid-cols-2 sm:flex sm:flex-row sm:justify-between sm:flex-nowrap sm:items-center gap-y-4 gap-x-2 w-full text-slate-700">

        {/* Duration/Experience */}
        <div className="flex items-start sm:items-center gap-2 min-w-0">
          <div className="flex w-8 h-8 sm:w-10 sm:h-10 bg-[#E8F1FF] rounded-[6px] sm:rounded-[8px] items-center justify-center flex-shrink-0">
            <img src={durationIcon} alt="Duration/Experience" className="w-[14px] h-[16px] sm:w-[18px] sm:h-[20px] object-contain" loading="lazy" decoding="async" />
          </div>
          <div className="flex flex-col leading-tight min-w-0">
            <span className="text-[9px] sm:text-[10px] lg:text-[11px] text-[#434654] font-bold uppercase tracking-wider whitespace-nowrap">{labelDurationOrExperience}</span>
            <span className="text-[11px] sm:text-[13px] font-extrabold text-[#1F2937] mt-1 min-w-0 wrap-anywhere">{durationOrExperience}</span>
          </div>
        </div>

        {/* Location */}
        <div className="flex items-start sm:items-center gap-2 min-w-0">
          <img src={locationIcon} alt="Location" className="block w-[32px] h-[32px] sm:w-[44px] sm:h-[44px] shrink-0" loading="lazy" decoding="async" />
          <div className="flex flex-col leading-tight pr-2 min-w-0">
            <span className="text-[9px] sm:text-[10px] lg:text-[11px] text-[#434654] font-bold uppercase tracking-wider whitespace-nowrap">Location</span>
            <span className="text-[11px] sm:text-[13px] font-extrabold text-[#1F2937] mt-1 min-w-0 wrap-anywhere">
              {(() => {
                const rawStr = typeof location === "string" ? location : (location?.city || "India");
                const cleaned = rawStr.replace(/^location:\s*/i, "").trim();
                const parts = cleaned.split(",").map((p) => p.trim()).filter(Boolean);
                const unique = parts.filter(
                  (p, index) => parts.findIndex((x) => x.toLowerCase() === p.toLowerCase()) === index
                );
                return unique.join(", ") || "India";
              })()}
            </span>
          </div>
        </div>

        {/* Stipend/Package */}
        <div className="flex items-start sm:items-center gap-2 min-w-0">
          <img src={packageIcon} alt="Package" className="block w-[32px] h-[32px] sm:w-[44px] sm:h-[44px] shrink-0" loading="lazy" decoding="async" />
          <div className="flex flex-col leading-tight pr-2 min-w-0">
            <span className="text-[9px] sm:text-[10px] lg:text-[11px] text-[#434654] font-bold uppercase tracking-wider whitespace-nowrap">{labelStipendOrPackage}</span>
            <span className="text-[11px] sm:text-[13px] font-extrabold text-[#1F2937] mt-1 min-w-0 wrap-anywhere">{stipendOrPackage ? stipendOrPackage.replace(/\/ Month/gi, '/ Mo').replace(/\/Month/gi, '/ Mo') : ''}</span>
          </div>
        </div>

        {/* Openings */}
        <div className="flex items-start sm:items-center gap-2 min-w-0">
          <img src={openingsIcon} alt="Openings" className="block w-[32px] h-[32px] sm:w-[44px] sm:h-[44px] shrink-0" loading="lazy" decoding="async" />
          <div className="flex flex-col leading-tight min-w-0">
            <span className="text-[9px] sm:text-[10px] lg:text-[11px] text-[#434654] font-bold uppercase tracking-wider whitespace-nowrap">NUMBER OF OPENING</span>
            <span className="text-[11px] sm:text-[13px] font-extrabold text-[#1F2937] mt-1 min-w-0 wrap-anywhere">{numberOfOpenings}</span>
          </div>
        </div>

      </div>
    </div>
  );
}