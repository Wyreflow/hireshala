export const PREMIUM_REAPPLY_COOLDOWN_DAYS = 15;
export const PREMIUM_REAPPLY_COOLDOWN_MS =
  PREMIUM_REAPPLY_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;

const ONE_SECOND_MS = 1000;
const ONE_MINUTE_MS = 60 * ONE_SECOND_MS;
const ONE_HOUR_MS = 60 * ONE_MINUTE_MS;
const ONE_DAY_MS = 24 * ONE_HOUR_MS;

const UNIT_MS_MAP = {
  DAYS: ONE_DAY_MS,
  HOURS: ONE_HOUR_MS,
  MINUTES: ONE_MINUTE_MS,
};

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
    config?.unit ?? config?.reapplyCooldownUnit ?? "DAYS"
  )
    .trim()
    .toUpperCase();
  const unit = Object.prototype.hasOwnProperty.call(UNIT_MS_MAP, rawUnit)
    ? rawUnit
    : "DAYS";
  const unitMs = UNIT_MS_MAP[unit];

  return {
    value,
    unit,
    durationMs: value * unitMs,
  };
};

/**
 * Finds the most recent REJECTED transition timestamp from an application record.
 */
export const getLatestRejectedAt = (application) => {
  if (!application || typeof application !== "object") return null;

  const history = Array.isArray(application.statusHistory)
    ? application.statusHistory
    : Array.isArray(application.rawApplication?.statusHistory)
      ? application.rawApplication.statusHistory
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

  const currentStatus = String(
    application.status || application.rawApplication?.status || ""
  )
    .trim()
    .toUpperCase();

  if (currentStatus === "REJECTED") {
    return (
      toValidDate(application.rejectedAt || application.rawApplication?.rejectedAt) ||
      toValidDate(application.updatedAt || application.rawApplication?.updatedAt)
    );
  }

  return null;
};

/**
 * Evaluates whether a rejected Premium Opportunity application is currently in
 * cooldown or unlocked for re-apply based on admin-configured days or hours.
 */
export const evaluatePremiumReapplyState = (
  application,
  nowInput = new Date(),
  cooldownConfig = null
) => {
  const { value, unit, durationMs } =
    normalizeReapplyCooldownConfig(cooldownConfig);

  const currentStatus = String(
    application?.status || application?.rawApplication?.status || ""
  )
    .trim()
    .toUpperCase();
  const isRejected = Boolean(application) && currentStatus === "REJECTED";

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
  const minutesRemaining = inCooldown ? Math.ceil(remainingMs / ONE_MINUTE_MS) : 0;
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

export const formatReapplyCooldownDate = (value) => {
  const date = toValidDate(value);
  if (!date) return "";
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

export const formatReapplyCooldownDateTime = (value) => {
  const date = toValidDate(value);
  if (!date) return "";
  const timeStr = date.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
  return `${timeStr} on ${formatReapplyCooldownDate(date)}`;
};

export const formatReapplyCooldownShortUnit = (state = {}) => {
  const {
    remainingMs,
    daysRemaining,
    hoursRemaining,
    minutesRemaining,
    secondsRemaining,
    cooldownUnit,
  } = state || {};
  const isSubDay =
    (typeof remainingMs === "number" && remainingMs < ONE_DAY_MS) ||
    cooldownUnit === "MINUTES" ||
    (cooldownUnit === "HOURS" && Number(hoursRemaining) < 24);

  if (isSubDay) {
    if (typeof remainingMs === "number" && remainingMs < ONE_MINUTE_MS) {
      return `${Math.max(1, Number(secondsRemaining) || 1)}s`;
    }
    if (
      (typeof remainingMs === "number" && remainingMs < ONE_HOUR_MS) ||
      cooldownUnit === "MINUTES"
    ) {
      return `${Math.max(1, Number(minutesRemaining) || 1)}m`;
    }
    return `${Math.max(1, Number(hoursRemaining) || 1)}h`;
  }
  return `${Math.max(1, Number(daysRemaining) || 1)}d`;
};

export const formatReapplyCooldownLabel = (state = {}) => {
  const {
    daysRemaining,
    hoursRemaining,
    minutesRemaining,
    secondsRemaining,
    remainingMs,
    cooldownUnit,
    reapplyAvailableAt,
  } = state || {};

  const isSubDay =
    (typeof remainingMs === "number" && remainingMs < ONE_DAY_MS) ||
    cooldownUnit === "MINUTES" ||
    (cooldownUnit === "HOURS" && Number(hoursRemaining) < 24);

  if (isSubDay) {
    if (typeof remainingMs === "number" && remainingMs < ONE_MINUTE_MS) {
      const secs = Math.max(1, Number(secondsRemaining) || 1);
      const secLabel = secs === 1 ? "second" : "seconds";
      return `Rejected — Re-apply available in ${secs} ${secLabel}`;
    }
    if (
      (typeof remainingMs === "number" && remainingMs < ONE_HOUR_MS) ||
      cooldownUnit === "MINUTES"
    ) {
      const mins = Math.max(1, Number(minutesRemaining) || 1);
      const minLabel = mins === 1 ? "minute" : "minutes";
      return `Rejected — Re-apply available in ${mins} ${minLabel}`;
    }
    const hrs = Math.max(1, Number(hoursRemaining) || 1);
    const hrLabel = hrs === 1 ? "hour" : "hours";
    const dtLabel = formatReapplyCooldownDateTime(reapplyAvailableAt);
    return dtLabel
      ? `Rejected — Re-apply available in ${hrs} ${hrLabel} (at ${dtLabel})`
      : `Rejected — Re-apply available in ${hrs} ${hrLabel}`;
  }

  const days = Math.max(1, Number(daysRemaining) || 1);
  const dayLabel = days === 1 ? "day" : "days";
  const dateStr = formatReapplyCooldownDate(reapplyAvailableAt);
  return dateStr
    ? `Rejected — Re-apply available in ${days} ${dayLabel} (on ${dateStr})`
    : `Rejected — Re-apply available in ${days} ${dayLabel}`;
};

export const isOpportunityClosedForReapply = (application, fallbackOpp = null) => {
  const opp =
    fallbackOpp ||
    application?.jobId ||
    application?.internshipId ||
    application?.rawApplication?.jobId ||
    application?.rawApplication?.internshipId ||
    null;

  if (!opp || typeof opp !== "object") {
    const oppStatus = String(application?.opportunityStatus || "")
      .trim()
      .toUpperCase();
    return Boolean(oppStatus && oppStatus !== "PUBLISHED");
  }

  if (opp.isDeleted === true || opp.deletedAt || opp.isActive === false) {
    return true;
  }

  const oppStatus = String(opp.status || application?.opportunityStatus || "")
    .trim()
    .toUpperCase();
  if (oppStatus && oppStatus !== "PUBLISHED") {
    return true;
  }

  const deadline = toValidDate(
    opp.applicationEndDate || opp.applicationDeadline || opp.deadline
  );
  if (deadline && deadline.getTime() < Date.now()) {
    return true;
  }

  return false;
};

export const getNextCooldownTickDelayMs = (remainingMs) => {
  if (
    typeof remainingMs !== "number" ||
    !Number.isFinite(remainingMs) ||
    remainingMs <= 0
  ) {
    return null;
  }
  if (remainingMs <= 2 * ONE_MINUTE_MS) {
    return Math.min(ONE_SECOND_MS, remainingMs + 50);
  }
  if (remainingMs <= 2 * ONE_HOUR_MS) {
    const msUntilSub2m = remainingMs - 2 * ONE_MINUTE_MS;
    return Math.min(15 * ONE_SECOND_MS, msUntilSub2m + 50);
  }
  if (remainingMs <= ONE_DAY_MS) {
    const msUntil2h = remainingMs - 2 * ONE_HOUR_MS;
    return Math.min(ONE_MINUTE_MS, msUntil2h + 50);
  }
  const msUntil1d = remainingMs - ONE_DAY_MS;
  return Math.min(ONE_HOUR_MS, msUntil1d + 50);
};

export const getCooldownUnlockTimestampMs = (
  application,
  cooldownConfig = null
) => {
  if (!application || typeof application !== "object") return null;
  const currentStatus = String(
    application.status || application.rawApplication?.status || ""
  )
    .trim()
    .toUpperCase();
  if (currentStatus !== "REJECTED") return null;
  const { durationMs } = normalizeReapplyCooldownConfig(cooldownConfig);
  if (durationMs <= 0) return null;
  const rejectedAt = getLatestRejectedAt(application);
  if (!rejectedAt) return null;
  return rejectedAt.getTime() + durationMs;
};

export const getLiveQuoteCooldownState = (quote, nowMs = Date.now()) => {
  if (!quote || typeof quote !== "object") return quote;
  if (!quote.inCooldown || !quote.reapplyAvailableAt) return quote;
  const unlockAt = toValidDate(quote.reapplyAvailableAt);
  if (!unlockAt) return quote;
  const remainingMs = unlockAt.getTime() - nowMs;
  if (remainingMs <= 0) {
    return quote;
  }
  return {
    ...quote,
    remainingMs,
    daysRemaining: Math.ceil(remainingMs / ONE_DAY_MS),
    hoursRemaining: Math.ceil(remainingMs / ONE_HOUR_MS),
    minutesRemaining: Math.ceil(remainingMs / ONE_MINUTE_MS),
    secondsRemaining: Math.max(1, Math.ceil(remainingMs / ONE_SECOND_MS)),
  };
};
