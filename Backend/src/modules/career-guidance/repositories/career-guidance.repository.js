import mongoose from "mongoose";
import Razorpay from "razorpay";

import env from "../../../config/env.config.js";

import CareerGuidance, { BOOKING_STATUSES, PAYMENT_STATUSES } from "../models/career-guidance.model.js";
import PricingModel, { PRICING_KEYS } from "../../admin/content-management/models/pricing-model.model.js";
import paymentSchema from '../../payment/models/payment.model.js'

// const razorpay = new Razorpay({
//   key_id: env.RAZORPAY_KEY_ID,
//   key_secret: env.RAZORPAY_KEY_SECRET,
// });

const createConsultationDetails = async (payload) => {
  return await CareerGuidance.findOneAndUpdate(
    { candidateId: payload.candidateId },
    { $set: payload },
    { new: true, upsert: true, runValidators: true }
  );
};

const getConsultationDetailsById = async (id, candidateId) => {
  return await CareerGuidance.findOne({ _id: id, candidateId });
};

const getCareerGuidancePricing = async () => {
  return await PricingModel.findOne({
    key: PRICING_KEYS.CAREER_GUIDANCE,
  }).lean();
};

const updateConsultationPlan = async (consultationId, candidateId, plan) => {
  return await CareerGuidance.findOneAndUpdate(
    { _id: consultationId, candidateId },
    { $set: plan },
    { new: true, runValidators: true },
  );
};

// const createPaymentOrder = async (options) => {
//   return await razorpay.orders.create(options);
// };

const createPaymentOrder = async (
  userId,
  amount,
  currency,
  moduleType,
  referenceId
) => {
  return await paymentSchema.create({
    userId,
    amount,
    currency,
    moduleType,
    referenceId,
    paymentStatus: "PENDING",
  });
};

const updatePaymentStatus = async (consultationId, updateData) => {
  return await CareerGuidance.findByIdAndUpdate(
    consultationId,
    updateData,
    { new: true }
  );
};

const getConsultationById = async (consultationId) => {
  return await CareerGuidance.findById(consultationId);
};

const getBookingStatus = async (consultationId, candidateId) => {
  return await CareerGuidance.findOne({ _id: consultationId, candidateId }).select(
    "fullName paymentStatus bookingStatus paymentDate razorpayOrderId razorpayPaymentId"
  );
};

const getBookingTimeline = async (consultationId, candidateId) => {
  return await CareerGuidance.findOne({ _id: consultationId, candidateId });
};

const getMyBooking = async (candidateId) => {
  return await CareerGuidance.findOne({ candidateId });
};

const countPaidEnrollmentsInYear = async (year) => {
  const yearStart = new Date(year, 0, 1);
  const yearEnd = new Date(year + 1, 0, 1);
  return await CareerGuidance.countDocuments({
    paymentStatus: PAYMENT_STATUSES.SUCCESS,
    paymentDate: { $gte: yearStart, $lt: yearEnd },
  });
};

const formatEnrollmentId = (year, sequence) =>
  `SE-${year}-${String(sequence).padStart(2, "0")}`;

const resolveEnrollmentYear = (booking) => {
  const rawDate = booking?.paymentDate || booking?.createdAt;
  const parsed = rawDate ? new Date(rawDate) : null;
  return parsed && !Number.isNaN(parsed.getTime())
    ? parsed.getFullYear()
    : new Date().getFullYear();
};

const ensureEnrollmentId = async (booking) => {
  if (!booking?._id) return null;
  if (String(booking.enrollmentId || "").trim()) {
    return String(booking.enrollmentId).trim();
  }
  if (mongoose.connection.readyState !== 1) {
    return null;
  }

  const year = resolveEnrollmentYear(booking);
  const yearStart = new Date(year, 0, 1);
  const yearEnd = new Date(year + 1, 0, 1);

  const paidBookings = await CareerGuidance.find({
    paymentStatus: PAYMENT_STATUSES.SUCCESS,
    $or: [
      { paymentDate: { $gte: yearStart, $lt: yearEnd } },
      { paymentDate: null, createdAt: { $gte: yearStart, $lt: yearEnd } },
    ],
  })
    .select("_id enrollmentId paymentDate createdAt")
    .lean();

  paidBookings.sort((a, b) => {
    const timeA = new Date(a.paymentDate || a.createdAt || 0).getTime();
    const timeB = new Date(b.paymentDate || b.createdAt || 0).getTime();
    if (timeA !== timeB) return timeA - timeB;
    return String(a._id).localeCompare(String(b._id));
  });

  let seq = 0;
  let resolvedId = null;
  const bulkOps = [];
  for (const item of paidBookings) {
    seq += 1;
    const idForItem = String(item.enrollmentId || "").trim() || formatEnrollmentId(year, seq);
    if (!item.enrollmentId) {
      bulkOps.push({
        updateOne: {
          filter: { _id: item._id, enrollmentId: null },
          update: { $set: { enrollmentId: idForItem } },
        },
      });
    }
    if (String(item._id) === String(booking._id)) {
      resolvedId = idForItem;
    }
  }

  if (bulkOps.length > 0) {
    await CareerGuidance.bulkWrite(bulkOps, { ordered: false });
  }

  return resolvedId || formatEnrollmentId(year, paidBookings.length + 1);
};

const addTicket = async (consultationId, ticket) => {
  return await CareerGuidance.findOneAndUpdate(
    {
      _id: consultationId,
      paymentStatus: PAYMENT_STATUSES.SUCCESS,
      tickets: { $not: { $elemMatch: { status: "In Progress" } } },
    },
    { $push: { tickets: ticket } },
    { new: true, runValidators: true },
  );
};

const updateBookingStatus = async (
  consultationId,
  bookingStatus
) => {
  return await CareerGuidance.findByIdAndUpdate(
    consultationId,
    { bookingStatus },
    { new: true }
  );
};


const getDashboardStatistics = async () => {
  const [
    totalConsultations,
    successfulPayments,
    pendingPayments,
    pending,
    onHold,
    completed,
  ] = await Promise.all([
    CareerGuidance.countDocuments(),
    CareerGuidance.countDocuments({
      paymentStatus: PAYMENT_STATUSES.SUCCESS,
    }),
    CareerGuidance.countDocuments({
      paymentStatus: PAYMENT_STATUSES.PENDING,
    }),
    CareerGuidance.countDocuments({
      bookingStatus: BOOKING_STATUSES.PENDING,
    }),
    CareerGuidance.countDocuments({
      bookingStatus: BOOKING_STATUSES.ON_HOLD,
    }),
    CareerGuidance.countDocuments({
      bookingStatus: BOOKING_STATUSES.COMPLETED,
    }),
  ]);

  return {
    totalConsultations,
    successfulPayments,
    pendingPayments,
    pending,
    onHold,
    completed,
  };
};

export default {
  createConsultationDetails,
  getConsultationDetailsById,
  getCareerGuidancePricing,
  updateConsultationPlan,
  createPaymentOrder,
  updatePaymentStatus,
  getConsultationById,
  getBookingStatus,
  getBookingTimeline,
  getMyBooking,
  countPaidEnrollmentsInYear,
  ensureEnrollmentId,
  addTicket,
  updateBookingStatus,
  getDashboardStatistics,
};
