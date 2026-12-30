import env from "../../../config/env.config.js";
import paymentService from "../../payment/services/payment.service.js";
import paymentRepository from "../../payment/repositories/payment.repository.js";
import {
  PAYMENT_MODULES,
  PAYMENT_STATUSES,
} from "../../payment/models/payment.model.js";
import PricingModel, {
  PRICING_KEYS,
} from "../../admin/content-management/models/pricing-model.model.js";
import { JOB_STATUS, JOB_POSTED_BY_TYPES } from "../../job/models/job.model.js";
import {
  INTERNSHIP_STATUS,
  INTERNSHIP_POSTED_BY_TYPES,
} from "../../internship/models/internship.model.js";
import { findJobById } from "../../job/repositories/job.repository.js";
import { findInternshipById } from "../../internship/repositories/internship.repository.js";
import applicationRepository from "../../application/repositories/application.repository.js";
import { findCandidateByUserId } from "../../candidate/repositories/candidate.repository.js";
import { calculateProfileCompletion } from "../../candidate/helper/profileCompletion.helper.js";
import { PROFILE_INCOMPLETE_MESSAGE } from "../../../middlewares/requireCompletedCandidateProfile.middleware.js";
import {
  evaluatePremiumReapplyState,
  formatReapplyCooldownMessage,
  isPaymentAfterDate,
  REAPPLY_COOLDOWN_ERROR_CODE,
} from "../../application/utils/reapplyCooldown.util.js";
import ApiError from "../../../utils/apiError.util.js";

// A premium application fee is stored as a payment of module "Job" or "Internship"
// (referenceId = that job/internship id), made by the candidate's own user id.
const moduleTypeFor = (opportunityType) =>
  opportunityType === "JOB" ? PAYMENT_MODULES.JOB : PAYMENT_MODULES.INTERNSHIP;

const isManagedType = (type, postedByType) => {
  const norm = String(postedByType || "").toUpperCase();
  return (
    norm === JOB_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA ||
    norm === INTERNSHIP_POSTED_BY_TYPES.MANAGED_BY_HIRESHALA ||
    norm.includes("MANAGED")
  );
};

/**
 * Loads the job/internship and checks it can still be applied to.
 * Returns { opportunity, isManaged }.
 */
const loadOpportunity = async (opportunityType, opportunityId) => {
  const isJob = opportunityType === "JOB";
  const opportunity = isJob
    ? await findJobById(opportunityId)
    : await findInternshipById(opportunityId);

  if (!opportunity) {
    throw new ApiError(404, "Opportunity not found.");
  }

  const publishedStatus = isJob ? JOB_STATUS.PUBLISHED : INTERNSHIP_STATUS.PUBLISHED;
  if (opportunity.status !== publishedStatus || opportunity.isActive === false) {
    throw new ApiError(400, "This opportunity is no longer accepting applications.");
  }

  const deadline = isJob ? opportunity.applicationEndDate : opportunity.applicationDeadline;
  if (deadline && new Date(deadline).getTime() < Date.now()) {
    throw new ApiError(400, "The application deadline for this opportunity has passed.");
  }

  return {
    opportunity,
    isManaged: isManagedType(opportunityType, opportunity.postedByType),
  };
};

/** The fee comes from the admin-managed pricing record, with a default fallback if unseeded. */


const getApplicationFee = async () => {
  let pricing;

  try {
    pricing = await PricingModel.findOne({
      key: PRICING_KEYS.PREMIUM_OPPORTUNITY,
      isActive: true,
    }).lean();
  } catch (error) {
    throw new ApiError(
      503,
      "Premium opportunity pricing is temporarily unavailable.",
      "PRICING_UNAVAILABLE"
    );
  }

  if (
    !pricing ||
    !Number.isFinite(Number(pricing.price)) ||
    Number(pricing.price) <= 0
  ) {
    throw new ApiError(
      503,
      "Premium opportunity pricing is not configured.",
      "PRICING_NOT_CONFIGURED"
    );
  }

  return {
    amount: Number(pricing.price),
    currency: pricing.currency || "INR",
  };
};

const getReapplyCooldownConfig = async () => {
  try {
    const pricing = await PricingModel.findOne({
      key: PRICING_KEYS.PREMIUM_OPPORTUNITY,
    }).lean();
    if (!pricing) return { value: 15, unit: "DAYS" };
    return {
      value: pricing.reapplyCooldownValue ?? 15,
      unit: pricing.reapplyCooldownUnit || "DAYS",
    };
  } catch {
    return { value: 15, unit: "DAYS" };
  }
};

const findExistingApplication = (userId, opportunityType, opportunityId) =>
  applicationRepository.findExistingApplication({
    candidateId: userId,
    applicationType: opportunityType,
    jobId: opportunityType === "JOB" ? opportunityId : undefined,
    internshipId: opportunityType === "INTERNSHIP" ? opportunityId : undefined,
  });

const findPaidRecord = async (userId, opportunityType, opportunity, afterDate = null) => {
  const query = {
    userId,
    moduleType: moduleTypeFor(opportunityType),
    referenceId: opportunity._id,
  };
  if (afterDate) {
    query.afterDate = afterDate;
  }
  const paid = await paymentRepository.findSuccessfulPayment(query);
  if (!paid) return null;
  if (afterDate && !isPaymentAfterDate(paid, afterDate)) {
    return null;
  }
  return paid;
};

/* -------------------------------------------------------------------------- */
/*  GET quote: what the candidate will be charged (no side effects)           */
/* -------------------------------------------------------------------------- */
const getPaymentQuote = async (userId, { opportunityType, opportunityId }) => {
  const { opportunity, isManaged } = await loadOpportunity(opportunityType, opportunityId);

  if (!isManaged) {
    return { paymentRequired: false };
  }

  const [{ amount, currency }, application] = await Promise.all([
    getApplicationFee(),
    findExistingApplication(userId, opportunityType, opportunityId),
  ]);

  const isApplicationRejected =
    Boolean(application) &&
    String(application.status || "").trim().toUpperCase() === "REJECTED";
  const cooldownConfig = isApplicationRejected
    ? await getReapplyCooldownConfig()
    : null;
  const reapplyState = application
    ? evaluatePremiumReapplyState(application, new Date(), cooldownConfig)
    : null;
  const paidCutoff = reapplyState?.isRejected ? reapplyState.rejectedAt : null;
  const paid = await findPaidRecord(userId, opportunityType, opportunity, paidCutoff);

  if (reapplyState?.isRejected) {
    return {
      paymentRequired: true,
      amount,
      currency,
      alreadyPaid: Boolean(paid),
      alreadyApplied: false,
      isRejected: true,
      inCooldown: reapplyState.inCooldown,
      canReapply: reapplyState.canReapply,
      rejectedAt: reapplyState.rejectedAt,
      reapplyAvailableAt: reapplyState.reapplyAvailableAt,
      daysRemaining: reapplyState.daysRemaining,
      hoursRemaining: reapplyState.hoursRemaining,
      minutesRemaining: reapplyState.minutesRemaining,
      secondsRemaining: reapplyState.secondsRemaining,
      remainingMs: reapplyState.remainingMs,
      cooldownValue: reapplyState.cooldownValue,
      cooldownUnit: reapplyState.cooldownUnit,
      cooldownDays: reapplyState.cooldownDays,
    };
  }

  return {
    paymentRequired: true,
    amount,
    currency,
    alreadyPaid: Boolean(paid),
    alreadyApplied: Boolean(application),
  };
};

/* -------------------------------------------------------------------------- */
/*  POST order: create the Razorpay order                                     */
/* -------------------------------------------------------------------------- */
const createOrder = async (userId, { opportunityType, opportunityId }) => {
  // Do every check BEFORE charging, so nobody pays for something they cannot apply to.
  const candidate = await findCandidateByUserId(userId);
  if (!candidate) {
    throw new ApiError(404, "Candidate profile not found.");
  }
  const completion = calculateProfileCompletion(candidate);
  if (completion.incomplete.length > 0) {
    throw new ApiError(
      403,
      PROFILE_INCOMPLETE_MESSAGE,
      "PROFILE_INCOMPLETE",
    );
  }

  const { opportunity, isManaged } = await loadOpportunity(opportunityType, opportunityId);
  if (!isManaged) {
    throw new ApiError(400, "This opportunity does not require a payment.");
  }

  const existing = await findExistingApplication(userId, opportunityType, opportunityId);
  const isExistingRejected =
    Boolean(existing) &&
    String(existing.status || "").trim().toUpperCase() === "REJECTED";
  const cooldownConfig = isExistingRejected
    ? await getReapplyCooldownConfig()
    : null;
  const reapplyState = existing
    ? evaluatePremiumReapplyState(existing, new Date(), cooldownConfig)
    : null;

  if (existing && !reapplyState?.isRejected) {
    throw new ApiError(409, "You have already applied for this opportunity.");
  }
  if (reapplyState?.isRejected && reapplyState.inCooldown) {
    throw new ApiError(
      400,
      formatReapplyCooldownMessage(reapplyState),
      REAPPLY_COOLDOWN_ERROR_CODE,
    );
  }

  const paidCutoff = reapplyState?.isRejected ? reapplyState.rejectedAt : null;
  if (await findPaidRecord(userId, opportunityType, opportunity, paidCutoff)) {
    throw new ApiError(409, "Payment is already completed. You can continue to apply.", "ALREADY_PAID");
  }

  const { amount, currency } = await getApplicationFee();

  let order;
  try {
    order = await paymentService.createPaymentOrder({
      userId,
      amount,
      currency,
      moduleType: moduleTypeFor(opportunityType),
      referenceId: opportunity._id,
    });
  } catch (error) {
    const notConfigured = /not configured/i.test(error?.message || "");
    throw new ApiError(
      notConfigured ? 503 : 502,
      notConfigured
        ? "Online payments are not available right now. Please try again later."
        : "Could not start the payment. Please try again.",
    );
  }

  return {
    id: order.id,
    amount: order.amount, // in paise, as Razorpay expects
    currency: order.currency,
    amountInRupees: amount,
    keyId: env.RAZORPAY_KEY_ID, // public key id, needed to open Razorpay Checkout
    opportunityType,
    opportunityId: String(opportunity._id),
  };
};

const toVerifiedResult = (payment) => ({
  paymentStatus: payment.paymentStatus,
  razorpayOrderId: payment.razorpayOrderId,
  razorpayPaymentId: payment.razorpayPaymentId,
  opportunityType: payment.moduleType === PAYMENT_MODULES.JOB ? "JOB" : "INTERNSHIP",
  opportunityId: String(payment.referenceId),
  amount: payment.amount,
  currency: payment.currency,
});

/* -------------------------------------------------------------------------- */
/*  POST verify: check the Razorpay signature and mark the payment paid       */
/* -------------------------------------------------------------------------- */
const verifyPayment = async (userId, payload) => {
  const existing = await paymentRepository.findPaymentByOrderId(payload.razorpay_order_id);

  if (!existing) {
    throw new ApiError(404, "Payment record not found.");
  }
  if (![PAYMENT_MODULES.JOB, PAYMENT_MODULES.INTERNSHIP].includes(existing.moduleType)) {
    throw new ApiError(400, "This payment does not belong to a premium opportunity.");
  }
  // The payment must belong to the logged-in candidate
  if (!existing.userId || String(existing.userId) !== String(userId)) {
    throw new ApiError(403, "This payment does not belong to your account.");
  }

  // Safe to call twice (for example after a network retry)
  if (existing.paymentStatus === PAYMENT_STATUSES.SUCCESS) {
    if (existing.razorpayPaymentId === payload.razorpay_payment_id) {
      return toVerifiedResult(existing);
    }
    throw new ApiError(409, "This order has already been paid with a different payment.");
  }

  let payment;
  try {
    payment = await paymentService.verifyPayment(payload);
  } catch (error) {
    const message = error?.message || "Payment verification failed.";
    const status = /not configured/i.test(message) ? 503 : 400;
    throw new ApiError(status, message, "PAYMENT_VERIFICATION_FAILED");
  }

  return toVerifiedResult(payment);
};

/* -------------------------------------------------------------------------- */
/*  Gate used by the apply flow                                               */
/* -------------------------------------------------------------------------- */
/**
 * Called from application.service before an application is created.
 * Managed (premium) opportunities need a verified payment by this candidate.
 * Normal opportunities pass straight through.
 */
const assertPaymentCompleted = async ({
  userId,
  applicationType,
  jobId,
  internshipId,
  afterDate = null,
}) => {
  const isJob = applicationType === "JOB";
  const opportunityId = isJob ? jobId : internshipId;

  const opportunity = isJob
    ? await findJobById(opportunityId)
    : await findInternshipById(opportunityId);

  // Unknown opportunity: let the normal apply flow report it
  if (!opportunity) return;
  if (!isManagedType(applicationType, opportunity.postedByType)) return;

  // Explicit non-production opt-in bypass only
  if (
    (process.env.NODE_ENV || env.NODE_ENV) !== "production" &&
    process.env.BYPASS_MANAGED_PAYMENT === "true"
  ) {
    return;
  }

  const paid = await findPaidRecord(userId, applicationType, opportunity, afterDate);
  if (!paid) {
    throw new ApiError(
      402,
      "Payment is required to apply to this premium opportunity.",
      "PAYMENT_REQUIRED",
    );
  }
};

export default {
  getPaymentQuote,
  createOrder,
  verifyPayment,
  assertPaymentCompleted,
  getReapplyCooldownConfig,
};