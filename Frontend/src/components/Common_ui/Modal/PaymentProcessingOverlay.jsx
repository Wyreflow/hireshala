import { useEffect, useState } from "react";
import { Check, ShieldCheck } from "lucide-react";

const PROGRESS_STAGES = ["38%", "72%", "94%"];

/**
 * Full-viewport overlay shown immediately after Razorpay returns a payment
 * response while the backend verifies the signature and completes enrollment.
 */
export default function PaymentProcessingOverlay({
  isOpen,
  title = "Processing your payment",
  subtitle = "Please wait while we verify your payment and confirm your enrollment. Do not close or refresh this page.",
}) {
  const [stageIndex, setStageIndex] = useState(0);

  useEffect(() => {
    if (!isOpen) {
      setStageIndex(0);
      return undefined;
    }

    const t1 = setTimeout(() => setStageIndex(1), 700);
    const t2 = setTimeout(() => setStageIndex(2), 1600);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const progressWidth = PROGRESS_STAGES[stageIndex] || PROGRESS_STAGES[0];

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4 font-['Inter',sans-serif] transition-opacity duration-200"
    >
      <style>{`
        @keyframes paymentSteadySpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>

      <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white px-6 py-7 shadow-xl text-center space-y-4">
        {/* Smooth, steady circular SVG spinner */}
        <div className="relative mx-auto flex h-14 w-14 items-center justify-center">
          <svg
            aria-hidden="true"
            viewBox="0 0 48 48"
            className="h-14 w-14"
            style={{ animation: "paymentSteadySpin 1.15s linear infinite" }}
          >
            <circle
              cx="24"
              cy="24"
              r="20"
              fill="none"
              stroke="#E2E8F0"
              strokeWidth="3.5"
            />
            <circle
              cx="24"
              cy="24"
              r="20"
              fill="none"
              stroke="#0047BA"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeDasharray="80 126"
            />
          </svg>
        </div>

        {/* Steady title & subtitle (no text jumping) */}
        <div className="space-y-1.5">
          <h3 className="text-base font-bold text-slate-900 tracking-tight">
            {title}
          </h3>
          <p className="text-xs leading-relaxed text-slate-500">
            {subtitle}
          </p>
        </div>

        {/* Smooth steady progress bar */}
        <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full rounded-full bg-[#0047BA] transition-[width] duration-700 ease-out"
            style={{ width: progressWidth }}
          />
        </div>

        {/* Calm live step checklist */}
        <div className="flex flex-col gap-2 rounded-lg border border-slate-100 bg-slate-50/80 px-3.5 py-2.5 text-left text-xs">
          {[
            { label: "Payment authorized", doneAt: 0 },
            { label: "Verifying signature", doneAt: 1 },
            { label: "Confirming enrollment", doneAt: 2 },
          ].map((step) => {
            const isDone = stageIndex > step.doneAt;
            const isCurrent = stageIndex === step.doneAt;
            return (
              <div
                key={step.label}
                className="flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2">
                  {isDone ? (
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-white transition-colors duration-300">
                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                    </span>
                  ) : (
                    <span
                      className={`h-4 w-4 rounded-full border-2 transition-colors duration-300 ${
                        isCurrent
                          ? "border-[#0047BA] bg-blue-50"
                          : "border-slate-300 bg-white"
                      }`}
                    />
                  )}
                  <span
                    className={`transition-colors duration-300 ${
                      isDone
                        ? "font-semibold text-emerald-700"
                        : isCurrent
                          ? "font-semibold text-slate-900"
                          : "text-slate-400"
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
                <span className="text-[10.5px] font-medium text-slate-400">
                  {isDone ? "Done" : isCurrent ? "In progress" : "Pending"}
                </span>
              </div>
            );
          })}
        </div>

        <div className="pt-1 border-t border-slate-100 flex items-center justify-center gap-1.5 text-[11px] font-medium text-emerald-700">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>Secured by Razorpay</span>
        </div>
      </div>
    </div>
  );
}
