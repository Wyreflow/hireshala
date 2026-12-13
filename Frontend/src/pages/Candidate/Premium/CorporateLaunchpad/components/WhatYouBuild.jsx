
const BENEFITS = [
  {
    num: "01",
    title: "Practical Skill Development",
    desc: "Build skills aligned with your chosen domain and career direction.",
  },
  {
    num: "02",
    title: "Real Project Experience",
    desc: "Apply what you learn through practical, company-oriented projects.",
  },
  {
    num: "03",
    title: "Professional Mentorship",
    desc: "Get guidance and feedback to strengthen your professional approach.",
  },
  {
    num: "04",
    title: "Corporate Exposure",
    desc: "Understand professional communication, collaboration and workplace expectations.",
  },
  {
    num: "05",
    title: "Portfolio Development",
    desc: "Build project evidence that helps demonstrate your practical capabilities.",
  },
  {
    num: "06",
    title: "Partner Company Deployment",
    desc: "Follow the program's defined process for deployment to a Hireshala partner company.",
  },
];

export default function WhatYouBuild({ programData }) {
  const deploymentCommitment = programData?.deploymentCommitment ?? 60;

  return (
    <div className="w-full">
      {/* 60-day deployment commitment alert banner */}
      <div className="relative overflow-hidden rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50 via-white to-emerald-50/40 p-4 sm:p-5 flex items-start gap-3.5 mb-6 sm:mb-8 shadow-[0_10px_30px_-18px_rgba(5,150,105,0.45)]">
        <span className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-emerald-400 to-emerald-600" />
        <span className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full bg-emerald-200/30 blur-2xl" />
        <span className="ml-1 w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-emerald-500/30">
          <svg aria-hidden="true" className="w-4 h-4 stroke-[3]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </span>
        <div className="relative">
          <h4 className="font-bold text-sm sm:text-base text-slate-900 leading-snug">
            {deploymentCommitment}-Day Deployment Commitment
          </h4>
          <p className="mt-1 text-xs sm:text-[13px] text-slate-600 leading-relaxed font-normal">
            Hireshala commits to deploying eligible registered candidates to a partner company within {deploymentCommitment} days of the defined registration start date. If deployment does not occur within that period, the published refund policy applies. Review the written eligibility, start-date and refund terms before paying.
          </p>
        </div>
      </div>

      {/* Section Header */}
      <div>
        <span className="text-[#0052CC] font-bold text-[11px] sm:text-xs tracking-wider uppercase block">
          PROGRAM BENEFITS
        </span>
        <h2 className="font-bold text-xl sm:text-2xl lg:text-[26px] text-slate-900 tracking-tight mt-1">
          What you get with Corporate Launchpad
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-slate-400 font-normal">
          A guided path to build practical ability and workplace readiness.
        </p>
      </div>

      {/* 6 Benefits Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 mt-5 sm:mt-6">
        {BENEFITS.map((item) => (
          <div
            key={item.num}
            className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-2xs hover:-translate-y-1 hover:shadow-[0_18px_40px_-20px_rgba(0,82,204,0.45)] hover:border-blue-200 transition-all duration-300 flex flex-col justify-start group"
          >
            <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#0052CC] to-sky-400 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
            <span className="inline-flex items-center justify-center h-9 min-w-9 px-2.5 rounded-xl bg-gradient-to-br from-[#0B2E7A] to-[#0052CC] text-white font-bold text-xs tracking-wide mb-4 w-fit shadow-md shadow-blue-900/20 group-hover:scale-105 transition-transform duration-300">
              {item.num}
            </span>
            <h3 className="font-bold text-sm sm:text-base text-slate-900 leading-snug group-hover:text-[#0052CC] transition-colors">
              {item.title}
            </h3>
            <p className="mt-2 text-xs sm:text-[13px] text-slate-500 leading-relaxed font-normal">
              {item.desc}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
