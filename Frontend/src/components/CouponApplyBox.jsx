import { useState } from "react";
import { CheckCircle2, Loader2, Tag, X } from "lucide-react";
import { validateCandidateCoupon } from "../services/student/coupon.service";
import { formatProgramCurrency } from "../utils/internshipPricing";
import { fireRealisticConfetti } from "../utils/confettiCelebration";

export default function CouponApplyBox({
  program,
  appliedCoupon,
  onApply,
  onRemove,
  disabled = false,
  enableCelebration = true,
  accentColor = "#2563eb",
  placeholder = "Have a coupon or voucher code?",
  discountScopeLabel = "off",
}) {
  const [codeInput, setCodeInput] = useState("");
  const [isValidating, setIsValidating] = useState(false);
  const [error, setError] = useState("");

  const handleApply = async () => {
    const cleanCode = codeInput.trim().toUpperCase();
    if (!cleanCode) {
      setError("Enter a coupon or voucher code.");
      return;
    }

    setIsValidating(true);
    setError("");

    try {
      const response = await validateCandidateCoupon({
        code: cleanCode,
        program,
      });
      const data = response?.data?.data || response?.data;
      if (!data?.valid) {
        setError(response?.data?.message || "Invalid coupon or voucher code.");
        return;
      }
      onApply?.(data);
      if (enableCelebration) {
        fireRealisticConfetti();
      }
      setCodeInput("");
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Could not apply coupon or voucher code."
      );
    } finally {
      setIsValidating(false);
    }
  };

  if (appliedCoupon) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-mono text-xs font-bold text-emerald-800">
                {appliedCoupon.code}
              </span>
              <span className="text-[11px] font-semibold text-emerald-700">
                {Number(appliedCoupon.discountAmount || 0) > 0
                  ? `applied (${formatProgramCurrency(appliedCoupon.discountAmount)} ${discountScopeLabel})`
                  : "referral code applied"}
              </span>
            </div>
            {appliedCoupon.name && (
              <p className="text-[11px] text-emerald-700/80 truncate">
                {appliedCoupon.name}
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setError("");
            onRemove?.();
          }}
          disabled={disabled}
          aria-label="Remove coupon"
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 transition cursor-pointer shrink-0 disabled:opacity-50"
        >
          <X className="w-3.5 h-3.5" />
          Remove
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Tag className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={codeInput}
            onChange={(e) => {
              setCodeInput(e.target.value.toUpperCase());
              if (error) setError("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void handleApply();
              }
            }}
            disabled={disabled || isValidating}
            placeholder={placeholder}
            aria-label="Coupon or voucher code"
            className="w-full h-9 rounded-lg border border-blue-300/90 bg-white pl-8 pr-3 text-xs font-mono uppercase text-slate-800 placeholder:font-sans placeholder:normal-case placeholder:text-slate-500 outline-none hover:border-blue-400 focus:border-[#0047BA] focus:ring-2 focus:ring-blue-500/20 transition"
          />
        </div>
        <button
          type="button"
          onClick={() => void handleApply()}
          disabled={disabled || isValidating || !codeInput.trim()}
          style={{ backgroundColor: accentColor }}
          className="h-9 px-3.5 rounded-lg text-xs font-semibold text-white inline-flex items-center gap-1.5 shrink-0 transition hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          {isValidating ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Checking
            </>
          ) : (
            "Apply"
          )}
        </button>
      </div>
      {error && (
        <p className="text-[11px] font-medium text-rose-600">{error}</p>
      )}
    </div>
  );
}
