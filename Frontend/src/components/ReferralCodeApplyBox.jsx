import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Gift, X } from "lucide-react";
import { validateCandidateReferralCode } from "../services/student/referEarn.service";

const DEFAULT_MIN_VERIFY_MS = 1350;
const VERIFY_RING_RADIUS = 9;
const VERIFY_RING_CIRCUMFERENCE = 2 * Math.PI * VERIFY_RING_RADIUS;
const VERIFY_RING_PROGRESS = [0.45, 0.9];

export default function ReferralCodeApplyBox({
  program,
  appliedReferral,
  onApply,
  onRemove,
  onDraftChange,
  disabled = false,
  accentColor = "#2563eb",
  placeholder = "Have a friend's referral code? (Optional)",
  minVerifyDurationMs = DEFAULT_MIN_VERIFY_MS,
}) {
  const [codeInput, setCodeInput] = useState("");
  const [isValidating, setIsValidating] = useState(false);
  const [verifyPhase, setVerifyPhase] = useState(0);
  const [error, setError] = useState("");
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!isValidating) return undefined;
    const phaseTimer = window.setTimeout(() => {
      if (isMountedRef.current) setVerifyPhase(1);
    }, Math.max(300, Math.floor(Number(minVerifyDurationMs || 0) * 0.45)));
    return () => window.clearTimeout(phaseTimer);
  }, [isValidating, minVerifyDurationMs]);

  const waitRemainingVerifyTime = async (startedAt) => {
    const remainingMs = Math.max(
      0,
      Number(minVerifyDurationMs || 0) - (Date.now() - startedAt)
    );
    if (remainingMs > 0) {
      await new Promise((resolve) => window.setTimeout(resolve, remainingMs));
    }
  };

  const handleApply = async () => {
    const cleanCode = codeInput.trim().toUpperCase();
    if (!cleanCode) {
      setError("Enter a referral code.");
      return;
    }

    setVerifyPhase(0);
    setIsValidating(true);
    setError("");
    const startedAt = Date.now();

    try {
      const response = await validateCandidateReferralCode({
        code: cleanCode,
        program,
      });
      await waitRemainingVerifyTime(startedAt);
      if (!isMountedRef.current) return;

      const data = response?.data?.data || response?.data;
      if (!data?.valid) {
        setError(response?.data?.message || "Invalid referral code.");
        return;
      }
      onApply?.(data);
      setCodeInput("");
      onDraftChange?.("");
    } catch (err) {
      await waitRemainingVerifyTime(startedAt);
      if (!isMountedRef.current) return;
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Could not validate referral code."
      );
    } finally {
      if (isMountedRef.current) {
        setIsValidating(false);
      }
    }
  };

  if (appliedReferral) {
    return (
      <div
        className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 flex items-center justify-between gap-2.5 transition-all duration-300"
        style={{ animation: "referralSoftFadeIn 320ms cubic-bezier(0.22, 1, 0.36, 1) both" }}
      >
        <style>{`
          @keyframes referralSoftFadeIn {
            from { opacity: 0; transform: translateY(3px); }
            to { opacity: 1; transform: translateY(0); }
          }
        `}</style>
        <div className="flex items-start gap-2.5 min-w-0">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-mono text-xs font-bold text-emerald-800">
                {appliedReferral.code}
              </span>
              <span className="text-[11px] font-semibold text-emerald-700">
                referral code applied
              </span>
            </div>
            <p className="text-[11px] font-medium text-emerald-800/90 leading-snug">
              Referral code verified and linked to your enrollment.
            </p>
            <p className="text-[10.5px] text-emerald-700/85 leading-snug">
              Program benefits and fee terms remain unchanged — ready to proceed.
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
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 transition cursor-pointer shrink-0 disabled:opacity-50"
        >
          <X className="w-3.5 h-3.5" />
          Remove
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-blue-200/90 bg-white/90 p-3 space-y-1.5">
      <style>{`
        @keyframes referralSteadySpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes referralSoftFadeIn {
          from { opacity: 0; transform: translateY(2px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold text-slate-700">
          Friend&apos;s Referral Code
        </p>
        <span className="text-[10px] font-medium text-slate-500">Optional</span>
      </div>
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Gift className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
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
            className="w-full h-9 rounded-lg border border-blue-300/90 bg-white pl-8 pr-3 text-xs font-mono uppercase text-slate-800 placeholder:font-sans placeholder:normal-case placeholder:text-slate-500 outline-none hover:border-blue-400 focus:border-[#0047BA] focus:ring-2 focus:ring-blue-500/20 transition disabled:bg-slate-50 disabled:text-slate-500"
          />
        </div>
        {isValidating ? (
          <div
            role="status"
            aria-live="polite"
            aria-label="Verifying referral code"
            className="h-9 px-3 rounded-lg border border-blue-100 bg-blue-50/80 inline-flex items-center gap-2 shrink-0"
            style={{
              animation:
                "referralSoftFadeIn 260ms cubic-bezier(0.22, 1, 0.36, 1) both",
            }}
          >
            <div className="relative flex h-5 w-5 shrink-0 items-center justify-center">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-5 w-5 -rotate-90"
              >
                <circle
                  cx="12"
                  cy="12"
                  r={VERIFY_RING_RADIUS}
                  fill="none"
                  stroke="#DBEAFE"
                  strokeWidth="2.5"
                />
                <circle
                  cx="12"
                  cy="12"
                  r={VERIFY_RING_RADIUS}
                  fill="none"
                  stroke={accentColor}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeDasharray={VERIFY_RING_CIRCUMFERENCE}
                  strokeDashoffset={
                    VERIFY_RING_CIRCUMFERENCE *
                    (1 - (VERIFY_RING_PROGRESS[verifyPhase] || 0.45))
                  }
                  className="transition-[stroke-dashoffset] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
                />
              </svg>
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="pointer-events-none absolute inset-0 h-5 w-5"
                style={{ animation: "referralSteadySpin 1.15s linear infinite" }}
              >
                <circle
                  cx="12"
                  cy="12"
                  r="11"
                  fill="none"
                  stroke={accentColor}
                  strokeOpacity="0.35"
                  strokeWidth="1.25"
                  strokeLinecap="round"
                  strokeDasharray="10 60"
                />
              </svg>
              <span
                aria-hidden="true"
                className="absolute h-1.5 w-1.5 rounded-full animate-pulse"
                style={{ backgroundColor: accentColor }}
              />
            </div>
            <span
              className="text-[11px] font-semibold"
              style={{ color: accentColor }}
            >
              Verifying...
            </span>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void handleApply()}
            disabled={disabled || !codeInput.trim()}
            style={{ backgroundColor: accentColor }}
            className="h-9 px-3.5 rounded-lg text-xs font-semibold text-white inline-flex items-center gap-1.5 shrink-0 transition hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            Apply Code
          </button>
        )}
      </div>
      {error && (
        <p className="text-[11px] font-medium text-rose-600">{error}</p>
      )}
    </div>
  );
}
