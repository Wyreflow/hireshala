import { Readable } from "node:stream";
import mongoose from "mongoose";
import candidateManagementRepository from "../repositories/candidate-management.repository.js";
import getDateRange from "../../../../utils/dateRange.util.js";
import Candidate from "../../../candidate/models/candidate.model.js";
import User from "../../../auth/models/user.model.js";
import CareerGuidance, {
  PAYMENT_STATUSES as CAREER_GUIDANCE_PAYMENT_STATUSES,
} from "../../../career-guidance/models/career-guidance.model.js";
import InternshipEnrollment from "../../enrollment-management/models/internship-enrollment.model.js";
import Payment, {
  PAYMENT_MODULES,
  PAYMENT_STATUSES,
} from "../../../payment/models/payment.model.js";
import ApiError from "../../../../utils/apiError.util.js";
import {
  MAX_RESUME_BYTES,
  assertSafeExternalUrl,
  fetchResumeUpstream,
} from "../../../../utils/resumeUrl.util.js";
import cloudinary, { isCloudinaryConfigured } from "../../../../config/cloudinary.config.js";
import { deleteFromCloudinary } from "../../../../services/upload.service.js";
import logger from "../../../../config/logger.config.js";
import env from "../../../../config/env.config.js";
import paymentRepository from "../../../payment/repositories/payment.repository.js";
import {
  formatInrCurrency,
  formatPaymentDateDisplay,
  normalizeOnlinePayment,
  resolveServiceName,
} from "../../payment-management/utils/payment-management.utils.js";
import {
  addCalendarMonths,
  getPlanDurationMonths,
} from "../../../career-guidance/career-guidance-plans.util.js";

/* DATE FILTER */
const buildDateFilter = ({
  period = "all",
  startDate,
  endDate,
} = {}) => {
  if (!period || period === "all") {
    if (startDate || endDate) {
      const {
        startDate: from,
        endDate: to,
      } = getDateRange(startDate, endDate, "custom");
      return {
        createdAt: {
          $gte: from,
          $lte: to,
        },
      };
    }
    return {};
  }

  const {
    startDate: from,
    endDate: to,
  } = getDateRange(startDate, endDate, period);

  return {
    createdAt: {
      $gte: from,
      $lte: to,
    },
  };
};

/* PAGINATION */
const MAX_PAGE_SIZE = 1000;
const getPagination = (page = 1, limit = 10) => {
  const parsedPage = Number(page);
  const parsedLimit = Number(limit);

  if (!Number.isInteger(parsedPage) || parsedPage < 1) {
    throw new TypeError("Page must be a positive integer");
  }

  if (
    !Number.isInteger(parsedLimit) ||
    parsedLimit < 1 ||
    parsedLimit > MAX_PAGE_SIZE
  ) {
    throw new TypeError(`Limit must be between 1 and ${MAX_PAGE_SIZE}`);
  }

  return {
    page: parsedPage,
    limit: parsedLimit,
  };
};

/* STUDENT FILTER VALIDATION */
const buildStudentFilter = ({
  search,
  gender,
  passingYear,
  lookingFor,
  profileStatus,
  currentState,
  birthplaceState,
  collegeState,
  degree,
  tenthPercentage,
  twelfthPercentage,
  totalExp,
  internshipExp,
  fullTimeExp,
  openToWork
} = {}) => {
  const result = {};

  if (search?.trim()) {
    result.search = search.trim();
  }

  if (gender?.trim() && gender !== "All") {
    result.gender = gender.trim();
  }

  // Sanitize passingYear: ignore "All Years", empty strings, and non-numeric inputs safely
  if (
    passingYear !== undefined &&
    passingYear !== null &&
    passingYear !== "" &&
    passingYear !== "All Years" &&
    passingYear !== "all"
  ) {
    const year = Number(passingYear);
    if (Number.isInteger(year)) {
      result.passingYear = year;
    }
  }

  if (lookingFor?.trim() && lookingFor !== "All") {
    result.lookingFor = lookingFor.trim();
  }

  if (profileStatus?.trim() && profileStatus !== "All") {
    const status = profileStatus.toLowerCase().trim();
    if (status === "complete") {
      result.profileStatus = true;
    } else if (status === "incomplete") {
      result.profileStatus = false;
    }
  }

  // Extended filter parameters
  if (currentState?.trim() && currentState !== "All") result.currentState = currentState.trim();
  if (birthplaceState?.trim() && birthplaceState !== "All") result.birthplaceState = birthplaceState.trim();
  if (collegeState?.trim() && collegeState !== "All") result.collegeState = collegeState.trim();
  if (degree?.trim() && degree !== "All") result.degree = degree.trim();
  if (tenthPercentage?.trim() && tenthPercentage !== "All") result.tenthPercentage = tenthPercentage.trim();
  if (twelfthPercentage?.trim() && twelfthPercentage !== "All") result.twelfthPercentage = twelfthPercentage.trim();
  if (totalExp !== undefined && totalExp !== "" && totalExp !== "All") result.totalExp = totalExp;
  if (internshipExp !== undefined && internshipExp !== "" && internshipExp !== "All") result.internshipExp = internshipExp;
  if (fullTimeExp !== undefined && fullTimeExp !== "" && fullTimeExp !== "All") result.fullTimeExp = fullTimeExp;
  if (openToWork !== undefined && openToWork !== "" && openToWork !== "All") result.openToWork = openToWork;

  return result;
};

/* ACCOUNT STATS */
const getAccountStats = async ({
  period = "all",
  startDate,
  endDate,
} = {}) => {
  const dateFilter = buildDateFilter({
    period,
    startDate,
    endDate,
  });

  return candidateManagementRepository.getAccountStats(
    dateFilter,
  );
};

const ANALYTICS_TIMEZONE = "Asia/Kolkata";

const pad2 = (value) => String(value).padStart(2, "0");

const getIstDateParts = (date = new Date()) => {
  const formatted = new Intl.DateTimeFormat("en-CA", {
    timeZone: ANALYTICS_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
  const [year, month, day] = formatted.split("-").map(Number);
  return { year, month, day };
};

const toCountMap = (entries = [], keyPattern) => {
  const map = new Map();
  if (!Array.isArray(entries)) return map;
  for (const item of entries) {
    const key = typeof item?._id === "string" ? item._id.trim() : "";
    if (keyPattern.test(key)) {
      map.set(key, (map.get(key) || 0) + (Number(item?.count) || 0));
    }
  }
  return map;
};

const buildMonthlyRegistrationSeries = (rawMonths = [], period = "all", now = new Date()) => {
  const countsByMonth = toCountMap(rawMonths, /^\d{4}-\d{2}$/);
  const { year, month } = getIstDateParts(now);

  if (period === "this_year") {
    return Array.from({ length: 12 }, (_, idx) => {
      const key = `${year}-${pad2(idx + 1)}`;
      return { _id: key, count: countsByMonth.get(key) || 0 };
    });
  }

  // Rolling 12 months ending at the current month (in IST)
  return Array.from({ length: 12 }, (_, idx) => {
    const d = new Date(Date.UTC(year, month - 1 - (11 - idx), 1));
    const key = `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}`;
    return { _id: key, count: countsByMonth.get(key) || 0 };
  });
};

const buildDailyRegistrationSeries = (rawDays = [], period, now = new Date()) => {
  const countsByDay = toCountMap(rawDays, /^\d{4}-\d{2}-\d{2}$/);
  const { year, month, day } = getIstDateParts(now);

  if (period === "this_week") {
    const anchor = new Date(Date.UTC(year, month - 1, day));
    const dayOfWeek = anchor.getUTCDay();
    const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    return Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(Date.UTC(year, month - 1, day - diffToMonday + idx));
      const key = `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
      return { _id: key, count: countsByDay.get(key) || 0 };
    });
  }

  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return Array.from({ length: daysInMonth }, (_, idx) => {
    const key = `${year}-${pad2(month)}-${pad2(idx + 1)}`;
    return { _id: key, count: countsByDay.get(key) || 0 };
  });
};

/* STUDENT ANALYTICS */
const getStudentAnalytics = async ({
  period = "all",
  startDate,
  endDate,
  now = new Date(),
} = {}) => {
  const dateFilter = buildDateFilter({
    period,
    startDate,
    endDate,
  });

  const analytics = await candidateManagementRepository.getStudentAnalytics(dateFilter);
  const normalizedPeriod = String(period || "all").trim().toLowerCase();
  const hasCustomDates = Boolean(startDate || endDate);

  const registrationsByMonth =
    (normalizedPeriod === "all" && !hasCustomDates) || normalizedPeriod === "this_year"
      ? buildMonthlyRegistrationSeries(analytics?.registrationsByMonth, normalizedPeriod, now)
      : analytics?.registrationsByMonth || [];

  const registrationsByDay =
    normalizedPeriod === "this_week" || normalizedPeriod === "this_month"
      ? buildDailyRegistrationSeries(analytics?.registrationsByDay, normalizedPeriod, now)
      : analytics?.registrationsByDay || [];

  return {
    ...analytics,
    registrationsByMonth,
    registrationsByDay,
  };
};

/* STUDENT LIST */
const getStudents = async ({
  period = "all",
  startDate,
  endDate,
  search,
  gender,
  passingYear,
  lookingFor,
  profileStatus,
  program,
  currentState,
  birthplaceState,
  collegeState,
  degree,
  tenthPercentage,
  twelfthPercentage,
  totalExp,
  internshipExp,
  fullTimeExp,
  openToWork,
  page = 1,
  limit = 10,
} = {}) => {
  const pagination = getPagination(page, limit);

  const dateFilter = buildDateFilter({
    period,
    startDate,
    endDate,
  });

  const studentFilter = buildStudentFilter({
    search,
    gender,
    passingYear,
    lookingFor,
    profileStatus,
    currentState,
    birthplaceState,
    collegeState,
    degree,
    tenthPercentage,
    twelfthPercentage,
    totalExp,
    internshipExp,
    fullTimeExp,
    openToWork,
  });

  const result =
    await candidateManagementRepository.getStudents({
      dateFilter,
      ...studentFilter,
      program,
      page: pagination.page,
      limit: pagination.limit,
    });

  const total = result.total ?? 0;

  const totalPages = Math.ceil(
    total / pagination.limit,
  );

  return {
    students: result.students ?? [],
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages,
      hasNextPage:
        pagination.page < totalPages,
      hasPreviousPage:
        pagination.page > 1,
    },
  };
};

/* EXPORT */
const getStudentsForExport = async ({
  period = "all",
  startDate,
  endDate,
  search,
  gender,
  passingYear,
  lookingFor,
  profileStatus,
  program,
  currentState,
  birthplaceState,
  collegeState,
  degree,
  tenthPercentage,
  twelfthPercentage,
  totalExp,
  internshipExp,
  fullTimeExp,
  openToWork,
} = {}) => {
  const dateFilter = buildDateFilter({
    period,
    startDate,
    endDate,
  });

  const studentFilter = buildStudentFilter({
    search,
    gender,
    passingYear,
    lookingFor,
    profileStatus,
    currentState,
    birthplaceState,
    collegeState,
    degree,
    tenthPercentage,
    twelfthPercentage,
    totalExp,
    internshipExp,
    fullTimeExp,
    openToWork
  });

  return candidateManagementRepository.getStudentsForExport({
    dateFilter,
    ...studentFilter,
    program,
  });
};

/* TOGGLE STUDENT STATUS (BLOCK / UNBLOCK) */
const toggleStudentStatus = async (candidateId, { isBlocked, reason = "" } = {}) => {
  let candidate = null;
  if (mongoose.Types.ObjectId.isValid(candidateId)) {
    candidate = await Candidate.findById(candidateId).select("userId firstName lastName");
  }
  if (!candidate) {
    candidate = await Candidate.findOne({
      $or: [
        { userId: mongoose.Types.ObjectId.isValid(candidateId) ? candidateId : undefined },
        { uniqueId: candidateId },
      ].filter(Boolean),
    }).select("userId firstName lastName");
  }
  if (!candidate) {
    throw new ApiError(404, "Candidate profile not found");
  }

  const user = await User.findById(candidate.userId);
  if (!user) {
    throw new ApiError(404, "Associated user account not found");
  }

  // Toggle isActive: if isBlocked is true -> isActive = false
  if (isBlocked !== undefined) {
    user.isActive = !isBlocked;
  } else {
    user.isActive = !user.isActive;
  }

  await user.save();

  return {
    candidateId: candidate._id,
    userId: user._id,
    uniqueId: user.studentId || `HS${String(user._id).slice(-6).toUpperCase()}`,
    email: user.email,
    firstName: candidate.firstName,
    lastName: candidate.lastName,
    isActive: user.isActive,
    isBlocked: !user.isActive,
    status: user.isActive ? "Active" : "Blocked",
    reason,
  };
};

/* DELETE STUDENT ACCOUNT */
const deleteStudentAccount = async (candidateId) => {
  let candidate = null;
  if (mongoose.Types.ObjectId.isValid(candidateId)) {
    candidate = await Candidate.findById(candidateId).select("userId");
  }
  if (!candidate) {
    candidate = await Candidate.findOne({
      $or: [
        { userId: mongoose.Types.ObjectId.isValid(candidateId) ? candidateId : undefined },
        { uniqueId: candidateId },
      ].filter(Boolean),
    }).select("userId");
  }
  if (!candidate) {
    throw new ApiError(404, "Candidate profile not found");
  }

  await Promise.all([
    Candidate.findByIdAndDelete(candidate._id),
    User.findByIdAndDelete(candidate.userId),
  ]);

  return {
    candidateId: candidate._id,
    deleted: true,
  };
};

const formatEnrollmentStatus = (status) =>
  String(status || "")
    .toLowerCase()
    .replace(/(^|_)([a-z])/g, (_, separator, letter) =>
      `${separator ? " " : ""}${letter.toUpperCase()}`
    );

/* GET FULL CANDIDATE PROFILE */
const getStudentFullProfile = async (candidateId) => {
  const candidate = await Candidate.findById(candidateId).populate(
    "userId",
    "email role isActive isEmailVerified createdAt lastLogin studentId"
  );
  if (!candidate) {
    throw new ApiError(404, "Candidate profile not found");
  }

  const plain = typeof candidate.toObject === "function" ? candidate.toObject() : { ...candidate };
  const userId =
    plain.userId && typeof plain.userId === "object"
      ? plain.userId._id
      : plain.userId;
  const successfulPaymentsQuery = userId
    ? Payment.find({
        userId,
        paymentStatus: PAYMENT_STATUSES.SUCCESS,
      })
        .sort({ paymentDate: -1, createdAt: -1 })
        .lean()
    : Promise.resolve([]);
  const [careerGuidance, internshipEnrollment, successfulPayments] =
    await Promise.all([
      CareerGuidance.findOne({
        candidateId: plain._id,
        paymentStatus: CAREER_GUIDANCE_PAYMENT_STATUSES.SUCCESS,
      }).lean(),
      InternshipEnrollment.findOne({ candidateId: plain._id }).lean(),
      successfulPaymentsQuery,
    ]);

  const programEnrollments = [];
  if (careerGuidance) {
    const rawStatus = careerGuidance.bookingStatus || "ACTIVE";
    programEnrollments.push({
      id: String(careerGuidance._id),
      type: "CAREER_SUPPORT",
      programName: "Career Support Program",
      planName:
        careerGuidance.planName ||
        careerGuidance.planDuration ||
        "Career Support",
      status: rawStatus,
      statusLabel: formatEnrollmentStatus(rawStatus),
      rawStatus,
      enrolledAt: careerGuidance.paymentDate || careerGuidance.createdAt,
      formattedAmountPaid:
        careerGuidance.planPrice !== null &&
        careerGuidance.planPrice !== undefined &&
        Number.isFinite(Number(careerGuidance.planPrice))
          ? `₹${Number(careerGuidance.planPrice).toLocaleString("en-IN")}`
          : null,
    });
  }

  if (internshipEnrollment) {
    const rawStatus = internshipEnrollment.status || "PENDING";
    programEnrollments.push({
      id: String(internshipEnrollment._id),
      type: "INTERNSHIP_PROGRAM",
      programName: "Internship Program",
      planName: internshipEnrollment.timeCycle
        ? `${internshipEnrollment.timeCycle} days`
        : "Internship Program",
      status: rawStatus,
      statusLabel: formatEnrollmentStatus(rawStatus),
      rawStatus,
      enrolledAt: internshipEnrollment.createdAt,
    });
  }

  plain.programEnrollments = programEnrollments;
  plain.paidServices = successfulPayments.map((payment) => {
    const managedHiringPayment = [
      PAYMENT_MODULES.JOB,
      PAYMENT_MODULES.INTERNSHIP,
    ].includes(payment.moduleType);
    const serviceName = managedHiringPayment
      ? "Managed Hiring"
      : {
          [PAYMENT_MODULES.CAREER_GUIDANCE]: "Career Support",
          [PAYMENT_MODULES.CORPORATE_LAUNCHPAD]: "Corporate Launchpad",
          [PAYMENT_MODULES.INTERNSHIP_PROGRAM]: "Internship Program",
          [PAYMENT_MODULES.RECRUITER_POSTING]: "Recruiter Job Post",
          [PAYMENT_MODULES.PREMIUM_OPPORTUNITY]: "Premium Opportunities",
        }[payment.moduleType] || payment.moduleType;
    const parsedAmount = Number(payment.amount);
    const amount = Number.isFinite(parsedAmount) ? parsedAmount : 0;
    const paidAt = payment.paymentDate || payment.createdAt;
    const paidDate = paidAt ? new Date(paidAt) : null;

    return {
      id: String(payment._id),
      kind: "PAYMENT",
      moduleType: payment.moduleType,
      referenceId: String(payment.referenceId),
      title: managedHiringPayment
        ? "Managed Hiring Application"
        : serviceName,
      serviceName,
      description: managedHiringPayment
        ? `Paid managed ${payment.moduleType === PAYMENT_MODULES.JOB ? "job" : "internship"} application`
        : `${serviceName} payment`,
      amount,
      formattedAmount: `₹${amount.toLocaleString("en-IN")}`,
      status: "Paid",
      statusLabel: "Paid",
      rawStatus: PAYMENT_STATUSES.SUCCESS,
      dateLabel:
        paidDate && !Number.isNaN(paidDate.getTime())
          ? paidDate.toLocaleDateString("en-GB", {
              day: "2-digit",
              month: "short",
              year: "numeric",
            })
          : "",
      transactionId:
        payment.transactionId ||
        payment.razorpayPaymentId ||
        payment.razorpayOrderId ||
        "",
    };
  });

  if (!plain.uniqueId) {
    const rawUserId = plain.userId && typeof plain.userId === "object" ? plain.userId._id : plain.userId;
    const refId = rawUserId || plain._id;
    if (refId) {
      plain.uniqueId =
        plain.userId?.studentId || `HS${String(refId).slice(-6).toUpperCase()}`;
    }
  }

  return plain;
};

/* UPDATE CANDIDATE PROFILE BY ADMIN */
const ALLOWED_SCHOOL_RANGES = new Set(["Below 60%", "Above 60%"]);

const toBooleanFlag = (value) => {
  if (typeof value === "boolean") return value;
  const normalized = String(value || "").trim().toLowerCase();
  if (normalized === "yes" || normalized === "true") return true;
  if (normalized === "no" || normalized === "false") return false;
  return undefined;
};

const findCandidateOrThrow = async (candidateId, selectFields = null) => {
  let candidate = null;
  if (mongoose.Types.ObjectId.isValid(candidateId)) {
    const query = Candidate.findById(candidateId);
    candidate = selectFields ? await query.select(selectFields) : await query;
  }
  if (!candidate) {
    const filter = {
      $or: [
        { userId: mongoose.Types.ObjectId.isValid(candidateId) ? candidateId : undefined },
        { uniqueId: candidateId },
      ].filter(Boolean),
    };
    const query = Candidate.findOne(filter);
    candidate = selectFields ? await query.select(selectFields) : await query;
  }
  if (!candidate) {
    throw new ApiError(404, "Candidate profile not found");
  }
  return candidate;
};

const CANDIDATE_REFERENCE_PAYMENT_MODULES = [
  PAYMENT_MODULES.CORPORATE_LAUNCHPAD,
  PAYMENT_MODULES.INTERNSHIP_PROGRAM,
];

const PAID_SERVICE_MODULES = [
  PAYMENT_MODULES.JOB,
  PAYMENT_MODULES.INTERNSHIP,
  PAYMENT_MODULES.PREMIUM_OPPORTUNITY,
];

const INTERNSHIP_STATUS_LABELS = Object.freeze({
  PENDING: "Pending",
  SELECTED: "Selected",
  REFUND: "Refunded",
  ONGOING: "In Progress",
  RUNNING: "Running",
  COMPLETED: "Completed",
});

const LAUNCHPAD_STATUS_LABELS = Object.freeze({
  PENDING: "Pending",
  ONGOING: "In Progress",
  COMPLETED: "Completed",
  ONBOARDED: "Onboarded",
  REJECTED: "Rejected",
});

const toIsoString = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const resolveCandidateUserId = (candidate) =>
  candidate?.userId && typeof candidate.userId === "object"
    ? candidate.userId._id
    : candidate?.userId;

const buildPaidAmount = (amount) => {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    return { amountPaid: null, formattedAmountPaid: null };
  }
  return {
    amountPaid: numericAmount,
    formattedAmountPaid: formatInrCurrency(numericAmount),
  };
};

const isVerifiedLaunchpadPayment = (payment) => {
  if (!payment) return false;
  if (payment.isOffline === false) return true;
  const verification = String(
    payment.verification || "Verified - Receipt confirmed"
  )
    .trim()
    .toLowerCase();
  return verification.startsWith("verified");
};

const formatProgramStatus = (rawStatus, labels) => {
  const normalized = String(rawStatus || "").trim().toUpperCase();
  return {
    rawStatus: normalized,
    status: labels[normalized] || normalized || "Pending",
  };
};

const buildCareerSupportProgram = (booking, now = new Date()) => {
  const durationMonths = getPlanDurationMonths(booking.planId, booking.planDuration);
  const enrolledAt =
    new Date(booking.paymentDate || booking.createdAt || now);
  const validUntil = addCalendarMonths(enrolledAt, durationMonths);
  const isActive = validUntil.getTime() > now.getTime();
  const paidAmount = buildPaidAmount(booking.planPrice);
  const durationLabel = `${durationMonths} Month${durationMonths === 1 ? "" : "s"}`;

  return {
    id: String(booking._id),
    type: "CAREER_SUPPORT",
    programName: "Career Support Program",
    planName: booking.planName || `${durationLabel} Career Support`,
    description: `${durationLabel} Career Support plan`,
    status: isActive ? "Active" : "Expired",
    statusLabel: isActive ? "Active" : "Expired",
    rawStatus: isActive ? "ACTIVE" : "EXPIRED",
    enrolledAt: toIsoString(enrolledAt),
    validUntil: toIsoString(validUntil),
    ...paidAmount,
    transactionId: booking.razorpayPaymentId || null,
  };
};

const buildInternshipProgram = (enrollment, payments = []) => {
  const payment = payments[0];
  const application = enrollment.applicationId;
  const preferredDomain =
    application?.internshipProgramSelection?.preferredDomain ||
    payment?.selectedProfile ||
    null;
  const status = formatProgramStatus(
    enrollment.status,
    INTERNSHIP_STATUS_LABELS
  );
  const paidAmount = buildPaidAmount(payment?.amount);

  return {
    id: String(enrollment._id),
    type: "INTERNSHIP_PROGRAM",
    programName: "Internship Program",
    planName: preferredDomain || "Premium Internship Program",
    description: "Premium internship program",
    ...status,
    statusLabel: status.status,
    enrolledAt: toIsoString(enrollment.createdAt),
    validUntil: null,
    ...paidAmount,
    transactionId:
      payment?.transactionId || payment?.razorpayPaymentId || null,
  };
};

const buildLaunchpadProgram = (enrollment, payments = []) => {
  const application = enrollment.applicationId;
  const storedPayments = Array.isArray(enrollment.payments)
    ? enrollment.payments
    : [];
  const verifiedStoredPayments = storedPayments.filter(isVerifiedLaunchpadPayment);
  const storedPortalReferences = new Set(
    verifiedStoredPayments
      .filter((payment) => payment.isOffline === false)
      .flatMap((payment) => [
        payment.reference,
        payment.razorpayPaymentId,
        payment.transactionId,
      ])
      .filter(Boolean)
      .map(String)
  );
  const portalPaymentTotal = payments
    .filter((payment) => {
      const references = [
        payment.razorpayPaymentId,
        payment.transactionId,
        payment.razorpayOrderId,
      ]
        .filter(Boolean)
        .map(String);
      return references.every((reference) => !storedPortalReferences.has(reference));
    })
    .reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
  const storedPaymentTotal = verifiedStoredPayments.reduce(
    (sum, payment) => sum + (Number(payment.amount) || 0),
    0
  );
  const status = formatProgramStatus(
    enrollment.status,
    LAUNCHPAD_STATUS_LABELS
  );
  const planName =
    application?.selectedProfile ||
    application?.careerPreferences?.preferredJobRole ||
    "Corporate Launchpad";
  const paidAmount = buildPaidAmount(storedPaymentTotal + portalPaymentTotal);
  const latestPayment = verifiedStoredPayments[verifiedStoredPayments.length - 1];

  return {
    id: String(enrollment._id),
    type: "CORPORATE_LAUNCHPAD",
    programName: "Corporate Launchpad",
    planName,
    description: "Corporate Launchpad program",
    ...status,
    statusLabel: status.status,
    enrolledAt: toIsoString(enrollment.createdAt),
    validUntil: toIsoString(enrollment.completedAt),
    ...paidAmount,
    transactionId: latestPayment?.reference || payments[0]?.transactionId || null,
  };
};

const buildPaidServiceItem = (payment) => ({
  id: `payment-${String(payment._id)}`,
  type: "PAID_SERVICE",
  kind: "PAYMENT",
  title: resolveServiceName(payment.moduleType),
  serviceName: resolveServiceName(payment.moduleType),
  description:
    payment.selectedProfile ||
    payment.enrollmentType ||
    "Paid application service",
  transactionId:
    payment.transactionId ||
    payment.razorpayPaymentId ||
    payment.razorpayOrderId ||
    null,
  amount: Number(payment.amount) || 0,
  formattedAmount: formatInrCurrency(payment.amount),
  status: "Paid",
  statusLabel: "Paid",
  rawStatus: "SUCCESS",
  paidAt: toIsoString(payment.paymentDate || payment.createdAt),
  dateLabel: formatPaymentDateDisplay(
    payment.paymentDate || payment.createdAt,
    { dateOnly: true }
  ),
  moduleType: payment.moduleType,
  referenceId: payment.referenceId ? String(payment.referenceId) : null,
});

const buildCareerSupportActivity = (booking, ticket) => {
  const activityDate =
    ticket.completedAt || ticket.raisedDate || booking.paymentDate || booking.createdAt;
  const rawStatus = String(ticket.status || "In Progress")
    .trim()
    .toUpperCase()
    .replaceAll(/\s+/g, "_");

  return {
    id: `activity-${ticket.ticketId}`,
    type: "ACTIVITY",
    kind: "ACTIVITY",
    title: ticket.topic || "Career Support Activity",
    serviceName: "Career Support",
    description: ticket.summary || "Career Support activity",
    transactionId: null,
    amount: null,
    formattedAmount: null,
    status: ticket.status || "In Progress",
    statusLabel: ticket.status || "In Progress",
    rawStatus,
    paidAt: toIsoString(activityDate),
    dateLabel: formatPaymentDateDisplay(activityDate, { dateOnly: true }),
    moduleType: PAYMENT_MODULES.CAREER_GUIDANCE,
    referenceId: ticket.ticketId || null,
  };
};

const sortByNewestDate = (items, field = "paidAt") =>
  items.sort((a, b) => {
    const aTime = a[field] ? new Date(a[field]).getTime() : 0;
    const bTime = b[field] ? new Date(b[field]).getTime() : 0;
    return bTime - aTime;
  });

/* GET PROGRAM ENROLLMENTS FOR A CANDIDATE */
const getStudentProgramEnrollments = async (candidateId) => {
  const candidate = await findCandidateOrThrow(
    candidateId,
    "userId firstName lastName"
  );
  const userId = resolveCandidateUserId(candidate);

  const [
    careerSupportBooking,
    internshipEnrollment,
    launchpadEnrollment,
    internshipPayments,
    launchpadPayments,
  ] = await Promise.all([
    candidateManagementRepository.findCareerGuidanceEnrollment(candidate._id),
    candidateManagementRepository.findInternshipEnrollment(candidate._id),
    candidateManagementRepository.findLaunchpadEnrollment(candidate._id),
    userId
      ? paymentRepository.findSuccessfulPaymentsByUserAndModules({
          userId,
          moduleTypes: [PAYMENT_MODULES.INTERNSHIP_PROGRAM],
        })
      : [],
    userId
      ? paymentRepository.findSuccessfulPaymentsByUserAndModules({
          userId,
          moduleTypes: [PAYMENT_MODULES.CORPORATE_LAUNCHPAD],
        })
      : [],
  ]);

  const enrollments = [];

  if (careerSupportBooking) {
    enrollments.push(buildCareerSupportProgram(careerSupportBooking));
  }
  if (internshipEnrollment) {
    enrollments.push(buildInternshipProgram(internshipEnrollment, internshipPayments));
  }
  if (launchpadEnrollment) {
    enrollments.push(buildLaunchpadProgram(launchpadEnrollment, launchpadPayments));
  }

  return sortByNewestDate(enrollments, "enrolledAt");
};

/* GET PAID SERVICES AND ACTIVITIES FOR A CANDIDATE */
const getStudentPaidServices = async (candidateId) => {
  const candidate = await findCandidateOrThrow(candidateId, "userId");
  const userId = resolveCandidateUserId(candidate);

  const [payments, careerSupportBooking] = await Promise.all([
    userId
      ? paymentRepository.findSuccessfulPaymentsByUserAndModules({
          userId,
          moduleTypes: PAID_SERVICE_MODULES,
        })
      : [],
    candidateManagementRepository.findCareerGuidanceEnrollment(candidate._id),
  ]);

  const services = payments.map(buildPaidServiceItem);
  const activities = Array.isArray(careerSupportBooking?.tickets)
    ? careerSupportBooking.tickets.map((ticket) =>
        buildCareerSupportActivity(careerSupportBooking, ticket)
      )
    : [];

  return sortByNewestDate([...services, ...activities]);
};

/* GET SUCCESSFUL PAYMENT HISTORY FOR A CANDIDATE */
const getStudentPaymentHistory = async (candidateId) => {
  const candidate = await findCandidateOrThrow(candidateId, "userId");
  const userId =
    candidate.userId && typeof candidate.userId === "object"
      ? candidate.userId._id
      : candidate.userId;

  const payments = await paymentRepository.findSuccessfulPaymentsByCandidate({
    userId,
    candidateId: candidate._id,
    moduleTypes: CANDIDATE_REFERENCE_PAYMENT_MODULES,
  });

  return payments.map((payment) => normalizeOnlinePayment(payment, {}));
};

const applyNameUpdates = (candidate, updateData) => {
  if (updateData.firstName !== undefined && String(updateData.firstName).trim().length >= 2) {
    candidate.firstName = String(updateData.firstName).trim();
  }
  if (updateData.lastName !== undefined && String(updateData.lastName).trim().length >= 2) {
    candidate.lastName = String(updateData.lastName).trim();
  }
  if (updateData.name !== undefined && typeof updateData.name === "string") {
    const parts = updateData.name.trim().split(/\s+/).filter(Boolean);
    if (parts.length > 0 && parts[0].length >= 2) {
      candidate.firstName = parts[0];
    }
    const rest = parts.slice(1).join(" ");
    if (rest.length >= 2) {
      candidate.lastName = rest;
    }
  }
};

const applyEmailUpdate = async (candidate, email) => {
  if (email === undefined || !String(email).trim()) return;

  const cleanEmail = String(email).toLowerCase().trim();
  const user = await User.findById(candidate.userId);
  if (!user || user.email === cleanEmail) return;

  const existingEmailUser = await User.findOne({
    email: cleanEmail,
    _id: { $ne: user._id },
  });
  if (existingEmailUser) {
    throw new ApiError(409, "User with this email already exists");
  }
  user.email = cleanEmail;
  await user.save();
};

const applyPersonalUpdates = (candidate, updateData) => {
  candidate.personal = candidate.personal || {};
  if (updateData.gender !== undefined) {
    candidate.personal.gender = String(updateData.gender).trim();
  }
  const dobInput = updateData.dob ?? updateData.dateOfBirth;
  if (dobInput !== undefined && String(dobInput).trim()) {
    const parsedDob = new Date(dobInput);
    if (!Number.isNaN(parsedDob.getTime())) {
      candidate.personal.dateOfBirth = parsedDob;
    }
  }
  const contactInput = updateData.mobileNo ?? updateData.contactNumber ?? updateData.phone;
  if (contactInput !== undefined) {
    candidate.personal.contactNumber = String(contactInput).trim();
  }

  const hasAddressUpdate =
    updateData.currentCity !== undefined ||
    updateData.currentState !== undefined ||
    updateData.address !== undefined;
  if (!hasAddressUpdate) return;

  candidate.personal.currentAddress = candidate.personal.currentAddress || {};
  if (updateData.currentCity !== undefined) {
    candidate.personal.currentAddress.city = String(updateData.currentCity).trim();
  }
  if (updateData.currentState !== undefined) {
    candidate.personal.currentAddress.state = String(updateData.currentState).trim();
  }
  if (updateData.address !== undefined) {
    candidate.personal.currentAddress.addressLine1 = String(updateData.address).trim();
  }
};

const applyAcademicUpdates = (candidate, updateData) => {
  const hasAcademicUpdate =
    updateData.collegeName !== undefined ||
    updateData.collegeState !== undefined ||
    updateData.degree !== undefined ||
    updateData.passingYear !== undefined ||
    updateData.tenthPercentage !== undefined ||
    updateData.twelfthPercentage !== undefined;
  if (!hasAcademicUpdate) return;

  candidate.academics = candidate.academics || {};
  candidate.academics.higherEducation = candidate.academics.higherEducation || {};

  if (updateData.collegeName !== undefined) {
    candidate.academics.higherEducation.collegeName = String(updateData.collegeName).trim();
  }
  if (updateData.collegeState !== undefined) {
    candidate.academics.higherEducation.collegeState = String(updateData.collegeState).trim();
  }
  if (updateData.degree !== undefined) {
    candidate.academics.higherEducation.degree = String(updateData.degree).trim();
  }
  if (updateData.passingYear !== undefined && updateData.passingYear !== "") {
    const parsedYear = Number(updateData.passingYear);
    if (Number.isInteger(parsedYear) && parsedYear >= 1950) {
      candidate.academics.higherEducation.passingYear = parsedYear;
    }
  }

  if (ALLOWED_SCHOOL_RANGES.has(updateData.tenthPercentage)) {
    candidate.academics.schoolEducation = candidate.academics.schoolEducation || {};
    candidate.academics.schoolEducation.tenth = {
      ...candidate.academics.schoolEducation.tenth,
      percentageRange: updateData.tenthPercentage,
    };
  }
  if (ALLOWED_SCHOOL_RANGES.has(updateData.twelfthPercentage)) {
    candidate.academics.schoolEducation = candidate.academics.schoolEducation || {};
    candidate.academics.schoolEducation.twelfthOrDiploma = {
      ...candidate.academics.schoolEducation.twelfthOrDiploma,
      percentageRange: updateData.twelfthPercentage,
    };
  }
};

const applyExperienceUpdates = (candidate, updateData) => {
  if (updateData.internshipExp === undefined && updateData.fullTimeExp === undefined) return;

  candidate.experience = candidate.experience || {};
  const internFlag = toBooleanFlag(updateData.internshipExp);
  if (internFlag !== undefined) {
    candidate.experience.hasInternshipExperience = internFlag;
  }
  const fullTimeFlag = toBooleanFlag(updateData.fullTimeExp);
  if (fullTimeFlag !== undefined) {
    candidate.experience.hasFullTimeExperience = fullTimeFlag;
  }
};

const parseCommaList = (value) => {
  if (Array.isArray(value)) return value;
  return String(value)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
};

const applyPreferenceUpdates = (candidate, updateData) => {
  const hasPreferenceUpdate =
    updateData.whichRoleLookingFor !== undefined ||
    updateData.opportunities !== undefined ||
    updateData.workMode !== undefined ||
    updateData.availability !== undefined ||
    updateData.openToWork !== undefined;
  if (!hasPreferenceUpdate) return;

  candidate.preferences = candidate.preferences || {};
  if (updateData.whichRoleLookingFor !== undefined) {
    candidate.preferences.preferredRoles = parseCommaList(updateData.whichRoleLookingFor);
  }
  if (updateData.opportunities !== undefined) {
    candidate.preferences.preferredJobTypes = parseCommaList(updateData.opportunities);
  }
  if (updateData.workMode !== undefined) {
    candidate.preferences.workMode = String(updateData.workMode).trim() || null;
  }
  if (updateData.availability !== undefined) {
    candidate.preferences.availabilityToJoin = String(updateData.availability).trim() || "Immediate";
  }
  const openFlag = toBooleanFlag(updateData.openToWork);
  if (openFlag !== undefined) {
    candidate.preferences.openToWork = openFlag;
  }
};

const applyResumeUpdate = (candidate, updateData) => {
  const nextResumeUrl = updateData.resumeUrl ?? updateData.resume?.url;
  if (nextResumeUrl !== undefined && String(nextResumeUrl).trim()) {
    const trimmedUrl = String(nextResumeUrl).trim();
    assertSafeExternalUrl(trimmedUrl, "Please provide a valid resume URL");
    candidate.resume = {
      url: trimmedUrl,
    };
  }
};

const cleanupPreviousCloudinaryResume = async (previousUrl, nextUrl) => {
  if (!previousUrl || !nextUrl || previousUrl === nextUrl || !isCloudinaryConfigured) {
    return;
  }
  const previousAsset = parseCloudinaryAssetUrl(previousUrl);
  if (!previousAsset?.publicId) {
    return;
  }
  try {
    await deleteFromCloudinary(previousAsset.publicId, {
      resource_type: previousAsset.resourceType || "image",
      type: previousAsset.deliveryType || "upload",
    });
  } catch (err) {
    logger.warn(`Failed to clean up previous Cloudinary resume (${previousAsset.publicId}): ${err.message}`);
  }
};

const updateStudentProfile = async (candidateId, updateData = {}) => {
  const candidate = await findCandidateOrThrow(candidateId);
  const previousResumeUrl = candidate.resume?.url?.trim();

  applyNameUpdates(candidate, updateData);
  await applyEmailUpdate(candidate, updateData.email);
  applyPersonalUpdates(candidate, updateData);
  applyAcademicUpdates(candidate, updateData);
  applyExperienceUpdates(candidate, updateData);
  applyPreferenceUpdates(candidate, updateData);
  applyResumeUpdate(candidate, updateData);

  await candidate.save();
  await cleanupPreviousCloudinaryResume(previousResumeUrl, candidate.resume?.url?.trim());
  return getStudentFullProfile(candidate._id);
};

/* GET STUDENT RESUME STREAM (SECURE PROXY FOR CLOUDINARY ASSETS) */
const parseCloudinaryAssetUrl = (rawUrl) => {
  try {
    const parsed = new URL(rawUrl);
    if (!parsed.hostname.endsWith(".cloudinary.com")) {
      return null;
    }

    const segments = parsed.pathname.split("/").filter(Boolean);
    if (segments.length < 4) return null;

    const [cloudName, resourceType, deliveryType, ...rest] = segments;
    if (env.CLOUDINARY_CLOUD_NAME && cloudName !== env.CLOUDINARY_CLOUD_NAME) {
      return null;
    }

    const pathSegments = /^v\d+$/.test(rest[0]) ? rest.slice(1) : rest;
    if (pathSegments.length === 0) return null;

    const assetPath = decodeURIComponent(pathSegments.join("/"));
    if (resourceType === "raw") {
      return {
        resourceType,
        deliveryType,
        publicId: assetPath,
        format: undefined,
      };
    }

    const lastDotIndex = assetPath.lastIndexOf(".");
    if (lastDotIndex > 0) {
      return {
        resourceType,
        deliveryType,
        publicId: assetPath.slice(0, lastDotIndex),
        format: assetPath.slice(lastDotIndex + 1).toLowerCase(),
      };
    }

    return {
      resourceType,
      deliveryType,
      publicId: assetPath,
      format: undefined,
    };
  } catch {
    return null;
  }
};

const getResumeContentType = (upstreamType, format) => {
  if (upstreamType && upstreamType !== "application/octet-stream") {
    return upstreamType;
  }
  if (format === "pdf") return "application/pdf";
  if (format === "doc") return "application/msword";
  if (format === "docx") {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  return "application/octet-stream";
};

const resolveResumeExtension = (format, contentType) => {
  if (format) return format;
  if (contentType.includes("pdf")) return "pdf";
  if (contentType.includes("wordprocessingml")) return "docx";
  if (contentType.includes("msword")) return "doc";
  return "pdf";
};

const normalizeExternalResumeUrl = (rawUrl) => {
  const parsed = assertSafeExternalUrl(rawUrl);

  if (parsed.hostname === "drive.google.com") {
    const fileMatch = /\/file\/d\/([^/]+)/.exec(parsed.pathname);
    const idParam = fileMatch?.[1] || parsed.searchParams.get("id");
    if (idParam) {
      return `https://drive.google.com/uc?export=download&confirm=t&id=${encodeURIComponent(idParam)}`;
    }
  }

  return parsed.toString();
};

const getStudentResumeStream = async (candidateId) => {
  const candidate = await findCandidateOrThrow(candidateId, "firstName lastName resume");

  const resumeUrl = candidate.resume?.url?.trim();
  if (!resumeUrl) {
    throw new ApiError(404, "Candidate resume not found");
  }

  const baseName = `${candidate.firstName || "Candidate"}_${candidate.lastName || "Resume"}`
    .replaceAll(/[^a-zA-Z0-9_-]/g, "_");

  const assetInfo = parseCloudinaryAssetUrl(resumeUrl);
  if (!assetInfo) {
    const fetchUrl = normalizeExternalResumeUrl(resumeUrl);
    const upstream = await fetchResumeUpstream(
      fetchUrl,
      "Unable to reach the stored resume URL. Please replace it with a direct resume upload.",
    );
    if (!upstream.ok || !upstream.body) {
      throw new ApiError(
        upstream.status === 404 ? 404 : 502,
        "Failed to retrieve resume file from the stored URL. Please replace it with a direct resume upload.",
      );
    }

    const rawUpstreamType = upstream.headers.get("content-type") || "";
    if (rawUpstreamType.includes("text/html")) {
      const isGoogleDrive = /drive\.google\.com|docs\.google\.com/i.test(resumeUrl);
      throw new ApiError(
        422,
        isGoogleDrive
          ? "This stored Google Drive resume link is private or requires Google login. Please replace it with a direct resume upload."
          : "The stored resume URL points to a web page instead of a resume file. Please replace it with a direct resume upload.",
      );
    }

    const extMatch = /\.([a-z0-9]+)(?:\?|$)/i.exec(resumeUrl);
    const dispHeader = upstream.headers.get("content-disposition") || "";
    const dispMatch = /filename\*?=(?:UTF-8''|")?[^";]*\.([a-z0-9]+)"?/i.exec(dispHeader);
    const inferredExt = (extMatch?.[1] || dispMatch?.[1])?.toLowerCase();
    const contentType = getResumeContentType(rawUpstreamType, inferredExt);
    const isPdf = contentType.includes("pdf") || inferredExt === "pdf";
    const ext = resolveResumeExtension(inferredExt, contentType);

    return {
      isExternal: false,
      stream: Readable.fromWeb(upstream.body),
      contentType,
      disposition: isPdf ? "inline" : "attachment",
      fileName: `${baseName}_Resume.${ext}`,
    };
  }

  if (!isCloudinaryConfigured) {
    throw new ApiError(503, "Cloudinary is not configured.");
  }

  const signedDownloadUrl = cloudinary.utils.private_download_url(
    assetInfo.publicId,
    assetInfo.format,
    {
      resource_type: assetInfo.resourceType,
      type: assetInfo.deliveryType || "upload",
      expires_at: Math.floor(Date.now() / 1000) + 60,
    },
  );

  const upstream = await fetchResumeUpstream(
    signedDownloadUrl,
    "Failed to retrieve resume file from Cloudinary",
  );
  if (!upstream.ok || !upstream.body) {
    throw new ApiError(
      upstream.status === 404 ? 404 : 502,
      "Failed to retrieve resume file from Cloudinary",
    );
  }

  const inferredFormat =
    assetInfo.format ||
    /\.([a-z0-9]+)$/i.exec(assetInfo.publicId)?.[1]?.toLowerCase();
  const contentType = getResumeContentType(
    upstream.headers.get("content-type"),
    inferredFormat,
  );
  const isPdf = contentType.includes("pdf") || inferredFormat === "pdf";
  const ext = resolveResumeExtension(inferredFormat, contentType);

  return {
    isExternal: false,
    stream: Readable.fromWeb(upstream.body),
    contentType,
    disposition: isPdf ? "inline" : "attachment",
    fileName: `${baseName}_Resume.${ext}`,
  };
};

/* MANUAL STUDENT CREATION BY ADMIN */
const createStudentManually = async ({
  email,
  password = "Password@123",
  firstName,
  lastName,
  contactNumber,
  gender,
}) => {
  if (!email || !firstName || !lastName) {
    throw new ApiError(400, "Email, firstName, and lastName are required");
  }

  const cleanEmail = email.toLowerCase().trim();
  const existingUser = await User.findOne({ email: cleanEmail });
  if (existingUser) {
    throw new ApiError(409, "User with this email already exists");
  }

  const user = await User.createStudentAccount({
    email: cleanEmail,
    password,
    role: "student",
    isEmailVerified: true,
    isActive: true,
  });

  const candidate = await Candidate.create({
    userId: user._id,
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    personal: {
      contactNumber: contactNumber?.trim() || "",
      gender: gender?.trim() || "",
    },
  });

  return {
    candidateId: candidate._id,
    userId: user._id,
    email: user.email,
    firstName: candidate.firstName,
    lastName: candidate.lastName,
    status: "Active",
    isBlocked: false,
  };
};

export default {
  getAccountStats,
  getStudentAnalytics,
  getStudents,
  getStudentsForExport,
  toggleStudentStatus,
  deleteStudentAccount,
  getStudentFullProfile,
  getStudentResumeStream,
  getStudentPaymentHistory,
  getStudentProgramEnrollments,
  getStudentPaidServices,
  updateStudentProfile,
  createStudentManually,
};