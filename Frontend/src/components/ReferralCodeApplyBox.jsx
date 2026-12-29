import { useState } from "react";
import { CheckCircle2, Gift, Loader2, X } from "lucide-react";
import { validateCandidateReferralCode } from "../services/student/referEarn.service";

export default function ReferralCodeApplyBox({
  program,
  appliedReferral,
  onApply,
  onRemove,
  onDraftChange,
  disabled = false,
  accentColor = "#2563eb",
  placeholder = "Have a friend's referral code? (Optional)",
}) {
  const [codeInput, setCodeInput] = useState("");
  const [isValidating, setIsValidating] = useState(false);
  const [error, setError] = useState("");

  const handleApply = async () => {
    const cleanCode = codeInput.trim().toUpperCase();
    if (!cleanCode) {
      setError("Enter a referral code.");
      return;
    }

    setIsValidating(true);
    setError("");

    try {
      const response = await validateCandidateReferralCode({
        code: cleanCode,
        program,
      });
      const data = response?.data?.data || response?.data;
      if (!data?.valid) {
        setError(response?.data?.message || "Invalid referral code.");
        return;
      }
      onApply?.(data);
      setCodeInput("");
      onDraftChange?.("");
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Could not validate referral code."
      );
    } finally {
      setIsValidating(false);
    }
  };

  if (appliedReferral) {
    return (
      <div className="rounded-xl border border-blue-200 bg-blue-50/80 px-3.5 py-2.5 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <CheckCircle2 className="w-4 h-4 text-[#0052CC] shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-mono text-xs font-bold text-[#0F3C9E]">
                {appliedReferral.code}
              </span>
              <span className="text-[11px] font-semibold text-[#1E40AF]">
                referral code linked
                {appliedReferral.referrerName
                  ? ` (${appliedReferral.referrerName})`
                  : ""}
              </span>
            </div>
            <p className="text-[11px] text-slate-600 truncate">
              Your referrer will earn their reward after payment completion.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setError("");
            onDraftChange?.("");
            onRemove?.();
          }}
          disabled={disabled}
          aria-label="Remove referral code"
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#1E40AF] hover:bg-blue-100 transition cursor-pointer shrink-0 disabled:opacity-50"
        >
          <X className="w-3.5 h-3.5" />
          Remove
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200/90 bg-white/85 p-3 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold text-slate-700">
          Friend&apos;s Referral Code
        </p>
        <span className="text-[10px] font-medium text-slate-400">Optional</span>
      </div>
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Gift className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={codeInput}
            onChange={(e) => {
              const nextVal = e.target.value.toUpperCase();
              setCodeInput(nextVal);
              onDraftChange?.(nextVal);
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
            aria-label="Referral code"
            className="w-full h-9 rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs font-mono uppercase text-slate-800 placeholder:font-sans placeholder:normal-case placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 transition"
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
            "Apply Code"
          )}
        </button>
      </div>
      {error && (
        <p className="text-[11px] font-medium text-rose-600">{error}</p>
      )}
    </div>
  );
}
