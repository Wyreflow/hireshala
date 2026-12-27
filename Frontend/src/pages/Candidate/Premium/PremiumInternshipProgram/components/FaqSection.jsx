import { useState } from "react";
import { Plus, Minus } from "lucide-react";
import { resolveSelectionTimelineDays } from "../utils/selectionTimeline";

export default function FaqSection({ programData }) {
  const selectionTimeline = resolveSelectionTimelineDays(programData);
  const faqs = [
    {
      id: 1,
      q: "When am I added to the enrolled list?",
      a: "You are added to the enrolled candidate list immediately after your payment is successfully verified. Your profile is then queued for upcoming intake matching with partner companies.",
    },
    {
      id: 2,
      q: `What is the ${selectionTimeline}-day guarantee?`,
      a: `We provide structured selection support for ${selectionTimeline} days from your enrollment date. If you are not selected for an internship within ${selectionTimeline} days, you are entitled to a 100% refund of the program service charge as per program terms.`,
    },
    {
      id: 3,
      q: "Who can join the program?",
      a: "The program is open to college students, fresh graduates, and career starters looking to gain practical industry exposure and work on live projects.",
    },
    {
      id: 4,
      q: "Is this a job guarantee?",
      a: "No. This program is focused on internship selection. A full-time job after the internship depends on the partner company and candidate performance.",
    },
  ];

  // Initially all closed, only one open at a time
  const [openId, setOpenId] = useState(null);

  const toggle = (id) => {
    setOpenId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-8 shadow-2xs">
      <h2 className="font-bold text-xl sm:text-2xl text-slate-900 tracking-tight">
        Frequently Asked Questions
      </h2>
      <p className="mt-1 text-xs sm:text-sm text-slate-400 font-normal">
        Important information before enrollment.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 mt-6 items-start">
        {faqs.map((faq) => {
          const isOpen = openId === faq.id;
          return (
            <div
              key={faq.id}
              className={`rounded-2xl border transition-all duration-200 p-4 sm:p-5 ${
                isOpen
                  ? "border-blue-200 bg-white shadow-2xs ring-1 ring-blue-500/10"
                  : "border-slate-200/80 bg-white hover:border-slate-300 hover:shadow-2xs"
              }`}
            >
              <button
                type="button"
                onClick={() => toggle(faq.id)}
                className="w-full flex items-center justify-between gap-3 text-left cursor-pointer group"
                aria-expanded={isOpen}
              >
                <span className="font-bold text-xs sm:text-sm text-slate-900 leading-snug group-hover:text-[#0052CC] transition-colors">
                  {faq.q}
                </span>
                <span className="w-7 h-7 rounded-lg bg-slate-50 group-hover:bg-blue-50 text-slate-400 group-hover:text-[#0052CC] flex items-center justify-center shrink-0 transition-colors ml-2">
                  {isOpen ? (
                    <Minus className="w-4 h-4 stroke-[2.5]" />
                  ) : (
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                  )}
                </span>
              </button>

              {isOpen && (
                <p className="mt-3 text-xs sm:text-[13px] text-slate-600 leading-relaxed border-t border-slate-100 pt-3 font-normal">
                  {faq.a}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}