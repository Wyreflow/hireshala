import { useNavigate } from 'react-router-dom';
import {
  Save,
  Receipt,
  Briefcase,
  GraduationCap,
  Sparkles,
  CheckCircle2,
  Users,
  ArrowRight,
} from 'lucide-react';
import usePostingQuota from '../../../../hooks/usePostingQuota';
import useProgramPricing from '../../../../hooks/useProgramPricing';

/**
 * FormFooter — Summary Card (Opportunity Type, Posting Plan, Application Limit, Total)
 * + Action Buttons (Cancel, Pay & Publish / Publish, Save as Draft).
 *
 * Props:
 *  - opportunityType: 'Job' | 'Internship'
 *  - postingPlan: 'free' | 'premium'
 *  - onSaveDraft: () => void
 *  - onCancel: () => void
 *  - isSavingDraft: boolean
 *  - isSubmitting: boolean
 */
const FormFooter = ({
  opportunityType = "Job",
  postingPlan = "free",
  onSaveDraft,
  onCancel,
  isSavingDraft = false,
  isSubmitting = false,
  showSummary = true,
  submitLabel,
}) => {
  const navigate = useNavigate();
  const quota = usePostingQuota();
  const { paidJobPost } = useProgramPricing();
  const starterPriceDisplay = paidJobPost?.price
    ? `₹${Number(paidJobPost.price).toLocaleString("en-IN")}`
    : (quota.paidPrice || "₹2,999");
  const isPremium = String(postingPlan).toLowerCase() === "premium";
  const isInternship = String(opportunityType).toLowerCase().includes("intern");
  const isAnyLoading = isSavingDraft || isSubmitting;

  const getTypeBadgeClass = () =>
    isInternship
      ? "bg-purple-50 text-[#7C3AED] border-purple-200/60"
      : "bg-blue-50 text-[#003996] border-blue-200/60";

  const getPlanBadgeClass = () =>
    isPremium
      ? "bg-amber-50 text-amber-700 border-amber-300/60"
      : "bg-emerald-50 text-emerald-700 border-emerald-200/60";

  const opportunityLabel = isInternship ? 'Internship' : 'Job';
  const publishButtonLabel =
    submitLabel ||
    (isPremium ? `Pay & Publish ${opportunityLabel}` : `Publish ${opportunityLabel}`);

  const handleCancel = () => {
    if (onCancel) {
      onCancel();
    } else {
      navigate('/recruiter/jobs');
    }
  };

  return (
    <div className="pt-6 border-t border-slate-100">
      {/* ---------------- SUMMARY CARD ---------------- */}
      {showSummary && (
        <div className="w-full bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 mb-6 shadow-2xs">
        {/* Header */}
        <div className="flex items-center justify-between pb-3.5 mb-3.5 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#003996] flex items-center justify-center shrink-0">
              <Receipt size={16} />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900 leading-snug">Summary Details</h4>
              <p className="text-[11px] text-slate-400">Review your posting selection before publishing</p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/60 inline-flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            Ready to Publish
          </span>
        </div>

        {/* Rows */}
        <div className="space-y-3">
          {/* Opportunity Type */}
          <div className="flex items-center justify-between text-sm py-0.5">
            <span className="text-slate-500 font-medium">Opportunity Type</span>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${getTypeBadgeClass()}`}
            >
              {isInternship ? <GraduationCap size={13} /> : <Briefcase size={13} />}
              {isInternship ? "Internship" : "Job"}
            </span>
          </div>

          {/* Posting Plan */}
          <div className="flex items-center justify-between text-sm py-0.5">
            <span className="text-slate-500 font-medium">Posting Plan</span>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${getPlanBadgeClass()}`}
            >
              {isPremium ? <Sparkles size={13} /> : <CheckCircle2 size={13} />}
              {isPremium ? "Starter (Per Job Post)" : "Free Plan"}
            </span>
          </div>

          {/* Application Limit */}
          <div className="flex items-center justify-between text-sm py-0.5">
            <span className="text-slate-500 font-medium">Application Limit</span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold text-slate-700 bg-slate-50 border border-slate-200/80">
              <Users size={13} className="text-slate-400" />
              {isPremium || String(quota.appsPerPost).toLowerCase() === "unlimited"
                ? "Unlimited applications"
                : `${quota.appsPerPost ?? 50} applications`}
            </span>
          </div>
        </div>

        {/* Total Box */}
        <div className="mt-4 p-4 rounded-xl bg-gradient-to-r from-slate-50 to-blue-50/40 border border-slate-200/80 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">Total Amount</span>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {isPremium ? "One-time fee per post (incl. taxes)" : "Included in your monthly free quota"}
            </p>
          </div>
          <div className="text-right">
            <div className="flex items-baseline justify-end gap-2">
              <span className="text-2xl sm:text-3xl font-black text-[#003996] tracking-tight">
                {isPremium ? starterPriceDisplay : "₹0"}
              </span>
              {!isPremium && (
                <span className="text-xs font-bold text-emerald-600 bg-emerald-50 border border-emerald-200/60 px-2 py-0.5 rounded-full">
                  100% Free
                </span>
              )}
            </div>
            {isPremium && (
              <span className="text-[10px] text-slate-400 block mt-0.5">+ Applicable GST</span>
            )}
          </div>
        </div>
      </div>
    )}

      {/* ---------------- ACTION BUTTONS ---------------- */}
      <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-4 pt-2">
        {/* Left: Required text indicator */}
        <div className="text-xs text-slate-400 font-medium select-none">
          Fields marked <span className="text-red-500 font-bold">*</span> are required.
        </div>

        {/* Right: Save as Draft, Cancel & Publish Buttons */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 w-full sm:w-auto">
          {onSaveDraft && (
            <button
              type="button"
              disabled={isAnyLoading}
              onClick={onSaveDraft}
              className={`w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 h-10 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 hover:text-[#2563EB] hover:border-blue-300 font-semibold text-xs transition-all shadow-xs ${
                isAnyLoading ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer active:scale-98'
              }`}
            >
              {isSavingDraft ? (
                <>
                  <span className="w-3.5 h-3.5 rounded-full border-2 border-slate-600 border-t-transparent animate-spin shrink-0" />
                  <span>Saving Draft...</span>
                </>
              ) : (
                <>
                  <Save size={14} />
                  <span>Save as Draft</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            disabled={isAnyLoading}
            onClick={handleCancel}
            className={`flex-1 sm:flex-none px-4 h-10 rounded-xl border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 font-semibold text-xs transition-all shadow-xs ${
              isAnyLoading ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer active:scale-98'
            }`}
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={isAnyLoading}
            className={`flex-1 sm:flex-none px-5 h-10 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-xs shadow-sm transition-all flex items-center justify-center gap-1.5 ${
              isAnyLoading ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer active:scale-98'
            }`}
          >
            {isSubmitting ? (
              <>
                <span className="w-3.5 h-3.5 rounded-full border-2 border-white border-t-transparent animate-spin shrink-0" />
                <span>Publishing...</span>
              </>
            ) : (
              <>
                <span>
                  {publishButtonLabel}
                </span>
                <ArrowRight size={14} />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default FormFooter;
