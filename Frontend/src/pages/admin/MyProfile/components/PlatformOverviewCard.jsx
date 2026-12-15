import { BarChart3 } from "lucide-react";

const PlatformOverviewCard = () => {
  return (
    <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-xs">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-[#EEF4FF] text-[#0052D4] flex items-center justify-center shrink-0">
          <BarChart3 className="w-5 h-5 text-[#0052D4]" />
        </div>
        <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">Platform Overview</h2>
      </div>
      <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <p className="text-sm text-slate-600">Platform metrics are not available on this profile.</p>
      </div>
    </div>
  );
};

export default PlatformOverviewCard;
