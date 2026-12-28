const DAY_MS = 86_400_000;

const parseFiniteNumber = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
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
  if (!program) {
    return {
      hasActiveDiscount: false,
      effectivePrice: null,
      actualPrice: null,
      discountedPrice: null,
      discountDurationDays: null,
      discountExpiresAt: null,
    };
  }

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
    const rawPct = Math.round(
      ((actualCandidate - discountedCandidate) / actualCandidate) * 100
    );
    const discountPercentage = rawPct >= 1 ? rawPct : null;

    return {
      hasActiveDiscount: true,
      effectivePrice: discountedCandidate,
      actualPrice: actualCandidate,
      discountedPrice: discountedCandidate,
      discountPercentage,
      discountDurationDays: parseFiniteNumber(program.discountDurationDays),
      discountExpiresAt: hasValidExpiry ? expiresAtDate.toISOString() : null,
      discountDaysLeft,
    };
  }

  // If a server-resolved discount expired while cached in memory, fall back to `actualPrice`.
  const revertedPrice =
    isExpired && actualCandidate !== null ? actualCandidate : priceField;

  return {
    hasActiveDiscount: false,
    effectivePrice: revertedPrice,
    actualPrice: revertedPrice,
    discountedPrice: null,
    discountPercentage: null,
    discountDurationDays: null,
    discountExpiresAt: null,
    discountDaysLeft: null,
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
