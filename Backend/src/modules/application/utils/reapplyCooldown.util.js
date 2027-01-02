export const PREMIUM_REAPPLY_COOLDOWN_DAYS = 15;
export const PREMIUM_REAPPLY_COOLDOWN_MS =
  PREMIUM_REAPPLY_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;
export const REAPPLY_COOLDOWN_ERROR_CODE = "REAPPLY_COOLDOWN_ACTIVE";

const ONE_SECOND_MS = 1000;
const ONE_MINUTE_MS = 60 * ONE_SECOND_MS;
const ONE_HOUR_MS = 60 * ONE_MINUTE_MS;
const ONE_DAY_MS = 24 * ONE_HOUR_MS;

const UNIT_MS_MAP = Object.freeze({
  DAYS: ONE_DAY_MS,
  HOURS: ONE_HOUR_MS,
  MINUTES: ONE_MINUTE_MS,
});

export const toValidDate = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

export const normalizeReapplyCooldownConfig = (config = null) => {
  const rawVal = config?.value ?? config?.reapplyCooldownValue;
  const numVal = Number(rawVal);
  const value =
    rawVal !== null &&
    rawVal !== undefined &&
    rawVal !== "" &&
    Number.isFinite(numVal) &&
    numVal >= 0
      ? Math.floor(numVal)
      : PREMIUM_REAPPLY_COOLDOWN_DAYS;

  const rawUnit = String(
    config?.unit ?? config?.reapplyCooldownUnit ?? "DAYS",
  )
    .trim()
    .toUpperCase();
  const unit = Object.hasOwn(UNIT_MS_MAP, rawUnit) ? rawUnit : "DAYS";
  const unitMs = UNIT_MS_MAP[unit];

  return {
    value,
    unit,
    durationMs: value * unitMs,
  };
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
 * Evaluates whether a rejected Premium Opportunity application is currently in
 * its admin-configured cooldown window (days, hours, or minutes) or eligible for re-apply.
 */
export const evaluatePremiumReapplyState = (
  application,
  nowInput = new Date(),
  cooldownConfig = null,
) => {
  const { value, unit, durationMs } =
    normalizeReapplyCooldownConfig(cooldownConfig);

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
      hoursRemaining: 0,
      minutesRemaining: 0,
      secondsRemaining: 0,
      remainingMs: 0,
      cooldownValue: value,
      cooldownUnit: unit,
      cooldownDays: unit === "DAYS" ? value : Math.ceil(durationMs / ONE_DAY_MS),
    };
  }

  const rejectedAt = getLatestRejectedAt(application);
  if (!rejectedAt || durationMs === 0) {
    return {
      isRejected: true,
      inCooldown: false,
      canReapply: true,
      rejectedAt,
      reapplyAvailableAt: rejectedAt,
      daysRemaining: 0,
      hoursRemaining: 0,
      minutesRemaining: 0,
      secondsRemaining: 0,
      remainingMs: 0,
      cooldownValue: value,
      cooldownUnit: unit,
      cooldownDays: unit === "DAYS" ? value : Math.ceil(durationMs / ONE_DAY_MS),
    };
  }

  const now = toValidDate(nowInput) || new Date();
  const unlockAtMs = rejectedAt.getTime() + durationMs;
  const remainingMs = Math.max(0, unlockAtMs - now.getTime());
  const inCooldown = remainingMs > 0;
  const daysRemaining = inCooldown ? Math.ceil(remainingMs / ONE_DAY_MS) : 0;
  const hoursRemaining = inCooldown ? Math.ceil(remainingMs / ONE_HOUR_MS) : 0;
  const minutesRemaining = inCooldown
    ? Math.max(1, Math.ceil(remainingMs / ONE_MINUTE_MS))
    : 0;
  const secondsRemaining = inCooldown
    ? Math.max(1, Math.ceil(remainingMs / ONE_SECOND_MS))
    : 0;

  return {
    isRejected: true,
    inCooldown,
    canReapply: !inCooldown,
    rejectedAt,
    reapplyAvailableAt: new Date(unlockAtMs),
    daysRemaining,
    hoursRemaining,
    minutesRemaining,
    secondsRemaining,
    remainingMs,
    cooldownValue: value,
    cooldownUnit: unit,
    cooldownDays: unit === "DAYS" ? value : Math.ceil(durationMs / ONE_DAY_MS),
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

export const formatCooldownDateTime = (value) => {
  const date = toValidDate(value);
  if (!date) return "";
  const timeStr = date.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
  return `${timeStr} on ${formatCooldownDate(date)}`;
};

export const formatReapplyCooldownMessage = ({
  daysRemaining,
  hoursRemaining,
  minutesRemaining,
  secondsRemaining,
  remainingMs,
  cooldownUnit,
  reapplyAvailableAt,
}) => {
  const hasRemainingMs = typeof remainingMs === "number";

  if (hasRemainingMs && remainingMs < ONE_MINUTE_MS) {
    const secs = Math.max(1, Number(secondsRemaining) || 1);
    const secLabel = secs === 1 ? "second" : "seconds";
    return `Rejected — Re-apply available in ${secs} ${secLabel}.`;
  }

  const isMinuteRange =
    (hasRemainingMs && remainingMs < ONE_HOUR_MS) ||
    (cooldownUnit === "MINUTES" && (!hasRemainingMs || remainingMs < ONE_HOUR_MS));

  if (isMinuteRange) {
    const mins = Math.max(1, Number(minutesRemaining) || 1);
    const minLabel = mins === 1 ? "minute" : "minutes";
    const dtLabel = formatCooldownDateTime(reapplyAvailableAt);
    return dtLabel
      ? `Rejected — Re-apply available in ${mins} ${minLabel} (at ${dtLabel}).`
      : `Rejected — Re-apply available in ${mins} ${minLabel}.`;
  }

  const isHourRange =
    (hasRemainingMs && remainingMs < ONE_DAY_MS) ||
    (cooldownUnit === "HOURS" && Number(hoursRemaining) < 24);

  if (isHourRange) {
    const hrs = Math.max(1, Number(hoursRemaining) || 1);
    const hrLabel = hrs === 1 ? "hour" : "hours";
    const dtLabel = formatCooldownDateTime(reapplyAvailableAt);
    return dtLabel
      ? `Rejected — Re-apply available in ${hrs} ${hrLabel} (at ${dtLabel}).`
      : `Rejected — Re-apply available in ${hrs} ${hrLabel}.`;
  }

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
