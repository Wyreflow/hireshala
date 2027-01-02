import { Readable } from "node:stream";
import mongoose from "mongoose";
import candidateManagementRepository from "../repositories/candidate-management.repository.js";
import getDateRange from "../../../../utils/dateRange.util.js";
import Application from "../../../application/models/application.model.js";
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
import { resolveProvisionedPassword } from "../../../../utils/passwordProvision.util.js";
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
  openToWork,
  lastLoginStartDate,
  lastLoginEndDate,
  recentLogin,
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
  if (lastLoginStartDate !== undefined && String(lastLoginStartDate).trim() !== "") {
    result.lastLoginStartDate = String(lastLoginStartDate).trim();
  }
  if (lastLoginEndDate !== undefined && String(lastLoginEndDate).trim() !== "") {
    result.lastLoginEndDate = String(lastLoginEndDate).trim();
  }
  if (
    recentLogin !== undefined &&
    recentLogin !== null &&
    String(recentLogin).trim() !== "" &&
    String(recentLogin).trim().toLowerCase() !== "all"
  ) {
    result.recentLogin = typeof recentLogin === "string" ? recentLogin.trim() : recentLogin;
  }

  return result;
};

const deriveFallbackFirstName = (email) => {
  const prefix = String(email || "").split("@")[0].replace(/[^a-zA-Z0-9\s'-]/g, "").trim();
  if (prefix.length >= 2) {
    return prefix.slice(0, 50);
  }
  return "Student";
};

const buildBackfillCandidateDoc = (user) => ({
  userId: user._id,
  firstName: deriveFallbackFirstName(user.email),
  lastName: "Account",
  ...(user.createdAt ? { createdAt: user.createdAt } : {}),
});

const ensureMissingCandidateProfilesForVerifiedStudents = async () => {
  if (mongoose.connection?.readyState !== 1) return;

  try {
    const verifiedStudents = await User.find({
      role: { $in: ["student", "candidate"] },
      isEmailVerified: true,
    })
      .select("_id email createdAt")
      .lean();

    if (!Array.isArray(verifiedStudents) || verifiedStudents.length === 0) {
      return;
    }

    const userIds = verifiedStudents.map((u) => u._id);
    const existingCandidates = await Candidate.find({
      userId: { $in: userIds },
    })
      .select("userId")
      .lean();

    const existingUserIdSet = new Set(
      (existingCandidates || []).map((c) => String(c.userId))
    );
    const missingUsers = verifiedStudents.filter(
      (u) => !existingUserIdSet.has(String(u._id))
    );

    if (missingUsers.length === 0) return;

    await Candidate.insertMany(missingUsers.map(buildBackfillCandidateDoc), {
      ordered: false,
    });
  } catch (error) {
    if (error?.code !== 11000) {
      logger.warn("Failed to backfill missing candidate profiles", {
        message: error?.message,
      });
    }
  }
};

/* ACCOUNT STATS */
const getAccountStats = async ({
  period = "all",
  startDate,
  endDate,
} = {}) => {
  await ensureMissingCandidateProfilesForVerifiedStudents();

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
  await ensureMissingCandidateProfilesForVerifiedStudents();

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
const buildStudentDateFilter = ({ period, startDate, endDate }) => {
  const filter = buildDateFilter({ period, startDate, endDate });
  if (!period || period === "all" || period === "custom" || (!startDate && !endDate)) {
    return filter;
  }

  // Intersect the selected metric period with the account creation dates.
  const range = getDateRange(startDate, endDate, "custom");
  return {
    createdAt: {
      $gte: new Date(Math.max(filter.createdAt.$gte, range.startDate)),
      $lte: new Date(Math.min(filter.createdAt.$lte, range.endDate)),
    },
  };
};

const getStudents = async ({
  createdAtOrder,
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
  lastLoginStartDate,
  lastLoginEndDate,
  recentLogin,
  page = 1,
  limit = 10,
} = {}) => {
  await ensureMissingCandidateProfilesForVerifiedStudents();

  const pagination = getPagination(page, limit);

  const dateFilter = buildStudentDateFilter({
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
    lastLoginStartDate,
    lastLoginEndDate,
    recentLogin,
  });

  const result =
    await candidateManagementRepository.getStudents({
      createdAtOrder,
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
  lastLoginStartDate,
  lastLoginEndDate,
  recentLogin,
} = {}) => {
  await ensureMissingCandidateProfilesForVerifiedStudents();

  const dateFilter = buildStudentDateFilter({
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
    lastLoginStartDate,
    lastLoginEndDate,
    recentLogin,
  });

  return candidateManagementRepository.getStudentsForExport({
    dateFilter,
    ...studentFilter,
    program,
  });
};

const USER_PROFILE_SELECT =
  "email role isActive isEmailVerified createdAt lastLogin studentId";

const applyCandidateQueryOptions = (
  query,
  { selectFields = null, populateUser = false, lean = false } = {}
) => {
  if (!query) return null;
  let resolvedQuery = query;
  if (selectFields && typeof resolvedQuery.select === "function") {
    resolvedQuery = resolvedQuery.select(selectFields);
  }
  if (populateUser && typeof resolvedQuery.populate === "function") {
    resolvedQuery = resolvedQuery.populate("userId", USER_PROFILE_SELECT);
  }
  if (lean && typeof resolvedQuery.lean === "function") {
    resolvedQuery = resolvedQuery.lean();
  }
  return resolvedQuery;
};

const findCandidateOrThrow = async (candidateId, selectOrOptions = null) => {
  const options =
    typeof selectOrOptions === "string"
      ? { selectFields: selectOrOptions }
      : selectOrOptions || {};
  const rawId =
    typeof candidateId === "string"
      ? candidateId.trim()
      : String(candidateId || "").trim();
  if (!rawId) {
    throw new ApiError(404, "Candidate profile not found");
  }

  const isValidObjectId = mongoose.Types.ObjectId.isValid(rawId);
  const looksLikeStudentUniqueId = /^HS/i.test(rawId);
  let candidate = null;

  if (isValidObjectId) {
    candidate = await applyCandidateQueryOptions(
      Candidate.findById(rawId),
      options
    );
    if (!candidate) {
      candidate = await applyCandidateQueryOptions(
        Candidate.findOne({ userId: rawId }),
        options
      );
    }
  } else if (
    !looksLikeStudentUniqueId &&
    options.populateUser &&
    mongoose.connection?.readyState === 0
  ) {
    candidate = await applyCandidateQueryOptions(
      Candidate.findById(rawId),
      options
    );
  }

  if (!candidate && looksLikeStudentUniqueId) {
    const uniqueCandidates = Array.from(new Set([rawId, rawId.toUpperCase()]));
    const userQuery = User.findOne({ studentId: { $in: uniqueCandidates } });
    const matchedUser = await (userQuery && typeof userQuery.select === "function"
      ? userQuery.select("_id")
      : userQuery);

    if (matchedUser?._id) {
      candidate = await applyCandidateQueryOptions(
        Candidate.findOne({ userId: matchedUser._id }),
        options
      );
    }

    if (!candidate) {
      candidate = await applyCandidateQueryOptions(
        Candidate.findOne({ uniqueId: { $in: uniqueCandidates } }),
        options
      );
    }

    if (!candidate && /^HS([0-9a-f]{6})$/i.test(rawId)) {
      const suffix = rawId.slice(2).toUpperCase();
      candidate = await applyCandidateQueryOptions(
        Candidate.findOne({
          $expr: {
            $eq: [
              {
                $toUpper: {
                  $substrCP: [
                    { $toString: { $ifNull: ["$userId", "$_id"] } },
                    18,
                    6,
                  ],
                },
              },
              suffix,
            ],
          },
        }),
        options
      );
    }
  } else if (!candidate && !isValidObjectId) {
    candidate = await applyCandidateQueryOptions(
      Candidate.findOne({ uniqueId: rawId }),
      options
    );
  }

  if (!candidate && mongoose.connection?.readyState === 1) {
    let fallbackUser = null;
    if (isValidObjectId) {
      fallbackUser = await User.findOne({
        _id: rawId,
        role: { $in: ["student", "candidate"] },
        isEmailVerified: true,
      })
        .select("_id email createdAt")
        .lean();
    } else if (looksLikeStudentUniqueId) {
      const uniqueCandidates = Array.from(new Set([rawId, rawId.toUpperCase()]));
      fallbackUser = await User.findOne({
        studentId: { $in: uniqueCandidates },
        role: { $in: ["student", "candidate"] },
        isEmailVerified: true,
      })
        .select("_id email createdAt")
        .lean();
    }

    if (fallbackUser) {
      await Candidate.findOneAndUpdate(
        { userId: fallbackUser._id },
        { $setOnInsert: buildBackfillCandidateDoc(fallbackUser) },
        { upsert: true, new: true }
      );
      candidate = await applyCandidateQueryOptions(
        Candidate.findOne({ userId: fallbackUser._id }),
        options
      );
    }
  }

  if (!candidate) {
    throw new ApiError(404, "Candidate profile not found");
  }
  return candidate;
};

/* TOGGLE STUDENT STATUS (BLOCK / UNBLOCK) */
const toggleStudentStatus = async (candidateId, { isBlocked, reason = "" } = {}) => {
  const candidate = await findCandidateOrThrow(
    candidateId,
    "userId firstName lastName"
  );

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

  const trimmedReason = typeof reason === "string" ? reason.trim() : "";
  user.blockReason = user.isActive ? "" : trimmedReason;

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
    reason: user.blockReason,
  };
};

/* DELETE STUDENT ACCOUNT */
const deleteStudentAccount = async (candidateId) => {
  const candidate = await findCandidateOrThrow(candidateId, "userId");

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

const getApplicationChannel = (opportunity) => {
  const postedByType = String(opportunity?.postedByType || "").toUpperCase();
  if (postedByType === "MANAGED_BY_HIRESHALA") return "Premium Opportunity";
  if (opportunity?.isManaged === true) return "Managed Hiring";
  return "Direct Application";
};

/* GET FULL CANDIDATE PROFILE */
const getStudentFullProfile = async (candidateId) => {
  const candidate = await findCandidateOrThrow(candidateId, {
    populateUser: true,
    lean: true,
  });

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
  const applicationsQuery = userId
    ? Application.find({ candidateId: userId })
        .sort({ appliedAt: -1, createdAt: -1 })
        .populate({
          path: "jobId",
          select: "title companyId isManaged postedByType",
          populate: {
            path: "companyId",
            select: "organizationName",
          },
        })
        .populate({
          path: "internshipId",
          select: "title companyId isManaged postedByType",
          populate: {
            path: "companyId",
            select: "organizationName",
          },
        })
        .lean()
    : Promise.resolve([]);
  const [careerGuidance, internshipEnrollment, successfulPayments, applications] =
    await Promise.all([
      CareerGuidance.findOne({
        candidateId: plain._id,
        paymentStatus: CAREER_GUIDANCE_PAYMENT_STATUSES.SUCCESS,
      }).lean(),
      InternshipEnrollment.findOne({ candidateId: plain._id }).lean(),
      successfulPaymentsQuery,
      applicationsQuery,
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
  plain.applications = applications.map((application) => {
    const opportunity =
      application.applicationType === "INTERNSHIP"
        ? application.internshipId
        : application.jobId;
    const company = opportunity?.companyId;

    return {
      applicationId: application.applicationCode || String(application._id),
      applicationType: application.applicationType,
      role: opportunity?.title || "N/A",
      company: company?.organizationName || "N/A",
      channel: getApplicationChannel(opportunity),
      appliedAt: application.appliedAt || application.createdAt || null,
      statusLabel: formatEnrollmentStatus(application.status || "APPLIED"),
    };
  });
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

  const userAccount =
    plain.userId && typeof plain.userId === "object" ? plain.userId : null;
  const isActive = userAccount?.isActive !== false;
  plain.isActive = isActive;
  plain.isBlocked = !isActive;
  plain.createdAt = plain.createdAt || userAccount?.createdAt || null;
  plain.lastLogin = plain.lastLogin ?? userAccount?.lastLogin ?? null;
  const activityDates = [plain.lastLogin, plain.updatedAt, plain.createdAt]
    .map((value) => (value ? new Date(value) : null))
    .filter((date) => date && !Number.isNaN(date.getTime()));
  plain.lastActivityAt = activityDates.length
    ? new Date(Math.max(...activityDates.map((d) => d.getTime())))
    : null;

  const rawWorking =
    typeof plain.experience?.workingExperience === "string"
      ? plain.experience.workingExperience.trim()
      : "";
  const rawTotal =
    typeof plain.experience?.totalExperience === "string"
      ? plain.experience.totalExperience.trim()
      : "";
  const legacyTotalExp =
    typeof plain.totalExp === "string" ? plain.totalExp.trim() : "";
  const syncedExp = rawWorking || rawTotal || legacyTotalExp;

  plain.experience = {
    hasInternshipExperience: Boolean(plain.experience?.hasInternshipExperience),
    internshipExperiences: Array.isArray(plain.experience?.internshipExperiences)
      ? plain.experience.internshipExperiences
      : [],
    hasFullTimeExperience: Boolean(plain.experience?.hasFullTimeExperience),
    fullTimeExperiences: Array.isArray(plain.experience?.fullTimeExperiences)
      ? plain.experience.fullTimeExperiences
      : [],
    ...plain.experience,
    workingExperience: rawWorking || syncedExp || "",
    totalExperience: rawTotal || syncedExp || "",
  };

  plain.totalExp =
    syncedExp ||
    (plain.experience.hasFullTimeExperience ||
    plain.experience.hasInternshipExperience ||
    plain.experience.hasExperience
      ? "1+ yrs"
      : "0-1 yrs");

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

const MONTH_NAME_MAP = new Map([
  ["jan", 1], ["january", 1],
  ["feb", 2], ["february", 2],
  ["mar", 3], ["march", 3],
  ["apr", 4], ["april", 4],
  ["may", 5],
  ["jun", 6], ["june", 6],
  ["jul", 7], ["july", 7],
  ["aug", 8], ["august", 8],
  ["sep", 9], ["sept", 9], ["september", 9],
  ["oct", 10], ["october", 10],
  ["nov", 11], ["november", 11],
  ["dec", 12], ["december", 12],
]);

const buildValidatedUtcDate = (year, month, day) => {
  const currentYear = new Date().getUTCFullYear();
  if (year < 1900 || year > currentYear || month < 1 || month > 12 || day < 1) {
    return null;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date.getTime() > Date.now() ? null : date;
};

const parseUtcDateInput = (rawDate) => {
  const trimmed = String(rawDate || "").trim();
  if (!trimmed) return null;

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/.exec(trimmed);
  if (isoMatch) {
    return buildValidatedUtcDate(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  }

  const dmyMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(trimmed);
  if (dmyMatch) {
    return buildValidatedUtcDate(Number(dmyMatch[3]), Number(dmyMatch[2]), Number(dmyMatch[1]));
  }

  const namedMatch = /^(\d{1,2})\s+([a-zA-Z]+)\s+(\d{4})$/.exec(trimmed);
  if (namedMatch) {
    const month = MONTH_NAME_MAP.get(namedMatch[2].toLowerCase());
    if (month) {
      return buildValidatedUtcDate(Number(namedMatch[3]), month, Number(namedMatch[1]));
    }
  }

  return null;
};

const FULL_NAME_ERROR =
  "Full name must include first and last name (at least 2 characters each)";

const requireMinNameLength = (value, errorMessage) => {
  const trimmed = String(value).trim();
  if (trimmed.length < 2) {
    throw new ApiError(400, errorMessage);
  }
  return trimmed;
};

const applyNameUpdates = (candidate, updateData) => {
  if (updateData.firstName !== undefined) {
    candidate.firstName = requireMinNameLength(
      updateData.firstName,
      "First name must be at least 2 characters"
    );
  }
  if (updateData.lastName !== undefined) {
    candidate.lastName = requireMinNameLength(
      updateData.lastName,
      "Last name must be at least 2 characters"
    );
  }
  if (updateData.name !== undefined && typeof updateData.name === "string") {
    const parts = updateData.name.trim().split(/\s+/).filter(Boolean);
    if (parts.length < 2) {
      throw new ApiError(400, FULL_NAME_ERROR);
    }
    candidate.firstName = requireMinNameLength(parts[0], FULL_NAME_ERROR);
    candidate.lastName = requireMinNameLength(parts.slice(1).join(" "), FULL_NAME_ERROR);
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

const applyDobUpdate = (candidate, dobInput) => {
  if (dobInput === undefined) return;

  const trimmedDob = dobInput === null ? "" : String(dobInput).trim();
  if (!trimmedDob) {
    candidate.personal.dateOfBirth = undefined;
    return;
  }

  const parsedDob = parseUtcDateInput(trimmedDob);
  if (!parsedDob) {
    throw new ApiError(400, "Please enter a valid Date of Birth");
  }
  candidate.personal.dateOfBirth = parsedDob;
};

const applyBirthplaceUpdate = (candidate, birthplaceState) => {
  if (birthplaceState === undefined) return;

  const nextBirthplaceState = String(birthplaceState).trim();
  candidate.personal.permanentAddress = candidate.personal.permanentAddress || {};
  candidate.personal.permanentAddress.address =
    candidate.personal.permanentAddress.address || {};
  candidate.personal.permanentAddress.address.state = nextBirthplaceState;
  if (
    candidate.personal.permanentAddress.sameAsCurrent &&
    nextBirthplaceState !== (candidate.personal.currentAddress?.state || "")
  ) {
    candidate.personal.permanentAddress.sameAsCurrent = false;
  }
};

const validateMobileNumber = (value) => {
  if (value === undefined || value === null) return undefined;
  const trimmed = String(value).trim();
  if (trimmed === "") return "";
  if (!/^\d{10}$/.test(trimmed)) {
    throw new ApiError(400, "Mobile number must be exactly 10 digits.");
  }
  return trimmed;
};

const applyPersonalUpdates = (candidate, updateData) => {
  candidate.personal = candidate.personal || {};
  if (updateData.gender !== undefined) {
    candidate.personal.gender = String(updateData.gender).trim();
  }
  applyDobUpdate(candidate, updateData.dob ?? updateData.dateOfBirth);

  const contactInput = updateData.mobileNo ?? updateData.contactNumber ?? updateData.phone;
  if (contactInput !== undefined) {
    candidate.personal.contactNumber = validateMobileNumber(contactInput);
  }

  applyBirthplaceUpdate(candidate, updateData.birthplaceState);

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

const applyPassingYearUpdate = (candidate, passingYear) => {
  if (passingYear === undefined) return;

  const trimmedYear = passingYear === null ? "" : String(passingYear).trim();
  if (!trimmedYear) {
    candidate.academics.higherEducation.passingYear = undefined;
    return;
  }

  const parsedYear = Number(trimmedYear);
  if (!Number.isInteger(parsedYear) || parsedYear < 1950 || parsedYear > 2100) {
    throw new ApiError(400, "Please enter a valid passing year (1950-2100)");
  }
  candidate.academics.higherEducation.passingYear = parsedYear;
};

const applyAcademicUpdates = (candidate, updateData) => {
  const hasAcademicUpdate =
    updateData.collegeName !== undefined ||
    updateData.collegeState !== undefined ||
    updateData.degree !== undefined ||
    updateData.currentAcademicYear !== undefined ||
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
  if (updateData.currentAcademicYear !== undefined) {
    candidate.academics.higherEducation.currentAcademicYear =
      String(updateData.currentAcademicYear).trim();
  }
  applyPassingYearUpdate(candidate, updateData.passingYear);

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
  const rawExpInput =
    updateData.workingExperience !== undefined
      ? updateData.workingExperience
      : updateData.totalExperience !== undefined
        ? updateData.totalExperience
        : updateData.totalExp !== undefined
          ? updateData.totalExp
          : updateData.experience?.workingExperience !== undefined
            ? updateData.experience.workingExperience
            : updateData.experience?.totalExperience;

  const hasFlagUpdate =
    updateData.internshipExp !== undefined ||
    updateData.fullTimeExp !== undefined ||
    updateData.experience?.hasInternshipExperience !== undefined ||
    updateData.experience?.hasFullTimeExperience !== undefined;

  if (!hasFlagUpdate && rawExpInput === undefined) return;

  candidate.experience = candidate.experience || {};

  const internFlag = toBooleanFlag(
    updateData.internshipExp !== undefined
      ? updateData.internshipExp
      : updateData.experience?.hasInternshipExperience
  );
  if (internFlag !== undefined) {
    candidate.experience.hasInternshipExperience = internFlag;
  }

  const fullTimeFlag = toBooleanFlag(
    updateData.fullTimeExp !== undefined
      ? updateData.fullTimeExp
      : updateData.experience?.hasFullTimeExperience
  );
  if (fullTimeFlag !== undefined) {
    candidate.experience.hasFullTimeExperience = fullTimeFlag;
  }

  if (rawExpInput !== undefined) {
    const normalizedExp = rawExpInput === null ? "" : String(rawExpInput).trim();
    candidate.experience.workingExperience = normalizedExp;
    candidate.experience.totalExperience = normalizedExp;

    if (typeof candidate.set === "function") {
      candidate.set("totalExp", undefined, { strict: false });
      candidate.set("totalExperience", undefined, { strict: false });
    } else {
      delete candidate.totalExp;
      delete candidate.totalExperience;
    }
  }

  if (typeof candidate.markModified === "function") {
    candidate.markModified("experience");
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

  try {
    await candidate.save();
  } catch (error) {
    if (error?.name === "ValidationError") {
      const firstIssue = Object.values(error.errors || {})[0];
      throw new ApiError(400, firstIssue?.message || "Invalid student profile data");
    }
    throw error;
  }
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

  if (parsed.hostname === "docs.google.com") {
    const docMatch = /\/document\/d\/([^/]+)/.exec(parsed.pathname);
    if (docMatch?.[1]) {
      return `https://docs.google.com/document/d/${encodeURIComponent(docMatch[1])}/export?format=pdf`;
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
    const parsedPath = (() => {
      try {
        return new URL(resumeUrl).pathname;
      } catch {
        return resumeUrl;
      }
    })();
    const extMatch = /\.(pdf|doc|docx)$/i.exec(parsedPath);
    const rawUpstreamType = upstream.headers.get("content-type") || "";
    const normalizedUpstreamType = rawUpstreamType.toLowerCase();
    const isHtmlResponse =
      normalizedUpstreamType.includes("text/html") ||
      normalizedUpstreamType.includes("application/xhtml+xml");
    const isGoogleDrive = /drive\.google\.com|docs\.google\.com/i.test(resumeUrl);

    if (
      !upstream.ok &&
      upstream.status === 403 &&
      isHtmlResponse &&
      !isGoogleDrive &&
      !extMatch
    ) {
      throw new ApiError(
        422,
        "The stored resume URL points to a web page instead of a resume file. Please replace it with a direct resume upload.",
        "EXTERNAL_WEB_PAGE",
      );
    }

    if (!upstream.ok || !upstream.body) {
      throw new ApiError(
        upstream.status === 404 ? 404 : 502,
        "Failed to retrieve resume file from the stored URL. Please replace it with a direct resume upload.",
      );
    }

    if (isHtmlResponse) {
      throw new ApiError(
        422,
        isGoogleDrive
          ? "This stored Google Drive resume link is private or requires Google login. Please replace it with a direct resume upload."
          : "The stored resume URL points to a web page instead of a resume file. Please replace it with a direct resume upload.",
        isGoogleDrive ? "GOOGLE_DRIVE_PRIVATE" : "EXTERNAL_WEB_PAGE",
      );
    }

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
  password,
  firstName,
  lastName,
  contactNumber,
  gender,
}) => {
  if (!email || !firstName || !lastName) {
    throw new ApiError(400, "Email, firstName, and lastName are required");
  }

  const resolvedPassword = resolveProvisionedPassword(password, { minLength: 8 });
  const validatedContactNumber = validateMobileNumber(contactNumber);

  const cleanEmail = email.toLowerCase().trim();
  const existingUser = await User.findOne({ email: cleanEmail });
  if (existingUser) {
    throw new ApiError(409, "User with this email already exists");
  }

  const user = await User.createStudentAccount({
    email: cleanEmail,
    password: resolvedPassword,
    role: "student",
    isEmailVerified: true,
    isActive: true,
  });

  const candidate = await Candidate.create({
    userId: user._id,
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    personal: {
      contactNumber: validatedContactNumber || "",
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

const normalizeFeedbackObjectId = (value) => {
  if (value instanceof mongoose.Types.ObjectId) return value;
  if (typeof value !== "string") return null;

  const normalized = value.trim();
  if (!/^[a-f\d]{24}$/i.test(normalized)) return null;
  return new mongoose.Types.ObjectId(normalized);
};

const resolveCandidateForFeedback = async ({ candidateId, userId, email }) => {
  const safeCandidateId = normalizeFeedbackObjectId(candidateId);
  if (safeCandidateId) {
    const byId = await Candidate.findById(safeCandidateId).select("_id adminFeedback adminFeedbackUpdatedAt").lean();
    if (byId) return byId;
    const byUser = await Candidate.findOne({ userId: safeCandidateId }).select("_id adminFeedback adminFeedbackUpdatedAt").lean();
    if (byUser) return byUser;
  }

  const safeUserId = normalizeFeedbackObjectId(userId);
  if (safeUserId) {
    const byUser = await Candidate.findOne({ userId: safeUserId }).select("_id adminFeedback adminFeedbackUpdatedAt").lean();
    if (byUser) return byUser;
  }

  const normalizedEmail = String(email || "").trim().toLowerCase();
  if (normalizedEmail) {
    const user = await User.findOne({ email: normalizedEmail }).select("_id").lean();
    if (user?._id) {
      const byUserEmail = await Candidate.findOne({ userId: user._id }).select("_id adminFeedback adminFeedbackUpdatedAt").lean();
      if (byUserEmail) return byUserEmail;
    }
    const byCandEmail = await Candidate.findOne({ email: normalizedEmail }).select("_id adminFeedback adminFeedbackUpdatedAt").lean();
    if (byCandEmail) return byCandEmail;
  }

  return null;
};

const getCandidateFeedback = async ({ candidateId, userId, email }) => {
  const candidate = await resolveCandidateForFeedback({ candidateId, userId, email });
  if (!candidate) {
    return {
      candidateId: null,
      feedbackNotes: "",
      updatedAt: null,
    };
  }

  let feedbackNotes = candidate.adminFeedback || "";
  if (!feedbackNotes) {
    const enrollment = await InternshipEnrollment.findOne({
      candidateId: candidate._id,
    })
      .select("feedbackNotes")
      .lean();
    if (enrollment?.feedbackNotes) {
      feedbackNotes = enrollment.feedbackNotes;
    }
  }

  return {
    candidateId: candidate._id,
    feedbackNotes,
    updatedAt: candidate.adminFeedbackUpdatedAt || null,
  };
};

const updateCandidateFeedback = async ({
  candidateId,
  userId,
  email,
  feedbackNotes = "",
}) => {
  const candidate = await resolveCandidateForFeedback({ candidateId, userId, email });
  if (!candidate) {
    throw new ApiError(404, "Candidate record not found for feedback.");
  }

  const cleanNotes = String(feedbackNotes || "").trim().slice(0, 2000);
  const now = new Date();

  await Candidate.findByIdAndUpdate(candidate._id, {
    $set: {
      adminFeedback: cleanNotes,
      adminFeedbackUpdatedAt: now,
    },
  });

  // Keep InternshipEnrollment feedback in sync for the same candidate
  await InternshipEnrollment.updateMany(
    { candidateId: candidate._id },
    { $set: { feedbackNotes: cleanNotes } }
  );

  return {
    candidateId: candidate._id,
    feedbackNotes: cleanNotes,
    updatedAt: now,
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
  getCandidateFeedback,
  updateCandidateFeedback,
};