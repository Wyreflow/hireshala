import { useState } from "react";
import { Plus, X } from "lucide-react";
import { formatLaunchpadPricing, readLaunchpadPricing } from "../utils/launchpadPricing";

export default function CorporateFaqSection({ programData }) {
  const pricing = readLaunchpadPricing(programData);
  const { isConfigured, registrationCharge } = pricing;
  const deploymentCommitment = programData?.deploymentCommitment ?? 60;

  const {
    formattedTotal,
    formattedReg,
    formattedAmount,
    formattedRemaining,
  } = formatLaunchpadPricing(pricing, { emptyValue: null });

  const faqs = [
    {
      id: 1,
      q: "What do I pay first?",
      a: isConfigured
        ? `You pay ${formattedAmount} at registration. ${registrationCharge > 0 ? `This amount is adjusted against the total program fee of ${formattedTotal}, leaving ${formattedRemaining}.` : `This covers the full ${formattedTotal} program fee.`} Confirm the written payment schedule before paying any remaining amount.`
        : "The registration amount and total program fee are being updated by the admissions team. Confirm the written payment schedule before paying.",
    },
    {
      id: 2,
      q: `What does the ${deploymentCommitment}-day deployment commitment mean?`,
      a: `Hireshala commits to deploying eligible registered candidates to a partner company within ${deploymentCommitment} days of the defined registration start date. If deployment does not occur within that period, the published refund policy applies. Review the written eligibility, start-date and refund terms before paying.`,
    },
    {
      id: 3,
      q: `What happens if deployment does not happen within ${deploymentCommitment} days?`,
      a: `If deployment does not happen within ${deploymentCommitment} days of the defined registration start date, the published refund policy applies in accordance with the written program terms.`,
    },
    {
      id: 4,
      q: formattedReg ? `Is the ${formattedReg} registration fee extra?` : "Is the registration fee extra?",
      a: isConfigured
        ? registrationCharge > 0
          ? `No, the ${formattedReg} registration fee is part of the total program fee, not an extra charge. It is deducted from the ${formattedTotal} total fee, leaving ${formattedRemaining}.`
          : `No, there is no separate registration charge. The full ${formattedTotal} program fee is payable at registration.`
        : "No, the registration fee is part of the total program fee, not an extra charge. The exact breakdown is being updated by the admissions team.",
    },
    {
      id: 5,
      q: "Can I ask questions before registering?",
      a: "Yes. You can contact our admissions team or click 'Help & Enquiry' to discuss the program details, schedule, and requirements before registering.",
    },
  ];

  // Default first one open
  const [openId, setOpenId] = useState(1);

  const toggle = (id) => {
    setOpenId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="w-full">
      {/* Section Header */}
      <div>
        <span className="text-[#0052CC] font-bold text-[11px] sm:text-xs tracking-wider uppercase block">
          FAQS
        </span>
        <h2 className="font-bold text-xl sm:text-2xl text-slate-900 tracking-tight mt-1">
          Frequently asked questions
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-slate-400 font-normal">
          Important information before you register.
        </p>
      </div>

      {/* FAQ Cards list */}
      <div className="mt-5 sm:mt-6 space-y-2.5">
        {faqs.map((faq) => {
          const isOpen = openId === faq.id;
          return (
            <div
              key={faq.id}
              className="rounded-xl border border-slate-200/80 bg-white shadow-2xs overflow-hidden transition-all duration-150"
            >
              <button
                type="button"
                onClick={() => toggle(faq.id)}
                className="w-full p-4 sm:p-4.5 flex items-center justify-between gap-3 text-left cursor-pointer group select-none"
                aria-expanded={isOpen}
              >
                <span className="font-bold text-xs sm:text-sm text-slate-900 leading-snug group-hover:text-[#0052CC] transition-colors">
                  {faq.q}
                </span>

                <span className="shrink-0 text-[#0052CC]">
                  {isOpen ? (
                    <X className="w-4 h-4 stroke-[2]" />
                  ) : (
                    <Plus className="w-4 h-4 stroke-[2]" />
                  )}
                </span>
              </button>

              {isOpen && (
                <div className="px-4 pb-4 sm:px-4.5 sm:pb-4.5 pt-0 text-xs text-slate-500 leading-relaxed font-normal">
                  {faq.a}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
