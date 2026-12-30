export const PREMIUM_REAPPLY_COOLDOWN_DAYS = 15;
export const PREMIUM_REAPPLY_COOLDOWN_MS =
  PREMIUM_REAPPLY_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;
export const REAPPLY_COOLDOWN_ERROR_CODE = "REAPPLY_COOLDOWN_ACTIVE";

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export const toValidDate = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

/**
 * Returns the timestamp of the latest HR/admin REJECTED status transition.
 */
export const getLatestRejectedAt = (application) => {
  if (!application || typeof application !== "object") return null;

  const history = Array.isArray(application.statusHistory)
    ? application.statusHistory
    : [];

  let latestRejected = null;
  for (const entry of history) {
    if (String(entry?.status || "").trim().toUpperCase() !== "REJECTED") continue;
    const changedAt = toValidDate(entry?.changedAt || entry?.updatedAt);
    if (!changedAt) continue;
    if (!latestRejected || changedAt.getTime() > latestRejected.getTime()) {
      latestRejected = changedAt;
    }
  }

  if (latestRejected) return latestRejected;

  if (String(application.status || "").trim().toUpperCase() === "REJECTED") {
    return toValidDate(application.rejectedAt) || toValidDate(application.updatedAt);
  }

  return null;
};

/**
 * Evaluates whether a rejected Premium Opportunity application is still inside
 * its 15-day cooldown window or eligible for re-application.
 */
export const evaluatePremiumReapplyState = (application, nowInput = new Date()) => {
  const isRejected =
    Boolean(application) &&
    String(application.status || "").trim().toUpperCase() === "REJECTED";

  if (!isRejected) {
    return {
      isRejected: false,
      inCooldown: false,
      canReapply: false,
      rejectedAt: null,
      reapplyAvailableAt: null,
      daysRemaining: 0,
      cooldownDays: PREMIUM_REAPPLY_COOLDOWN_DAYS,
    };
  }

  const rejectedAt = getLatestRejectedAt(application);
  if (!rejectedAt) {
    return {
      isRejected: true,
      inCooldown: false,
      canReapply: true,
      rejectedAt: null,
      reapplyAvailableAt: null,
      daysRemaining: 0,
      cooldownDays: PREMIUM_REAPPLY_COOLDOWN_DAYS,
    };
  }

  const now = toValidDate(nowInput) || new Date();
  const unlockAtMs = rejectedAt.getTime() + PREMIUM_REAPPLY_COOLDOWN_MS;
  const remainingMs = Math.max(0, unlockAtMs - now.getTime());
  const inCooldown = remainingMs > 0;
  const daysRemaining = inCooldown ? Math.ceil(remainingMs / ONE_DAY_MS) : 0;

  return {
    isRejected: true,
    inCooldown,
    canReapply: !inCooldown,
    rejectedAt,
    reapplyAvailableAt: new Date(unlockAtMs),
    daysRemaining,
    cooldownDays: PREMIUM_REAPPLY_COOLDOWN_DAYS,
  };
};

export const formatCooldownDate = (value) => {
  const date = toValidDate(value);
  if (!date) return "";
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

export const formatReapplyCooldownMessage = ({
  daysRemaining,
  reapplyAvailableAt,
}) => {
  const days = Math.max(1, Number(daysRemaining) || 1);
  const dayLabel = days === 1 ? "day" : "days";
  const dateLabel = formatCooldownDate(reapplyAvailableAt);
  return dateLabel
    ? `Rejected — Re-apply available in ${days} ${dayLabel} (on ${dateLabel}).`
    : `Rejected — Re-apply available in ${days} ${dayLabel}.`;
};

export const isPaymentAfterDate = (payment, afterDate) => {
  if (!payment) return false;
  const cutoff = toValidDate(afterDate);
  if (!cutoff) return true;
  const paidAt = toValidDate(payment.paymentDate) || toValidDate(payment.createdAt);
  if (!paidAt) return true;
  return paidAt.getTime() > cutoff.getTime();
};
