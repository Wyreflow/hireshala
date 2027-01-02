import { sendRecruiterPaymentReceiptEmail } from "../../../services/recruiter-email.service.js";
import mongoose from "mongoose";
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
import Recruiter from "../models/recruiter.model.js";
import Job, { JOB_STATUS } from "../../job/models/job.model.js";
import Internship, { INTERNSHIP_STATUS } from "../../internship/models/internship.model.js";
import ApiError from "../../../utils/apiError.util.js";
import { isManagedHiringRecruiter } from "../services/managedHiringLimits.service.js";
import {
  notifyManagerOpportunityPosted,
  shouldNotifyManagerOnOpportunitySubmit,
} from "../../job/events/opportunity.events.js";
import { invalidateJobCaches } from "../../../utils/responseCache.util.js";
import { invalidatePublicListCache } from "../../internship/utils/internship.cache.js";

/**
 * Get the dynamic Starter plan price from admin-managed pricing.
 * Never hardcode the payment amount.
 */
export const getStarterFee = async () => {
  let pricing;

  try {
    pricing =
      (await PricingModel.findOne({ key: "JOB_POSTING" }).lean()) ||
      (await PricingModel.findOne({ key: "PAID_JOB_POST" }).lean());
  } catch (error) {
    throw new ApiError(
      503,
      "Starter posting pricing is temporarily unavailable.",
      "PRICING_UNAVAILABLE"
    );
  }

  if (pricing && pricing.isActive === false) {
    throw new ApiError(
      403,
      pricing.disabledDescription ||
        "Starter job posting is currently unavailable.",
      "SERVICE_UNAVAILABLE"
    );
  }

  if (
    !pricing ||
    !Number.isFinite(Number(pricing.price)) ||
    Number(pricing.price) <= 0
  ) {
    throw new ApiError(
      503,
      "Starter posting pricing has not been configured by the admin.",
      "PRICING_NOT_CONFIGURED"
    );
  }

  return {
    amount: Number(pricing.price),
    currency: pricing.currency || "INR",
  };
};

const findOpportunityForPayment = async (isJob, opportunityId) => {
  const normalizedId = String(opportunityId || "").trim();
  if (!normalizedId) return null;

  if (mongoose.Types.ObjectId.isValid(normalizedId)) {
    return isJob
      ? await Job.findById(normalizedId)
      : await Internship.findById(normalizedId);
  }

  // Fallback for custom human-readable job codes (e.g. "HSPJ64")
  if (isJob) {
    return await Job.findOne({ jobId: normalizedId });
  }

  return null;
};

/**
 * Helper to validate recruiter and load opportunity
 */
const resolveOpportunity = async (userId, opportunityType, opportunityId) => {
  const recruiter = await Recruiter.findOne({ userId }).select(
    "_id manager firstName lastName isAdminManaged isManagedHiringHr managedHiringHrId personalEmail companyEmail"
  );

  if (!recruiter) {
    throw new ApiError(404, "Recruiter profile not found.");
  }

  const isJob = String(opportunityType || "job").toLowerCase().includes("job");
  const opportunity = await findOpportunityForPayment(isJob, opportunityId);

  if (!opportunity) {
    throw new ApiError(404, `${isJob ? "Job" : "Internship"} opportunity not found.`);
  }

  if (String(opportunity.recruiterId) !== String(recruiter._id)) {
    throw new ApiError(403, "You do not have permission to access this opportunity.");
  }

  return { recruiter, opportunity, isJob };
};

/**
 * Get payment quote for a recruiter opportunity post
 */
export const getPaymentQuote = async ({ userId, opportunityType, opportunityId }) => {
  const { opportunity, isJob } = await resolveOpportunity(
    userId,
    opportunityType,
    opportunityId
  );

  const { amount, currency } = await getStarterFee();

  const isAlreadyPaid = Boolean(opportunity.isPaid);

  return {
    opportunityId: opportunity._id,
    opportunityType: isJob ? "JOB" : "INTERNSHIP",
    title: opportunity.title || opportunity.jobTitle || "",
    amount,
    currency,
    alreadyPaid: isAlreadyPaid,
    status: opportunity.status,
  };
};

/**
 * Create a Razorpay payment order for publishing an opportunity with Starter plan
 */
export const createPaymentOrder = async ({ userId, opportunityType, opportunityId }) => {
  const { recruiter, opportunity, isJob } = await resolveOpportunity(
    userId,
    opportunityType,
    opportunityId
  );

  if (opportunity.isPaid) {
    throw new ApiError(400, "This opportunity has already been paid for.");
  }

  const { amount, currency } = await getStarterFee();

  const order = await paymentService.createPaymentOrder({
    userId,
    amount,
    currency,
    moduleType: PAYMENT_MODULES.RECRUITER_POSTING,
    referenceId: opportunity._id,
  });

  return {
    id: order.id,
    amount: order.amount,
    amountInRupees: amount,
    currency: order.currency,
    keyId: env.RAZORPAY_KEY_ID,
    opportunityId: opportunity._id,
    opportunityType: isJob ? "JOB" : "INTERNSHIP",
  };
};

/**
 * Verify Razorpay payment and publish the opportunity
 */
export const verifyPayment = async ({
  userId,
  opportunityType,
  opportunityId,
  razorpay_order_id,
  razorpay_payment_id,
  razorpay_signature,
}) => {
  if (!razorpay_order_id) {
    throw new ApiError(
      400,
      "Missing required payment verification details: order_id is required.",
      "ORDER_ID_REQUIRED"
    );
  }

  const { recruiter, opportunity, isJob } = await resolveOpportunity(
    userId,
    opportunityType,
    opportunityId
  );

  const existingOrder = await paymentRepository.findPaymentByOrderId(razorpay_order_id);
  if (!existingOrder) {
    throw new ApiError(404, "Payment record not found.", "PAYMENT_NOT_FOUND");
  }

  if (!existingOrder.userId || String(existingOrder.userId) !== String(userId)) {
    throw new ApiError(
      403,
      "This payment order does not belong to your account.",
      "PAYMENT_OWNERSHIP_MISMATCH"
    );
  }

  if (existingOrder.moduleType !== PAYMENT_MODULES.RECRUITER_POSTING) {
    throw new ApiError(
      400,
      "This payment order is not valid for recruiter opportunity postings.",
      "PAYMENT_MODULE_MISMATCH"
    );
  }

  if (
    !existingOrder.referenceId ||
    String(existingOrder.referenceId) !== String(opportunity._id)
  ) {
    throw new ApiError(
      400,
      "This payment order does not belong to the specified opportunity.",
      "PAYMENT_REFERENCE_MISMATCH"
    );
  }

  if (opportunity.isPaid) {
    if (
      String(opportunity.paymentId || "") === String(existingOrder._id) &&
      existingOrder.paymentStatus === PAYMENT_STATUSES.SUCCESS
    ) {
      return {
        success: true,
        alreadyVerified: true,
        message: "Payment already verified for this opportunity.",
        opportunityId: opportunity._id,
        status: opportunity.status,
        plan: opportunity.plan,
        isPaid: opportunity.isPaid,
      };
    }

    throw new ApiError(
      409,
      "This opportunity has already been paid for.",
      "OPPORTUNITY_ALREADY_PAID"
    );
  }

  if (
    existingOrder.paymentStatus === PAYMENT_STATUSES.SUCCESS &&
    existingOrder.razorpayPaymentId &&
    razorpay_payment_id &&
    existingOrder.razorpayPaymentId !== razorpay_payment_id
  ) {
    throw new ApiError(
      409,
      "This payment order has already been verified with another payment.",
      "PAYMENT_REPLAY_DETECTED"
    );
  }

  const verifiedPayment = await paymentService.verifyPayment({
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
  });

  const isAdminManaged = isManagedHiringRecruiter(
    recruiter,
    recruiter.personalEmail || recruiter.companyEmail
  );

  // Upgrade opportunity to Starter/Paid
  const PricingModel = (
    await import("../../admin/content-management/models/pricing-model.model.js")
  ).default;
  const {
    resolvePaidVisibilityDays,
    computePaidVisibilityExpiresAt,
  } = await import("../../../helpers/opportunityExpiry.helper.js");
  const paidPricing =
    (await PricingModel.findOne({ key: "JOB_POSTING" }).lean()) ||
    (await PricingModel.findOne({ key: "PAID_JOB_POST" }).lean());
  const visibilityDays = resolvePaidVisibilityDays(paidPricing, opportunity);

  opportunity.plan = "PREMIUM";
  opportunity.postingPlan = "PREMIUM";
  opportunity.isPaid = true;
  opportunity.paymentId = verifiedPayment._id;
  opportunity.paidVisibilityDays = visibilityDays;

  const previousStatus = opportunity.status;

  if (isAdminManaged) {
    const publishedAt = new Date();
    opportunity.status = isJob ? JOB_STATUS.PUBLISHED : INTERNSHIP_STATUS.PUBLISHED;
    opportunity.publishedAt = publishedAt;
    opportunity.paidExpiresAt = computePaidVisibilityExpiresAt(publishedAt, visibilityDays);
    opportunity.isActive = true;
  } else {
    opportunity.status = isJob ? JOB_STATUS.UNDER_REVIEW : INTERNSHIP_STATUS.UNDER_REVIEW;
    opportunity.publishedAt = null;
    opportunity.isActive = true;
  }

  await opportunity.save();

  if (isJob && opportunity.status === JOB_STATUS.PUBLISHED) {
    await invalidateJobCaches();
  } else if (!isJob && opportunity.status === INTERNSHIP_STATUS.PUBLISHED) {
    await invalidatePublicListCache();
  }

  if (shouldNotifyManagerOnOpportunitySubmit(previousStatus, opportunity.status)) {
    await notifyManagerOpportunityPosted({
      recruiter,
      recruiterId: recruiter._id,
      opportunityType: isJob ? "JOB" : "INTERNSHIP",
      opportunityId: opportunity._id,
      title: opportunity.title || opportunity.jobTitle,
    });
  }

  // For a paid post the receipt also says the post was received, so only one email is sent.
  void sendRecruiterPaymentReceiptEmail({
    recruiterId: recruiter._id,
    payment: verifiedPayment,
    opportunityId: opportunity._id,
    opportunityType: isJob ? "JOB" : "INTERNSHIP",
    title: opportunity.title || opportunity.jobTitle,
    status: opportunity.status,
  });

  return {
    success: true,
    message: "Payment verified successfully. Opportunity submitted.",
    opportunityId: opportunity._id,
    status: opportunity.status,
    plan: opportunity.plan,
    isPaid: opportunity.isPaid,
  };
};

export default {
  getStarterFee,
  getPaymentQuote,
  createPaymentOrder,
  verifyPayment,
};
