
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
import { resolveEffectiveProgramPricing } from "../../admin/content-management/helpers/program-pricing.util.js";
import { findCandidateByUserId } from "../../candidate/repositories/candidate.repository.js";
import ApiError from "../../../utils/apiError.util.js";
import InternshipEnrollment, {
  parseValidDurationDays,
} from "../../admin/enrollment-management/models/internship-enrollment.model.js";
import formatInternshipEnrollmentId from "../../admin/enrollment-management/utils/internshipEnrollmentId.util.js";
import logger from "../../../config/logger.config.js";
import enrollmentEmailService from "../../../services/enrollment-email.service.js";
import Payment from "../../payment/models/payment.model.js";
import {
  redeemCouponForVerifiedPayment,
  validateCouponForProgram,
} from "../../admin/coupon-management/coupon.service.js";
import { COUPON_PROGRAMS } from "../../admin/coupon-management/coupon.model.js";

const buildInternshipEnrollmentId = (userId, date = new Date()) => {
  const parsedDate =
    date instanceof Date ? date : date ? new Date(date) : new Date();
  const year =
    parsedDate instanceof Date && !Number.isNaN(parsedDate.getTime())
      ? parsedDate.getFullYear()
      : new Date().getFullYear();
  const suffix = String(userId || "").slice(-6).toUpperCase();
  return `HS-INT-${year}-${suffix || "000000"}`;
};

const DAY_MS = 86_400_000;
const DEFAULT_SELECTION_TIMELINE_DAYS = 100;

const STATUS_LABELS = Object.freeze({
  PENDING: "Waiting List",
  SELECTED: "Selected",
  REFUND: "Refund",
  ONGOING: "Ongoing",
  RUNNING: "Running",
  COMPLETED: "Completed",
});

const ensureCandidateEnrollmentOrThrow = async (userId, orderId) => {
  const candidate = await findCandidateByUserId(userId);
  if (!candidate) {
    throw new ApiError(404, "Candidate profile not found.");
  }

  try {
    const { enrollment } = await ensureEnrollmentAtomic(candidate._id);
    return { candidate, enrollment };
  } catch (enrollErr) {
    logger.error("Failed to ensure enrollment after payment verification:", {
      candidateId: candidate._id,
      orderId,
      stack: enrollErr?.stack || enrollErr?.message,
    });
    if (enrollErr instanceof ApiError) {
      throw enrollErr;
    }
    throw new ApiError(
      500,
      "Payment was verified, but enrollment creation failed. Please retry.",
      "ENROLLMENT_CREATION_FAILED"
    );
  }
};

const requiredText = (value, field, maxLength) => {
  if (typeof value !== "string" || !value.trim()) {
    throw new ApiError(400, `${field} is required.`, "ENROLLMENT_DETAILS_REQUIRED");
  }

  const cleanValue = value.trim();
  if (cleanValue.length > maxLength) {
    throw new ApiError(400, `${field} is too long.`, "INVALID_ENROLLMENT_DETAILS");
  }

  return cleanValue;
};

export const cleanInternshipSelection = (input = {}, activeProfiles = []) => {
  if (input?.agreed !== true) {
    throw new ApiError(
      400,
      "Accept the Internship Program terms before payment.",
      "TERMS_NOT_ACCEPTED"
    );
  }

  const payerName = requiredText(input?.fullName, "Full name", 120);
  const payerEmail = requiredText(input?.email, "Email address", 254).toLowerCase();
  if (!/^[^\s@]+@(?:[^\s@.]+\.)+[^\s@.]+$/.test(payerEmail)) {
    throw new ApiError(400, "Enter a valid email address.", "INVALID_ENROLLMENT_DETAILS");
  }

  const phoneDigits = String(input?.mobile || "").replace(/\D/g, "");
  const payerMobile =
    phoneDigits.length === 12 && phoneDigits.startsWith("91")
      ? phoneDigits.slice(2)
      : phoneDigits;
  if (!/^[6-9]\d{9}$/.test(payerMobile)) {
    throw new ApiError(
      400,
      "Enter a valid 10-digit Indian mobile number.",
      "INVALID_ENROLLMENT_DETAILS"
    );
  }

  const candidateType = requiredText(input?.candidateType, "Candidate type", 50);
  const candidateTypes = {
    student: "Student",
    fresher: "Fresher",
    "college student": "College Student",
    "recent graduate": "Recent Graduate",
    "working professional": "Working Professional",
  };
  const selectedCandidateType = candidateTypes[candidateType.toLowerCase()];
  if (!selectedCandidateType) {
    throw new ApiError(400, "Select a valid candidate type.", "INVALID_ENROLLMENT_DETAILS");
  }

  const selectedProfile =
    activeProfiles.length > 0
      ? requiredText(input?.profile, "Internship profile", 150)
      : null;
  if (selectedProfile && !activeProfiles.includes(selectedProfile)) {
    throw new ApiError(
      400,
      "Select an active internship profile.",
      "INVALID_ENROLLMENT_DETAILS"
    );
  }

  return {
    payerName,
    payerEmail,
    payerMobile,
    selectedProfile,
    selectedCandidateType,
  };
};

const resolveSnapshotDurationDays = async (options = {}) => {
  if (Object.prototype.hasOwnProperty.call(options, "enrolledDurationDays")) {
    return parseValidDurationDays(options.enrolledDurationDays);
  }
  if (options.capturePricingSnapshot === false) {
    return null;
  }

  const canQueryPricing =
    mongoose.connection.readyState === 1 ||
    PricingModel.findOne !== mongoose.Model.findOne;
  if (!canQueryPricing) {
    return null;
  }

  try {
    const pricing = await PricingModel.findOne({
      key: PRICING_KEYS.INTERNSHIP_PROGRAM,
    }).lean();
    const configuredDays = parseValidDurationDays(pricing?.selectionTimeline);
    return configuredDays || DEFAULT_SELECTION_TIMELINE_DAYS;
  } catch {
    return DEFAULT_SELECTION_TIMELINE_DAYS;
  }
};

/**
 * Atomically ensures an InternshipEnrollment exists for a candidate
 * and safely links their PremiumApplication using conditional compare-and-set.
 *
 * @param {import("mongoose").Types.ObjectId|string} candidateId - Candidate ObjectId
 * @param {import("mongoose").Types.ObjectId|string|null} [applicationId=null] - PremiumApplication ObjectId
 * @param {{ enrolledDurationDays?: number|null, capturePricingSnapshot?: boolean }} [options] - Optional snapshot controls
 * @returns {Promise<{ enrollment: import("mongoose").Document, linkStatus: "CREATED"|"LINKED"|"IDEMPOTENT"|"CONFLICT" }>}
 */
export const ensureEnrollmentAtomic = async (
  candidateId,
  applicationId = null,
  options = {}
) => {
  let enrollment;
  let wasNewlyCreated = false;
  const enrolledDurationDays = await resolveSnapshotDurationDays(options);

  try {
    const rawResult = await InternshipEnrollment.findOneAndUpdate(
      { candidateId },
      {
        $setOnInsert: {
          candidateId,
          status: "PENDING",
          timeCycle: 0,
          enrolledDurationDays,
          internshipId: null,
          companyId: null,
          applicationId: applicationId || null,
        },
      },
      {
        upsert: true,
        new: true,
        returnDocument: "after",
        setDefaultsOnInsert: true,
        includeResultMetadata: true,
      }
    );

    if (rawResult && rawResult.value) {
      enrollment = rawResult.value;
      wasNewlyCreated = Boolean(rawResult.lastErrorObject?.upserted) || rawResult.lastErrorObject?.updatedExisting === false;
    } else {
      enrollment = rawResult;
    }

    if (!enrollment) {
      throw new ApiError(
        500,
        "Failed to create or retrieve internship enrollment.",
        "ENROLLMENT_CREATION_FAILED"
      );
    }

  } catch (err) {
    if (err.code === 11000) {
      enrollment = await InternshipEnrollment.findOne({ candidateId });
      if (!enrollment) {
        throw new ApiError(
          500,
          "Failed to retrieve enrollment after duplicate key conflict.",
          "ENROLLMENT_RETRIEVAL_FAILED"
        );
      }
    } else {
      throw err;
    }
  }

  // If no applicationId supplied or newly created with supplied applicationId
  if (!applicationId) {
    return {
      enrollment,
      linkStatus: wasNewlyCreated ? "CREATED" : "IDEMPOTENT",
    };
  }

  if (wasNewlyCreated && enrollment?.applicationId) {
    return {
      enrollment,
      linkStatus: "CREATED",
    };
  }

  const incomingAppIdStr = String(applicationId);
  const currentAppIdStr = enrollment?.applicationId ? String(enrollment.applicationId) : null;

  // Case 1: Already linked to the exact same application
  if (currentAppIdStr === incomingAppIdStr) {
    return {
      enrollment,
      linkStatus: "IDEMPOTENT",
    };
  }

  // Case 2: Enrollment exists and applicationId is null -> conditional compare-and-set
  if (!currentAppIdStr) {
    const updated = await InternshipEnrollment.findOneAndUpdate(
      { candidateId, applicationId: null },
      { $set: { applicationId } },
      { new: true }
    );

    if (updated) {
      return {
        enrollment: updated,
        linkStatus: "LINKED",
      };
    }

    // Concurrent update may have modified applicationId right before us. Re-read to verify.
    enrollment = await InternshipEnrollment.findOne({ candidateId });
  }

  // Re-check after re-read
  const postReadAppIdStr = enrollment?.applicationId ? String(enrollment.applicationId) : null;
  if (postReadAppIdStr === incomingAppIdStr) {
    return {
      enrollment,
      linkStatus: "IDEMPOTENT",
    };
  }

  // Case 3: A different applicationId is already permanently linked -> CONFLICT (never overwrite)
  logger.warn("Application ID conflict detected for enrollment:", {
    enrollmentId: enrollment?._id,
    candidateId,
    existingApplicationId: postReadAppIdStr,
    rejectedApplicationId: incomingAppIdStr,
  });

  return {
    enrollment,
    linkStatus: "CONFLICT",
  };
};

/**
 * Get the Internship Program price from admin-managed pricing.
 *
 * The frontend never decides the payment amount.
 * No hardcoded fallback price is allowed.
 */
const getInternshipProgramFee = async () => {
  let pricing;

  try {
    pricing = await PricingModel.findOne({
      key: PRICING_KEYS.INTERNSHIP_PROGRAM,
    }).lean();
  } catch (error) {
    throw new ApiError(
      503,
      "Internship Program pricing is temporarily unavailable.",
      "PRICING_UNAVAILABLE"
    );
  }

  const resolved = resolveEffectiveProgramPricing(pricing);
  const effectiveAmount = resolved?.effectivePrice;

  if (
    !pricing ||
    !Number.isFinite(Number(effectiveAmount)) ||
    Number(effectiveAmount) <= 0
  ) {
    throw new ApiError(
      503,
      "Internship Program pricing has not been configured by the admin.",
      "PRICING_NOT_CONFIGURED"
    );
  }

  return {
    amount: Number(effectiveAmount),
    actualAmount: resolved.actualPrice,
    hasActiveDiscount: resolved.hasActiveDiscount,
    currency: pricing.currency || "INR",
    activeProfiles: Array.isArray(pricing.profiles)
      ? pricing.profiles
          .filter((profile) => profile?.isActive !== false)
          .map((profile) => String(profile?.profileName || "").trim())
          .filter(Boolean)
      : [],
  };
};

/**
 * Find a successful Internship Program payment made by this user.
 */
const findSuccessfulPayment = async (userId) => {
  const candidate = await findCandidateByUserId(userId);

  if (!candidate) {
    return null;
  }

  return paymentRepository.findSuccessfulPayment({
    userId,
    moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
    referenceId: candidate._id,
  });
};

/**
 * Get the authenticated candidate's persisted Internship Program enrollment status.
 * Recovers a missing enrollment record when a verified SUCCESS payment exists.
 */
const getInternshipProgramStatus = async (userId, now = new Date()) => {
  const candidate = await findCandidateByUserId(userId);
  if (!candidate) {
    throw new ApiError(404, "Candidate profile not found.");
  }

  const payment = await paymentRepository.findSuccessfulPayment({
    userId,
    moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
    referenceId: candidate._id,
  });

  if (!payment) {
    return { enrolled: false };
  }

  const { enrollment } = await ensureEnrollmentAtomic(candidate._id);

  let pricing = null;
  try {
    pricing = await PricingModel.findOne({
      key: PRICING_KEYS.INTERNSHIP_PROGRAM,
    }).lean();
  } catch {
    pricing = null;
  }

  const recordedCommitmentDays = parseValidDurationDays(
    enrollment?.enrolledDurationDays
  );
  const configuredTimelineDays = parseValidDurationDays(
    pricing?.selectionTimeline
  );
  const commitmentDays =
    recordedCommitmentDays ||
    configuredTimelineDays ||
    DEFAULT_SELECTION_TIMELINE_DAYS;

  const rawDate =
    payment.paymentDate || enrollment.createdAt || payment.createdAt || now;
  const enrollmentDate = new Date(rawDate);
  const selectionDeadline =
    commitmentDays !== null
      ? new Date(enrollmentDate.getTime() + commitmentDays * DAY_MS)
      : null;

  const nowMs = new Date(now).getTime();
  const elapsedDays = Math.max(
    0,
    Math.floor((nowMs - enrollmentDate.getTime()) / DAY_MS)
  );
  const daysPassed =
    commitmentDays !== null ? Math.min(commitmentDays, elapsedDays) : null;
  const remainingDays =
    commitmentDays !== null ? Math.max(0, commitmentDays - daysPassed) : null;
  const status = enrollment.status || "PENDING";
  const isExpired =
    remainingDays === 0 &&
    !["SELECTED", "COMPLETED", "REFUND"].includes(status);

  return {
    enrolled: true,
    enrollmentId: formatInternshipEnrollmentId(enrollment),
    programName: pricing?.name || "Premium Internship Program",
    selectedRole: payment.selectedProfile || null,
    selectedCandidateType: payment.selectedCandidateType || null,
    status,
    statusLabel: STATUS_LABELS[status] || status,
    enrollmentDate: enrollmentDate.toISOString(),
    selectionDeadline: selectionDeadline
      ? selectionDeadline.toISOString()
      : null,
    commitmentDays,
    daysPassed,
    remainingDays,
    isExpired,
    amount: Number(payment.amount),
    currency: payment.currency || "INR",
    currentProgramFee: (() => {
      const resolvedFee = resolveEffectiveProgramPricing(pricing, now)?.effectivePrice;
      return Number.isFinite(Number(resolvedFee)) && Number(resolvedFee) > 0
        ? Number(resolvedFee)
        : null;
    })(),
    currentProgramCurrency: pricing?.currency || "INR",
    paymentStatus: payment.paymentStatus,
    razorpayPaymentId: payment.razorpayPaymentId || null,
  };
};

/**
 * Get payment information before starting checkout.
 */
const getPaymentQuote = async (userId) => {
  const candidate = await findCandidateByUserId(userId);

  if (!candidate) {
    throw new ApiError(
      404,
      "Candidate profile not found."
    );
  }

  const { amount, currency } =
    await getInternshipProgramFee();

  const existingPayment =
    await paymentRepository.findSuccessfulPayment({
      userId,
      moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
      referenceId: candidate._id,
    });
  return {
    paymentRequired: !existingPayment,
    alreadyPaid: Boolean(existingPayment),
    amount,
    currency,
    enrollmentId: existingPayment
      ? buildInternshipEnrollmentId(userId, existingPayment.paymentDate)
      : null,
  };
};

/**
 * Create Razorpay order for Internship Program enrollment.
 */
const createOrder = async (userId, enrollmentDetails = {}) => {
  const candidate = await findCandidateByUserId(userId);

  if (!candidate) {
    throw new ApiError(
      404,
      "Candidate profile not found."
    );
  }

  /*
   * Prevent paying twice for the same Internship Program.
   */
  const existingPayment =
    await paymentRepository.findSuccessfulPayment({
      userId,
      moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
      referenceId: candidate._id,
    });

  if (existingPayment) {
    throw new ApiError(
      409,
      "You have already completed the Internship Program payment.",
      "ALREADY_PAID"
    );
  }

  const { amount: baseAmount, currency, activeProfiles } =
    await getInternshipProgramFee();
  const paymentDetails = cleanInternshipSelection(
    enrollmentDetails,
    activeProfiles
  );

  let finalAmount = baseAmount;
  let couponDetails = null;
  const rawCouponCode =
    typeof enrollmentDetails?.couponCode === "string"
      ? enrollmentDetails.couponCode.trim()
      : "";
  if (rawCouponCode) {
    couponDetails = await validateCouponForProgram({
      code: rawCouponCode,
      program: COUPON_PROGRAMS.INTERNSHIP_PROGRAM,
      baseAmount,
    });
    finalAmount = couponDetails.finalAmount;
  }

  let referralDetails = null;
  const rawReferralCode =
    typeof enrollmentDetails?.referralCode === "string"
      ? enrollmentDetails.referralCode.trim().toUpperCase()
      : "";
  if (rawReferralCode) {
    const { validateReferralCodeForCheckout } = await import(
      "../../admin/refer-earn/referEarn.service.js"
    );
    referralDetails = await validateReferralCodeForCheckout({
      code: rawReferralCode,
      currentUserId: userId,
      program: COUPON_PROGRAMS.INTERNSHIP_PROGRAM,
    });
  }

  let order;

  try {
    order = await paymentService.createPaymentOrder({
      userId,
      amount: finalAmount,
      currency,
      moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
      referenceId: candidate._id,
      ...paymentDetails,
      ...(couponDetails
        ? {
            couponCode: couponDetails.code,
            discountAmount: couponDetails.discountAmount,
            originalAmount: baseAmount,
          }
        : {}),
      ...(referralDetails ? { referralCode: referralDetails.code } : {}),
    });
  } catch (error) {
    const message =
      error?.message ||
      "Could not create payment order.";

    const status = /not configured/i.test(message)
      ? 503
      : 502;

    throw new ApiError(
      status,
      /not configured/i.test(message)
        ? "Online payments are not available right now. Please try again later."
        : "Could not start the payment. Please try again."
    );
  }

  return {
    id: order.id,
    amount: order.amount,
    currency: order.currency,
    amountInRupees: finalAmount,
    ...(couponDetails
      ? {
          couponCode: couponDetails.code,
          discountAmount: couponDetails.discountAmount,
          originalAmount: baseAmount,
        }
      : {}),

    /*
     * Razorpay public key.
     * This is safe to expose to the frontend.
     */
    keyId: env.RAZORPAY_KEY_ID,
  };
};

/**
 * Verify Internship Program Razorpay payment.
 */
const verifyPayment = async (
  userId,
  payload
) => {
  const existing =
    await paymentRepository.findPaymentByOrderId(
      payload.razorpay_order_id
    );

  if (!existing) {
    throw new ApiError(
      404,
      "Payment record not found."
    );
  }

  /*
   * Make sure this order belongs to the Internship Program.
   */
  if (
    existing.moduleType !==
    PAYMENT_MODULES.INTERNSHIP_PROGRAM
  ) {
    throw new ApiError(
      400,
      "This payment does not belong to the Internship Program."
    );
  }

  /*
   * Make sure the payment belongs to the logged-in user.
   */
  if (
    !existing.userId ||
    String(existing.userId) !== String(userId)
  ) {
    throw new ApiError(
      403,
      "This payment does not belong to your account."
    );
  }

  /*
   * Make verification idempotent.
   *
   * If the frontend retries the same successful verification,
   * don't create/update another payment.
   */
  if (
    existing.paymentStatus ===
    PAYMENT_STATUSES.SUCCESS
  ) {
    if (
      existing.razorpayPaymentId ===
      payload.razorpay_payment_id
    ) {
      // Repeat verification of already-successful payment: ensure enrollment exists
      const candidateForExisting = await findCandidateByUserId(userId);
      if (candidateForExisting) {
        try {
          const enrollmentResult = await ensureEnrollmentAtomic(
            candidateForExisting._id,
          );
          if (enrollmentResult.linkStatus === "CREATED") {
            await enrollmentEmailService.sendEnrollmentConfirmationSafely({
              userId,
              candidate: candidateForExisting,
              programName: "Internship Program",
              enrollmentId: buildInternshipEnrollmentId(userId, existing.paymentDate),
              enrollmentDate: existing.paymentDate || new Date(),
              amountPaid: existing.amount,
            });
          }
        } catch (enrollErr) {
          logger.error("Failed to ensure enrollment on idempotent payment retry:", {
            candidateId: candidateForExisting._id,
            orderId: payload.razorpay_order_id,
            stack: enrollErr?.stack || enrollErr?.message,
          });
        }
        if (existing?.referralCode) {
          try {
            const { recordReferralForVerifiedPayment } = await import(
              "../../admin/refer-earn/referEarn.service.js"
            );
            await recordReferralForVerifiedPayment({
              payment: existing,
              candidate: candidateForExisting,
              program: COUPON_PROGRAMS.INTERNSHIP_PROGRAM,
              fullProgramAmount: Number(existing.amount || 0),
              isFullPaymentComplete: true,
            });
          } catch (refErr) {
            logger.warn("Failed to record internship referral on retry:", {
              orderId: payload.razorpay_order_id,
              message: refErr?.message,
            });
          }
        }
      }

      return {
        paymentStatus: existing.paymentStatus,
        razorpayOrderId:
          existing.razorpayOrderId,
        razorpayPaymentId:
          existing.razorpayPaymentId,
        amount: existing.amount,
        currency: existing.currency,
      };
    }

    throw new ApiError(
      409,
      "This order has already been paid with a different payment."
    );
  }

  let payment;

  try {
    payment =
      await paymentService.verifyPayment(payload);
  } catch (error) {
    const message =
      error?.message ||
      "Payment verification failed.";

    const status = /not configured/i.test(message)
      ? 503
      : 400;

    throw new ApiError(
      status,
      message,
      "PAYMENT_VERIFICATION_FAILED"
    );
  }

  // Record coupon redemption once the payment is verified
  if (payment?.couponCode) {
    try {
      await redeemCouponForVerifiedPayment(payment, Payment);
    } catch (couponErr) {
      logger.warn("Failed to record internship coupon redemption:", {
        orderId: payload.razorpay_order_id,
        message: couponErr?.message,
      });
    }
  }

  // After payment is confirmed SUCCESS, ensure an enrollment exists
  const candidate = await findCandidateByUserId(userId);
  if (candidate) {
    try {
      const enrollmentResult = await ensureEnrollmentAtomic(candidate._id);
      if (enrollmentResult.linkStatus === "CREATED") {
        await enrollmentEmailService.sendEnrollmentConfirmationSafely({
          userId,
          candidate,
          programName: "Internship Program",
          enrollmentId: buildInternshipEnrollmentId(userId, payment.paymentDate),
          enrollmentDate: payment.paymentDate || new Date(),
          amountPaid: payment.amount,
        });
      }
    } catch (enrollErr) {
      logger.error("Failed to ensure enrollment after payment verification:", {
        candidateId: candidate._id,
        orderId: payload.razorpay_order_id,
        stack: enrollErr?.stack || enrollErr?.message,
      });
      // Do not reverse or invalidate a successful payment because enrollment creation failed
    }

    if (payment?.referralCode) {
      try {
        const { recordReferralForVerifiedPayment } = await import(
          "../../admin/refer-earn/referEarn.service.js"
        );
        await recordReferralForVerifiedPayment({
          payment,
          candidate,
          program: COUPON_PROGRAMS.INTERNSHIP_PROGRAM,
          fullProgramAmount: Number(payment.amount || 0),
          isFullPaymentComplete: true,
        });
      } catch (refErr) {
        logger.warn("Failed to record internship referral:", {
          orderId: payload.razorpay_order_id,
          message: refErr?.message,
        });
      }
    }
  }

  return {
    paymentStatus: payment.paymentStatus,
    razorpayOrderId: payment.razorpayOrderId,
    razorpayPaymentId: payment.razorpayPaymentId,
    amount: payment.amount,
    currency: payment.currency,
  };
};

export default {
  getInternshipProgramFee,
  getInternshipProgramStatus,
  getPaymentQuote,
  createOrder,
  verifyPayment,
  findSuccessfulPayment,
  ensureEnrollmentAtomic,
};
