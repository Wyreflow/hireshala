import {
  formatDiscountPercentage,
  formatOfferDaysLeft,
  resolveInternshipPriceDisplay,
} from "../../../../../utils/internshipPricing";

export const formatRupees = (amount) =>
  `₹${Number(amount).toLocaleString("en-IN")}`;

const toPositiveAmount = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
};

const toNonNegativeAmount = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
};

const buildPricing = (programFee, registrationCharge, amount, discountMeta = {}) => {
  const isConfigured =
    programFee !== null &&
    registrationCharge !== null &&
    amount !== null &&
    registrationCharge <= programFee;

  if (!isConfigured) {
    return {
      programFee: null,
      actualProgramFee: null,
      hasActiveDiscount: false,
      discountPercentage: null,
      discountDaysLeft: null,
      registrationCharge: null,
      amount: null,
      remainingFee: null,
      isConfigured: false,
    };
  }

  const hasActiveDiscount =
    Boolean(discountMeta.hasActiveDiscount) &&
    discountMeta.actualProgramFee != null &&
    discountMeta.actualProgramFee > programFee;

  return {
    programFee,
    actualProgramFee: hasActiveDiscount ? discountMeta.actualProgramFee : programFee,
    hasActiveDiscount,
    discountPercentage: hasActiveDiscount ? discountMeta.discountPercentage ?? null : null,
    discountDaysLeft: hasActiveDiscount ? discountMeta.discountDaysLeft ?? null : null,
    registrationCharge,
    amount,
    remainingFee: Math.max(0, programFee - amount),
    isConfigured: true,
  };
};

/**
 * The Corporate Launchpad pricing the admin has published. A missing, zero or
 * contradictory fee never turns into a made-up number.
 */
export const readLaunchpadPricing = (programData) => {
  const resolved = resolveInternshipPriceDisplay(programData);
  const programFee = toPositiveAmount(resolved.effectivePrice);
  const registrationCharge =
    programFee === null
      ? null
      : toNonNegativeAmount(programData?.registrationCharge) ?? 0;
  const amount =
    programFee === null || registrationCharge === null
      ? null
      : registrationCharge > 0
        ? registrationCharge
        : programFee;

  return buildPricing(programFee, registrationCharge, amount, {
    actualProgramFee: resolved.actualPrice,
    hasActiveDiscount: resolved.hasActiveDiscount,
    discountPercentage: resolved.discountPercentage,
    discountDaysLeft: resolved.discountDaysLeft,
  });
};

/**
 * The backend quote is the source of truth. Until it arrives we use the public
 * admin price, and we keep using it if the quote request fails.
 */
export const mergeLaunchpadQuote = (quote, programData) => {
  const fallback = readLaunchpadPricing(programData);

  if (!quote) {
    return { ...fallback, fromQuote: false };
  }

  const programFee = toPositiveAmount(quote.programFee) ?? fallback.programFee;
  const registrationCharge =
    toNonNegativeAmount(quote.registrationCharge) ??
    fallback.registrationCharge;
  const amount = toPositiveAmount(quote.amount) ?? fallback.amount;
  const resolvedQuoteDiscount = quote.discountExpiresAt
    ? resolveInternshipPriceDisplay({
        price: quote.actualProgramFee ?? programFee,
        actualPrice: quote.actualProgramFee,
        discountedPrice: quote.hasActiveDiscount ? programFee : null,
        discountExpiresAt: quote.discountExpiresAt,
        hasActiveDiscount: quote.hasActiveDiscount,
      })
    : null;

  const hasQuoteDiscount = Boolean(quote.hasActiveDiscount && quote.actualProgramFee);

  return {
    ...buildPricing(programFee, registrationCharge, amount, {
      actualProgramFee: hasQuoteDiscount ? quote.actualProgramFee : fallback.actualProgramFee,
      hasActiveDiscount: hasQuoteDiscount || fallback.hasActiveDiscount,
      discountPercentage: hasQuoteDiscount
        ? quote.discountPercentage ?? fallback.discountPercentage
        : fallback.discountPercentage,
      discountDaysLeft:
        resolvedQuoteDiscount?.discountDaysLeft ?? fallback.discountDaysLeft,
    }),
    fromQuote: true,
  };
};

/**
 * Formats the resolved pricing fields into display strings, preserving the
 * caller's empty placeholder when pricing is not configured.
 */
export const formatLaunchpadPricing = (pricing, { emptyValue = "—" } = {}) => {
  if (!pricing?.isConfigured) {
    return {
      formattedTotal: emptyValue,
      formattedActualTotal: null,
      discountPctLabel: null,
      offerDaysLabel: null,
      formattedReg: emptyValue,
      formattedAmount: emptyValue,
      formattedRemaining: emptyValue,
    };
  }

  return {
    formattedTotal: formatRupees(pricing.programFee),
    formattedActualTotal:
      pricing.hasActiveDiscount && pricing.actualProgramFee
        ? formatRupees(pricing.actualProgramFee)
        : null,
    discountPctLabel: pricing.hasActiveDiscount
      ? formatDiscountPercentage(pricing.discountPercentage)
      : null,
    offerDaysLabel: pricing.hasActiveDiscount
      ? formatOfferDaysLeft(pricing.discountDaysLeft)
      : null,
    formattedReg: formatRupees(pricing.registrationCharge),
    formattedAmount: formatRupees(pricing.amount),
    formattedRemaining: formatRupees(pricing.remainingFee),
  };
};
