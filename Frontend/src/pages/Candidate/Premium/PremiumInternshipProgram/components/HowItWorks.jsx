
import { resolveSelectionTimelineDays } from "../utils/selectionTimeline";
import { resolveInternshipPriceDisplay } from "../../../../../utils/internshipPricing";

export default function HowItWorks({ programData }) {
  const pricingInfo = resolveInternshipPriceDisplay(programData);
  const formattedPrice =
    pricingInfo.effectivePrice != null
      ? `₹${Number(pricingInfo.effectivePrice).toLocaleString("en-IN")}`
      : "₹10,000";

  const selectionTimeline = resolveSelectionTimelineDays(programData);

  const steps = [
    {
      number: "01",
      title: "Choose Your Domain",
      desc: "Select the internship domain that matches your interests and career goals.",
    },
    {
      number: "02",
      title: "Complete Payment",
      desc: `Pay the ${formattedPrice} program service charge to complete your enrollment.`,
    },
    {
      number: "03",
      title: "Enrollment Confirmed",
      desc: "After successful payment, your profile is added to the enrolled candidate list and processed for suitable opportunities.",
    },
    {
      number: "04",
      title: `Selection Within ${selectionTimeline} Days`,
      desc: `Hireshala provides internship selection support within ${selectionTimeline} days. If not selected, 100% refund applies as per program terms.`,
    },
  ];

  return (
    <div className="rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-8 shadow-2xs">
      <h2 className="font-bold text-xl sm:text-2xl text-slate-900 tracking-tight">
        How It Works
      </h2>
      <p className="mt-1 text-xs sm:text-sm text-slate-400 font-normal">
        A simple and transparent enrollment journey.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 mt-6">
        {steps.map((step) => (
          <div
            key={step.number}
            className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-2xs hover:shadow-xs hover:border-blue-200 transition-all flex flex-col justify-between h-full"
          >
            <div>
              <span className="inline-flex items-center justify-center bg-[#0052CC] text-white font-extrabold text-xs px-2.5 py-1 rounded-lg tracking-wide">
                {step.number}
              </span>
              <h3 className="font-bold text-sm sm:text-base text-slate-900 mt-4 leading-snug">
                {step.title}
              </h3>
              <p className="text-xs sm:text-[13px] text-slate-500 mt-2 leading-relaxed font-normal">
                {step.desc}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
