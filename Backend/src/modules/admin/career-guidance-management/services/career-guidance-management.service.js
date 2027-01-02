import CareerGuidance, { BOOKING_STATUSES, PAYMENT_STATUSES } from "../../../career-guidance/models/career-guidance.model.js";
import { buildGuidanceQuery } from "../utils/career-guidance-management.utils.js";
import ApiError from "../../../../utils/apiError.util.js";
import { pickAllowedFields } from "../../../../utils/validation.util.js";

const ALLOWED_CREATE_GUIDANCE_FIELDS = [
  "candidateId",
  "fullName",
  "mobileNumber",
  "emailAddress",
  "goalsAndChallenges",
  "planName",
  "planId",
  "planPrice",
  "planDuration",
  "totalSessions",
  "bookingDate",
  "scheduledTime",
  "paymentStatus",
  "bookingStatus",
];

export const getAdminStatsService = async () => {
  const [totalSessions, completedSessions, pendingSessions, onHoldSessions] = await Promise.all([
    CareerGuidance.countDocuments({ paymentStatus: PAYMENT_STATUSES.SUCCESS }),
    CareerGuidance.countDocuments({ paymentStatus: PAYMENT_STATUSES.SUCCESS, bookingStatus: BOOKING_STATUSES.COMPLETED }),
    CareerGuidance.countDocuments({ paymentStatus: PAYMENT_STATUSES.SUCCESS, bookingStatus: BOOKING_STATUSES.PENDING }),
    CareerGuidance.countDocuments({ paymentStatus: PAYMENT_STATUSES.SUCCESS, bookingStatus: BOOKING_STATUSES.ON_HOLD }),
  ]);

  return {
    totalSessions,
    completedSessions,
    pendingSessions,
    onHoldSessions,
  };
};

export const getAllGuidanceRequestsService = async (query) => {
  const { page = 1, limit = 10 } = query;
  const filterQuery = buildGuidanceQuery(query);

  const skip = (page - 1) * limit;

  const [totalDocs, docs] = await Promise.all([
    CareerGuidance.countDocuments(filterQuery),
    CareerGuidance.find(filterQuery)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
  ]);

  const totalPages = Math.ceil(totalDocs / limit);

  return {
    data: docs,
    pagination: {
      totalDocs,
      limit,
      page,
      totalPages,
    },
  };
};

export const getGuidanceRequestByIdService = async (id) => {
  const request = await CareerGuidance.findById(id);
  if (!request) {
    throw new ApiError(404, "Guidance request not found");
  }
  return request;
};

export const updateGuidanceStatusService = async (id, bookingStatus) => {
  const request = await CareerGuidance.findById(id);
  if (!request) {
    throw new ApiError(404, "Guidance request not found");
  }

  const normalizedStatus = bookingStatus.trim().toUpperCase();
  if (!Object.values(BOOKING_STATUSES).includes(normalizedStatus)) {
    throw new ApiError(400, "Invalid booking status");
  }

  const updateFields = { bookingStatus: normalizedStatus };

  if (normalizedStatus === BOOKING_STATUSES.COMPLETED) {
    updateFields.callingDate = new Date();
  } else {
    // If status is changed back to PENDING or ON_HOLD, clear the calling date
    updateFields.callingDate = null;
  }

  const updatedRequest = await CareerGuidance.findByIdAndUpdate(
    id,
    updateFields,
    { new: true }
  );

  return updatedRequest;
};

export const getGuidanceExportCursorService = (query = {}, { batchSize = 200 } = {}) => {
  const filterQuery = buildGuidanceQuery(query);
  const baseQuery = CareerGuidance.find(filterQuery)
    .sort({ createdAt: -1 })
    .select(
      "fullName emailAddress mobileNumber bookingDate scheduledTime bookingStatus callingDate goalsAndChallenges"
    )
    .lean();

  if (typeof baseQuery.cursor === "function") {
    return baseQuery.cursor({ batchSize });
  }
  return baseQuery;
};

export const createGuidanceRequestService = async (data) => {
  const sanitized = pickAllowedFields(data, ALLOWED_CREATE_GUIDANCE_FIELDS);
  const newRequest = await CareerGuidance.create({
    ...sanitized,
    paymentStatus: sanitized.paymentStatus || PAYMENT_STATUSES.SUCCESS,
    bookingStatus: sanitized.bookingStatus || BOOKING_STATUSES.PENDING,
  });
  return newRequest;
};
