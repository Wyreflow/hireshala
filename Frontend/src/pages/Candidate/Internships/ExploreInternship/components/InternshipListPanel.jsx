import InternshipCard from "./InternshipCard";

export default function InternshipListPanel({ items = [], selectedId, onSelect, isLoading = false, error = null }) {
  const handleSelect = (id) => {
    if (onSelect) onSelect(id);
  };

  if (!Array.isArray(items)) return null;

  if (isLoading) {
    return (
      <div className="flex flex-col gap-2.5 w-full lg:h-full lg:min-h-0" aria-label="Loading opportunities">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center animate-pulse">
          <p className="text-sm font-semibold text-slate-500">Loading opportunities...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="bg-white rounded-2xl border border-red-100 p-8 text-center">
        <p className="text-sm font-semibold text-slate-700">Unable to load opportunities</p>
        <p className="text-xs text-slate-500 mt-1">{error}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5 w-full lg:h-full lg:min-h-0">
      <div className="flex items-center justify-between px-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider shrink-0">
        <span>Opportunities ({items.length})</span>
      </div>
      <div className="h-auto lg:h-full lg:flex-1 min-h-0 lg:overflow-y-auto overflow-x-hidden lg:pr-1.5 space-y-2.5 min-w-0">
        {items.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)]">
            <p className="text-sm font-semibold text-slate-700">No opportunities match your search.</p>
            <p className="text-xs text-slate-400 mt-1">Try adjusting your filters or search keywords.</p>
          </div>
        ) : (
          items.map((item) => (
            <InternshipCard
              key={item.id || item._id}
              item={item}
              active={
                String(item.id || item._id || "") === String(selectedId || "") ||
                (Boolean(item.slug) && String(item.slug) === String(selectedId || ""))
              }
              onClick={() => handleSelect(item.id || item._id)}
            />
          ))
        )}
      </div>
    </div>
  );
}