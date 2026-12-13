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

const buildPricing = (programFee, registrationCharge, amount) => {
  const isConfigured =
    programFee !== null &&
    registrationCharge !== null &&
    amount !== null &&
    registrationCharge <= programFee;

  if (!isConfigured) {
    return {
      programFee: null,
      registrationCharge: null,
      amount: null,
      remainingFee: null,
      isConfigured: false,
    };
  }

  return {
    programFee,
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
  const programFee = toPositiveAmount(programData?.price);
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

  return buildPricing(programFee, registrationCharge, amount);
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

  return {
    ...buildPricing(programFee, registrationCharge, amount),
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
      formattedReg: emptyValue,
      formattedAmount: emptyValue,
      formattedRemaining: emptyValue,
    };
  }

  return {
    formattedTotal: formatRupees(pricing.programFee),
    formattedReg: formatRupees(pricing.registrationCharge),
    formattedAmount: formatRupees(pricing.amount),
    formattedRemaining: formatRupees(pricing.remainingFee),
  };
};
