import { useEffect, useState } from "react";
import { CheckCircle2, ArrowRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { getPublicProgramPricing } from "../../../../services/programPricing.service";
import {
  formatDiscountPercentage,
  formatOfferDaysLeft,
  formatProgramCurrency,
  resolveInternshipPriceDisplay,
} from "../../../../utils/internshipPricing";

const PROGRAM_CONFIG = [
  {
    key: "INTERNSHIP_PROGRAM",
    fallbackName: "Internship Program",
    theme: "light",
    buttonText: "Get Started",
  },
  {
    key: "CAREER_LAUNCHPAD",
    fallbackName: "Corporate Launchpad",
    theme: "dark",
    buttonText: "Explore Program",
  },
];

// Convert the admin-entered description into individual bullet points.
const parseDescriptionBullets = (description) => {
  if (typeof description !== "string" || !description.trim()) {
    return [];
  }

  return description
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[•\-*]\s*/, "").trim())
    .filter(Boolean);
};

const formatPrice = (price, currency = "INR") => {
  if (price === null || price === undefined || price === "") {
    return "Price not configured";
  }

  const numericPrice = Number(price);

  if (!Number.isFinite(numericPrice)) {
    return "Price not configured";
  }

  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: currency || "INR",
      maximumFractionDigits: 0,
    }).format(numericPrice);
  } catch {
    return `${numericPrice.toLocaleString("en-IN")} ${currency || "INR"}`;
  }
};

const CareerProgram = () => {
  const navigate = useNavigate();
  const [programs, setPrograms] = useState({});
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(false);

  useEffect(() => {
    let isMounted = true;

    const fetchProgramPricing = async () => {
      try {
        const records = await getPublicProgramPricing();

        const programMap = {};

        records.forEach((record) => {
          if (record?.key) {
            programMap[record.key] = record;
          }
        });

        if (isMounted) {
          setPrograms(programMap);
          setFetchError(false);
        }
      } catch (error) {
        console.error("Failed to fetch career program pricing:", error);

        if (isMounted) {
          setFetchError(true);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    void fetchProgramPricing();

    return () => {
      isMounted = false;
    };
  }, []);

  const renderProgramCard = (config) => {
    const program = programs[config.key];
    const isDark = config.theme === "dark";

    const cardClasses = isDark
      ? "bg-[#00143D] text-white shadow-md"
      : "bg-white text-slate-900 border border-slate-100 shadow-sm";

    const priceClasses = isDark
      ? "text-blue-400"
      : "text-blue-600";

    const descriptionClasses = isDark
      ? "text-slate-300"
      : "text-slate-500";

    const featureClasses = isDark
      ? "text-slate-200"
      : "text-slate-700";

    const iconClasses = isDark
      ? "text-emerald-400"
      : "text-emerald-500";

    const programName = program?.name || config.fallbackName;
    const pricingInfo = resolveInternshipPriceDisplay(program);

    let priceLabel;
    let crossedActualPrice = null;
    let discountPctLabel = null;
    let offerDaysLabel = null;
    if (loading) {
      priceLabel = "Loading...";
    } else if (fetchError) {
      priceLabel = "Price unavailable";
    } else if (pricingInfo.hasActiveDiscount) {
      priceLabel = formatProgramCurrency(
        pricingInfo.effectivePrice,
        program?.currency
      );
      crossedActualPrice = formatProgramCurrency(
        pricingInfo.actualPrice,
        program?.currency
      );
      discountPctLabel = formatDiscountPercentage(pricingInfo.discountPercentage);
      offerDaysLabel = formatOfferDaysLeft(pricingInfo.discountDaysLeft);
    } else {
      priceLabel = formatPrice(
        pricingInfo.effectivePrice ?? program?.price,
        program?.currency
      );
    }

    // Admin-entered description is now rendered as bullet points.
    const descriptionBullets = parseDescriptionBullets(
      program?.description
    );

    const features = Array.isArray(program?.features)
      ? program.features
      : [];

    const duration = program?.programDuration;
    const selectionTimeline = program?.selectionTimeline;

    return (
      <div
        key={config.key}
        className={`flex flex-col justify-between rounded-2xl p-8 transition duration-200 hover:-translate-y-1 ${
          isDark ? "hover:shadow-lg" : "hover:shadow-md"
        } ${cardClasses}`}
      >
        <div>
          <div className="flex flex-wrap items-baseline gap-2.5">
            <span className={`text-2xl font-extrabold ${priceClasses}`}>
              {priceLabel}
            </span>

            {crossedActualPrice && (
              <span
                className={`text-base font-semibold line-through ${
                  isDark ? "text-slate-400" : "text-slate-400"
                }`}
              >
                {crossedActualPrice}
              </span>
            )}

            {discountPctLabel && (
              <span
                className={`rounded-md px-2 py-0.5 text-xs font-bold ${
                  isDark
                    ? "bg-emerald-400/20 text-emerald-300"
                    : "bg-emerald-50 text-emerald-700 border border-emerald-200/80"
                }`}
              >
                {discountPctLabel}
              </span>
            )}

            {isDark && duration && (
              <span className="text-sm text-slate-400">
                / {duration} months
              </span>
            )}
          </div>

          {offerDaysLabel && (
            <span
              className={`mt-1.5 inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                isDark
                  ? "bg-amber-400/15 text-amber-300 border border-amber-400/30"
                  : "bg-amber-50 text-amber-700 border border-amber-200/80"
              }`}
            >
              {offerDaysLabel}
            </span>
          )}

          <h3
            className={`mt-2 text-xl font-bold ${
              isDark ? "text-white" : "text-slate-900"
            }`}
          >
            {programName}
          </h3>

          {/* Admin-managed description displayed as bullet points */}
          {descriptionBullets.length > 0 && (
            <ul className={`mt-6 space-y-3 text-sm ${featureClasses}`}>
              {descriptionBullets.map((bullet, index) => (
                <li
                  key={`${config.key}-description-${index}`}
                  className="flex items-start"
                >
                  <CheckCircle2
                    className={`mr-2.5 mt-0.5 h-4 w-4 flex-shrink-0 ${iconClasses}`}
                  />
                  <span>{bullet}</span>
                </li>
              ))}
            </ul>
          )}

          {/* Existing features are preserved */}
          {features.length > 0 && (
            <ul className={`${descriptionBullets.length > 0 ? "mt-3" : "mt-6"} space-y-3 text-sm ${featureClasses}`}>
              {features.map((feature, index) => (
                <li
                  key={`${config.key}-feature-${index}`}
                  className="flex items-start"
                >
                  <CheckCircle2
                    className={`mr-2.5 mt-0.5 h-4 w-4 flex-shrink-0 ${iconClasses}`}
                  />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
          )}

          {selectionTimeline && (
            <p className={`mt-3 text-sm ${descriptionClasses}`}>
              Selection Timeline: {selectionTimeline}
            </p>
          )}

          {!loading &&
            !fetchError &&
            descriptionBullets.length === 0 &&
            features.length === 0 && (
              <p className={`mt-6 text-sm ${descriptionClasses}`}>
                Program details will be updated soon.
              </p>
            )}

          {fetchError && (
            <p className={`mt-6 text-sm ${descriptionClasses}`}>
              Program information is temporarily unavailable.
            </p>
          )}
        </div>

        <div className="mt-8">
          <button
            onClick={() => navigate("/candidate-login")}
            type="button"
            className={`flex cursor-pointer items-center gap-2 rounded-xl px-6 py-3 font-medium transition duration-200 ${
              isDark
                ? "bg-amber-400 text-slate-900 hover:bg-amber-500"
                : "bg-blue-600 text-white hover:bg-blue-700"
            }`}
          >
            <span>{config.buttonText}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="bg-slate-50 px-4 mt-12 font-inter sm:px-6 lg:px-8">
      <section className="mx-auto max-w-7xl">
        <div className="mb-8">
          <span className="text-sm sm:text-base font-bold uppercase tracking-wider text-blue-600 font-inter">
            Career Programs
          </span>

          <h2 className="mt-1 text-xl md:text-3xl font-extrabold text-slate-900 font-inter">
            Build Your Career.
          </h2>

          <p className="mt-1 text-sm text-slate-600 font-inter">
            Structured programs to help you gain skills, experience &
            opportunities. Gain real-world experience and become
            industry-ready.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {PROGRAM_CONFIG.map(renderProgramCard)}
        </div>
      </section>
    </div>
  );
};

export default CareerProgram;