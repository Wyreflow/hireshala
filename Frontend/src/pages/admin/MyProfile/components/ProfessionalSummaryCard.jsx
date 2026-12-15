import { Briefcase } from "lucide-react";

const ProfessionalSummaryCard = () => {
  return (
    <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-xs">
      <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
        <div className="w-9 h-9 rounded-xl bg-[#EEF4FF] text-[#0052D4] flex items-center justify-center shrink-0">
          <Briefcase className="w-5 h-5 text-[#0052D4]" />
        </div>
        <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">Professional Summary</h2>
      </div>
      <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <p className="text-sm text-slate-600">No professional summary available for this account.</p>
      </div>
    </div>
  );
};

export default ProfessionalSummaryCard;
