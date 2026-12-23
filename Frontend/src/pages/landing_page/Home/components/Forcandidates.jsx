import {
    Search,
    User,
    Rocket,
    CheckCircle2,
    ArrowRight,
  } from "lucide-react";
  import useProgramPricing from "../../../../hooks/useProgramPricing";
  import usePremiumOpportunityPrice from "../../../../hooks/usePremiumOpportunityPrice";
  const ForCandidates = () => {
    const { premiumOpportunity, careerSupport } = useProgramPricing();

    // The fee the admin has set. Empty while it is loading or switched off,
    // so the card never shows a made-up price.
    const { formatted: premiumPrice } = usePremiumOpportunityPrice();

    const premiumDescription =
      premiumOpportunity?.description?.trim() ||
      "Get end-to-end hiring support from application to joining.";

    const careerSupportDescription =
      careerSupport?.description?.trim() ||
      careerSupport?.plans?.oneMonth?.description?.trim() ||
      "Get personalized support to help you find the right job or internship and grow your career.";

    const lowestCareerPrice = (() => {
      if (!careerSupport?.plans) return 199;
      const planPrices = Object.values(careerSupport.plans)
        .map((p) => Number(p?.price))
        .filter((n) => Number.isFinite(n) && n > 0);
      return planPrices.length > 0 ? Math.min(...planPrices) : 199;
    })();
    const careerStartingPrice = `₹${lowestCareerPrice.toLocaleString("en-IN")}`;

    return (
      <div className=" bg-slate-50 px-4  py-12 font-inter sm:px-6 lg:px-8">
        <section className="mx-auto max-w-7xl">
          {/* Section Header */}
          <div className="mb-8">
            <span className="text-sm sm:text-base font-bold uppercase tracking-wider text-blue-600 font-inter">
              For Candidates
            </span>
  
            <h2 className="mt-1  text-xl  md:text-3xl font-extrabold text-slate-900 font-inter">
              Choose the support you need.
            </h2>
  
            <p className="mt-1 text-sm text-slate-600 font-inter">
              Get the right support at every step — from finding jobs to building
              your career.
            </p>
          </div>
  
          {/* Candidate Support Cards */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {/* Card 1 — Job Marketplace */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-100 bg-white p-6 shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-md">
              <div>
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <Search className="h-5 w-5" />
                  </div>
  
                  <span className="rounded-md bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                    FREE
                  </span>
                </div>
  
                <h3 className="text-lg font-bold text-slate-900">
                Job & Internship Marketplace
                </h3>
  
                <p className="mt-1 text-xs text-slate-500">
                Find jobs and internships and apply directly — completely free for candidates.
                </p>
  
                <ul className="mt-4 space-y-2.5 text-xs text-slate-700">
                  <li className="flex items-center">
                    <CheckCircle2 className="mr-2 h-3.5 w-3.5 flex-shrink-0 text-emerald-500" />
                    Explore Jobs & Internships

                  </li>
  
                  <li className="flex items-center">
                    <CheckCircle2 className="mr-2 h-3.5 w-3.5 flex-shrink-0 text-emerald-500" />
                    Create a Free Account

                  </li>
  
                  <li className="flex items-center">
                    <CheckCircle2 className="mr-2 h-3.5 w-3.5 flex-shrink-0 text-emerald-500" />
                    Apply Directly to Companies

                  </li>
  
                  <li className="flex items-center">
                    <CheckCircle2 className="mr-2 h-3.5 w-3.5 flex-shrink-0 text-emerald-500" />
                    Track Your Applications

                  </li>
                  <li className="flex items-center">
                    <CheckCircle2 className="mr-2 h-3.5 w-3.5 flex-shrink-0 text-emerald-500" />
                    No Application Fees
                  </li>
                </ul>
              </div>
  
              <div className="mt-6">
                <a
                  href="/jobs"
                  className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-blue-600 hover:text-blue-700 hover:underline transition duration-200 cursor-pointer"
                >
                  <span>Explore Jobs & Internships</span>
                  <ArrowRight className="h-4 w-4" />
                </a>
              </div>
            </div>
  
            {/* Card 2 — Premium Opportunities */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-100 bg-white p-6 shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-md">
              <div>
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <User className="h-5 w-5" />
                  </div>
  
                  {premiumPrice && (
                    <span className="rounded-md bg-blue-100 px-2.5 py-1 text-xs font-semibold text-blue-800">
                      {premiumPrice}
                    </span>
                  )}
                </div>
  
                <h3 className="text-lg font-bold text-slate-900">
                Premium Opportunities
                </h3>
  
                <p className="mt-1 text-xs text-slate-500">
                {premiumDescription}
                </p>
  
                <ul className="mt-4 space-y-2.5 text-xs text-slate-700">
                  <li className="flex items-center">
                    <CheckCircle2 className="mr-2 h-3.5 w-3.5 flex-shrink-0 text-emerald-500" />
                    Support Throughout the Interview Process

                  </li>
  
                  <li className="flex items-center">
                    <CheckCircle2 className="mr-2 h-3.5 w-3.5 flex-shrink-0 text-emerald-500" />
                    Faster Interview Scheduling

                  </li>
  
                  <li className="flex items-center">
                    <CheckCircle2 className="mr-2 h-3.5 w-3.5 flex-shrink-0 text-emerald-500" />
                    Regular Selection Updates

                  </li>
  
                  <li className="flex items-center">
                    <CheckCircle2 className="mr-2 h-3.5 w-3.5 flex-shrink-0 text-emerald-500" />
                    Clear and Timely Communication

                  </li>
                  <li className="flex items-center">
                    <CheckCircle2 className="mr-2 h-3.5 w-3.5 flex-shrink-0 text-emerald-500" />
                    Support Until Joining
                  </li>
                 
                  
                </ul>
              </div>
  
              <div className="mt-6">
                <a
                  href="/premium-opportunities"
                  className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-blue-600 hover:text-blue-700 hover:underline transition duration-200 cursor-pointer"
                >
                  <span>Explore Premium-Opportunities</span>
                  <ArrowRight className="h-4 w-4" />
                </a>
              </div>
            </div>
  
            {/* Card 3 — Career Guidance */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-100 bg-white p-6 shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-md">
              <div>
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-50 text-purple-600">
                    <Rocket className="h-5 w-5" />
                  </div>
  
                  <span className="rounded-md bg-purple-100 px-2.5 py-1 text-xs font-semibold text-purple-800">
                  Starting at just {careerStartingPrice}
                  </span>
                </div>
  
                <h3 className="text-lg font-bold text-slate-900">
                Career Support
                </h3>
  
                <p className="mt-1 text-xs text-slate-500">
                {careerSupportDescription}
                </p>
  
                <ul className="mt-4 space-y-2.5 text-xs text-slate-700">
                  <li className="flex items-center">
                    <CheckCircle2 className="mr-2 h-3.5 w-3.5 flex-shrink-0 text-emerald-500" />
                    Resume and Profile Improvement

                  </li>
  
                  <li className="flex items-center">
                    <CheckCircle2 className="mr-2 h-3.5 w-3.5 flex-shrink-0 text-emerald-500" />
                    Job and Internship Guidance

                  </li>
  
                  <li className="flex items-center">
                    <CheckCircle2 className="mr-2 h-3.5 w-3.5 flex-shrink-0 text-emerald-500" />
                    Updates on Relevant Opportunities

                  </li>
  
                  <li className="flex items-center">
                    <CheckCircle2 className="mr-2 h-3.5 w-3.5 flex-shrink-0 text-emerald-500" />
                    Support via Call, Email, and WhatsApp

                  </li>
                  <li className="flex items-center">
                    <CheckCircle2 className="mr-2 h-3.5 w-3.5 flex-shrink-0 text-emerald-500" />
                    Ongoing Career Guidance
                  </li>
                </ul>
              </div>
  
              <div className="mt-6">
                <a
                  href="/candidate-login"
                  className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-blue-600 hover:text-blue-700 hover:underline transition duration-200 cursor-pointer"
                >
                  <span>Get Career Support</span>
                  <ArrowRight className="h-4 w-4" />
                </a>
              </div>
            </div>
          </div>
        </section>
      </div>
    );
  };
  
  export default ForCandidates;
