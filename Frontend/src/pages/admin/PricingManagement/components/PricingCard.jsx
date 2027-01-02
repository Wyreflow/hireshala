import { memo } from "react";
import {
  IndianRupee,
  SquareDot,
  GraduationCap,
  Rocket,
  Compass,
  Star,
  Edit2,
  AlertCircle,
  Megaphone,
} from "lucide-react";
import { SECTION_FIELD_CONFIG } from "../data/pricingControlsData";
import {
  computeDiscountPercentage,
  formatDiscountPercentage,
} from "../../../../utils/internshipPricing";

const ICONS_MAP = {
  rupee: IndianRupee,
  freeJob: SquareDot,
  internship: GraduationCap,
  launchpad: Rocket,
  careerSupport: Compass,
  star: Star,
  noticeBoard: Megaphone,
};

function PricingCardComponent({ data, onEdit, onToggle }) {
  if (!data) return null;

  const { id, title, subtitle, iconType, isAvailable, disabledDescription } = data;
  const IconComponent = ICONS_MAP[iconType] || IndianRupee;
  const fields = SECTION_FIELD_CONFIG[id] || [];

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 p-4.5 shadow-2xs hover:shadow-xs transition-all duration-150 flex flex-col justify-between">
      <div>
        {/* Card Header: Icon, Title, Subtitle, Availability Badge & Quick Toggle */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-blue-50/80 text-blue-600 flex items-center justify-center shrink-0">
              <IconComponent
                className="w-4 h-4"
                fill={iconType === "star" ? "currentColor" : "none"}
              />
            </div>
            <div>
              <h3 className="text-sm font-medium text-slate-800 leading-snug">
                {title}
              </h3>
              <p className="text-xs text-slate-400 font-light mt-0.5 leading-relaxed">
                {subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onToggle && (
              <button
                type="button"
                role="switch"
                aria-checked={isAvailable}
                onClick={() => onToggle(id)}
                title={isAvailable ? "Click to disable" : "Click to activate"}
                className={`relative inline-flex h-4.5 w-8.5 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  isAvailable ? "bg-[#005DF6]" : "bg-slate-300"
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition duration-200 ease-in-out ${
                    isAvailable ? "translate-x-4" : "translate-x-0"
                  }`}
                />
              </button>
            )}

            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-normal border ${
                isAvailable
                  ? "bg-emerald-50 text-emerald-600 border-emerald-200/60"
                  : "bg-amber-50 text-amber-600 border-amber-200/60"
              }`}
            >
              {isAvailable ? "Active" : "Disabled"}
            </span>
          </div>
        </div>

        {/* Dynamic Metric Grid */}
        <div className="mt-3.5">
          {/* Regular Dynamic Fields */}
          {fields.length > 0 && (
            <div
              className={`grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 transition-opacity ${
                !isAvailable ? "opacity-60" : ""
              }`}
            >
              {fields.map((f) => {
                const val = data[f.key];
                const hasVal = val !== "" && val !== null && val !== undefined;
                let displayVal = "—";
                if (hasVal) {
                  if (typeof val === "boolean") {
                    displayVal = val ? "Enabled" : "Disabled";
                  } else {
                    displayVal =
                      typeof val === "number"
                        ? `${f.prefix || ""}${val.toLocaleString("en-IN")}`
                        : `${f.prefix || ""}${val}`;
                  }
                }
                const suffixText = hasVal && f.suffix ? ` ${f.suffix}` : "";
                let discountStatusSuffix = "";
                if (f.key === "discountedAmount" && hasVal) {
                  const pctLabel = formatDiscountPercentage(
                    computeDiscountPercentage(data.programAmount ?? data.totalAmount, val)
                  );
                  if (pctLabel) discountStatusSuffix = ` (${pctLabel})`;
                } else if (f.key === "discountDurationDays" && hasVal) {
                  if (data.isDiscountExpired) {
                    discountStatusSuffix = " (Expired)";
                  } else if (data.discountDaysLeft) {
                    discountStatusSuffix = ` (${data.discountDaysLeft} ${
                      data.discountDaysLeft === 1 ? "day" : "days"
                    } left)`;
                  }
                }

                return (
                  <div
                    key={f.key}
                    className={`bg-slate-50/60 border border-slate-100 rounded-lg p-2.5 ${
                      f.fullWidth ? "sm:col-span-2 md:col-span-3" : ""
                    }`}
                  >
                    <span className="block text-[11px] font-light text-slate-400">
                      {f.label}
                    </span>
                    <span className="text-xs sm:text-sm font-medium text-slate-700 mt-0.5 block truncate">
                      {displayVal}
                      {suffixText}
                      {discountStatusSuffix}
                    </span>
                  </div>
                );
              })}
            </div>
          )}


          {/* Specialized: Career Support Multi-Plan Subscriptions */}
          {id === "careerSupport" && data.plans && (
            <div
              className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 transition-opacity ${
                !isAvailable ? "opacity-60" : ""
              }`}
            >
              {Object.entries(data.plans).map(([key, plan]) => (
                <div
                  key={key}
                  className="bg-slate-50/60 border border-slate-100 rounded-lg p-2.5 flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-normal text-slate-600 truncate">
                      {plan.label}
                    </span>
                    <span className="text-[10px] font-normal text-emerald-600 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-100">
                      Active
                    </span>
                  </div>
                  <div className="mt-1.5">
                    <span className="text-xs sm:text-sm font-medium text-slate-800">
                      ₹{Number(plan.price).toLocaleString("en-IN")}
                    </span>
                    {plan.sessions !== undefined && plan.sessions !== "" && (
                      <p className="text-[10px] font-medium text-blue-600 mt-0.5">
                        {plan.sessions} {Number(plan.sessions) === 1 ? "session" : "sessions"}
                      </p>
                    )}
                    {plan.description && (
                      <p className="text-[10px] text-slate-400 truncate mt-0.5" title={plan.description}>
                        {plan.description}
                      </p>
                    )}
                  </div>
                  <div className="mt-2 pt-1.5 border-t border-slate-100 flex items-center justify-between text-[11px]">
                    <span className="text-slate-400 font-light">Status</span>
                    <button
                      type="button"
                      onClick={() => onEdit(data)}
                      className="text-blue-600 font-normal hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Disabled Notice */}
          {!isAvailable && (
            <div className="mt-3 pt-2.5 border-t border-slate-100">
              <div className="rounded-lg border border-amber-200/70 bg-amber-50/40 p-2.5 flex items-start gap-2">
                <AlertCircle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <span className="text-[11px] font-medium text-amber-800 block">
                    Disabled Notice
                  </span>
                  <p className="text-xs text-amber-700 font-light leading-relaxed">
                    {disabledDescription || "This service is currently disabled."}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Card Footer */}
      <div className="mt-3.5 pt-2.5 border-t border-slate-100 flex items-center justify-end text-xs">
        <button
          type="button"
          onClick={() => onEdit(data)}
          className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-700 font-normal text-xs hover:underline cursor-pointer"
        >
          <Edit2 size={12} />
          <span>Edit settings</span>
        </button>
      </div>
    </div>
  );
}

const PricingCard = memo(PricingCardComponent);
export default PricingCard;
