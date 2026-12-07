import mongoose from "mongoose";
import Payment, { PAYMENT_STATUSES } from "../models/payment.model.js";

const createPayment = async (paymentData) => {
  return await Payment.create(paymentData);
};

const updatePaymentStatus = async (razorpayOrderId, updateData) => {
  return await Payment.findOneAndUpdate(
    { razorpayOrderId: { $eq: String(razorpayOrderId) } },
    updateData,
    { new: true }
  );
};

const findPaymentByOrderId = async (razorpayOrderId) => {
  return await Payment.findOne({ razorpayOrderId: { $eq: String(razorpayOrderId) } });
};

const findSuccessfulPayment = async ({ userId, moduleType, referenceId }) => {
  const query = {
    paymentStatus: PAYMENT_STATUSES.SUCCESS,
  };
  if (moduleType) query.moduleType = moduleType;
  if (userId) {
    query.userId = mongoose.Types.ObjectId.isValid(userId)
      ? new mongoose.Types.ObjectId(userId)
      : userId;
  }
  if (referenceId) {
    query.referenceId = mongoose.Types.ObjectId.isValid(referenceId)
      ? new mongoose.Types.ObjectId(referenceId)
      : referenceId;
  }
  return await Payment.findOne(query);
};

const toObjectId = (value) =>
  mongoose.Types.ObjectId.isValid(value)
    ? new mongoose.Types.ObjectId(value)
    : value;

const findSuccessfulPaymentsByCandidate = async ({
  userId,
  candidateId,
  moduleTypes = [],
}) => {
  const conditions = [];

  if (userId) {
    conditions.push({ userId: toObjectId(userId) });
  }

  if (candidateId && moduleTypes.length > 0) {
    conditions.push({
      moduleType: { $in: moduleTypes },
      referenceId: toObjectId(candidateId),
    });
  }

  if (conditions.length === 0) {
    return [];
  }

  return await Payment.find({
    paymentStatus: PAYMENT_STATUSES.SUCCESS,
    $or: conditions,
  })
    .sort({ paymentDate: -1, createdAt: -1 })
    .lean();
};

const findSuccessfulPaymentsByUserAndModules = async ({
  userId,
  moduleTypes = [],
}) => {
  if (!userId || moduleTypes.length === 0) {
    return [];
  }

  return await Payment.find({
    userId: toObjectId(userId),
    moduleType: { $in: moduleTypes },
    paymentStatus: PAYMENT_STATUSES.SUCCESS,
  })
    .sort({ paymentDate: -1, createdAt: -1 })
    .lean();
};

const getDashboardStatistics = async () => {
  const totalPayments = await Payment.countDocuments();

  const successfulPayments = await Payment.countDocuments({
    paymentStatus: PAYMENT_STATUSES.SUCCESS,
  });

  const pendingPayments = await Payment.countDocuments({
    paymentStatus: PAYMENT_STATUSES.PENDING,
  });

  const failedPayments = await Payment.countDocuments({
    paymentStatus: PAYMENT_STATUSES.FAILED,
  });

  const totalRevenueResult = await Payment.aggregate([
    {
      $match: {
        paymentStatus: PAYMENT_STATUSES.SUCCESS,
      },
    },
    {
      $group: {
        _id: null,
        totalRevenue: {
          $sum: "$amount",
        },
      },
    },
  ]);

  const totalRevenue =
    totalRevenueResult.length > 0 ? totalRevenueResult[0].totalRevenue : 0;

  return {
    totalPayments,
    successfulPayments,
    pendingPayments,
    failedPayments,
    totalRevenue,
  };
};

export default {
  createPayment,
  updatePaymentStatus,
  findPaymentByOrderId,
  findSuccessfulPayment,
  findSuccessfulPaymentsByCandidate,
  findSuccessfulPaymentsByUserAndModules,
  getDashboardStatistics,
};
