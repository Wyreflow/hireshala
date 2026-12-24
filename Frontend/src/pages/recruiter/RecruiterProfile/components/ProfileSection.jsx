import { Pencil, ArrowUpRight } from "lucide-react";
import { safeExternalUrl } from "../../../../utils/security/safeExternalUrl";

export const DetailItem = ({
  label,
  value,
  subtext,
  isLink,
  href,
  fallback = "Not provided",
}) => {
  const displayValue = value && value !== "—" ? value : null;
  const safeHref = isLink ? safeExternalUrl(href ?? displayValue) : null;

  return (
    <div className="min-w-0">
      <p className="text-[11px] sm:text-xs font-medium text-slate-400 mb-1 uppercase tracking-wider">
        {label}
      </p>
      {isLink && displayValue && safeHref ? (
        <a
          href={safeHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-sm font-medium leading-5 text-blue-600 hover:text-blue-700 hover:underline break-all"
        >
          <span>{displayValue}</span>
          <ArrowUpRight size={13} className="shrink-0" />
        </a>
      ) : (
        <p
          className={`text-sm leading-5 break-words ${
            displayValue
              ? "font-medium text-slate-800"
              : "font-normal text-slate-400"
          }`}
        >
          {displayValue || fallback}
        </p>
      )}
      {subtext && (
        <p className="text-[11px] text-slate-400 mt-1 leading-normal">
          {subtext}
        </p>
      )}
    </div>
  );
};

export const CardHeader = ({
  icon: Icon,
  title,
  subtitle,
  rightBadge,
  onEdit,
  editLabel = "Edit",
}) => {
  return (
    <div className="flex items-center justify-between gap-3 mb-5">
      <div className="flex items-center gap-3 min-w-0">
        {Icon && (
          <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100/60">
            <Icon size={17} strokeWidth={2} />
          </div>
        )}
        <div className="min-w-0">
          <h2 className="text-sm sm:text-base font-semibold text-slate-900 leading-snug">
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs text-slate-400 mt-0.5 leading-none">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {rightBadge}
        {onEdit && (
          <button
            type="button"
            onClick={onEdit}
            className="h-7 px-3 border border-slate-200 rounded-lg flex items-center gap-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <Pencil size={12} />
            <span>{editLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
};

export const ProfileCard = ({ children, className = "" }) => {
  return (
    <section
      className={`bg-white border border-slate-200/90 rounded-xl p-5 sm:p-6 shadow-2xs transition-all ${className}`}
    >
      {children}
    </section>
  );
};

export const ProfileSection = ({
  title,
  icon: Icon,
  logo,
  onEdit,
  children,
  headerMargin = "mb-6",
}) => {
  return (
    <section className="bg-white border border-slate-200/90 rounded-xl p-5 sm:p-6 shadow-2xs transition-all">
      {/* Section Header */}
      <div className={`flex items-center justify-between gap-3 ${headerMargin}`}>
        <div className="flex items-center gap-2.5 min-w-0">
          {logo ? (
            <img
              src={
                typeof logo === "string"
                  ? logo
                  : URL.createObjectURL(logo)
              }
              alt={`${title} Logo`}
              className="w-7 h-7 rounded-md object-cover border border-slate-200 shrink-0" loading="lazy" decoding="async" />
          ) : (
            Icon && (
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100/60">
                <Icon size={17} strokeWidth={2} />
              </div>
            )
          )}
          <h2 className="text-sm sm:text-base font-semibold text-slate-800">
            {title}
          </h2>
        </div>

        {onEdit && (
          <button
            type="button"
            onClick={onEdit}
            className="h-8 px-3 shrink-0 border border-blue-600 rounded-lg flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
          >
            <Pencil size={13} />
            Edit
          </button>
        )}
      </div>

      {children}
    </section>
  );
};
