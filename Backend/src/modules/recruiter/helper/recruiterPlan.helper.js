import mongoose from "mongoose";
import ApiError from "../../../utils/apiError.util.js";

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/**
 * Convert a Date or ISO string to YYYY-MM-DD format.
 */
export function toIsoDateString(val) {
  if (!val) return "";
  const d = val instanceof Date ? val : new Date(val);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

/**
 * Format a Date or YYYY-MM-DD string as "DD Mon YYYY" (or "NA").
 */
export function formatDateReadable(val) {
  const iso = toIsoDateString(val);
  if (!iso) return "NA";
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  const [year, monthStr, day] = parts;
  const month = MONTH_NAMES[Number.parseInt(monthStr, 10) - 1] || monthStr;
  return `${day} ${month} ${year}`;
}

function resolveDisabledPlan() {
  return {
    planType: "Disabled",
    monthlyLimit: 0,
    applicationLimit: 0,
    isUnlimitedApplications: false,
    isQuotaDisabled: true,
    disabledNote: "Disabled for recruiter",
    applicationLimitText: "0 / Disabled",
    customValidityText: "NA",
    customStatusText: "NA",
    effectiveCustomStatus: null,
  };
}

function resolveDefaultPlan(freePricing) {
  if (freePricing && freePricing.isActive === false) {
    return {
      planType: "Default",
      monthlyLimit: 0,
      applicationLimit: 0,
      isUnlimitedApplications: false,
      isQuotaDisabled: true,
      disabledNote:
        freePricing.disabledDescription ||
        "Free job posting is currently unavailable.",
      applicationLimitText: "0 / Unavailable",
      customValidityText: "NA",
      customStatusText: "NA",
      effectiveCustomStatus: null,
    };
  }

  const defaultFreeLimit = freePricing?.jobPostsPerMonth ?? 5;
  const defaultAppLimit = freePricing?.applicationsPerJob ?? 50;

  return {
    planType: "Default",
    monthlyLimit: defaultFreeLimit,
    applicationLimit: defaultAppLimit,
    isUnlimitedApplications: false,
    isQuotaDisabled: false,
    disabledNote: "",
    applicationLimitText: `${defaultAppLimit} / job`,
    customValidityText: "NA",
    customStatusText: "NA",
    effectiveCustomStatus: null,
  };
}

function computeEffectiveCustomStatus(cfg, now) {
  const status = cfg.customStatus || "Active";
  if (status !== "Active") {
    return status;
  }

  if (cfg.customValidFrom) {
    const validFromStart = new Date(cfg.customValidFrom);
    validFromStart.setUTCHours(0, 0, 0, 0);
    if (now < validFromStart) {
      return "Inactive";
    }
  }

  if (cfg.customValidTo) {
    const validToEnd = new Date(cfg.customValidTo);
    validToEnd.setUTCHours(23, 59, 59, 999);
    if (now > validToEnd) {
      return "Expired";
    }
  }

  return "Active";
}

function getCustomDisabledNote(effectiveStatus) {
  if (effectiveStatus === "Expired") return "Custom plan expired";
  if (effectiveStatus === "Inactive") return "Custom plan inactive";
  return "";
}

function resolveCustomPlan(cfg, now) {
  const effectiveStatus = computeEffectiveCustomStatus(cfg, now);
  const isActiveCustom = effectiveStatus === "Active";
  const isUnlimited = cfg.customAppLimitType === "Unlimited";
  const appNum = Number(cfg.customAppLimitNumber) || 100;
  const freeLimit = Number(cfg.customFreeLimit) || 10;

  const validFromIso = toIsoDateString(cfg.customValidFrom);
  const validToIso = toIsoDateString(cfg.customValidTo);
  const validityText =
    validFromIso && validToIso
      ? `${formatDateReadable(validFromIso)} - ${formatDateReadable(validToIso)}`
      : "NA";

  const activeAppText = isUnlimited
    ? "Unlimited"
    : `${appNum.toLocaleString("en-IN")} / job`;

  let applicationLimit = 0;
  if (isActiveCustom) {
    applicationLimit = isUnlimited ? null : appNum;
  }

  return {
    planType: "Custom",
    monthlyLimit: isActiveCustom ? freeLimit : 0,
    applicationLimit,
    isUnlimitedApplications: isActiveCustom && isUnlimited,
    isQuotaDisabled: !isActiveCustom,
    disabledNote: getCustomDisabledNote(effectiveStatus),
    applicationLimitText: isActiveCustom
      ? activeAppText
      : `Paused (${effectiveStatus})`,
    customValidityText: validityText,
    customStatusText: effectiveStatus,
    effectiveCustomStatus: effectiveStatus,
  };
}

/**
 * Compute the effective recruiter plan, monthly free job limit, per-job
 * application cap, validity text, and status from a Recruiter document
 * and the global FREE_JOB_POST PricingModel.
 *
 * @param {Object} recruiter - Recruiter document or plain object
 * @param {Object|null} freePricing - PricingModel for FREE_JOB_POST
 * @param {Date} [now=new Date()]
 */
export function getEffectiveRecruiterPlan(
  recruiter,
  freePricing,
  now = new Date()
) {
  const cfg = recruiter?.planConfig || {};
  const planType = cfg.planType || "Default";

  if (planType === "Disabled") {
    return resolveDisabledPlan();
  }

  if (planType === "Custom") {
    return resolveCustomPlan(cfg, now);
  }

  return resolveDefaultPlan(freePricing);
}

/**
 * Enforce monthly free posting quota for non-admin-managed recruiters.
 * Shared across Job and Internship creation flows.
 */
export async function assertMonthlyFreeLimitNotReached({
  recruiter,
  freePricing,
  usedCount,
}) {
  const effPlan = getEffectiveRecruiterPlan(recruiter, freePricing);

  if (effPlan.isQuotaDisabled) {
    const msg =
      effPlan.planType === "Disabled"
        ? "Free job posting is disabled for your account. Please choose the Starter plan to post this opportunity."
        : effPlan.planType === "Default"
        ? effPlan.disabledNote ||
          "Free job posting is currently unavailable. Please choose the Starter plan to post this opportunity."
        : `Your custom free posting plan is currently ${effPlan.customStatusText.toLowerCase()}. Please choose the Starter plan or contact admin.`;
    throw new ApiError(403, msg);
  }

  const freeLimit = effPlan.monthlyLimit;
  if (usedCount >= freeLimit) {
    throw new ApiError(
      403,
      `Monthly free posting limit reached (${freeLimit}/${freeLimit}). Please choose the Starter plan to post this opportunity.`
    );
  }
}

export async function assertStarterServiceAvailable(PricingModel) {
  if (
    mongoose.connection?.readyState !== 1 &&
    PricingModel?.findOne === mongoose.Model.findOne
  ) {
    return null;
  }

  const pricing =
    (await PricingModel.findOne({ key: "JOB_POSTING" }).lean()) ||
    (await PricingModel.findOne({ key: "PAID_JOB_POST" }).lean());

  if (pricing && pricing.isActive === false) {
    throw new ApiError(
      403,
      pricing.disabledDescription ||
        "Starter job posting is currently unavailable.",
      "SERVICE_UNAVAILABLE"
    );
  }
  return pricing;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function resolveFreePostLiveDurationDays(freePricing) {
  const raw = Number(freePricing?.postLiveDuration);
  if (Number.isFinite(raw) && raw > 0) {
    return Math.trunc(raw);
  }
  return 30;
}

export async function loadFreePricingSafely(PricingModel) {
  if (
    mongoose.connection?.readyState !== 1 &&
    PricingModel?.findOne === mongoose.Model.findOne
  ) {
    return null;
  }
  return PricingModel.findOne({ key: "FREE_JOB_POST" }).lean();
}

/**
 * Enforces that a free-plan opportunity's application deadline does not exceed
 * the admin-configured `postLiveDuration` (in days) from today.
 */
export function assertFreeDeadlineWithinLimit({
  deadline,
  freePricing,
  now = new Date(),
}) {
  if (!deadline) return;
  const parsed = new Date(deadline);
  if (Number.isNaN(parsed.getTime())) return;

  const maxDays = resolveFreePostLiveDurationDays(freePricing);
  const istToday = new Date(now.getTime() + IST_OFFSET_MS);
  const maxDate = new Date(
    Date.UTC(
      istToday.getUTCFullYear(),
      istToday.getUTCMonth(),
      istToday.getUTCDate() + maxDays,
      23,
      59,
      59,
      999
    )
  );

  if (parsed.getTime() > maxDate.getTime()) {
    throw new ApiError(
      400,
      `Free plan application deadline cannot exceed ${maxDays} days from today.`
    );
  }
}

export async function loadPaidPricingSafely(PricingModel) {
  if (
    mongoose.connection?.readyState !== 1 &&
    PricingModel?.findOne === mongoose.Model.findOne
  ) {
    return null;
  }
  return (
    (await PricingModel.findOne({ key: "JOB_POSTING" }).lean()) ||
    (await PricingModel.findOne({ key: "PAID_JOB_POST" }).lean())
  );
}

export async function loadDefaultPaidVisibilityDays(PricingModel) {
  const { resolvePaidVisibilityDays } = await import(
    "../../../helpers/opportunityExpiry.helper.js"
  );
  const paidPricing = await loadPaidPricingSafely(PricingModel);
  return resolvePaidVisibilityDays(paidPricing, null);
}

const parseDeadlineInIst = (newDeadline) => {
  if (!newDeadline) return { parsed: null, isDateOnly: false };
  if (typeof newDeadline === "string" && /^\d{4}-\d{2}-\d{2}$/.test(newDeadline.trim())) {
    const [y, m, d] = newDeadline.trim().split("-").map(Number);
    const endOfIstDayMs = Date.UTC(y, m - 1, d, 23, 59, 59, 999) - IST_OFFSET_MS;
    return { parsed: new Date(endOfIstDayMs), isDateOnly: true };
  }
  const parsed = new Date(newDeadline);
  return { parsed: Number.isNaN(parsed.getTime()) ? null : parsed, isDateOnly: false };
};

/**
 * Validates that a paid job/internship being reopened still has remaining
 * paid visibility days and that the new deadline falls within that window.
 */
export async function assertPaidReopenDeadlineWithinWindow({
  record,
  newDeadline,
  paidPricing,
  now = new Date(),
}) {
  const {
    resolvePaidVisibilityDays,
    resolvePaidExpiresAt,
    getRemainingPaidDays,
  } = await import("../../../helpers/opportunityExpiry.helper.js");

  const visibilityDays = resolvePaidVisibilityDays(paidPricing, record);
  const paidExpiresAt = resolvePaidExpiresAt(record, visibilityDays);
  const remainingDays = getRemainingPaidDays(record, visibilityDays, now);

  if (paidExpiresAt && remainingDays <= 0) {
    throw new ApiError(
      400,
      "Paid visibility window has expired. No remaining days left to reopen."
    );
  }

  const { parsed: rawParsedDeadline, isDateOnly } = parseDeadlineInIst(newDeadline);
  if (!rawParsedDeadline) {
    throw new ApiError(
      400,
      "Please provide a future application deadline to reopen this opportunity."
    );
  }

  let parsedDeadline = rawParsedDeadline;

  if (paidExpiresAt) {
    const expiresIst = new Date(paidExpiresAt.getTime() + IST_OFFSET_MS);
    const expiresEndOfIstDayMs =
      Date.UTC(
        expiresIst.getUTCFullYear(),
        expiresIst.getUTCMonth(),
        expiresIst.getUTCDate(),
        23,
        59,
        59,
        999
      ) - IST_OFFSET_MS;

    if (parsedDeadline.getTime() > expiresEndOfIstDayMs) {
      throw new ApiError(
        400,
        `Application deadline cannot exceed the remaining ${remainingDays} ${
          remainingDays === 1 ? "day" : "days"
        } of your paid visibility window.`
      );
    }

    // Cap date-only deadlines on the expiry day to the exact paidExpiresAt timestamp.
    if (isDateOnly && parsedDeadline.getTime() > paidExpiresAt.getTime()) {
      parsedDeadline = new Date(paidExpiresAt.getTime());
    }
  }

  if (parsedDeadline.getTime() <= now.getTime()) {
    throw new ApiError(
      400,
      "Please provide a future application deadline to reopen this opportunity."
    );
  }

  return { visibilityDays, paidExpiresAt, remainingDays, parsedDeadline };
}

export function buildReopenHistoryEntry({
  record,
  newDeadline,
  deadlineField,
  role = "RECRUITER",
  userId = null,
  now = new Date(),
}) {
  return {
    closedAt: record?.closedAt || (record?.[deadlineField] ? new Date(record[deadlineField]) : null),
    reopenedAt: now,
    reopenedByRole: role,
    reopenedById: userId || null,
    previousDeadline: record?.[deadlineField] ? new Date(record[deadlineField]) : null,
    newDeadline: newDeadline ? new Date(newDeadline) : null,
  };
}
