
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
import CorporateLaunchpadApplication from "../models/corporateLaunchpadApplication.model.js";
import LaunchpadEnrollment, {
  LAUNCHPAD_TIME_CYCLE_MODES,
  parseValidCommitmentDays,
  resolveLaunchpadCommitmentDays,
  resolveLaunchpadRegistrationStartDate,
} from "../../admin/enrollment-management/models/launchpad-enrollment.model.js";
import LaunchpadEnrollmentCounter from "../../admin/enrollment-management/models/launchpadEnrollmentCounter.model.js";
import Payment from "../../payment/models/payment.model.js";
import enrollmentEmailService from "../../../services/enrollment-email.service.js";
import {
  redeemCouponForVerifiedPayment,
  validateCouponForProgram,
} from "../../admin/coupon-management/coupon.service.js";
import { COUPON_PROGRAMS } from "../../admin/coupon-management/coupon.model.js";

/**
 * Clean what the registration form sent about the candidate's choice.
 * Anything that is not plain text becomes null, and it never blocks a payment.
 */
export const cleanLaunchpadSelection = (input = {}) => {
  const text = (value, max) =>
    typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;

  return {
    selectedProfile: text(input?.profile, 150),
    selectedCandidateType: text(input?.candidateType, 50),
    selectedQualification: text(input?.qualification, 100),
    selectedCareerDomain: text(input?.careerDomain, 150),
    selectedJoiningAvailability: text(input?.joiningAvailability, 100),
  };
};

const pickNonEmptySelection = (selection = {}) =>
  Object.fromEntries(
    Object.entries(selection).filter(([, value]) => value !== null && value !== undefined)
  );

const selectionFromPayment = (payment = {}) => ({
  selectedProfile: payment?.selectedProfile || null,
  selectedCandidateType: payment?.selectedCandidateType || null,
  selectedQualification: payment?.selectedQualification || null,
  selectedCareerDomain: payment?.selectedCareerDomain || null,
  selectedJoiningAvailability: payment?.selectedJoiningAvailability || null,
});

/**
 * Get the Corporate Launchpad price from admin-managed pricing.
 *
 * The frontend never decides the payment amount.
 * No hardcoded fallback price is allowed.
 */
const getCorporateLaunchpadFee = async () => {
  let pricing;

  try {
    pricing = await PricingModel.findOne({
      key: PRICING_KEYS.CAREER_LAUNCHPAD,
    }).lean();
  } catch (error) {
    throw new ApiError(
      503,
      "Corporate Launchpad pricing is temporarily unavailable.",
      "PRICING_UNAVAILABLE"
    );
  }

  const resolved = resolveEffectiveProgramPricing(pricing);
  const effectivePrice = resolved?.effectivePrice;

  if (
    !pricing ||
    !Number.isFinite(Number(effectivePrice)) ||
    Number(effectivePrice) <= 0
  ) {
    throw new ApiError(
      503,
      "Corporate Launchpad pricing has not been configured by the admin.",
      "PRICING_NOT_CONFIGURED"
    );
  }

  const programPrice = Number(effectivePrice);
  const regCharge = Number(pricing.registrationCharge || 0);

  if (!Number.isFinite(regCharge) || regCharge < 0) {
    throw new ApiError(
      503,
      "Corporate Launchpad pricing is invalid. Please contact support.",
      "PRICING_INVALID"
    );
  }

  if (regCharge > programPrice) {
    throw new ApiError(
      503,
      "Corporate Launchpad pricing is invalid. Please contact support.",
      "PRICING_INVALID"
    );
  }

  const amount = regCharge > 0 ? regCharge : programPrice;

  return {
    programFee: programPrice,
    actualProgramFee: resolved.actualPrice,
    hasActiveDiscount: resolved.hasActiveDiscount,
    discountPercentage: resolved.discountPercentage,
    discountDurationDays: resolved.discountDurationDays,
    discountExpiresAt: resolved.discountExpiresAt,
    registrationCharge: regCharge,
    amount,
    remainingFee: Math.max(0, programPrice - amount),
    currency: pricing.currency || "INR",
    deploymentCommitment: resolveLaunchpadCommitmentDays(pricing),
    couponCelebrationEnabled: pricing.couponCelebrationEnabled !== false,
  };
};

/**
 * Find a successful Corporate Launchpad payment made by this user.
 */
const findSuccessfulPayment = async (userId) => {
  const candidate = await findCandidateByUserId(userId);

  if (!candidate) {
    return null;
  }

  return paymentRepository.findSuccessfulPayment({
    userId,
    moduleType: PAYMENT_MODULES.CORPORATE_LAUNCHPAD,
    referenceId: candidate._id,
  });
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

  const fee = await getCorporateLaunchpadFee();

  const existingPayment =
    await paymentRepository.findSuccessfulPayment({
      userId,
      moduleType: PAYMENT_MODULES.CORPORATE_LAUNCHPAD,
      referenceId: candidate._id,
    });

  return {
    paymentRequired: !existingPayment,
    alreadyPaid: Boolean(existingPayment),
    ...fee,
  };
};

/**
 * Create Razorpay order for Corporate Launchpad enrollment.
 */
const createOrder = async (userId, selection = {}) => {
  const candidate = await findCandidateByUserId(userId);

  if (!candidate) {
    throw new ApiError(
      404,
      "Candidate profile not found."
    );
  }

  /*
   * Prevent paying twice for the same Corporate Launchpad.
   */
  const existingPayment =
    await paymentRepository.findSuccessfulPayment({
      userId,
      moduleType: PAYMENT_MODULES.CORPORATE_LAUNCHPAD,
      referenceId: candidate._id,
    });

  if (existingPayment) {
    throw new ApiError(
      409,
      "You have already completed the Corporate Launchpad payment.",
      "ALREADY_PAID"
    );
  }

  const { amount, remainingFee, currency } =
    await getCorporateLaunchpadFee();

  let couponDetails = null;
  const rawCouponCode =
    typeof selection?.couponCode === "string"
      ? selection.couponCode.trim()
      : "";
  if (rawCouponCode) {
    if (!Number.isFinite(Number(remainingFee)) || Number(remainingFee) <= 0) {
      throw new ApiError(
        400,
        "Coupons apply only to the remaining program fee, and no remaining fee is due for this plan.",
        "COUPON_NO_REMAINING_FEE"
      );
    }
    couponDetails = await validateCouponForProgram({
      code: rawCouponCode,
      program: COUPON_PROGRAMS.CORPORATE_LAUNCHPAD,
      baseAmount: remainingFee,
      minFinalAmount: 0,
    });
  }

  let referralDetails = null;
  const rawReferralCode =
    typeof selection?.referralCode === "string"
      ? selection.referralCode.trim().toUpperCase()
      : "";
  if (rawReferralCode) {
    const { validateReferralCodeForCheckout } = await import(
      "../../admin/refer-earn/referEarn.service.js"
    );
    referralDetails = await validateReferralCodeForCheckout({
      code: rawReferralCode,
      currentUserId: userId,
      program: COUPON_PROGRAMS.CORPORATE_LAUNCHPAD,
    });
  }

  let order;

  try {
    order = await paymentService.createPaymentOrder({
      userId,
      amount,
      currency,
      moduleType: PAYMENT_MODULES.CORPORATE_LAUNCHPAD,
      referenceId: candidate._id,
      ...(couponDetails
        ? {
            couponCode: couponDetails.code,
            discountAmount: couponDetails.discountAmount,
            originalAmount: remainingFee,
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

  /*
   * Remember the candidate's registration form selections, so the admin
   * enrollments table can show them. This never changes the price or the order,
   * and a failure here must not stop the payment.
   */
  const selectionUpdates = pickNonEmptySelection(cleanLaunchpadSelection(selection));
  if (Object.keys(selectionUpdates).length > 0) {
    try {
      await Payment.updateOne(
        { razorpayOrderId: order.id, userId },
        { $set: selectionUpdates }
      );
    } catch (error) {
      console.error("Could not save the Launchpad registration selection:", error?.message);
    }
  }

  return {
    id: order.id,
    amount: order.amount,
    currency: order.currency,
    amountInRupees: amount,
    ...(couponDetails
      ? {
          couponCode: couponDetails.code,
          discountAmount: couponDetails.discountAmount,
          originalAmount: remainingFee,
          remainingFeeAfterDiscount: couponDetails.finalAmount,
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
 * Generate a unique Launchpad Enrollment ID (LPE-YYYY-NNNN).
 */
const generateEnrollmentId = async () => {
  const year = new Date().getFullYear();
  const counter = await LaunchpadEnrollmentCounter.findOneAndUpdate(
    { year },
    { $inc: { sequence: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  if (!counter) throw new ApiError(500, "Unable to generate enrollment ID.");
  if (counter.sequence > 9999)
    throw new ApiError(400, `Launchpad enrollment limit reached for ${year}`);
  const sequence = String(counter.sequence).padStart(4, "0");
  return `LPE-${year}-${sequence}`;
};

/**
 * After a successful payment, automatically create (or find) the
 * CorporateLaunchpadApplication and LaunchpadEnrollment so that
 * the candidate immediately appears in the admin Enrollments table.
 */
const autoCreateEnrollmentOnPayment = async (
  candidateId,
  selection = {},
  userId,
  candidateProfile,
  paymentRecord,
) => {
  const selectedProfile = selection?.selectedProfile || null;
  const selectedCandidateType = selection?.selectedCandidateType || null;
  const selectedQualification = selection?.selectedQualification || null;
  const selectedCareerDomain = selection?.selectedCareerDomain || null;
  const selectedJoiningAvailability = selection?.selectedJoiningAvailability || null;
  const selectionUpdates = pickNonEmptySelection({
    selectedProfile,
    selectedCandidateType,
    selectedQualification,
    selectedCareerDomain,
    selectedJoiningAvailability,
  });

  // 1. Find OR create application via collection.insertOne to bypass the
  //    applicationId unique-null conflict (findOneAndUpdate upsert also fails).
  let application = await CorporateLaunchpadApplication.findOne({ candidateId });

  if (!application) {
    // Use a unique string applicationId so the unique index won't conflict with null
    const uniqueAppId = `AUTO-${String(candidateId)}-${Date.now()}`;
    const result = await CorporateLaunchpadApplication.collection.insertOne({
      candidateId,
      applicationId: uniqueAppId,
      applicationStatus: "SUBMITTED",
      reviewStatus: "UNDER_REVIEW",
      selectedProfile,
      selectedCandidateType,
      selectedQualification,
      selectedCareerDomain,
      selectedJoiningAvailability,
      submittedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    application = await CorporateLaunchpadApplication.findById(result.insertedId);
  } else {
    if (application.applicationStatus !== "SUBMITTED") {
      application.applicationStatus = "SUBMITTED";
      application.submittedAt = application.submittedAt || new Date();
      await application.save();
    }

    // An application the candidate already filled in earlier still gets the registration choices.
    if (Object.keys(selectionUpdates).length > 0) {
      await CorporateLaunchpadApplication.updateOne(
        { _id: application._id },
        { $set: selectionUpdates }
      );
    }
  }

  // 2. Skip if enrollment already exists for this application
  const existing = await LaunchpadEnrollment.findOne({ applicationId: application._id });
  if (existing) return existing;

  // 3. Resolve current admin-configured program fee and deployment commitment
  //    before creating the enrollment so the student's values are locked at registration.
  let fee = { programFee: 0, deploymentCommitment: null };
  try {
    fee = await getCorporateLaunchpadFee();
  } catch (_) {
    try {
      const pricing = await PricingModel.findOne({
        key: PRICING_KEYS.CAREER_LAUNCHPAD,
      }).lean();
      if (pricing) {
        fee.deploymentCommitment = resolveLaunchpadCommitmentDays(pricing);
      }
    } catch (_) {}
  }

  const deploymentCommitmentDays =
    parseValidCommitmentDays(fee?.deploymentCommitment) ??
    resolveLaunchpadCommitmentDays(null);
  const createdAt = new Date();
  const registrationStartDate = resolveLaunchpadRegistrationStartDate({
    paymentDate: paymentRecord?.paymentDate,
    createdAt,
  });

  // 4. Create the enrollment (status = PENDING — admin will approve)
  const enrollmentId = await generateEnrollmentId();
  const enrollmentPayload = {
    enrollmentId,
    candidateId,
    applicationId: application._id,
    companyId: null,
    status: "PENDING",
    startDate: null,
    completedAt: null,
    deploymentCommitmentDays,
    registrationStartDate,
    timeCycleMode: LAUNCHPAD_TIME_CYCLE_MODES.SNAPSHOT,
  };
  if (!paymentRecord?.paymentDate) {
    enrollmentPayload.createdAt = createdAt;
  }
  const paidAmount = Number(paymentRecord?.amount || 0);
  const couponDiscount = Number(paymentRecord?.discountAmount || 0);
  const configuredProgramFee = Number(fee?.programFee || 0);
  const adjustedTotalFee =
    Number.isFinite(configuredProgramFee) && configuredProgramFee > 0
      ? Math.max(paidAmount, configuredProgramFee - couponDiscount)
      : undefined;

  if (adjustedTotalFee !== undefined) {
    enrollmentPayload.totalFee = adjustedTotalFee;
  }
  const enrollment = await LaunchpadEnrollment.create(enrollmentPayload);

  const effectiveTotalFee = adjustedTotalFee ?? configuredProgramFee;
  await enrollmentEmailService.sendEnrollmentConfirmationSafely({
    userId,
    candidate: candidateProfile,
    programName: "Corporate Launchpad",
    enrollmentId: enrollment.enrollmentId,
    registrationDate: registrationStartDate,
    amountPaid: paidAmount,
    totalFee: effectiveTotalFee,
    remainingAmount: Math.max(0, effectiveTotalFee - paidAmount),
  });
  return enrollment;
};

/**
 * Verify Corporate Launchpad Razorpay payment.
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
   * Make sure this order belongs to the Corporate Launchpad.
   */
  if (
    existing.moduleType !==
    PAYMENT_MODULES.CORPORATE_LAUNCHPAD
  ) {
    throw new ApiError(
      400,
      "This payment does not belong to the Corporate Launchpad."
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
      // Also ensure enrollment exists for already-paid candidates
      const candidateForExisting = await findCandidateByUserId(userId);
      if (candidateForExisting) {
        try {
          await autoCreateEnrollmentOnPayment(
            candidateForExisting._id,
            selectionFromPayment(existing),
            userId,
            candidateForExisting,
            existing,
          );
        } catch (_) {
          // Non-fatal
        }
        if (existing?.referralCode) {
          try {
            const [{ recordReferralForVerifiedPayment }, feeInfo] =
              await Promise.all([
                import("../../admin/refer-earn/referEarn.service.js"),
                getCorporateLaunchpadFee().catch(() => null),
              ]);
            await recordReferralForVerifiedPayment({
              payment: existing,
              candidate: candidateForExisting,
              program: COUPON_PROGRAMS.CORPORATE_LAUNCHPAD,
              fullProgramAmount: Number(feeInfo?.programFee || existing.amount || 0),
              isFullPaymentComplete: false,
            });
          } catch (_) {
            // Non-fatal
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
      console.error("Failed to record Launchpad coupon redemption:", couponErr?.message);
    }
  }

  // Auto-create enrollment so candidate appears in admin table immediately
  const candidate = await findCandidateByUserId(userId);
  if (candidate) {
    try {
      await autoCreateEnrollmentOnPayment(
        candidate._id,
        selectionFromPayment(existing),
        userId,
        candidate,
        payment,
      );
    } catch (enrollErr) {
      // Non-fatal: enrollment creation failure should not block payment confirmation
      console.error("Auto-enrollment failed after payment:", enrollErr?.message);
    }

    if (payment?.referralCode) {
      try {
        const [{ recordReferralForVerifiedPayment }, feeInfo] =
          await Promise.all([
            import("../../admin/refer-earn/referEarn.service.js"),
            getCorporateLaunchpadFee().catch(() => null),
          ]);
        await recordReferralForVerifiedPayment({
          payment,
          candidate,
          program: COUPON_PROGRAMS.CORPORATE_LAUNCHPAD,
          fullProgramAmount: Number(feeInfo?.programFee || payment.amount || 0),
          isFullPaymentComplete: false,
        });
      } catch (refErr) {
        console.error("Failed to record Launchpad referral:", refErr?.message);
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
  getCorporateLaunchpadFee,
  getPaymentQuote,
  createOrder,
  verifyPayment,
  findSuccessfulPayment,
};
