const DAY_MS = 86_400_000;

const EMPTY_PRICING_DISPLAY = Object.freeze({
  hasActiveDiscount: false,
  effectivePrice: null,
  actualPrice: null,
  discountedPrice: null,
  discountPercentage: null,
  discountDurationDays: null,
  discountExpiresAt: null,
  discountDaysLeft: null,
});

const parseFiniteNumber = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
};

/**
 * Computes rounded integer discount percentage when `discounted < actual`, else null.
 */
export const computeDiscountPercentage = (actual, discounted) => {
  const actualNum = parseFiniteNumber(actual);
  const discountedNum = parseFiniteNumber(discounted);
  if (
    actualNum === null ||
    actualNum <= 0 ||
    discountedNum === null ||
    discountedNum <= 0 ||
    discountedNum >= actualNum
  ) {
    return null;
  }
  const pct = Math.round(((actualNum - discountedNum) / actualNum) * 100);
  return pct >= 1 ? pct : null;
};

/**
 * Formats an INR (or other currency) numeric amount cleanly.
 */
export const formatProgramCurrency = (amount, currency = "INR") => {
  const numericPrice = parseFiniteNumber(amount);
  if (numericPrice === null) return "Price not configured";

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

/**
 * Resolves the active display price and optional crossed-out actual price for a
 * program record. Handles both server-resolved fields (`actualPrice`,
 * `hasActiveDiscount`) and raw/expired discount timestamps client-side so an
 * expired offer reverts immediately to the actual price.
 */
export const resolveInternshipPriceDisplay = (program, now = new Date()) => {
  if (!program) return { ...EMPTY_PRICING_DISPLAY };

  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const expiresAtDate = program.discountExpiresAt
    ? new Date(program.discountExpiresAt)
    : null;
  const hasValidExpiry =
    expiresAtDate instanceof Date && !Number.isNaN(expiresAtDate.getTime());
  const isExpired = hasValidExpiry && nowMs >= expiresAtDate.getTime();

  const actualCandidate = parseFiniteNumber(program.actualPrice ?? program.price);
  const discountedCandidate = parseFiniteNumber(program.discountedPrice);
  const priceField = parseFiniteNumber(program.price);

  const hasValidDiscount =
    actualCandidate !== null &&
    actualCandidate > 0 &&
    discountedCandidate !== null &&
    discountedCandidate > 0 &&
    discountedCandidate < actualCandidate &&
    !isExpired &&
    program.hasActiveDiscount !== false;

  if (hasValidDiscount) {
    const discountDaysLeft = hasValidExpiry
      ? Math.max(1, Math.ceil((expiresAtDate.getTime() - nowMs) / DAY_MS))
      : null;

    return {
      hasActiveDiscount: true,
      effectivePrice: discountedCandidate,
      actualPrice: actualCandidate,
      discountedPrice: discountedCandidate,
      discountPercentage: computeDiscountPercentage(actualCandidate, discountedCandidate),
      discountDurationDays: parseFiniteNumber(program.discountDurationDays),
      discountExpiresAt: hasValidExpiry ? expiresAtDate.toISOString() : null,
      discountDaysLeft,
    };
  }

  // If a server-resolved discount expired while cached in memory, fall back to `actualPrice`.
  const revertedPrice =
    isExpired && actualCandidate !== null ? actualCandidate : priceField;

  return {
    ...EMPTY_PRICING_DISPLAY,
    effectivePrice: revertedPrice,
    actualPrice: revertedPrice,
  };
};

/**
 * Formats a discount percentage badge label (e.g. "40% OFF").
 */
export const formatDiscountPercentage = (discountPercentage) => {
  const pct = parseFiniteNumber(discountPercentage);
  if (pct === null || pct < 1) return null;
  return `${pct}% OFF`;
};

/**
 * Formats the remaining offer days into a concise human-readable label.
 */
export const formatOfferDaysLeft = (daysLeft) => {
  const days = parseFiniteNumber(daysLeft);
  if (days === null || days < 1) return null;
  return days === 1 ? "Offer ends in 1 day" : `Offer ends in ${days} days`;
};

/**
 * Builds ready-to-render formatted pricing strings and offer badges for any
 * Internship Program view, eliminating repeated formatting logic across components.
 */
export const getInternshipPricingView = (program, fallbackPrice = null) => {
  const pricingInfo = resolveInternshipPriceDisplay(program);
  const currency = program?.currency || "INR";

  const formattedPrice =
    pricingInfo.effectivePrice != null
      ? formatProgramCurrency(pricingInfo.effectivePrice, currency)
      : fallbackPrice;

  const formattedActualPrice =
    pricingInfo.hasActiveDiscount && pricingInfo.actualPrice != null
      ? formatProgramCurrency(pricingInfo.actualPrice, currency)
      : null;

  return {
    pricingInfo,
    formattedPrice,
    formattedActualPrice,
    discountPctLabel: pricingInfo.hasActiveDiscount
      ? formatDiscountPercentage(pricingInfo.discountPercentage)
      : null,
    offerDaysLabel: pricingInfo.hasActiveDiscount
      ? formatOfferDaysLeft(pricingInfo.discountDaysLeft)
      : null,
  };
};
