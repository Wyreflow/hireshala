export default function EnrollFilterTabs({
  activeTab = "All",
  onTabChange,
  counts = {},
}) {
  const formatCount = (val) => {
    if (val === undefined || val === null) return "0";
    if (typeof val === "number") return val.toLocaleString("en-IN");
    return String(val);
  };

  const tabs = [
    { id: "All", label: "All", count: formatCount(counts.All) },
    {
      id: "Pending",
      label: "Payment Completed / Under Review",
      count: formatCount(counts.Pending),
    },
    {
      id: "Selected",
      label: "Accepted / Onboarding Pending",
      count: formatCount(counts.Selected),
    },
    {
      id: "Ongoing",
      label: "Ongoing Internship",
      count: formatCount(counts.Ongoing),
    },
    {
      id: "Completed",
      label: "Internship Closed",
      count: formatCount(counts.Completed),
    },
    {
      id: "Rejected",
      label: "Rejected / Refund Pending",
      count: formatCount(counts.Rejected ?? counts.Running),
    },
    { id: "Refund", label: "Refunded", count: formatCount(counts.Refund) },
  ];

  return (
    <div className="w-full overflow-x-auto scrollbar-none pb-1">
      <div className="flex flex-wrap items-center gap-2 min-w-max">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`
                py-2 px-3.5 sm:px-4 rounded-xl text-xs sm:text-[13px] font-medium transition-all duration-150 flex items-center gap-2 cursor-pointer
                ${
                  isActive
                    ? "bg-[#165DF5] text-white font-semibold shadow-xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/80"
                }
              `}
            >
              <span>{tab.label}</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold transition-all ${
                  isActive
                    ? "bg-white text-[#165DF5]"
                    : "bg-[#EEF4FF] text-[#165DF5]"
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
