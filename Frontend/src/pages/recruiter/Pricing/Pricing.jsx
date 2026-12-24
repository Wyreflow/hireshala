import { useEffect, useState, useMemo } from "react";
import { Check, ArrowRight, Info } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { getRecruiterPlans, getRecruiterQuota } from "../../../services/recruiter/recruiter-profile";
import * as programPricingHook from "../../../hooks/useProgramPricing";

const QUOTA_CACHE_KEY = "hireshala_recruiter_quota_cache";

const readCachedQuota = () => {
  try {
    const raw = sessionStorage.getItem(QUOTA_CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export default function Pricing() {
  const navigate = useNavigate();
  const [cachedQuota] = useState(readCachedQuota);
  const [currentPlan, setCurrentPlan] = useState(() => cachedQuota?.currentPlan || "Free");
  const [quota, setQuota] = useState(cachedQuota);
  const [planLoading, setPlanLoading] = useState(true);
  const [serverPlans, setServerPlans] = useState([]);
  const { freeJobPost, paidJobPost } = programPricingHook.default();

  const freeServerPlan = serverPlans.find((p) => p.id === "free" || p.name?.toLowerCase() === "free");
  const starterServerPlan = serverPlans.find((p) => p.id === "starter" || p.name?.toLowerCase() === "starter");

  const isCustomPlan = quota?.planType === "Custom";
  const isFreeServiceOff = !isCustomPlan && (freeJobPost?.isActive === false || freeServerPlan?.isActive === false);
  const isFreeDisabled =
    Boolean(quota?.isQuotaDisabled) || isFreeServiceOff || (!isCustomPlan && freeServerPlan?.postsPerMonth === 0);
  const isStarterDisabled =
    Boolean(paidJobPost?.isActive === false || starterServerPlan?.isActive === false);
  const freePostsCount =
    quota?.total != null
      ? Number(quota.total)
      : (freeServerPlan?.postsPerMonth ?? freeJobPost?.jobPostsPerMonth ?? 5);
  const freeDuration = freeJobPost?.postLiveDuration ?? freeServerPlan?.visibilityDays ?? 30;
  const freeAppsCount =
    quota?.appsPerPost != null && quota?.appsPerPost !== ""
      ? quota.appsPerPost
      : (freeServerPlan?.applicationsPerPost ?? freeJobPost?.applicationsPerJob ?? 50);
  const isFreeUnlimitedApps = String(freeAppsCount).toLowerCase() === "unlimited";
  const displayedCurrentPlan = isCustomPlan ? "Custom Plan" : currentPlan;

  let starterPrice = 2999;
  if (paidJobPost?.price != null) {
    starterPrice = Number(paidJobPost.price);
  } else if (starterServerPlan?.price != null) {
    starterPrice = Number(starterServerPlan.price);
  }
  const formattedStarterPrice = `₹${starterPrice.toLocaleString("en-IN")}`;
  const starterDuration = paidJobPost?.visibilityDuration ?? starterServerPlan?.visibilityDays ?? 30;
  const isStarterUnlimited =
    String(paidJobPost?.applicationCapacity || "").trim().toLowerCase() === "unlimited";
  const starterApps = isStarterUnlimited
    ? "Unlimited"
    : String(paidJobPost?.applicationsPerJob ?? starterServerPlan?.applicationsPerPost ?? "Unlimited");

  const freeFeatures = useMemo(
    () => [
      `${freePostsCount} job or internship posts per month`,
      `${freeDuration}-day visibility per post`,
      isFreeUnlimitedApps
        ? "Unlimited applications per post"
        : `Up to ${freeAppsCount} applications per post`,
      "Candidate profiles and applications",
      "Shortlisting and candidate status management",
      "Standard support",
    ],
    [freePostsCount, freeDuration, freeAppsCount, isFreeUnlimitedApps]
  );

  const starterFeatures = useMemo(
    () => [
      {
        text: starterApps.toLowerCase().includes("unlimited")
          ? "Unlimited applications per job posting"
          : `Up to ${starterApps} applications per job posting`,
        boldPart: starterApps.toLowerCase().includes("unlimited") ? "Unlimited applications" : "",
      },
      { text: "Job promotion included to improve visibility", boldPart: "Job promotion included" },
      { text: `${starterDuration}-day job post visibility`, boldPart: "" },
      { text: "Candidate profile and resume access", boldPart: "" },
      { text: "Featured job visibility", boldPart: "" },
      { text: "Shortlisting and candidate status management", boldPart: "" },
      { text: "Priority support", boldPart: "" },
    ],
    [starterApps, starterDuration]
  );

  const comparisonRows = useMemo(
    () => [
      {
        feature: "Price",
        free: "₹0/month",
        freeType: "text",
        freeClass: "text-slate-600 font-normal",
        starter: `${formattedStarterPrice}/job`,
        starterType: "text",
        starterClass: "text-slate-900 font-bold",
      },
      {
        feature: "Job & internship posts",
        free: `${freePostsCount} per month`,
        freeType: "text",
        freeClass: "text-slate-600 font-normal",
        starter: "Per paid posting",
        starterType: "text",
        starterClass: "text-slate-600 font-normal",
      },
      {
        feature: "Job visibility",
        free: `${freeDuration} days`,
        freeType: "text",
        freeClass: "text-slate-600 font-normal",
        starter: `${starterDuration} days`,
        starterType: "text",
        starterClass: "text-slate-600 font-normal",
      },
      {
        feature: "Application limit",
        free: isFreeUnlimitedApps ? "Unlimited" : `Up to ${freeAppsCount} per post`,
        freeType: "text",
        freeClass: "text-slate-600 font-normal",
        starter: starterApps,
        starterType: "text",
        starterClass: "text-slate-900 font-bold",
      },
      {
        feature: "Job promotion",
        free: "Not included",
        freeType: "text",
        freeClass: "text-slate-400 font-normal",
        starter: "Included",
        starterType: "check",
        starterClass: "text-emerald-600 font-semibold",
      },
      {
        feature: "Candidate profiles",
        free: "Included",
        freeType: "check",
        freeClass: "text-emerald-600 font-semibold",
        starter: "Included",
        starterType: "check",
        starterClass: "text-emerald-600 font-semibold",
      },
      {
        feature: "Resume access",
        free: "According to Free access rules",
        freeType: "text",
        freeClass: "text-slate-600 font-normal",
        starter: "Included",
        starterType: "check",
        starterClass: "text-emerald-600 font-semibold",
      },
      {
        feature: "Featured job visibility",
        free: "Included",
        freeType: "check",
        freeClass: "text-emerald-600 font-semibold",
        starter: "Included",
        starterType: "check",
        starterClass: "text-emerald-600 font-semibold",
      },
      {
        feature: "Shortlisting & status management",
        free: "Included",
        freeType: "check",
        freeClass: "text-emerald-600 font-semibold",
        starter: "Included",
        starterType: "check",
        starterClass: "text-emerald-600 font-semibold",
      },
      {
        feature: "Support",
        free: "Standard",
        freeType: "text",
        freeClass: "text-slate-600 font-normal",
        starter: "Priority",
        starterType: "text",
        starterClass: "text-emerald-600 font-semibold",
      },
    ],
    [formattedStarterPrice, freePostsCount, freeDuration, starterDuration, freeAppsCount, starterApps, isFreeUnlimitedApps]
  );

  const faqs = useMemo(
    () => [
      {
        question: "Is Starter a monthly subscription?",
        answer: `No. Starter costs ${formattedStarterPrice} for each job posting, as a one-time payment. It is not a monthly subscription.`,
      },
      {
        question: "How long will my job stay visible?",
        answer: `Free job posts remain visible for ${freeDuration} days, and Starter posts remain visible for ${starterDuration} days.`,
      },
      {
        question: "What does unlimited applications mean?",
        answer:
          "Starter has no plan-based cap on applications per job. Actual applications depend on candidate interest.",
      },
      {
        question: "Can I continue using the Free plan?",
        answer:
          "Yes. You can continue posting within your Free plan allowance without purchasing Starter.",
      },
    ],
    [formattedStarterPrice, freeDuration, starterDuration]
  );

  useEffect(() => {
    let isMounted = true;
    const fetchPlanData = () => {
      void Promise.allSettled([getRecruiterPlans(), getRecruiterQuota()]).then(([plansRes, quotaRes]) => {
        if (!isMounted) return;
        if (plansRes.status === "fulfilled" && plansRes.value?.success) {
          const rawPlans = plansRes.value.data?.data || plansRes.value.data;
          if (Array.isArray(rawPlans)) {
            setServerPlans(rawPlans);
          }
        }
        if (quotaRes.status === "fulfilled" && quotaRes.value?.success) {
          const q = quotaRes.value.data?.data || quotaRes.value.data;
          if (q) {
            setQuota(q);
            if (q.currentPlan) setCurrentPlan(q.currentPlan);
            try {
              sessionStorage.setItem(QUOTA_CACHE_KEY, JSON.stringify(q));
            } catch {
              // Ignore storage errors
            }
          }
        }
        setPlanLoading(false);
      });
    };

    fetchPlanData();
    const unsubscribe =
      Object.hasOwn(programPricingHook, "subscribeToPricingUpdates") &&
      typeof programPricingHook.subscribeToPricingUpdates === "function"
        ? programPricingHook.subscribeToPricingUpdates(fetchPlanData)
        : () => {};

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  return (
    <div className="w-full space-y-7 font-inter pb-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
            Plans &amp; Pricing
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Find the right plan to connect with the talent your business needs.
          </p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-full px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs self-start sm:self-center">
          {planLoading && !quota ? (
            <span className="text-slate-400">Loading plan...</span>
          ) : (
            <>
              Current Plan: <span className="font-bold text-slate-900">{displayedCurrentPlan}</span>
              {quota && quota.remaining !== undefined && (
                <span className="text-slate-500 font-normal ml-1.5">
                  ({quota.remaining} of {quota.total ?? freePostsCount} {isCustomPlan ? "custom credits" : "free posts"} left)
                </span>
              )}
            </>
          )}
        </div>
      </div>

      {/* Pricing Cards Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
        {/* Card 1: Free */}
        <div className="bg-white border border-slate-200/80 rounded-xl p-6 shadow-2xs hover:border-slate-300 transition-colors flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {planLoading && !quota ? "Loading..." : isCustomPlan ? "Custom Plan" : "Free"}
              </h3>
              {isFreeDisabled ? (
                <span className="text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full">
                  {isCustomPlan ? (quota?.customStatusText || "Paused") : isFreeServiceOff ? "Unavailable" : "Disabled"}
                </span>
              ) : isCustomPlan ? (
                <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
                  Custom Credits
                </span>
              ) : (
                <span className="text-xs text-slate-400 font-medium">Get started</span>
              )}
            </div>

            <div className="flex items-baseline gap-1 mt-3">
              <span className="text-3xl font-bold text-slate-900 tracking-tight">₹0</span>
              <span className="text-slate-400 text-xs sm:text-sm font-normal">/ month</span>
            </div>

            <p className="text-xs text-slate-500 mt-1.5 mb-5 leading-relaxed">
              {isCustomPlan && quota?.customValidityText && quota.customValidityText !== "NA"
                ? `Custom monthly credit plan valid for ${quota.customValidityText}.`
                : "Post jobs and internships with essential recruitment tools."}
            </p>

            <div className="border-t border-slate-100 pt-4">
              <p className="text-[11px] font-semibold text-slate-500 mb-3 tracking-wider uppercase">
                WHAT'S INCLUDED
              </p>
              <ul className="space-y-2.5">
                {freeFeatures.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-xs text-slate-600">
                    <Check size={14} className="text-emerald-500 shrink-0 mt-0.5" strokeWidth={2.5} />
                    <span className="leading-snug">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-6 pt-2">
            <button
              type="button"
              disabled={isFreeDisabled}
              onClick={() => navigate("/recruiter/post-job", { state: { plan: "free" } })}
              className={`w-full py-2.5 rounded-xl border font-semibold text-xs sm:text-sm transition-all text-center ${
                isFreeDisabled
                  ? "border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed"
                  : "border-[#D0E2FF] text-[#1D61E7] hover:bg-blue-50/50 cursor-pointer"
              }`}
            >
              {isFreeDisabled
                ? isCustomPlan
                  ? `Custom Plan ${quota?.customStatusText || "Paused"}`
                  : isFreeServiceOff
                  ? "Free Posting Unavailable"
                  : "Free Posting Disabled"
                : isCustomPlan
                ? "Post with Custom Plan"
                : "Post Jobs Free"}
            </button>
            <p className="text-center text-[11px] text-slate-400 mt-2">
              {isFreeDisabled
                ? (isFreeServiceOff
                    ? freeJobPost?.disabledDescription || freeServerPlan?.disabledDescription || quota?.disabledNote || "Currently unavailable by admin"
                    : quota?.disabledNote || "Disabled for your account by admin")
                : "No payment required"}
            </p>
          </div>
        </div>

        {/* Card 2: Starter */}
        <div className={`bg-white rounded-xl p-6 shadow-xs flex flex-col justify-between relative ${isStarterDisabled ? "border border-slate-200/80 opacity-85" : "border-2 border-[#1D61E7]"}`}>
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Starter</h3>
              {isStarterDisabled ? (
                <span className="bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-semibold px-2.5 py-0.5 rounded-full">
                  Unavailable
                </span>
              ) : (
                <span className="bg-[#EEF4FF] text-[#1D61E7] border border-[#D0E2FF] text-[11px] font-bold px-2.5 py-0.5 rounded uppercase tracking-wide">
                  RECOMMENDED
                </span>
              )}
            </div>

            <div className="mt-3">
              <div className="text-3xl font-bold text-slate-900 tracking-tight">{formattedStarterPrice}</div>
              <p className="text-xs text-slate-500 font-normal mt-0.5">
                Per job posting · One-time payment
              </p>
            </div>

            <p className="text-xs text-slate-500 mt-1.5 mb-5 leading-relaxed">
              Promote your job, expand your reach and manage applicants in one place.
            </p>

            <div className="border-t border-slate-100 pt-4">
              <p className="text-[11px] font-semibold text-[#1D61E7] mb-3 tracking-wider uppercase">
                EVERYTHING IN FREE, PLUS
              </p>
              <ul className="space-y-2.5">
                {starterFeatures.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-xs text-slate-600">
                    <div className="w-4 h-4 rounded-full bg-[#EBF2FE] text-[#1D61E7] flex items-center justify-center shrink-0 mt-0.5">
                      <Check size={10} strokeWidth={3} />
                    </div>
                    <span className="leading-snug">
                      {item.boldPart ? (
                        <>
                          <span className="font-bold text-slate-900">{item.boldPart}</span>
                          {item.text.replace(item.boldPart, "")}
                        </>
                      ) : (
                        item.text
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-6 pt-2">
            <button
              type="button"
              disabled={isStarterDisabled}
              onClick={() => navigate("/recruiter/post-job", { state: { plan: "starter" } })}
              className={`w-full py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all text-center flex items-center justify-center gap-1.5 ${
                isStarterDisabled
                  ? "border border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed"
                  : "bg-[#1D61E7] hover:bg-blue-700 text-white shadow-md cursor-pointer active:scale-[0.99]"
              }`}
            >
              <span>{isStarterDisabled ? "Starter Plan Unavailable" : "Post a Job with Starter"}</span>
              {!isStarterDisabled && <ArrowRight size={15} />}
            </button>
            <p className="text-center text-[11px] text-slate-400 mt-2">
              {isStarterDisabled
                ? paidJobPost?.disabledDescription || starterServerPlan?.disabledDescription || "Currently unavailable by admin"
                : "One-time fee for each paid job post"}
            </p>
          </div>
        </div>
      </div>

      {/* Compare Plans Section */}
      <div className="space-y-3.5">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 tracking-tight">Compare plans</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Everything you need to choose the right hiring option.
          </p>
        </div>

        {/* Comparison Table Card */}
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-2xs overflow-hidden">
          {/* Table Header Row */}
          <div className="grid grid-cols-12 gap-x-4 sm:gap-x-6 items-center py-3 px-5 sm:px-6 bg-slate-50/70 border-b border-slate-100 text-[11px] font-semibold text-slate-400 tracking-wider uppercase">
            <div className="col-span-5 text-left">FEATURE</div>
            <div className="col-span-4 text-left">FREE</div>
            <div className="col-span-3 text-left">STARTER</div>
          </div>

          {/* Table Data Rows */}
          <div className="divide-y divide-slate-100 text-xs sm:text-sm">
            {comparisonRows.map((row, index) => (
              <div
                key={index}
                className="grid grid-cols-12 gap-x-4 sm:gap-x-6 py-3 px-5 sm:px-6 items-center hover:bg-slate-50/40 transition-colors"
              >
                {/* Feature Name */}
                <div className="col-span-5 flex items-center text-slate-700 font-medium text-xs leading-5">
                  {row.feature}
                </div>

                {/* Free Value */}
                <div className="col-span-4 flex items-center text-left text-xs leading-5">
                  {row.freeType === "check" ? (
                    <div className="inline-flex items-center gap-1.5 text-emerald-600 font-semibold">
                      <Check size={14} strokeWidth={2.5} className="shrink-0" />
                      <span>{row.free}</span>
                    </div>
                  ) : (
                    <span className={row.freeClass}>{row.free}</span>
                  )}
                </div>

                {/* Starter Value */}
                <div className="col-span-3 flex items-center text-left text-xs leading-5">
                  {row.starterType === "check" ? (
                    <div className="inline-flex items-center gap-1.5 text-emerald-600 font-semibold">
                      <Check size={14} strokeWidth={2.5} className="shrink-0" />
                      <span>{row.starter}</span>
                    </div>
                  ) : (
                    <span className={row.starterClass}>{row.starter}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Frequently Asked Questions Section */}
      <div className="space-y-3.5">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 tracking-tight">
            Frequently asked questions
          </h2>
        </div>

        {/* 2x2 FAQ Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {faqs.map((faq, idx) => (
            <div
              key={idx}
              className="bg-white border border-slate-200/80 rounded-xl p-5 shadow-2xs hover:border-slate-300 transition-colors"
            >
              <h3 className="text-sm font-semibold text-slate-900 mb-1.5">{faq.question}</h3>
              <p className="text-xs text-slate-500 leading-relaxed">{faq.answer}</p>
            </div>
          ))}
        </div>

        {/* Disclaimer / Notice Box */}
        <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-slate-500 leading-relaxed shadow-2xs">
          <Info size={15} className="text-slate-400 shrink-0 mt-0.5" />
          <p>
            <span className="font-semibold text-slate-700">Note: </span>
            Starter pricing is charged per job posting. Each Starter post has {starterDuration}-day visibility. Taxes,
            if applicable, will be shown before payment. Promotional placement and candidate access are
            subject to HireShala&apos;s platform policies.
          </p>
        </div>
      </div>
    </div>
  );
}
