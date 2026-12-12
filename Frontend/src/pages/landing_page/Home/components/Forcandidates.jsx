import {
    Search,
    User,
    Rocket,
    CheckCircle2,
    ArrowRight,
  } from "lucide-react";
  import { useNavigate } from "react-router-dom";
  import useProgramPricing from "../../../../hooks/useProgramPricing";
  import usePremiumOpportunityPrice from "../../../../hooks/usePremiumOpportunityPrice";
  const ForCandidates = () => {
    const navigate = useNavigate();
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

    const candidateCards = [
      {
        icon: Search,
        iconClassName: "bg-emerald-50 text-emerald-600",
        badge: (
          <span className="rounded-md bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800">
            FREE
          </span>
        ),
        title: "Job & Internship Marketplace",
        description:
          "Find jobs and internships and apply directly — completely free for candidates.",
        features: [
          "Explore Jobs & Internships",
          "Create a Free Account",
          "Apply Directly to Companies",
          "Track Your Applications",
          "No Application Fees",
        ],
        href: "/jobs",
        ctaLabel: "Explore Jobs & Internships",
      },
      {
        icon: User,
        iconClassName: "bg-blue-50 text-blue-600",
        badge: premiumPrice ? (
          <span className="rounded-md bg-blue-100 px-2.5 py-1 text-xs font-semibold text-blue-800">
            {premiumPrice}
          </span>
        ) : null,
        title: "Premium Opportunities",
        description: premiumDescription,
        features: [
          "Support Throughout the Interview Process",
          "Faster Interview Scheduling",
          "Regular Selection Updates",
          "Clear and Timely Communication",
          "Support Until Joining",
        ],
        href: "/premium-opportunities",
        ctaLabel: "Explore Premium-Opportunities",
      },
      {
        icon: Rocket,
        iconClassName: "bg-purple-50 text-purple-600",
        badge: (
          <span className="rounded-md bg-purple-100 px-2.5 py-1 text-xs font-semibold text-purple-800">
            Starting at just {careerStartingPrice}
          </span>
        ),
        title: "Career Support",
        description: careerSupportDescription,
        features: [
          "Resume and Profile Improvement",
          "Job and Internship Guidance",
          "Updates on Relevant Opportunities",
          "Support via Call, Email, and WhatsApp",
          "Ongoing Career Guidance",
        ],
        href: "/candidate-login",
        ctaLabel: "Get Career Support",
      },
    ];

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
            {candidateCards.map(
              ({
                icon: Icon,
                iconClassName,
                badge,
                title,
                description,
                features,
                href,
                ctaLabel,
              }) => (
                <div
                  key={title}
                  className="flex flex-col justify-between rounded-2xl border border-slate-100 bg-white p-6 shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-md"
                >
                  <div>
                    <div className="mb-4 flex items-center justify-between">
                      <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${iconClassName}`}>
                        <Icon className="h-5 w-5" />
                      </div>

                      {badge}
                    </div>

                    <h3 className="text-lg font-bold text-slate-900">
                      {title}
                    </h3>

                    <p className="mt-1 text-xs text-slate-500">
                      {description}
                    </p>

                    <ul className="mt-4 space-y-2.5 text-xs text-slate-700">
                      {features.map((feature) => (
                        <li key={feature} className="flex items-center">
                          <CheckCircle2 className="mr-2 h-3.5 w-3.5 flex-shrink-0 text-emerald-500" />
                          {feature}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-6">
                    <a
                      href={href}
                      className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-blue-600 hover:text-blue-700 hover:underline transition duration-200 cursor-pointer"
                    >
                      <span>{ctaLabel}</span>
                      <ArrowRight className="h-4 w-4" />
                    </a>
                  </div>
                </div>
              )
            )}
          </div>
        </section>
      </div>
    );
  };
  
  export default ForCandidates;
