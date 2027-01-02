import React, { memo } from "react";

const TONE_COLOR_MAP = {
  primary: "text-blue-600",
  blue: "text-blue-600",
  warning: "text-amber-500",
  amber: "text-amber-600",
  success: "text-emerald-600",
  emerald: "text-emerald-600",
  indigo: "text-indigo-600",
  purple: "text-purple-600",
  rose: "text-rose-600",
  danger: "text-red-600",
  slate: "text-slate-700",
};

function AdminStatCardComponent({
  title,
  label,
  value,
  subtext,
  icon: Icon,
  tone,
  valColor,
  valueColor,
  onClick,
  isActive = false,
  className = "",
}) {
  const displayTitle = title || label;
  const resolvedColor = valColor || valueColor || TONE_COLOR_MAP[tone] || "text-blue-600";
  const cardClasses = `flex flex-col justify-center rounded-2xl border p-4 sm:p-5 shadow-2xs transition-all duration-200 text-left w-full ${
    onClick ? "cursor-pointer hover:border-blue-300 hover:shadow-xs" : "hover:shadow-xs"
  } ${
    isActive
      ? "border-blue-500 bg-blue-50/20"
      : "border-slate-200/80 bg-white"
  } ${className}`;

  const titleSpan = (
    <span
      className="text-[11px] sm:text-xs font-medium text-slate-500 truncate"
      title={displayTitle}
    >
      {displayTitle}
    </span>
  );

  const cardContent = (
    <>
      {Icon ? (
        <div className="flex items-center justify-between gap-2 w-full">
          {titleSpan}
          <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            {React.isValidElement(Icon) ? Icon : <Icon className="w-3.5 h-3.5" />}
          </div>
        </div>
      ) : (
        titleSpan
      )}

      <div className="mt-1 flex items-baseline gap-1.5">
        <span
          className={`text-base sm:text-lg font-semibold tracking-tight leading-none ${resolvedColor}`}
        >
          {typeof value === "number" ? value.toLocaleString("en-IN") : value}
        </span>
      </div>

      {subtext && (
        <span className="text-[11px] font-normal text-slate-400 mt-1 block truncate">
          {subtext}
        </span>
      )}
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={cardClasses}>
        {cardContent}
      </button>
    );
  }

  return <div className={cardClasses}>{cardContent}</div>;
}

export const AdminStatCard = memo(AdminStatCardComponent);

function AdminStatsGridComponent({
  stats = [],
  columns = "grid-cols-2 lg:grid-cols-4",
  className = "",
  onCardClick,
  activeCardId,
}) {
  if (!stats || stats.length === 0) return null;

  return (
    <div className={`grid ${columns} gap-3.5 sm:gap-4 font-['Inter',sans-serif] ${className}`}>
      {stats.map((item, index) => {
        const { key: itemKey, ...restItem } = item;
        return (
          <AdminStatCard
            key={item.id || itemKey || item.title || item.label || index}
            {...restItem}
            isActive={
              Boolean(item.isActive) ||
              Boolean(
                activeCardId &&
                  (item.id === activeCardId ||
                    itemKey === activeCardId ||
                    item.title === activeCardId)
              )
            }
            onClick={onCardClick ? () => onCardClick(item) : item.onClick}
          />
        );
      })}
    </div>
  );
}

export const AdminStatsGrid = memo(AdminStatsGridComponent);
export default AdminStatsGrid;
