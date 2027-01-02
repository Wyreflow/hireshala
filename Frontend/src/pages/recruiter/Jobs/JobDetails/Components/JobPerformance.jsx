
import eyeIcon from "../../../../../assets/images/eye.svg";
import cursorIcon from "../../../../../assets/images/cursor.svg";
import appIcon from "../../../../../assets/images/app-icon.svg";
import circleTickIcon from "../../../../../assets/images/circle-tick.svg";

/**
 * JobPerformance Component
 *
 * Responsive layout matching Figma:
 * - Desktop: 4 columns side-by-side with icon on the left of the text block.
 * - Mobile: 2x2 grid.
 */
const JobPerformance = ({ performance = {}, title = "Job Performance" }) => {
  const perfObj = performance || {};
  const {
    impressions = 0,
    clicks = 0,
    startedApps = 0,
    finishedApps = 0,
  } = perfObj;

  const metrics = [
    {
      id: "impressions",
      label: "Impressions",
      value: impressions,
      icon: eyeIcon,
      barColor: "bg-gradient-to-r from-[#A855F7] to-[#CBD5E1]",
    },
    {
      id: "clicks",
      label: "Clicks",
      value: clicks,
      icon: cursorIcon,
      barColor: "bg-gradient-to-r from-[#2563EB] to-[#CBD5E1]",
    },
    {
      id: "started-apps",
      label: "Started Apps",
      value: startedApps,
      icon: appIcon,
      barColor: "bg-gradient-to-r from-[#EA580C] to-[#CBD5E1]",
    },
    {
      id: "finished-apps",
      label: "Finished Apps",
      value: finishedApps,
      icon: circleTickIcon,
      barColor: "bg-gradient-to-r from-[#059669] to-[#CBD5E1]",
    },
  ];

  return (
    <section className="w-full bg-white rounded-xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs box-border">
      <h2 className="text-sm sm:text-base font-semibold text-slate-800 mb-4">
        {title}
      </h2>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {metrics.map((metric) => (
          <div
            key={metric.id}
            className="flex items-center gap-3 p-3 rounded-lg bg-slate-50/60 border border-slate-100"
          >
            <div className="w-8 h-8 rounded-lg bg-white border border-slate-200/80 flex items-center justify-center shrink-0">
              <img
                src={metric.icon}
                alt=""
                className="w-4 h-4 object-contain opacity-75" loading="lazy" decoding="async" width="16" height="16" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs font-normal text-slate-500 truncate">
                {metric.label}
              </span>
              <span className="text-lg sm:text-xl font-medium text-slate-900 tracking-tight leading-none mt-0.5 block">
                {metric.value}
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};

export default JobPerformance;
