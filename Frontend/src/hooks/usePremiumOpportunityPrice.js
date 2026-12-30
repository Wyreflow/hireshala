import useProgramPricing from "./useProgramPricing";

export const formatRupees = (amount) => `₹${Number(amount).toLocaleString("en-IN")}`;

/**
 * The Premium Opportunities application fee & re-apply cooldown config set by admin,
 * kept up to date while the page is open. `amount` is null whenever the price is missing,
 * zero or switched off.
 */
export default function usePremiumOpportunityPrice() {
  const { premiumOpportunity, loading } = useProgramPricing();

  const price = Number(premiumOpportunity?.price);
  const isActive = premiumOpportunity ? premiumOpportunity.isActive !== false : false;
  const amount = isActive && Number.isFinite(price) && price > 0 ? price : null;

  const rawCooldownVal = Number(premiumOpportunity?.reapplyCooldownValue);
  const reapplyCooldownValue =
    premiumOpportunity?.reapplyCooldownValue !== null &&
    premiumOpportunity?.reapplyCooldownValue !== undefined &&
    Number.isFinite(rawCooldownVal) &&
    rawCooldownVal >= 0
      ? Math.floor(rawCooldownVal)
      : 15;
  const rawCooldownUnit = String(
    premiumOpportunity?.reapplyCooldownUnit || "DAYS"
  )
    .trim()
    .toUpperCase();
  const reapplyCooldownUnit = ["HOURS", "MINUTES"].includes(rawCooldownUnit)
    ? rawCooldownUnit
    : "DAYS";

  return {
    amount,
    formatted: amount === null ? "" : formatRupees(amount),
    isActive,
    loading: Boolean(loading),
    reapplyCooldownValue,
    reapplyCooldownUnit,
  };
}
