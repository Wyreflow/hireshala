import { ArrowRight } from "lucide-react";
import { formatLaunchpadPricing, readLaunchpadPricing } from "../utils/launchpadPricing";
import {
  DiscountPercentBadge,
  OfferCountdownBadge,
} from "../../../../../components/InternshipDiscountBadges";

const REVIEW_PAYMENT_TERMS_DESC =
  "The timing of the remaining fee, refund process and eligibility must be provided in writing before payment.";

export default function ProgramInvestment({ onEnroll, onAsk, programData, isRegistered = false }) {
  const pricing = readLaunchpadPricing(programData);
  const { isConfigured, registrationCharge } = pricing;
  const deploymentCommitment = programData?.deploymentCommitment ?? 60;
  const isAvailable = programData ? programData.isActive !== false : true;
  const canRegister = isAvailable && isConfigured;

  const {
    formattedTotal,
    formattedActualTotal,
    discountPctLabel,
    offerDaysLabel,
    formattedReg,
    formattedAmount,
    formattedRemaining,
  } = formatLaunchpadPricing(pricing);

  const feeSummaryRows = [
    { label: "Total program fee", value: formattedTotal, valueClass: "text-slate-900" },
    { label: "Pay at registration", value: formattedAmount, valueClass: "text-slate-900" },
    {
      label: "Registration fee adjustment",
      value: registrationCharge > 0 ? `− ${formattedReg}` : "—",
      valueClass: "text-emerald-700",
    },
  ];

  const steps = isConfigured
    ? [
        {
          num: "1",
          title: `Pay ${formattedAmount} to register`,
          desc: "This starts your registration process under the published terms.",
        },
        {
          num: "2",
          title: `${formattedRemaining} remaining`,
          desc:
            registrationCharge > 0
              ? `The ${formattedReg} registration fee is deducted from the ${formattedTotal} total program fee.`
              : `The full ${formattedTotal} program fee is payable at registration.`,
        },
        {
          num: "3",
          title: "Review payment terms before proceeding",
          desc: REVIEW_PAYMENT_TERMS_DESC,
        },
      ]
    : [
        {
          num: "1",
          title: "Registration fee",
          desc: "The amount payable at registration will be shown as soon as the admin publishes the pricing.",
        },
        {
          num: "2",
          title: "Total program fee",
          desc: "The full fee and any remaining balance will be shown before payment.",
        },
        {
          num: "3",
          title: "Review payment terms before proceeding",
          desc: REVIEW_PAYMENT_TERMS_DESC,
        },
      ];

  return (
    <div className="w-full">
      {/* Outer Single White Card wrapping the entire Transparent Pricing section */}
      <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-br from-white via-white to-blue-50/40 border border-slate-200/80 p-6 sm:p-8 lg:p-9 shadow-[0_20px_50px_-28px_rgba(1,44,149,0.35)]">
        <span className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-blue-100/40 blur-3xl" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
          {/* Left Column: Heading and 3 numbered items */}
          <div className="lg:col-span-7 flex flex-col justify-start">
            <span className="text-[#0052CC] font-bold text-[11px] sm:text-xs tracking-wider uppercase block">
              TRANSPARENT PRICING
            </span>
            <h2 className="font-bold text-xl sm:text-2xl text-slate-900 tracking-tight mt-1 leading-snug">
              Understand your payment before you register.
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-400 font-normal">
              The registration fee is part of the total program fee, not an extra charge.
            </p>

            <div className="relative mt-6 sm:mt-7 space-y-5">
              <span className="absolute bottom-3 left-[17px] top-3 w-px bg-gradient-to-b from-blue-200 via-blue-100 to-transparent" />
              {steps.map((s) => (
                <div key={s.num} className="relative flex items-start gap-3.5 rounded-xl p-2 -m-2 hover:bg-white/80 transition-colors">
                  <span className="relative w-9 h-9 rounded-xl bg-gradient-to-br from-[#0B2E7A] to-[#0052CC] text-white font-bold text-sm flex items-center justify-center shrink-0 shadow-md shadow-blue-900/20 ring-4 ring-white">
                    {s.num}
                  </span>
                  <div className="pt-0.5">
                    <h3 className="font-bold text-xs sm:text-sm text-slate-900 leading-snug">
                      {s.title}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 leading-relaxed font-normal">
                      {s.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Column: Your Fee Summary Box */}
          <div className="lg:col-span-5 relative overflow-hidden w-full bg-white border border-slate-200/80 rounded-xl sm:rounded-2xl p-5 sm:p-6 shadow-[0_14px_36px_-22px_rgba(15,23,42,0.35)]">
            <span className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#0B2E7A] via-[#0052CC] to-sky-400" />
            <h3 className="font-bold text-sm sm:text-base text-slate-900">
              Your Fee Summary
            </h3>

            {isConfigured ? (
              <>
                <div className="mt-4 space-y-2.5 text-xs sm:text-[13px] text-slate-600 font-normal">
                  {feeSummaryRows.map((row) => (
                    <div key={row.label} className="flex items-center justify-between gap-2">
                      <span>{row.label}</span>
                      {row.label === "Total program fee" && formattedActualTotal ? (
                        <span className="inline-flex flex-wrap items-baseline justify-end gap-1.5">
                          <span className="text-[11px] font-medium text-slate-400 line-through">
                            {formattedActualTotal}
                          </span>
                          <span className={`font-bold ${row.valueClass}`}>{row.value}</span>
                          <DiscountPercentBadge label={discountPctLabel} compact />
                        </span>
                      ) : (
                        <span className={`font-bold ${row.valueClass}`}>{row.value}</span>
                      )}
                    </div>
                  ))}
                  <OfferCountdownBadge label={offerDaysLabel} className="mt-1" />
                </div>

                <div className="border-t border-slate-200/80 my-4" />

                <div className="flex items-center justify-between rounded-xl bg-gradient-to-r from-blue-50 to-slate-50 px-4 py-3 ring-1 ring-inset ring-blue-100">
                  <span className="font-bold text-xs sm:text-sm text-slate-900">
                    Remaining fee
                  </span>
                  <span className="font-bold text-xl sm:text-2xl text-[#0B2E7A] tracking-tight tabular-nums">
                    {formattedRemaining}
                  </span>
                </div>
              </>
            ) : (
              <div className="mt-4 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-800 leading-relaxed font-medium">
                Pricing is not available right now. Please check back later or contact the admissions team.
              </div>
            )}

            {/* Refund Commitment Note */}
            <div className="mt-4 rounded-lg bg-emerald-50/60 border border-emerald-200/70 border-l-[3px] border-l-emerald-500 p-3 text-[11px] text-slate-600 leading-relaxed font-normal">
              <strong className="font-bold text-slate-800">Refund commitment:</strong> If deployment is not completed within {deploymentCommitment} days, the applicable refund will be processed under the written program policy.
            </div>

            {/* Actions */}
            <div className="mt-4 space-y-2">
              {!isRegistered && (
                <button
                  type="button"
                  onClick={onEnroll}
                  className="w-full h-10 sm:h-11 inline-flex items-center justify-center gap-2 bg-[#0052CC] hover:bg-[#0041a8] active:scale-[0.99] text-white font-bold text-xs sm:text-sm px-5 rounded-xl shadow-[0_4px_12px_rgba(0,82,204,0.2)] hover:shadow-[0_6px_16px_rgba(0,82,204,0.3)] transition-all cursor-pointer"
                >
                  <span>{canRegister ? `Register for ${formattedAmount}` : "View Notice"}</span>
                  <ArrowRight className="w-3.5 h-3.5 stroke-[2.5]" />
                </button>
              )}

              <button
                type="button"
                onClick={onAsk}
                className="w-full h-10 inline-flex items-center justify-center gap-2 bg-white hover:bg-slate-50 active:scale-[0.99] text-slate-700 font-semibold text-xs sm:text-sm px-5 rounded-xl border border-slate-200/80 transition-all cursor-pointer"
              >
                <span>Ask About Fees</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
