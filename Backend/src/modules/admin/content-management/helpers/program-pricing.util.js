export const DAY_MS = 86_400_000;

const parseFiniteNumber = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
};

/**
 * Resolves effective pricing details for a program at `now`.
 * When a discount is active (discountedPrice < actualPrice and not expired),
 * `effectivePrice` is `discountedPrice`; otherwise it reverts to `actualPrice`.
 */
export const resolveEffectiveProgramPricing = (program, now = new Date()) => {
  if (!program) return null;

  const actualPrice = parseFiniteNumber(program.price);
  const discountedPrice = parseFiniteNumber(program.discountedPrice);

  const rawDays = parseFiniteNumber(program.discountDurationDays);
  const discountDurationDays =
    rawDays !== null && Number.isInteger(rawDays) && rawDays >= 1 ? rawDays : null;

  const expiresAtDate = program.discountExpiresAt
    ? new Date(program.discountExpiresAt)
    : null;
  const hasValidExpiry =
    expiresAtDate instanceof Date && !Number.isNaN(expiresAtDate.getTime());

  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const isExpired = hasValidExpiry && nowMs >= expiresAtDate.getTime();

  const hasValidDiscountAmount =
    actualPrice !== null &&
    actualPrice > 0 &&
    discountedPrice !== null &&
    discountedPrice > 0 &&
    discountedPrice < actualPrice;

  const hasActiveDiscount = hasValidDiscountAmount && !isExpired;
  const discountPercentage = hasActiveDiscount
    ? Math.round(((actualPrice - discountedPrice) / actualPrice) * 100)
    : null;

  return {
    actualPrice,
    effectivePrice: hasActiveDiscount ? discountedPrice : actualPrice,
    discountedPrice: hasActiveDiscount ? discountedPrice : null,
    discountPercentage:
      hasActiveDiscount && discountPercentage >= 1 ? discountPercentage : null,
    discountDurationDays: hasActiveDiscount ? discountDurationDays : null,
    discountExpiresAt:
      hasActiveDiscount && hasValidExpiry ? expiresAtDate.toISOString() : null,
    hasActiveDiscount,
    isDiscountExpired: hasValidDiscountAmount && isExpired,
  };
};

/**
 * Formats a public pricing record so `price` always equals the active payable
 * amount while exposing `actualPrice` and `hasActiveDiscount` for UI strikethrough.
 */
export const formatPublicProgramPricing = (program, now = new Date()) => {
  const resolved = resolveEffectiveProgramPricing(program, now);
  if (!resolved) return program;

  const rawCooldown = parseFiniteNumber(program.reapplyCooldownValue);
  const reapplyCooldownValue =
    rawCooldown !== null && Number.isInteger(rawCooldown) && rawCooldown >= 0
      ? rawCooldown
      : 15;
  const rawUnit = String(program.reapplyCooldownUnit || "DAYS").trim().toUpperCase();
  const reapplyCooldownUnit = ["HOURS", "MINUTES"].includes(rawUnit)
    ? rawUnit
    : "DAYS";

  return {
    ...program,
    couponCelebrationEnabled: program.couponCelebrationEnabled !== false,
    reapplyCooldownValue,
    reapplyCooldownUnit,
    price: resolved.effectivePrice,
    actualPrice: resolved.actualPrice,
    discountedPrice: resolved.discountedPrice,
    discountPercentage: resolved.discountPercentage,
    discountDurationDays: resolved.discountDurationDays,
    discountExpiresAt: resolved.discountExpiresAt,
    hasActiveDiscount: resolved.hasActiveDiscount,
  };
};
