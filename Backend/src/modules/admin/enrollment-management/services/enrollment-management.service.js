import crypto from "crypto";
import Razorpay from "razorpay";
import mongoose from "mongoose";
import env from "../../../../config/env.config.js";
import ApiError from "../../../../utils/apiError.util.js";
import LaunchpadEnrollmentCounter from "../models/launchpadEnrollmentCounter.model.js";
import {
  LAUNCHPAD_TIME_CYCLE_MODES,
  resolveLaunchpadCommitmentDays,
  resolveLaunchpadRegistrationStartDate,
} from "../models/launchpad-enrollment.model.js";
import enrollmentRepository from "../repositories/enrollment-management.repository.js";
import { Parser } from "json2csv";
import {
  getEnrollmentStats,
  findEnrollments,
  updateEnrollmentStatus,
  findEnrollmentByIdWithDetails,
} from "../repositories/enrollment-management.repository.js";
import Refund from "../models/refund.model.js";
import InternshipEnrollment, {
  parseValidDurationDays,
} from "../models/internship-enrollment.model.js";
import Candidate from "../../../candidate/models/candidate.model.js";
import User from "../../../auth/models/user.model.js";
import Payment, {
  PAYMENT_MODULES,
  PAYMENT_STATUSES,
} from "../../../payment/models/payment.model.js";
import PremiumApplication from "../../../premium/models/premiumApplication.model.js";
import { ensureEnrollmentAtomic } from "../../../premium/services/internshipProgramPayment.service.js";
import PricingModel, { PRICING_KEYS } from "../../content-management/models/pricing-model.model.js";
import { escapeSearchTerm } from "../../../../utils/regex.util.js";
import logger from "../../../../config/logger.config.js";
import formatInternshipEnrollmentId from "../utils/internshipEnrollmentId.util.js";
import { createNotification } from "../../../notification/services/notification.service.js";
import { NOTIFICATION_TYPES } from "../../../notification/models/notification.model.js";
import { syncBrokerCommissionForLaunchpadCandidate } from "../../coupon-management/coupon.service.js";

const LAUNCHPAD_NOTIFICATION_ROUTE = "/student/corporate-launchpad";

const buildLaunchpadNotificationPayload = ({
  status,
  rejectionReason = "",
  enrollmentId = null,
  selectedProfile = null,
}) => {
  const cleanReason = String(rejectionReason || "").trim();
  const metadata = {
    enrollmentId,
    status,
    selectedProfile,
    actionUrl: LAUNCHPAD_NOTIFICATION_ROUTE,
    ...(cleanReason ? { rejectionReason: cleanReason } : {}),
  };

  if (status === "REJECTED") {
    return {
      title: "Corporate Launchpad Application Not Approved",
      message: cleanReason
        ? `Your Corporate Launchpad registration was not approved. Reason: ${cleanReason}`.slice(0, 500)
        : "Your Corporate Launchpad registration was not approved. You can reach out through Help & Enquiry.",
      type: NOTIFICATION_TYPES.LAUNCHPAD_REJECTED,
      metadata,
    };
  }

  if (status === "ACCEPTED" || status === "ONGOING") {
    return {
      title: "Corporate Launchpad Registration Approved",
      message: "Your Corporate Launchpad registration has been approved and your enrollment is now active.",
      type: NOTIFICATION_TYPES.LAUNCHPAD_APPROVED,
      metadata,
    };
  }

  if (status === "COMPLETED") {
    return {
      title: "Corporate Launchpad Payment Completed",
      message: "Your Corporate Launchpad program payment is complete.",
      type: NOTIFICATION_TYPES.LAUNCHPAD_STATUS_UPDATED,
      metadata,
    };
  }

  if (status === "ONBOARDED") {
    return {
      title: "Corporate Launchpad Enrollment Updated",
      message: "Your Corporate Launchpad enrollment has been marked as onboarded.",
      type: NOTIFICATION_TYPES.LAUNCHPAD_STATUS_UPDATED,
      metadata,
    };
  }

  if (status === "CLOSED") {
    return {
      title: "Corporate Launchpad Enrollment Closed",
      message: "Your Corporate Launchpad enrollment has been closed.",
      type: NOTIFICATION_TYPES.LAUNCHPAD_STATUS_UPDATED,
      metadata,
    };
  }

  if (status === "REFUND") {
    return {
      title: "Corporate Launchpad Enrollment Refunded",
      message: "Your Corporate Launchpad registration refund has been processed.",
      type: NOTIFICATION_TYPES.LAUNCHPAD_STATUS_UPDATED,
      metadata,
    };
  }

  return null;
};

const notifyLaunchpadStudent = async ({
  candidateId,
  status,
  rejectionReason = "",
  enrollmentId = null,
  selectedProfile = null,
}) => {
  if (!candidateId) return;
  const payload = buildLaunchpadNotificationPayload({
    status,
    rejectionReason,
    enrollmentId,
    selectedProfile,
  });
  if (!payload) return;

  try {
    const candidate = await Candidate.findById(candidateId).select("userId").lean();
    if (!candidate?.userId) return;

    await createNotification({
      recipient: candidate.userId,
      ...payload,
    });
  } catch (error) {
    logger.warn("Corporate Launchpad student notification failed", {
      candidateId: String(candidateId),
      status,
      message: error.message,
    });
  }
};

const isRazorpayConfigured = Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);

const getRazorpayInstance = () => {
  if (!isRazorpayConfigured) return null;
  return new Razorpay({
    key_id: env.RAZORPAY_KEY_ID,
    key_secret: env.RAZORPAY_KEY_SECRET,
  });
};


const generateEnrollmentId = async () => {
  const year = new Date().getFullYear();

  const counter =
    await LaunchpadEnrollmentCounter.findOneAndUpdate(
      { year },
      {
        $inc: {
          sequence: 1,
        },
      },
      {
        new: true,
        upsert: true,
        setDefaultsOnInsert: true,
      }
    );

  if (!counter) {
    throw new ApiError(
      500,
      "Unable to generate enrollment ID."
    );
  }

  if (counter.sequence > 9999) {
    throw new ApiError(
      400,
      `Launchpad enrollment limit reached for ${year}`
    );
  }

  const sequence = String(counter.sequence).padStart(4, "0");



  return `LPE-${year}-${sequence}`;
};

export const createLaunchpadEnrollment = async (applicationId) => {
  const application =
    await enrollmentRepository.findApplicationById(applicationId);

  if (!application) {
    throw new ApiError(
      404,
      "Corporate Launchpad application not found."
    );
  }

  if (
    application.applicationStatus !== "SUBMITTED" ||
    application.reviewStatus !== "ACCEPTED"
  ) {
    throw new ApiError(
      400,
      "Only accepted Corporate Launchpad applications can be enrolled."
    );
  }

  const existingEnrollment =
    await enrollmentRepository.findEnrollmentByApplicationId(
      applicationId
    );

  if (existingEnrollment) {
    throw new ApiError(
      409,
      "Enrollment already exists for this application."
    );

  }

  const enrollmentId = await generateEnrollmentId();

  let totalFee;
  let pricing = null;
  try {
    pricing = await PricingModel.findOne({
      key: PRICING_KEYS.CAREER_LAUNCHPAD,
    }).lean();
    if (Number.isFinite(Number(pricing?.price)) && Number(pricing.price) > 0) {
      totalFee = Number(pricing.price);
    }
  } catch (_) {}

  let payment = null;
  try {
    payment = await Payment.findOne({
      referenceId: application.candidateId,
      moduleType: PAYMENT_MODULES.CORPORATE_LAUNCHPAD,
      paymentStatus: PAYMENT_STATUSES.SUCCESS,
    })
      .sort({ paymentDate: 1, createdAt: 1 })
      .lean();
  } catch (_) {}

  if (totalFee !== undefined && Number(payment?.discountAmount || 0) > 0) {
    totalFee = Math.max(
      Number(payment?.amount || 0),
      totalFee - Number(payment.discountAmount)
    );
  }

  const createdAt = new Date();
  const enrollmentData = {
    enrollmentId,
    candidateId: application.candidateId,
    applicationId: application._id,
    companyId: null,
    status: "PENDING",
    startDate: null,
    completedAt: null,
    deploymentCommitmentDays: resolveLaunchpadCommitmentDays(pricing),
    registrationStartDate: resolveLaunchpadRegistrationStartDate({
      paymentDate: payment?.paymentDate,
      createdAt,
    }),
    timeCycleMode: LAUNCHPAD_TIME_CYCLE_MODES.SNAPSHOT,
    ...(!payment?.paymentDate ? { createdAt } : {}),
    ...(totalFee !== undefined ? { totalFee } : {}),
  };

  return enrollmentRepository.createLaunchpadEnrollment(
    enrollmentData
  );
};


const DEFAULT_TOTAL_PROGRAM_FEE = 120000;
const DEFAULT_PORTAL_REG_FEE = 1000;

const isVerifiedPaymentEntry = (payment) => {
  if (!payment) return false;
  if (payment.isOffline === false) return true;
  const status = String(payment.verification || "Verified — Receipt confirmed")
    .trim()
    .toLowerCase();
  return status.startsWith("verified");
};

export const enrichLaunchpadEnrollment = (enrollment) => {
  if (!enrollment) return enrollment;

  const totalFee = Number(enrollment.totalFee) > 0 ? Number(enrollment.totalFee) : DEFAULT_TOTAL_PROGRAM_FEE;
  const storedPayments = Array.isArray(enrollment.payments) ? enrollment.payments : [];
  const portalPaymentDocs = Array.isArray(enrollment.portalPayments) ? enrollment.portalPayments : [];

  const hasStoredPortalEntry = storedPayments.some((p) => p && p.isOffline === false);

  let portalEntries = [];
  if (portalPaymentDocs.length > 0 && !hasStoredPortalEntry) {
    portalEntries = portalPaymentDocs.map((p) => ({
      _id: p._id,
      date: p.paymentDate || p.createdAt || enrollment.createdAt || new Date(),
      amount: Number(p.amount) || DEFAULT_PORTAL_REG_FEE,
      mode: p.transactionMode || "Portal Online",
      account: "Portal Gateway",
      verification: "Verified — Receipt confirmed",
      reference: p.razorpayPaymentId || p.transactionId || p.razorpayOrderId || enrollment.enrollmentId || "PORTAL-REG",
      remarks: "Initial registration fee paid on portal",
      recordedBy: "Portal System",
      isOffline: false,
    }));
  } else if (!hasStoredPortalEntry) {
    portalEntries = [
      {
        date: enrollment.createdAt || new Date(),
        amount: DEFAULT_PORTAL_REG_FEE,
        mode: "Portal Online",
        account: "Portal Gateway",
        verification: "Verified — Receipt confirmed",
        reference: enrollment.enrollmentId || "PORTAL-REG",
        remarks: "Initial registration fee paid on portal",
        recordedBy: "Portal System",
        isOffline: false,
      },
    ];
  }

  const normalizedStored = storedPayments.map((p) => {
    const isOffline = p.isOffline !== false;
    return {
      _id: p._id,
      date: p.date || p.createdAt || enrollment.createdAt || new Date(),
      amount: Number(p.amount) || 0,
      mode: p.mode || (isOffline ? "Offline" : "Portal Online"),
      account: p.account || (isOffline ? "Company Bank Account" : "Portal Gateway"),
      verification: p.verification || "Verified — Receipt confirmed",
      reference: p.reference || "—",
      remarks: p.remarks || "",
      recordedBy: p.recordedBy || "Admin",
      isOffline,
    };
  });

  const payments = [...portalEntries, ...normalizedStored].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  const portalPaid = payments
    .filter((p) => !p.isOffline)
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const offlinePaid = payments
    .filter((p) => p.isOffline && isVerifiedPaymentEntry(p))
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const totalPaid = portalPaid + offlinePaid;
  const remainingDue = Math.max(0, totalFee - totalPaid);

  const verifiedOfflineEntries = payments.filter(
    (p) => p.isOffline && isVerifiedPaymentEntry(p)
  );
  const lastOfflinePayment = verifiedOfflineEntries.length
    ? verifiedOfflineEntries[verifiedOfflineEntries.length - 1]
    : null;
  const latestPaymentMode = lastOfflinePayment
    ? lastOfflinePayment.mode
    : payments.find((p) => !p.isOffline)?.mode || payments[0]?.mode || "Portal Online";
  const portalEntry = payments.find((p) => !p.isOffline);
  const portalTxnId = portalEntry?.reference || enrollment.enrollmentId || "—";

  const { portalPayments: _omitPortalPayments, ...rest } = enrollment;
  const studentId =
    enrollment.studentId ||
    enrollment.candidate?.studentId ||
    enrollment.candidate?.uniqueId ||
    enrollment.user?.studentId ||
    null;

  return {
    ...rest,
    studentId,
    ...(rest.candidate
      ? {
          candidate: {
            ...rest.candidate,
            studentId: rest.candidate.studentId || studentId,
          },
        }
      : {}),
    totalFee,
    portalPaid,
    offlinePaid,
    totalPaid,
    remainingDue,
    lastOfflinePayment,
    latestPaymentMode,
    portalTxnId,
    payments,
  };
};

export const updateLaunchpadApplicationReviewStatus = async (
  applicationId,
  reviewStatus,
  rejectionReason = ""
) => {
  const application =
    await enrollmentRepository.findApplicationById(applicationId);

  if (!application) {
    throw new ApiError(
      404,
      "Corporate Launchpad application not found."
    );
  }

  if (application.applicationStatus !== "SUBMITTED") {
    throw new ApiError(
      400,
      "Only submitted applications can be reviewed."
    );
  }

  if (!["ACCEPTED", "REJECTED"].includes(reviewStatus)) {
    throw new ApiError(
      400,
      "Invalid review status."
    );
  }

  const updatedApplication =
    await enrollmentRepository.updateApplicationReviewStatus(
      applicationId,
      reviewStatus
    );

  let resolvedEnrollmentId = null;
  if (reviewStatus === "ACCEPTED") {
    // If enrollment already exists (created on payment), just activate it
    const existingEnrollment =
      await enrollmentRepository.findEnrollmentByApplicationId(applicationId);

    if (existingEnrollment) {
      // Set Approved Date upon approval without touching any saved registration snapshot
      await enrollmentRepository.activateLaunchpadEnrollment(existingEnrollment._id);
      resolvedEnrollmentId = existingEnrollment.enrollmentId || null;
    } else {
      // Legacy flow: create enrollment now
      const created = await createLaunchpadEnrollment(applicationId);
      resolvedEnrollmentId = created?.enrollmentId || null;
    }
  } else if (reviewStatus === "REJECTED") {
    const updatedEnrollment =
      await enrollmentRepository.updateLaunchpadEnrollmentStatusByApplicationId(
        applicationId,
        {
          status: "REJECTED",
          rejectionReason: rejectionReason || "",
        }
      );
    resolvedEnrollmentId = updatedEnrollment?.enrollmentId || null;
  }

  await notifyLaunchpadStudent({
    candidateId: application.candidateId,
    status: reviewStatus,
    rejectionReason,
    enrollmentId: resolvedEnrollmentId,
    selectedProfile: application.selectedProfile || null,
  });

  try {
    const { handleLaunchpadStatusOrPaymentChange } = await import(
      "../../refer-earn/referEarn.service.js"
    );
    await handleLaunchpadStatusOrPaymentChange({
      candidateId: application.candidateId,
      status: reviewStatus === "ACCEPTED" ? "ONGOING" : "REJECTED",
      enrollmentId: resolvedEnrollmentId || "",
    });
  } catch (refErr) {
    console.warn("Refer & Earn launchpad review hook failed:", refErr?.message);
  }

  return updatedApplication;
};

export const getLaunchpadEnrollmentStats = async () => {
  return enrollmentRepository.getLaunchpadEnrollmentStats();
};



export const getLaunchpadEnrollments = async ({
  page = 1,
  limit = 10,
  search = "",
  status,
  companyId,
  sortBy = "createdAt",
  sortOrder = "desc",
}) => {
  const parsedPage = Number(page);
  const parsedLimit = Number(limit);

  if (
    !Number.isInteger(parsedPage) ||
    parsedPage < 1
  ) {
    throw new ApiError(400, "Invalid page number.");
  }

  if (
    !Number.isInteger(parsedLimit) ||
    parsedLimit < 1 ||
    parsedLimit > 100
  ) {
    throw new ApiError(
      400,
      "Limit must be between 1 and 100."
    );
  }

  const allowedStatuses = [
    "PENDING",
    "ONGOING",
    "COMPLETED",
    "ONBOARDED",
    "CLOSED",
    "REJECTED",
    "REFUND",
  ];

  if (status && !allowedStatuses.includes(status)) {
    throw new ApiError(400, "Invalid enrollment status.");
  }

  const allowedSortFields = [
    "createdAt",
    "enrollmentId",
    "startDate",
    "status",
  ];

  if (!allowedSortFields.includes(sortBy)) {
    throw new ApiError(400, "Invalid sort field.");
  }

  if (!["asc", "desc"].includes(sortOrder)) {
    throw new ApiError(
      400,
      "Sort order must be either asc or desc."
    );
  }

  const result = await enrollmentRepository.getLaunchpadEnrollments({
    page: parsedPage,
    limit: parsedLimit,
    search: search.trim(),
    status,
    companyId,
    sortBy,
    sortOrder,
  });

  return {
    ...result,
    enrollments: (result?.enrollments || []).map(enrichLaunchpadEnrollment),
  };
};

export const getLaunchpadEnrollmentProfile = async (enrollmentId) => {
  if (!enrollmentId?.trim()) {
    throw new ApiError(
      400,
      "Enrollment ID is required."
    );
  }

  const enrollment =
    await enrollmentRepository.findLaunchpadEnrollmentById(
      enrollmentId.trim()
    );

  if (!enrollment) {
    throw new ApiError(
      404,
      "Corporate Launchpad enrollment not found."
    );
  }

  return enrichLaunchpadEnrollment(enrollment);
};

const requireLaunchpadDoc = async (enrollmentId) => {
  if (!enrollmentId?.trim()) {
    throw new ApiError(400, "Enrollment ID is required.");
  }
  const doc = await enrollmentRepository.findLaunchpadEnrollmentDocById(
    enrollmentId.trim()
  );
  if (!doc) {
    throw new ApiError(404, "Corporate Launchpad enrollment not found.");
  }
  return doc;
};

const findOfflinePaymentEntry = (doc, paymentId, actionVerb) => {
  if (!paymentId?.trim()) {
    throw new ApiError(400, "Payment ID is required.");
  }
  const index = (doc.payments || []).findIndex(
    (p) => String(p._id || p.id) === String(paymentId.trim())
  );
  if (index === -1) {
    throw new ApiError(404, "Payment record not found.");
  }
  const entry = doc.payments[index];
  if (entry.isOffline === false) {
    throw new ApiError(400, `Portal registration payment cannot be ${actionVerb}.`);
  }
  return { entry, index };
};

const validateAndParseOfflinePayment = (
  {
    amount,
    date,
    mode,
    account,
    verification = "Verified — Receipt confirmed",
    reference = "",
    remarks = "",
  },
  maxBalance,
  defaultRemarks = ""
) => {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    throw new ApiError(400, "Payment amount must be greater than 0.");
  }
  const isVerified = isVerifiedPaymentEntry({ verification, isOffline: true });
  if (isVerified && numericAmount > maxBalance) {
    throw new ApiError(
      400,
      `Amount cannot exceed remaining balance of ₹${maxBalance.toLocaleString("en-IN")}.`
    );
  }
  const parsedDate = new Date(date);
  if (Number.isNaN(parsedDate.getTime())) {
    throw new ApiError(400, "Invalid payment date.");
  }
  return {
    isVerified,
    parsedDate,
    normalized: {
      date: parsedDate,
      amount: numericAmount,
      mode: String(mode).trim(),
      account: String(account).trim(),
      verification: String(verification).trim(),
      reference: String(reference || "").trim() || "—",
      remarks: String(remarks || "").trim() || defaultRemarks,
    },
  };
};

export const updateLaunchpadEnrollmentStatus = async (
  enrollmentId,
  {
    status,
    rejectionReason = "",
    onboardingStartDate,
    onboardingEndDate,
    onboardingCompanyName,
  }
) => {
  const doc = await requireLaunchpadDoc(enrollmentId);
  const updateSet = { status };

  if (status === "ONGOING") {
    updateSet.startDate = doc.startDate || new Date();
    updateSet.rejectionReason = "";
    if (doc.applicationId) {
      await enrollmentRepository.updateApplicationReviewStatus(
        doc.applicationId,
        "ACCEPTED"
      );
    }
  } else if (status === "REJECTED") {
    updateSet.rejectionReason = rejectionReason || "";
    updateSet.rejectedAt = doc.rejectedAt || new Date();
    if (doc.applicationId) {
      await enrollmentRepository.updateApplicationReviewStatus(
        doc.applicationId,
        "REJECTED"
      );
    }
  } else if (status === "CLOSED") {
    updateSet.closedAt = doc.closedAt || new Date();
  } else if (status === "REFUND") {
    updateSet.refundedAt = doc.refundedAt || new Date();
  } else if (status === "ONBOARDED") {
    let parsedStart = doc.onboardingStartDate || null;
    let parsedEnd = doc.onboardingEndDate || null;
    if (onboardingStartDate) {
      parsedStart = new Date(onboardingStartDate);
      if (Number.isNaN(parsedStart.getTime())) {
        throw new ApiError(400, "Invalid onboarding start date.");
      }
    }
    if (onboardingEndDate) {
      parsedEnd = new Date(onboardingEndDate);
      if (Number.isNaN(parsedEnd.getTime())) {
        throw new ApiError(400, "Invalid onboarding end date.");
      }
    }
    if (parsedStart && parsedEnd && parsedEnd < parsedStart) {
      throw new ApiError(
        400,
        "Onboarding end date cannot be before start date."
      );
    }
    updateSet.completedAt = doc.completedAt || new Date();
    updateSet.onboardedAt = doc.onboardedAt || new Date();
    if (parsedStart) updateSet.onboardingStartDate = parsedStart;
    if (parsedEnd) updateSet.onboardingEndDate = parsedEnd;
    if (typeof onboardingCompanyName === "string" && onboardingCompanyName.trim()) {
      updateSet.onboardingCompanyName = onboardingCompanyName.trim();
    }
  } else if (status === "COMPLETED") {
    const profile = await getLaunchpadEnrollmentProfile(
      doc.enrollmentId || enrollmentId.trim()
    );
    if (profile.remainingDue > 0) {
      throw new ApiError(
        400,
        "Payment cannot be marked completed while Remaining Due is greater than 0."
      );
    }
    updateSet.completedAt = doc.completedAt || new Date();
  } else if (status === "PENDING") {
    updateSet.rejectionReason = "";
    updateSet.startDate = null;
    updateSet.completedAt = null;
    updateSet.onboardedAt = null;
    updateSet.onboardingStartDate = null;
    updateSet.onboardingEndDate = null;
    updateSet.onboardingCompanyName = "";
    updateSet.rejectedAt = null;
    updateSet.refundedAt = null;
    updateSet.closedAt = null;
    if (doc.applicationId) {
      await enrollmentRepository.updateApplicationReviewStatus(
        doc.applicationId,
        "UNDER_REVIEW"
      );
    }
  }

  await enrollmentRepository.updateLaunchpadEnrollmentById(doc._id, updateSet);

  if (doc.status !== status || (status === "REJECTED" && rejectionReason && doc.rejectionReason !== rejectionReason)) {
    await notifyLaunchpadStudent({
      candidateId: doc.candidateId,
      status,
      rejectionReason,
      enrollmentId: doc.enrollmentId || enrollmentId.trim(),
    });
  }

  try {
    const { handleLaunchpadStatusOrPaymentChange } = await import(
      "../../refer-earn/referEarn.service.js"
    );
    await handleLaunchpadStatusOrPaymentChange({
      candidateId: doc.candidateId,
      status,
      enrollmentId: doc.enrollmentId || enrollmentId.trim(),
      totalFee: doc.totalFee,
    });
  } catch (refErr) {
    console.warn("Refer & Earn launchpad status hook failed:", refErr?.message);
  }

  return getLaunchpadEnrollmentProfile(doc.enrollmentId || enrollmentId.trim());
};

const syncEnrollmentStatusAfterPaymentChange = (
  doc,
  totalPaid,
  totalFee,
  paymentDate
) => {
  if (totalPaid >= totalFee) {
    if (doc.status === "ONGOING") {
      doc.status = "COMPLETED";
      const minDate = doc.startDate || doc.registrationStartDate || doc.createdAt;
      const candidateDate = paymentDate || new Date();
      doc.completedAt =
        doc.completedAt ||
        (minDate && new Date(candidateDate) < new Date(minDate)
          ? new Date()
          : candidateDate);
    }
  } else if (doc.status === "COMPLETED") {
    doc.status = "ONGOING";
    doc.completedAt = null;
    doc.startDate = doc.startDate || new Date();
  }
};

export const recordLaunchpadOfflinePayment = async (
  enrollmentId,
  payload,
  recordedBy = "Admin"
) => {
  const doc = await requireLaunchpadDoc(enrollmentId);

  if (doc.status === "PENDING") {
    throw new ApiError(
      400,
      "Enrollment must be approved before recording offline payments."
    );
  }
  if (doc.status === "REJECTED") {
    throw new ApiError(
      400,
      "Cannot record payment for a rejected enrollment."
    );
  }

  const profile = await getLaunchpadEnrollmentProfile(
    doc.enrollmentId || enrollmentId.trim()
  );
  const { isVerified, parsedDate, normalized } = validateAndParseOfflinePayment(
    payload,
    profile.remainingDue,
    "Offline payment recorded by admin"
  );

  doc.payments.push({
    ...normalized,
    recordedBy: recordedBy || "Admin",
    isOffline: true,
  });

  const newTotalPaid =
    profile.totalPaid + (isVerified ? normalized.amount : 0);
  syncEnrollmentStatusAfterPaymentChange(
    doc,
    newTotalPaid,
    profile.totalFee,
    parsedDate
  );

  await doc.save();

  try {
    await syncBrokerCommissionForLaunchpadCandidate({
      candidateId: doc.candidateId,
      totalPaid: newTotalPaid,
      totalFee: profile.totalFee,
      enrollmentStatus: doc.status,
    });
  } catch (commissionErr) {
    logger.warn("Broker commission sync failed after recording payment", {
      enrollmentId: doc.enrollmentId,
      message: commissionErr.message,
    });
  }

  try {
    const { handleLaunchpadStatusOrPaymentChange } = await import(
      "../../refer-earn/referEarn.service.js"
    );
    await handleLaunchpadStatusOrPaymentChange({
      candidateId: doc.candidateId,
      status: doc.status,
      enrollmentId: doc.enrollmentId || enrollmentId.trim(),
      totalFee: profile.totalFee,
    });
  } catch (refErr) {
    console.warn("Refer & Earn offline payment hook failed:", refErr?.message);
  }

  return getLaunchpadEnrollmentProfile(doc.enrollmentId || enrollmentId.trim());
};

export const updateLaunchpadOfflinePayment = async (
  enrollmentId,
  paymentId,
  payload,
  recordedBy = "Admin"
) => {
  const doc = await requireLaunchpadDoc(enrollmentId);
  const { entry } = findOfflinePaymentEntry(doc, paymentId, "modified");

  const profile = await getLaunchpadEnrollmentProfile(
    doc.enrollmentId || enrollmentId.trim()
  );
  const previousVerifiedAmount = isVerifiedPaymentEntry(entry)
    ? Number(entry.amount) || 0
    : 0;
  const effectiveBalance = profile.remainingDue + previousVerifiedAmount;

  const { isVerified, parsedDate, normalized } = validateAndParseOfflinePayment(
    payload,
    effectiveBalance,
    ""
  );

  Object.assign(entry, normalized, {
    recordedBy: entry.recordedBy || recordedBy || "Admin",
  });

  const newTotalPaid =
    profile.totalPaid -
    previousVerifiedAmount +
    (isVerified ? normalized.amount : 0);
  syncEnrollmentStatusAfterPaymentChange(
    doc,
    newTotalPaid,
    profile.totalFee,
    parsedDate
  );

  await doc.save();

  try {
    await syncBrokerCommissionForLaunchpadCandidate({
      candidateId: doc.candidateId,
      totalPaid: newTotalPaid,
      totalFee: profile.totalFee,
      enrollmentStatus: doc.status,
    });
  } catch (commissionErr) {
    logger.warn("Broker commission sync failed after updating payment", {
      enrollmentId: doc.enrollmentId,
      message: commissionErr.message,
    });
  }

  try {
    const { handleLaunchpadStatusOrPaymentChange } = await import(
      "../../refer-earn/referEarn.service.js"
    );
    await handleLaunchpadStatusOrPaymentChange({
      candidateId: doc.candidateId,
      status: doc.status,
      enrollmentId: doc.enrollmentId || enrollmentId.trim(),
      totalFee: profile.totalFee,
    });
  } catch (refErr) {
    console.warn("Refer & Earn offline payment update hook failed:", refErr?.message);
  }

  return getLaunchpadEnrollmentProfile(doc.enrollmentId || enrollmentId.trim());
};

export const deleteLaunchpadOfflinePayment = async (
  enrollmentId,
  paymentId
) => {
  const doc = await requireLaunchpadDoc(enrollmentId);
  const { entry, index } = findOfflinePaymentEntry(doc, paymentId, "deleted");

  const profile = await getLaunchpadEnrollmentProfile(
    doc.enrollmentId || enrollmentId.trim()
  );
  const removedVerifiedAmount = isVerifiedPaymentEntry(entry)
    ? Number(entry.amount) || 0
    : 0;

  doc.payments.splice(index, 1);

  const newTotalPaid = Math.max(0, profile.totalPaid - removedVerifiedAmount);
  syncEnrollmentStatusAfterPaymentChange(
    doc,
    newTotalPaid,
    profile.totalFee,
    null
  );

  await doc.save();

  try {
    await syncBrokerCommissionForLaunchpadCandidate({
      candidateId: doc.candidateId,
      totalPaid: newTotalPaid,
      totalFee: profile.totalFee,
      enrollmentStatus: doc.status,
    });
  } catch (commissionErr) {
    logger.warn("Broker commission sync failed after deleting payment", {
      enrollmentId: doc.enrollmentId,
      message: commissionErr.message,
    });
  }

  try {
    const { handleLaunchpadStatusOrPaymentChange } = await import(
      "../../refer-earn/referEarn.service.js"
    );
    await handleLaunchpadStatusOrPaymentChange({
      candidateId: doc.candidateId,
      status: doc.status,
      enrollmentId: doc.enrollmentId || enrollmentId.trim(),
      totalFee: profile.totalFee,
    });
  } catch (refErr) {
    console.warn("Refer & Earn offline payment delete hook failed:", refErr?.message);
  }

  return getLaunchpadEnrollmentProfile(doc.enrollmentId || enrollmentId.trim());
};


// internship

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DEFAULT_SELECTION_TIMELINE_DAYS = 100;
const IST_TIMEZONE = "Asia/Kolkata";
const istDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: IST_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const parseValidDate = (value) => {
  if (value === null || value === undefined) return null;
  if (
    !(value instanceof Date) &&
    typeof value !== "string" &&
    typeof value !== "number"
  ) {
    return null;
  }
  if (typeof value === "string" && !value.trim()) {
    return null;
  }
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const toISTDayNumber = (value) => {
  const date = parseValidDate(value);
  if (!date) return null;

  const parts = istDateFormatter.formatToParts(date);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return null;
  }

  return Math.floor(Date.UTC(year, month - 1, day) / MS_PER_DAY);
};

export const formatTimeCycleLabel = (remainingDays) =>
  remainingDays === 1 ? "1 Day" : `${remainingDays} Days`;

/**
 * Computes remaining internship time-cycle countdown from the enrollment start
 * timestamp and saved duration snapshot using Asia/Kolkata (IST) calendar dates.
 * The 100-day guarantee also applies to legacy records with shorter or missing snapshots.
 */
export const calculateInternshipTimeCycle = (
  enrollmentTimestamp,
  referenceNow = new Date(),
  durationDays = null
) => {
  const parsedDuration = parseValidDurationDays(durationDays);
  if (parsedDuration === null) {
    return null;
  }

  const startDay = toISTDayNumber(enrollmentTimestamp);
  const currentDay = toISTDayNumber(referenceNow);
  if (startDay === null || currentDay === null) {
    return null;
  }

  const elapsedDays = Math.max(0, currentDay - startDay);
  const remainingDays = Math.max(0, parsedDuration - elapsedDays);
  return {
    elapsedDays,
    remainingDays,
    enrolledDurationDays: parsedDuration,
    timeCycle: formatTimeCycleLabel(remainingDays),
  };
};

export const getSuccessfulPaymentTimestamp = (payment) => {
  if (!payment) return null;
  return parseValidDate(payment.paymentDate) ?? parseValidDate(payment.createdAt);
};

const selectEarlierPayment = (currentPayment, candidatePayment) => {
  if (!currentPayment) return candidatePayment;
  const currentTs = getSuccessfulPaymentTimestamp(currentPayment);
  const candidateTs = getSuccessfulPaymentTimestamp(candidatePayment);
  if (!currentTs) return candidateTs ? candidatePayment : currentPayment;
  if (!candidateTs) return currentPayment;
  return candidateTs.getTime() < currentTs.getTime()
    ? candidatePayment
    : currentPayment;
};

const buildInternshipPaymentMap = async (candidateIds) => {
  const paymentMap = new Map();
  if (!Array.isArray(candidateIds) || candidateIds.length === 0) {
    return paymentMap;
  }

  const payments = await Payment.find({
    moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
    paymentStatus: PAYMENT_STATUSES.SUCCESS,
    referenceId: { $in: candidateIds },
  }).lean();

  for (const payment of payments) {
    const key = String(payment.referenceId);
    paymentMap.set(key, selectEarlierPayment(paymentMap.get(key), payment));
  }

  return paymentMap;
};

const resolveTimeCycleFields = (enrollment, paymentTimestamp, referenceNow) => {
  const recordedDurationDays = parseValidDurationDays(
    enrollment?.enrolledDurationDays
  );
  const enrolledDurationDays =
    recordedDurationDays || DEFAULT_SELECTION_TIMELINE_DAYS;
  const startTimestamp =
    paymentTimestamp ?? parseValidDate(enrollment?.createdAt);
  const computedCycle = startTimestamp
    ? calculateInternshipTimeCycle(
        startTimestamp,
        referenceNow,
        enrolledDurationDays
      )
    : null;

  return {
    enrolledDurationDays,
    remainingDays: computedCycle ? computedCycle.remainingDays : null,
    timeCycle: computedCycle ? computedCycle.timeCycle : "Not recorded",
  };
};

const formatEnrollmentFields = (
  enrollment,
  payment = null,
  referenceNow = new Date()
) => {
  const candidate = enrollment.candidateId;
  const name = candidate
    ? `${candidate.firstName || ""} ${candidate.lastName || ""}`.trim() || "N/A"
    : "N/A";
  const email = candidate?.userId?.email || candidate?.email || "N/A";
  const phone = candidate?.personal?.contactNumber || "N/A";
  const uniqueId =
    candidate?.uniqueId ||
    (candidate?._id
      ? "HS" + String(candidate.userId?._id || candidate._id).slice(-6).toUpperCase()
      : "N/A");

  let displayStatus = enrollment.status || "PENDING";
  if (displayStatus === "ONGOING") displayStatus = "Ongoing Internship";
  else if (displayStatus === "RUNNING") displayStatus = "Running Internship";
  else if (displayStatus === "PENDING") displayStatus = "Pending";
  else if (displayStatus === "SELECTED") displayStatus = "Selected";
  else if (displayStatus === "REJECTED") displayStatus = "Rejected";
  else if (displayStatus === "REFUND") displayStatus = "Refund";
  else if (displayStatus === "COMPLETED") displayStatus = "Completed";

  const formatIsoDateOnly = (val) => {
    const parsed = parseValidDate(val);
    return parsed ? parsed.toISOString().slice(0, 10) : null;
  };
  const formatIsoTimestamp = (val) => {
    const parsed = parseValidDate(val);
    return parsed ? parsed.toISOString() : null;
  };

  const paymentTimestamp = getSuccessfulPaymentTimestamp(payment);
  const { enrolledDurationDays, remainingDays, timeCycle } =
    resolveTimeCycleFields(enrollment, paymentTimestamp, referenceNow);

  const feePaid = payment?.amount != null ? `₹${payment.amount.toLocaleString("en-IN")}` : null;
  const amountPaid = payment?.amount != null ? Number(payment.amount) : null;
  const couponCode = payment
    ? typeof payment.couponCode === "string" && payment.couponCode.trim()
      ? payment.couponCode.trim()
      : null
    : null;
  const discountAmount = payment
    ? payment.discountAmount != null && Number.isFinite(Number(payment.discountAmount))
      ? Number(payment.discountAmount)
      : 0
    : null;
  const internshipProfile =
    enrollment.applicationId?.internshipProgramSelection?.internshipProgram ||
    enrollment.internshipId?.title ||
    "Internship Program";
  const enrollmentDateSource =
    parseValidDate(enrollment?.createdAt) ?? paymentTimestamp;

  return {
    enrollmentId: formatInternshipEnrollmentId(enrollment),
    name,
    email,
    phone,
    mobile: phone,
    uniqueId,
    status: displayStatus,
    rawStatus: enrollment.status || "PENDING",
    timeCycle,
    remainingDays,
    enrolledDurationDays,
    paymentDate: paymentTimestamp ? paymentTimestamp.toISOString() : null,
    paymentCompletedDate: paymentTimestamp
      ? paymentTimestamp.toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          timeZone: IST_TIMEZONE,
        })
      : null,
    feePaid,
    amountPaid,
    couponCode,
    discountAmount,
    internshipProfile,
    // The profile (role) the student picked in the enrollment form; null for
    // enrollments made before students could choose one.
    selectedProfile: payment?.selectedProfile || null,
    college: candidate?.academics?.higherEducation?.collegeName || null,
    branch: candidate?.academics?.higherEducation?.stream || null,
    degree: candidate?.academics?.higherEducation?.degree || null,
    qualification: candidate?.academics?.higherEducation?.degree || null,
    yearOfPassing: candidate?.academics?.higherEducation?.passingYear || null,
    createdAt: formatIsoTimestamp(enrollmentDateSource),
    enrollmentDate: enrollmentDateSource
      ? enrollmentDateSource.toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          timeZone: IST_TIMEZONE,
        })
      : null,
    applicationId: enrollment.applicationId?._id || enrollment.applicationId || null,
    candidateId: candidate?._id || null,
    internshipStartDate: formatIsoDateOnly(enrollment.internshipStartDate),
    internshipEndDate: formatIsoDateOnly(enrollment.internshipEndDate),
    refundMode: enrollment.refundMode || "",
    refundDate: formatIsoDateOnly(enrollment.refundDate),
    transactionId: enrollment.transactionId || "",
    refundNotes: enrollment.refundNotes || "",
    feedbackNotes: enrollment.feedbackNotes || candidate?.adminFeedback || "",
    acceptedAt: formatIsoTimestamp(enrollment.acceptedAt),
    startedAt: formatIsoTimestamp(enrollment.startedAt),
    rejectedAt: formatIsoTimestamp(enrollment.rejectedAt),
    refundedAt: formatIsoTimestamp(enrollment.refundedAt),
    completedAt: formatIsoTimestamp(enrollment.completedAt),
  };
};

export const getEnrollmentStatsService = async () => {
  return await getEnrollmentStats();
};

export const getEnrollmentsService = async ({
  search,
  status,
  startDate,
  endDate,
  page = 1,
  limit = 10,
}) => {
  const { enrollments, totalRecords } = await findEnrollments({
    search,
    status,
    startDate,
    endDate,
    page,
    limit,
  });

  const candidateIds = enrollments
    .map((e) => e.candidateId?._id)
    .filter(Boolean);

  const paymentMap = await buildInternshipPaymentMap(candidateIds);

  const totalPages = Math.ceil(totalRecords / limit);

  const formattedStudents = enrollments.map((enrollment, index) => {
    const candidateId = enrollment.candidateId?._id;
    const payment = candidateId ? paymentMap.get(String(candidateId)) : null;
    const formatted = formatEnrollmentFields(enrollment, payment);
    return {
      sNo: (page - 1) * limit + index + 1,
      id: enrollment._id,
      ...formatted,
    };
  });

  return {
    students: formattedStudents,
    pagination: {
      currentPage: page,
      limit,
      totalRecords,
      totalPages,
    },
  };
};

export const exportEnrollmentsCsvService = async ({ search, status, startDate, endDate }) => {
  // Query all matching enrollments (no pagination limits)
  const { enrollments } = await findEnrollments({
    search,
    status,
    startDate,
    endDate,
  });

  const candidateIds = enrollments
    .map((e) => e.candidateId?._id)
    .filter(Boolean);

  const paymentMap = await buildInternshipPaymentMap(candidateIds);

  const flatData = enrollments.map((enrollment, index) => {
    const candidateId = enrollment.candidateId?._id;
    const payment = candidateId ? paymentMap.get(String(candidateId)) : null;
    const formatted = formatEnrollmentFields(enrollment, payment);
    return {
      "S.No.": index + 1,
      Name: formatted.name,
      Email: formatted.email,
      Phone: formatted.phone,
      Status: formatted.status,
      "Time Cycle": formatted.timeCycle,
    };
  });

  const parser = new Parser({
    fields: ["S.No.", "Name", "Email", "Phone", "Status", "Time Cycle"],
  });

  return parser.parse(flatData);
};

const isDuplicateWriteError = (writeErr) =>
  writeErr?.code === 11000 || writeErr?.err?.code === 11000;

const isOnlyDuplicateKeyError = (err) => {
  if (Array.isArray(err?.writeErrors) && err.writeErrors.length > 0) {
    return err.writeErrors.every(isDuplicateWriteError);
  }
  return err?.code === 11000;
};

export const syncRefundRequests = async () => {
  const eligibleEnrollments = await InternshipEnrollment.find({
    timeCycle: { $gte: 30 },
  })
    .select("_id candidateId")
    .populate("candidateId", "_id userId")
    .lean();

  if (!eligibleEnrollments.length) return;

  const validEnrollments = eligibleEnrollments.filter(
    (enrollment) => enrollment.candidateId && enrollment.candidateId.userId
  );
  if (!validEnrollments.length) return;

  const enrollmentIds = validEnrollments.map((e) => e._id);
  const candidateUserIds = [
    ...new Set(validEnrollments.map((e) => String(e.candidateId.userId))),
  ];

  const [existingRefunds, payments] = await Promise.all([
    Refund.find({ enrollmentId: { $in: enrollmentIds } })
      .select("enrollmentId")
      .lean(),
    Payment.find({
      userId: { $in: candidateUserIds },
      moduleType: "InternshipProgram",
      paymentStatus: "SUCCESS",
    })
      .select("userId amount razorpayOrderId")
      .lean(),
  ]);

  const existingEnrollmentIds = new Set(
    existingRefunds.map((refund) => String(refund.enrollmentId))
  );

  const paymentByUserId = new Map();
  for (const payment of payments) {
    const uid = String(payment.userId);
    if (!paymentByUserId.has(uid) && payment.razorpayOrderId) {
      paymentByUserId.set(uid, payment);
    }
  }

  const now = new Date();
  const docsToInsert = [];

  for (const enrollment of validEnrollments) {
    const enrollmentIdStr = String(enrollment._id);
    if (existingEnrollmentIds.has(enrollmentIdStr)) continue;

    const payment = paymentByUserId.get(String(enrollment.candidateId.userId));
    if (!payment) continue;

    existingEnrollmentIds.add(enrollmentIdStr);
    docsToInsert.push({
      // Deterministic per-enrollment idempotency key prevents cross-call requestId collisions.
      requestId: `REF-${enrollmentIdStr.toUpperCase()}`,
      candidateId: enrollment.candidateId._id,
      enrollmentId: enrollment._id,
      orderId: payment.razorpayOrderId,
      programName: "Premium Internship Program",
      amount: payment.amount,
      reason: "30 days cycle completed",
      status: "PENDING",
      requestedOn: now,
    });
  }

  if (!docsToInsert.length) return;

  try {
    await Refund.insertMany(docsToInsert, { ordered: false });
  } catch (err) {
    if (!isOnlyDuplicateKeyError(err)) {
      console.error("Error creating refund request during sync:", err);
      throw err;
    }
  }
};

export const getRefundsService = async ({
  search,
  status,
  page = 1,
  limit = 10,
}) => {
  const query = {};

  if (status) {
    query.status = status.toUpperCase();
  }

  const escapedSearch = escapeSearchTerm(search);
  if (escapedSearch) {
    const candidates = await Candidate.find({
      $or: [
        { firstName: { $regex: escapedSearch, $options: "i" } },
        { lastName: { $regex: escapedSearch, $options: "i" } },
      ],
    }).select("_id");
    
    const candidateIds = candidates.map((c) => c._id);
    
    const users = await User.find({
      email: { $regex: escapedSearch, $options: "i" },
    }).select("_id");
    
    if (users.length > 0) {
      const candidatesByEmail = await Candidate.find({
        userId: { $in: users.map((u) => u._id) },
      }).select("_id");
      candidatesByEmail.forEach((c) => {
        if (!candidateIds.some(id => id.toString() === c._id.toString())) {
          candidateIds.push(c._id);
        }
      });
    }

    query.$or = [
      { requestId: { $regex: escapedSearch, $options: "i" } },
      { orderId: { $regex: escapedSearch, $options: "i" } },
      { candidateId: { $in: candidateIds } },
    ];
  }

  const skip = (page - 1) * limit;

  const [refunds, totalRecords] = await Promise.all([
    Refund.find(query)
      .populate({
        path: "candidateId",
        populate: {
          path: "userId",
          select: "email",
        },
      })
      .sort({ requestedOn: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Refund.countDocuments(query),
  ]);

  const totalPages = Math.ceil(totalRecords / limit);

  const formattedRefunds = refunds.map((refund) => {
    const candidate = refund.candidateId;
    const name = candidate ? `${candidate.firstName} ${candidate.lastName}` : "N/A";
    const email = candidate?.userId?.email || "N/A";
    
    return {
      id: refund._id,
      requestId: refund.requestId,
      userDetails: {
        name,
        email,
      },
      orderDetails: {
        orderId: refund.orderId,
        programName: refund.programName,
      },
      amount: refund.amount,
      reason: refund.reason,
      requestedOn: refund.requestedOn,
      status: refund.status,
    };
  });

  return {
    refunds: formattedRefunds,
    pagination: {
      currentPage: page,
      limit,
      totalRecords,
      totalPages,
    },
  };
};

export const getRefundStatsService = async () => {
  const [totalRefundRequests, approvedRefunds, pendingRequests, rejectedRefunds] = await Promise.all([
    Refund.countDocuments(),
    Refund.countDocuments({ status: "APPROVED" }),
    Refund.countDocuments({ status: "PENDING" }),
    Refund.countDocuments({ status: "REJECTED" }),
  ]);

  return {
    totalRefundRequests,
    approvedRefunds,
    pendingRequests,
    rejectedRefunds,
  };
};

export const updateRefundStatusService = async (refundId, status) => {
  const allowedStatuses = ["PENDING", "APPROVED", "REJECTED"];
  const normalizedStatus = status.toUpperCase();

  if (!allowedStatuses.includes(normalizedStatus)) {
    throw new ApiError(400, "Invalid status. Allowed values are PENDING, APPROVED, REJECTED.");
  }

  const refund = await Refund.findById(refundId);
  if (!refund) {
    throw new ApiError(404, "Refund request not found.");
  }

  if (refund.status === "APPROVED") {
    throw new ApiError(400, "Refund request has already been approved.");
  }

  if (refund.status === "REJECTED" && normalizedStatus === "REJECTED") {
    throw new ApiError(400, "Refund request is already rejected.");
  }

  if (normalizedStatus === "APPROVED") {
    // Look up the underlying successful payment
    const payment = await Payment.findOne({
      $or: [
        { razorpayOrderId: refund.orderId },
        { enrollmentId: refund.enrollmentId },
        { candidateId: refund.candidateId },
      ],
      paymentStatus: "SUCCESS",
    });

    const razorpay = getRazorpayInstance();
    if (razorpay && payment?.razorpayPaymentId) {
      try {
        const gatewayRefund = await razorpay.payments.refund(payment.razorpayPaymentId, {
          amount: Math.round(refund.amount * 100),
          notes: {
            refundRequestId: refund.requestId,
            orderId: refund.orderId,
            enrollmentId: String(refund.enrollmentId),
          },
        });
        refund.gatewayRefundId = gatewayRefund.id;
        refund.status = "APPROVED";
        refund.processedAt = new Date();
      } catch (gatewayErr) {
        refund.status = "FAILED";
        refund.failureReason = gatewayErr.message;
        await refund.save();
        throw new ApiError(502, `Payment gateway refund failed: ${gatewayErr.message}`);
      }
    } else {
      // Test environment or offline payment
      refund.gatewayRefundId = `MANUAL_REFUND_${Date.now()}`;
      refund.status = "APPROVED";
      refund.processedAt = new Date();
    }
  } else {
    refund.status = normalizedStatus;
  }

  await refund.save();
  return refund;
};

export const getInternshipEnrollmentProfileService = async (enrollmentId) => {
  if (!enrollmentId || !mongoose.Types.ObjectId.isValid(enrollmentId)) {
    throw new ApiError(400, "Invalid internship enrollment ID format.");
  }

  const enrollment = await findEnrollmentByIdWithDetails(enrollmentId);

  if (!enrollment) {
    throw new ApiError(404, "Internship enrollment not found.");
  }

  let payment = null;
  if (enrollment.candidateId?._id) {
    const paymentMap = await buildInternshipPaymentMap([
      enrollment.candidateId._id,
    ]);
    payment = paymentMap.get(String(enrollment.candidateId._id)) || null;
  }

  const formatted = formatEnrollmentFields(enrollment, payment);

  return {
    ...enrollment,
    formatted,
    feePaid: formatted.feePaid,
    paymentDetails: payment
      ? {
          orderId: payment.razorpayOrderId,
          paymentId: payment.razorpayPaymentId,
          amount: payment.amount,
          currency: payment.currency,
          paymentDate: getSuccessfulPaymentTimestamp(payment),
        }
      : null,
  };
};

export const updateEnrollmentStatusService = async (
  enrollmentId,
  status,
  extraData = {}
) => {
  if (!enrollmentId || !mongoose.Types.ObjectId.isValid(enrollmentId)) {
    throw new ApiError(400, "Invalid internship enrollment ID format.");
  }

  const allowedStatuses = [
    "PENDING",
    "SELECTED",
    "REJECTED",
    "REFUND",
    "ONGOING",
    "RUNNING",
    "COMPLETED",
  ];

  const normalizedStatus =
    typeof status === "string" ? status.trim().toUpperCase() : "";

  if (!allowedStatuses.includes(normalizedStatus)) {
    throw new ApiError(
      400,
      `Invalid status. Allowed values are: ${allowedStatuses.join(", ")}.`
    );
  }

  const updateFields = {};
  const now = new Date();

  if (extraData && typeof extraData === "object") {
    if (extraData.internshipStartDate !== undefined) {
      const parsed = parseValidDate(extraData.internshipStartDate);
      if (extraData.internshipStartDate && !parsed) {
        throw new ApiError(400, "Invalid internship start date.");
      }
      updateFields.internshipStartDate = parsed || null;
    }
    if (extraData.internshipEndDate !== undefined) {
      const parsed = parseValidDate(extraData.internshipEndDate);
      if (extraData.internshipEndDate && !parsed) {
        throw new ApiError(400, "Invalid internship end date.");
      }
      updateFields.internshipEndDate = parsed || null;
    }
    if (extraData.refundDate !== undefined) {
      const parsed = parseValidDate(extraData.refundDate);
      if (extraData.refundDate && !parsed) {
        throw new ApiError(400, "Invalid refund date.");
      }
      updateFields.refundDate = parsed || null;
    }
    if (typeof extraData.refundMode === "string") {
      updateFields.refundMode = extraData.refundMode.trim();
    }
    if (typeof extraData.transactionId === "string") {
      updateFields.transactionId = extraData.transactionId.trim();
    }
    if (typeof extraData.refundNotes === "string") {
      updateFields.refundNotes = extraData.refundNotes.trim();
    }
    if (typeof extraData.feedbackNotes === "string") {
      updateFields.feedbackNotes = extraData.feedbackNotes.trim();
    }
  }

  if (normalizedStatus === "ONGOING" || normalizedStatus === "RUNNING") {
    if (!updateFields.internshipStartDate || !updateFields.internshipEndDate) {
      throw new ApiError(
        400,
        "Internship start date and end date are required for ongoing status."
      );
    }
    if (updateFields.internshipEndDate < updateFields.internshipStartDate) {
      throw new ApiError(
        400,
        "Internship end date cannot be before start date."
      );
    }
  }

  if (normalizedStatus === "SELECTED") updateFields.acceptedAt = now;
  else if (normalizedStatus === "ONGOING" || normalizedStatus === "RUNNING") {
    updateFields.startedAt = now;
  } else if (normalizedStatus === "REJECTED") updateFields.rejectedAt = now;
  else if (normalizedStatus === "REFUND") updateFields.refundedAt = now;
  else if (normalizedStatus === "COMPLETED") updateFields.completedAt = now;

  const updatedEnrollment = await updateEnrollmentStatus(
    enrollmentId,
    normalizedStatus,
    updateFields
  );

  if (!updatedEnrollment) {
    throw new ApiError(404, "Internship enrollment not found.");
  }

  if (
    typeof updateFields.feedbackNotes === "string" &&
    updatedEnrollment.candidateId
  ) {
    await Candidate.findByIdAndUpdate(updatedEnrollment.candidateId, {
      $set: {
        adminFeedback: updateFields.feedbackNotes,
        adminFeedbackUpdatedAt: now,
      },
    });
  }

  try {
    const { handleInternshipStatusChange } = await import(
      "../../refer-earn/referEarn.service.js"
    );
    await handleInternshipStatusChange({
      candidateId: updatedEnrollment.candidateId,
      status: normalizedStatus,
      enrollmentId: String(updatedEnrollment._id),
    });
  } catch (refErr) {
    console.warn("Refer & Earn internship status hook failed:", refErr?.message);
  }

  return updatedEnrollment;
};

const execSelectLean = async (query, fields) => {
  if (!query) return null;
  if (typeof query.select === "function") {
    const selected = query.select(fields);
    return typeof selected?.lean === "function" ? await selected.lean() : await selected;
  }
  if (typeof query.lean === "function") {
    return await query.lean();
  }
  return await query;
};

/**
 * Verifies that a successful InternshipProgram payment points to an existing
 * Candidate document whose userId matches the payment user and exists in User.
 */
const verifyPaymentCandidate = async (payment) => {
  const refId = payment?.referenceId;
  if (!refId || !mongoose.Types.ObjectId.isValid(String(refId))) {
    return { valid: false, reason: "Payment is missing a valid Candidate referenceId" };
  }

  const candidate = await execSelectLean(
    Candidate.findOne({ _id: refId }),
    "_id userId"
  );

  if (!candidate?._id) {
    return { valid: false, reason: "Candidate document not found for payment.referenceId" };
  }

  if (!candidate.userId) {
    return { valid: false, reason: "Candidate document is missing userId link" };
  }

  if (payment.userId && String(candidate.userId) !== String(payment.userId)) {
    return { valid: false, reason: "Candidate userId does not match payment userId" };
  }

  const user = await execSelectLean(
    User.findOne({ _id: candidate.userId }),
    "_id"
  );

  if (!user?._id) {
    return { valid: false, reason: "Linked User document not found for Candidate" };
  }

  return { valid: true, candidateId: candidate._id };
};

export const reconcileEnrollmentsService = async ({
  dryRun = false,
  batchSize = 100,
} = {}) => {
  const summary = {
    totalPaymentsScanned: 0,
    eligiblePayments: 0,
    skippedMissingCandidate: 0,
    enrollmentsCreated: 0,
    applicationsLinked: 0,
    linkableApplications: 0,
    alreadyConsistent: 0,
    conflictsDetected: 0,
    duplicatePayments: 0,
    errors: 0,
    dryRun: Boolean(dryRun),
    sampleSkipped: [],
    sampleErrors: [],
  };

  const seenCandidateIds = new Set();

  const paymentCursor = Payment.find({
    moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
    paymentStatus: PAYMENT_STATUSES.SUCCESS,
  })
    .batchSize(batchSize)
    .cursor();

  for await (const payment of paymentCursor) {
    summary.totalPaymentsScanned++;

    try {
      const verification = await verifyPaymentCandidate(payment);

      if (!verification.valid) {
        summary.skippedMissingCandidate++;
        if (summary.sampleSkipped.length < 20) {
          summary.sampleSkipped.push({
            paymentId: payment._id,
            orderId: payment.razorpayOrderId,
            referenceId: payment.referenceId || null,
            reason: verification.reason,
          });
        }
        continue;
      }

      const candidateId = verification.candidateId;
      const candidateIdStr = String(candidateId);

      summary.eligiblePayments++;

      if (seenCandidateIds.has(candidateIdStr)) {
        summary.duplicatePayments++;
        summary.alreadyConsistent++;
        continue;
      }
      seenCandidateIds.add(candidateIdStr);

      // Look up if an application exists for this candidate
      const application = await execSelectLean(
        PremiumApplication.findOne({ candidateId }),
        "_id"
      );
      const applicationId = application?._id || null;

      if (dryRun) {
        const existingEnrollment = await execSelectLean(
          InternshipEnrollment.findOne({ candidateId }),
          "_id applicationId status"
        );

        if (!existingEnrollment) {
          summary.enrollmentsCreated++;
          if (applicationId) {
            summary.linkableApplications++;
          }
        } else if (!existingEnrollment.applicationId && applicationId) {
          summary.applicationsLinked++;
          summary.linkableApplications++;
        } else if (
          String(existingEnrollment.applicationId) === String(applicationId) ||
          (!existingEnrollment.applicationId && !applicationId)
        ) {
          summary.alreadyConsistent++;
        } else {
          summary.conflictsDetected++;
        }
      } else {
        const result = await ensureEnrollmentAtomic(
          candidateId,
          applicationId
        );

        if (result.linkStatus === "CREATED") {
          summary.enrollmentsCreated++;
          if (applicationId) {
            summary.linkableApplications++;
          }
        } else if (result.linkStatus === "LINKED") {
          summary.applicationsLinked++;
          summary.linkableApplications++;
        } else if (result.linkStatus === "IDEMPOTENT") {
          summary.alreadyConsistent++;
        } else if (result.linkStatus === "CONFLICT") {
          summary.conflictsDetected++;
        }
      }
    } catch (err) {
      summary.errors++;
      logger.error("Error reconciling payment record:", {
        paymentId: payment._id,
        orderId: payment.razorpayOrderId,
        error: err.message,
      });
      if (summary.sampleErrors.length < 20) {
        summary.sampleErrors.push({
          orderId: payment.razorpayOrderId,
          reason: err.message,
        });
      }
    }
  }

  return summary;
};

export default {
  createLaunchpadEnrollment,
  updateLaunchpadApplicationReviewStatus,
  getLaunchpadEnrollmentStats,
  getLaunchpadEnrollments,
  getLaunchpadEnrollmentProfile,
  syncRefundRequests,
  getRefundsService,
  getRefundStatsService,
  updateRefundStatusService,
  getInternshipEnrollmentProfileService,
  updateEnrollmentStatusService,
  reconcileEnrollmentsService,
};
