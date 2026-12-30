export const PREMIUM_REAPPLY_COOLDOWN_DAYS = 15;
export const PREMIUM_REAPPLY_COOLDOWN_MS =
  PREMIUM_REAPPLY_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export const toValidDate = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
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
 * cooldown or unlocked for re-apply.
 */
export const evaluatePremiumReapplyState = (application, nowInput = new Date()) => {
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

export const formatReapplyCooldownDate = (value) => {
  const date = toValidDate(value);
  if (!date) return "";
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

export const formatReapplyCooldownLabel = ({
  daysRemaining,
  reapplyAvailableAt,
}) => {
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
