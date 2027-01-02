import { useEffect, useState } from "react";
import {
  Check,
  ChevronDown,
  Lock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

const PROCESSING_STEPS = [
  {
    id: "authorized",
    label: "Payment authorized",
    activeHint: "Receiving authorization token from Razorpay...",
    detail: "Your payment authorization was received securely from Razorpay.",
    progress: 36,
  },
  {
    id: "verifying",
    label: "Verifying signature",
    activeHint: "Validating cryptographic payment signature...",
    detail: "HireShala servers are validating the cryptographic Razorpay signature.",
    progress: 70,
  },
  {
    id: "confirming",
    label: "Confirming enrollment",
    activeHint: "Finalizing confirmation and updating your dashboard...",
    detail: "Linking your verified receipt and activating enrollment access.",
    progress: 94,
  },
];

const RING_RADIUS = 28;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function PaymentProcessingOverlayContent({ title, subtitle }) {
  const [stageIndex, setStageIndex] = useState(0);
  const [inspectedStep, setInspectedStep] = useState(null);
  const [showSafetyInfo, setShowSafetyInfo] = useState(false);

  useEffect(() => {
    // Calm cadence timed to complete smoothly within the 2.2s minimum overlay window.
    const t1 = window.setTimeout(() => setStageIndex(1), 750);
    const t2 = window.setTimeout(() => setStageIndex(2), 1550);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  const currentStep = PROCESSING_STEPS[stageIndex] || PROCESSING_STEPS[0];
  const progressPercent = currentStep.progress;
  const dashOffset =
    RING_CIRCUMFERENCE * (1 - progressPercent / 100);
  const timelineFillPercent =
    stageIndex === 0 ? 16 : stageIndex === 1 ? 56 : 100;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-950/60 backdrop-blur-[3px] p-4 font-['Inter',sans-serif]"
      style={{ animation: "paymentOverlayFade 420ms ease-out both" }}
    >
      <style>{`
        @keyframes paymentOverlayFade {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes paymentCardRise {
          from {
            opacity: 0;
            transform: translateY(10px) scale(0.985);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
        @keyframes paymentOrbitSlow {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes paymentHaloBreath {
          0%, 100% {
            transform: scale(0.96);
            opacity: 0.45;
          }
          50% {
            transform: scale(1.06);
            opacity: 0.85;
          }
        }
        @keyframes paymentBeamSlow {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(220%); }
        }
      `}</style>

      <div
        className="relative w-full max-w-[540px] overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_24px_60px_rgba(15,23,42,0.28)] text-center"
        style={{
          animation:
            "paymentCardRise 520ms cubic-bezier(0.22, 1, 0.36, 1) both",
        }}
      >
        <div className="px-6 sm:px-7 pt-6 pb-4 space-y-3.5">
          {/* Balanced horizontal hero row on wider screens */}
          <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
            {/* Radial Progress & Calm Orbital Ring */}
            <div className="relative flex h-[74px] w-[74px] shrink-0 items-center justify-center">
              <div
                aria-hidden="true"
                className="absolute inset-0 rounded-full bg-blue-100/70"
                style={{
                  animation: "paymentHaloBreath 3.4s ease-in-out infinite",
                }}
              />

              <svg
                aria-hidden="true"
                viewBox="0 0 72 72"
                className="relative h-[74px] w-[74px] -rotate-90"
              >
                <circle
                  cx="36"
                  cy="36"
                  r={RING_RADIUS}
                  fill="#FFFFFF"
                  stroke="#E2E8F0"
                  strokeWidth="4"
                />
                <circle
                  cx="36"
                  cy="36"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="#0047BA"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={dashOffset}
                  className="transition-[stroke-dashoffset] duration-1000 ease-[cubic-bezier(0.22,1,0.36,1)]"
                />
              </svg>

              {/* Calm outer orbital glider */}
              <svg
                aria-hidden="true"
                viewBox="0 0 72 72"
                className="pointer-events-none absolute inset-0 h-[74px] w-[74px]"
                style={{ animation: "paymentOrbitSlow 2.6s linear infinite" }}
              >
                <circle
                  cx="36"
                  cy="36"
                  r="33.5"
                  fill="none"
                  stroke="#93C5FD"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeDasharray="18 194"
                />
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <ShieldCheck className="h-4 w-4 text-[#0047BA] stroke-[2.2]" />
                <span className="mt-0.5 text-[11px] font-bold tabular-nums text-slate-800">
                  {progressPercent}%
                </span>
              </div>
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <span className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-[#F0F6FF] px-2.5 py-0.5 text-[10.5px] font-semibold tracking-wide text-[#0047BA]">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-[#0047BA] opacity-60 animate-ping [animation-duration:2.4s]" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#0047BA]" />
                </span>
                VERIFICATION IN PROGRESS
              </span>
              <h3 className="text-[17px] font-bold text-slate-900 tracking-tight">
                {title}
              </h3>
              <p className="text-xs font-medium text-[#0047BA] transition-opacity duration-500">
                {currentStep.activeHint}
              </p>
              <p className="text-[11.5px] leading-relaxed text-slate-500">
                {subtitle}
              </p>
            </div>
          </div>

          {/* Interactive Timeline Checklist */}
          <div className="relative rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 text-left">
            {/* Vertical progress rail */}
            <div
              aria-hidden="true"
              className="absolute left-[21px] top-5 bottom-5 w-[2px] rounded-full bg-slate-200 overflow-hidden"
            >
              <div
                className="w-full rounded-full bg-gradient-to-b from-emerald-500 to-[#0047BA] transition-[height] duration-900 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{ height: `${timelineFillPercent}%` }}
              />
            </div>

            <div className="relative space-y-1">
              {PROCESSING_STEPS.map((step, idx) => {
                const isDone = stageIndex > idx;
                const isCurrent = stageIndex === idx;
                const isExpanded =
                  inspectedStep !== null
                    ? inspectedStep === step.id
                    : isCurrent;

                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() =>
                      setInspectedStep((prev) =>
                        prev === step.id ? null : step.id
                      )
                    }
                    className={`w-full text-left rounded-lg px-2.5 py-2 transition-all duration-400 cursor-pointer border ${
                      isCurrent
                        ? "bg-white border-[#C7DCFF] shadow-[0_2px_10px_rgba(0,71,186,0.08)]"
                        : isDone
                          ? "bg-emerald-50/50 border-emerald-100/80 hover:bg-emerald-50/80"
                          : "bg-transparent border-transparent hover:bg-white/70"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`relative z-10 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-all duration-500 ${
                            isDone
                              ? "border-emerald-500 bg-emerald-500 text-white scale-100"
                              : isCurrent
                                ? "border-[#0047BA] bg-blue-50 text-[#0047BA]"
                                : "border-slate-300 bg-white text-slate-400"
                          }`}
                        >
                          {isDone ? (
                            <Check className="h-3 w-3 stroke-[3]" />
                          ) : isCurrent ? (
                            <span className="h-2 w-2 rounded-full bg-[#0047BA] animate-pulse [animation-duration:2s]" />
                          ) : (
                            <span className="h-1.5 w-1.5 rounded-full bg-slate-300" />
                          )}
                        </span>
                        <span
                          className={`text-xs truncate transition-colors duration-400 ${
                            isDone
                              ? "font-semibold text-emerald-800"
                              : isCurrent
                                ? "font-semibold text-slate-900"
                                : "font-medium text-slate-400"
                          }`}
                        >
                          {step.label}
                        </span>
                      </div>

                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors duration-400 ${
                          isDone
                            ? "bg-emerald-100 text-emerald-700"
                            : isCurrent
                              ? "bg-blue-100 text-[#0047BA]"
                              : "bg-slate-100 text-slate-400"
                        }`}
                      >
                        {isDone
                          ? "Completed"
                          : isCurrent
                            ? "Active"
                            : "Queued"}
                      </span>
                    </div>

                    {/* Smooth accordion note on active/selected step */}
                    <div
                      className={`grid transition-[grid-template-rows,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        isExpanded
                          ? "grid-rows-[1fr] opacity-100"
                          : "grid-rows-[0fr] opacity-0"
                      }`}
                    >
                      <div className="overflow-hidden">
                        <p className="pl-[30px] pt-1 text-[11px] leading-relaxed text-slate-500">
                          {step.detail}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Interactive Safety Reassurance Drawer */}
          <div className="rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2 text-left">
            <button
              type="button"
              onClick={() => setShowSafetyInfo((open) => !open)}
              className="flex w-full items-center justify-between gap-2 text-[11.5px] font-medium text-slate-600 hover:text-[#0047BA] transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-[#0047BA]" />
                <span>Payment protection details</span>
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-400 ease-out ${
                  showSafetyInfo ? "rotate-180" : ""
                }`}
              />
            </button>

            <div
              className={`grid transition-[grid-template-rows,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                showSafetyInfo
                  ? "grid-rows-[1fr] opacity-100"
                  : "grid-rows-[0fr] opacity-0"
              }`}
            >
              <div className="overflow-hidden">
                <p className="pt-2 text-[11px] leading-relaxed text-slate-500">
                  Your transaction is 256-bit encrypted by Razorpay. Even if your
                  internet slows down right now, HireShala automatically prevents
                  duplicate charges and reconciles your confirmation safely.
                </p>
              </div>
            </div>
          </div>

          {/* Footer trust badge */}
          <div className="pt-1 border-t border-slate-100 flex items-center justify-center gap-3 text-[11px] font-medium text-emerald-700">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Secured by Razorpay</span>
            </span>
            <span className="text-slate-300">•</span>
            <span className="inline-flex items-center gap-1 text-slate-500">
              <Lock className="h-3 w-3" />
              <span>Encrypted check</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Full-viewport overlay shown immediately after Razorpay returns a payment
 * response while the backend verifies the signature and completes enrollment.
 */
export default function PaymentProcessingOverlay({
  isOpen,
  title = "Processing your payment",
  subtitle = "Please wait while we verify your payment and confirm your enrollment. Do not close or refresh this page.",
}) {
  if (!isOpen) return null;

  return <PaymentProcessingOverlayContent title={title} subtitle={subtitle} />;
}
