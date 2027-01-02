export function DiscountPercentBadge({ label, dark = false, compact = false }) {
  if (!label) return null;
  const toneClass = dark
    ? "bg-emerald-400/20 border border-emerald-300/40 text-emerald-200"
    : "bg-emerald-50 border border-emerald-200/80 text-emerald-700";
  const sizeClass = compact ? "px-1.5 py-0.5 text-[11px]" : "px-2 py-0.5 text-xs";

  return (
    <span className={`rounded-md font-bold whitespace-nowrap ${sizeClass} ${toneClass}`}>
      {label}
    </span>
  );
}

export function OfferCountdownBadge({ label, dark = false, className = "mt-1.5" }) {
  if (!label) return null;
  const toneClass = dark
    ? "bg-amber-400/20 border border-amber-300/40 text-amber-200"
    : "bg-amber-50 border border-amber-200/80 text-amber-700";

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${toneClass} ${className}`}
    >
      {label}
    </span>
  );
}
