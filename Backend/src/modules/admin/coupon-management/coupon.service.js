import mongoose from "mongoose";
import ApiError from "../../../utils/apiError.util.js";
import Coupon, {
  COUPON_DISCOUNT_TYPES,
  COUPON_EXPIRY_TYPES,
  COUPON_PROGRAMS,
  COUPON_STATUSES,
  COUPON_USAGE_TYPES,
  nextCouponVoucherId,
} from "./coupon.model.js";
import Payment, { PAYMENT_MODULES, PAYMENT_STATUSES } from "../../payment/models/payment.model.js";
import Candidate from "../../candidate/models/candidate.model.js";
import { escapeRegex } from "../../internship/utils/internship.utils.js";

/**
 * Current calendar date in IST (YYYY-MM-DD) so expiry checks match
 * standard Indian business calendar dates.
 */
export const getTodayDateString = (now = new Date()) => {
  const istMs = new Date(now).getTime() + 330 * 60_000;
  return new Date(istMs).toISOString().slice(0, 10);
};

export const resolveEffectiveCouponStatus = (coupon, todayStr = getTodayDateString()) => {
  if (!coupon) return COUPON_STATUSES.INACTIVE;
  if (coupon.status === COUPON_STATUSES.INACTIVE) {
    return COUPON_STATUSES.INACTIVE;
  }
  if (
    coupon.expiryType === COUPON_EXPIRY_TYPES.LIMITED &&
    coupon.expiryDate &&
    coupon.expiryDate < todayStr
  ) {
    return "Expired";
  }
  if (
    coupon.usageType === COUPON_USAGE_TYPES.LIMITED &&
    Number(coupon.usedCount || 0) >= Number(coupon.usageLimit || 0)
  ) {
    return "Exhausted";
  }
  return COUPON_STATUSES.ACTIVE;
};

export const formatCouponRecord = (
  coupon,
  todayStr = getTodayDateString(),
  appliedCandidates = []
) => {
  const effectiveStatus = resolveEffectiveCouponStatus(coupon, todayStr);
  const used = Number(coupon.usedCount || 0);
  const limit = Number(coupon.usageLimit || 0);
  const remainingUses =
    coupon.usageType === COUPON_USAGE_TYPES.UNLIMITED
      ? null
      : Math.max(0, limit - used);

  return {
    id: String(coupon._id),
    _id: String(coupon._id),
    voucherId: coupon.voucherId || `HS-V${String(coupon._id).slice(-4).toUpperCase()}`,
    voucherType: coupon.voucherType || "Discount Voucher",
    name: coupon.name,
    code: coupon.code,
    discountType: coupon.discountType,
    discountValue: Number(coupon.discountValue),
    applicableProgram: coupon.applicableProgram,
    usageType: coupon.usageType,
    usageLimit: limit,
    usedCount: used,
    remainingUses,
    expiryType: coupon.expiryType,
    expiryDate: coupon.expiryType === COUPON_EXPIRY_TYPES.LIMITED ? coupon.expiryDate || "" : "",
    status: coupon.status,
    effectiveStatus,
    internalNote: coupon.internalNote || "",
    appliedCandidates,
    createdAt: coupon.createdAt
      ? new Date(coupon.createdAt).toISOString().slice(0, 10)
      : todayStr,
    updatedAt: coupon.updatedAt || null,
  };
};

const formatProgramLabel = (moduleType) => {
  if (moduleType === PAYMENT_MODULES.CORPORATE_LAUNCHPAD) {
    return COUPON_PROGRAMS.CORPORATE_LAUNCHPAD;
  }
  if (moduleType === PAYMENT_MODULES.INTERNSHIP_PROGRAM) {
    return COUPON_PROGRAMS.INTERNSHIP_PROGRAM;
  }
  return moduleType || "Program";
};

const fetchAppliedCandidatesByCode = async (codes = []) => {
  const uniqueCodes = [...new Set(codes.map((c) => String(c || "").trim().toUpperCase()).filter(Boolean))];
  if (!uniqueCodes.length) return new Map();

  const canQueryPayments =
    mongoose.connection.readyState === 1 ||
    Payment.find !== mongoose.Model.find;
  if (!canQueryPayments) return new Map();

  const payments = await Payment.find({
    paymentStatus: PAYMENT_STATUSES.SUCCESS,
    couponCode: { $in: uniqueCodes },
  })
    .populate("userId", "email studentId")
    .sort({ paymentDate: -1, createdAt: -1 })
    .lean();

  if (!Array.isArray(payments) || payments.length === 0) {
    return new Map();
  }

  const userIds = [
    ...new Set(
      payments
        .map((p) => (p.userId?._id ? String(p.userId._id) : p.userId ? String(p.userId) : ""))
        .filter((id) => mongoose.Types.ObjectId.isValid(id))
    ),
  ];

  const candidateByUserId = new Map();
  const canQueryCandidates =
    mongoose.connection.readyState === 1 ||
    Candidate.find !== mongoose.Model.find;
  if (userIds.length && canQueryCandidates) {
    const candidates = await Candidate.find({ userId: { $in: userIds } })
      .select("userId firstName lastName")
      .lean();
    for (const cand of candidates || []) {
      const fullName = [cand.firstName, cand.lastName]
        .filter((part) => typeof part === "string" && part.trim())
        .map((part) => part.trim())
        .join(" ");
      if (cand.userId) {
        candidateByUserId.set(String(cand.userId), fullName);
      }
    }
  }

  const map = new Map();
  for (const payment of payments) {
    const code = String(payment.couponCode || "").trim().toUpperCase();
    if (!code) continue;
    const userObj =
      payment.userId && typeof payment.userId === "object" && payment.userId._id
        ? payment.userId
        : null;
    const userIdStr = userObj ? String(userObj._id) : payment.userId ? String(payment.userId) : "";
    const candidateName =
      (userIdStr ? candidateByUserId.get(userIdStr) : "") ||
      payment.payerName ||
      userObj?.email ||
      "Candidate";
    const appliedDateRaw = payment.paymentDate || payment.createdAt || null;

    const entry = {
      id: String(payment._id),
      userId: userIdStr || null,
      studentId: userObj?.studentId || "",
      name: candidateName,
      email: payment.payerEmail || userObj?.email || "",
      program: formatProgramLabel(payment.moduleType),
      discountAmount: Number(payment.discountAmount || 0),
      paidAmount: Number(payment.amount || 0),
      appliedAt: appliedDateRaw
        ? new Date(appliedDateRaw).toISOString().slice(0, 10)
        : "",
    };

    const existing = map.get(code) || [];
    existing.push(entry);
    map.set(code, existing);
  }

  return map;
};

const computeStats = (formattedList) => ({
  totalCount: formattedList.length,
  activeCount: formattedList.filter((item) => item.effectiveStatus === "Active").length,
  totalRedemptions: formattedList.reduce((sum, item) => sum + Number(item.usedCount || 0), 0),
  remainingUses: formattedList
    .filter((item) => item.usageType === COUPON_USAGE_TYPES.LIMITED)
    .reduce((sum, item) => sum + Number(item.remainingUses || 0), 0),
});

export const listCoupons = async ({
  search = "",
  status = "",
  applicableProgram = "",
  validity = "",
} = {}) => {
  const docs = await Coupon.find({}).sort({ createdAt: -1 }).lean();
  const todayStr = getTodayDateString();
  const appliedByCode = await fetchAppliedCandidatesByCode(
    docs.map((doc) => doc.code)
  );
  const allFormatted = docs.map((doc) =>
    formatCouponRecord(
      doc,
      todayStr,
      appliedByCode.get(String(doc.code || "").toUpperCase()) || []
    )
  );
  const stats = computeStats(allFormatted);

  const normalizedSearch = String(search || "").trim().toLowerCase();
  const filtered = allFormatted.filter((item) => {
    if (
      normalizedSearch &&
      !`${item.code} ${item.name} ${item.voucherId}`
        .toLowerCase()
        .includes(normalizedSearch)
    ) {
      return false;
    }
    if (status && status !== "All" && item.effectiveStatus !== status) {
      return false;
    }
    if (
      applicableProgram &&
      applicableProgram !== "All" &&
      item.applicableProgram !== applicableProgram
    ) {
      return false;
    }
    if (validity && validity !== "All" && item.expiryType !== validity) {
      return false;
    }
    return true;
  });

  return {
    vouchers: filtered,
    stats,
  };
};

export const getCouponById = async (id) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(404, "Coupon / voucher not found.");
  }
  const doc = await Coupon.findById(id).lean();
  if (!doc) {
    throw new ApiError(404, "Coupon / voucher not found.");
  }
  const appliedByCode = await fetchAppliedCandidatesByCode([doc.code]);
  return formatCouponRecord(
    doc,
    getTodayDateString(),
    appliedByCode.get(String(doc.code || "").toUpperCase()) || []
  );
};

export const createCoupon = async (payload, userId = null) => {
  const todayStr = getTodayDateString();
  if (
    payload.expiryType === COUPON_EXPIRY_TYPES.LIMITED &&
    payload.expiryDate < todayStr
  ) {
    throw new ApiError(400, "Select a valid future expiry date.");
  }

  const normalizedCode = String(payload.code || "").trim().toUpperCase();
  const existing = await Coupon.findOne({
    code: new RegExp(`^${escapeRegex(normalizedCode)}$`, "i"),
  }).lean();
  if (existing) {
    throw new ApiError(409, "This coupon / voucher code already exists.");
  }

  const voucherId = await nextCouponVoucherId();
  const created = await Coupon.create({
    voucherId,
    voucherType: payload.voucherType,
    name: payload.name,
    code: normalizedCode,
    discountType: payload.discountType,
    discountValue: payload.discountValue,
    applicableProgram: payload.applicableProgram,
    usageType: payload.usageType,
    usageLimit:
      payload.usageType === COUPON_USAGE_TYPES.LIMITED
        ? Number(payload.usageLimit)
        : 0,
    usedCount: 0,
    expiryType: payload.expiryType,
    expiryDate:
      payload.expiryType === COUPON_EXPIRY_TYPES.LIMITED
        ? payload.expiryDate
        : "",
    status: payload.status || COUPON_STATUSES.ACTIVE,
    internalNote: payload.internalNote || "",
    createdBy: userId || null,
  });

  return formatCouponRecord(created.toObject(), todayStr);
};

export const updateCoupon = async (id, payload) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(404, "Coupon / voucher not found.");
  }

  const existing = await Coupon.findById(id);
  if (!existing) {
    throw new ApiError(404, "Coupon / voucher not found.");
  }

  const todayStr = getTodayDateString();
  const normalizedCode = String(payload.code || "").trim().toUpperCase();

  const duplicate = await Coupon.findOne({
    _id: { $ne: existing._id },
    code: new RegExp(`^${escapeRegex(normalizedCode)}$`, "i"),
  }).lean();
  if (duplicate) {
    throw new ApiError(409, "This coupon / voucher code already exists.");
  }

  if (
    payload.usageType === COUPON_USAGE_TYPES.LIMITED &&
    Number(payload.usageLimit) < Number(existing.usedCount || 0)
  ) {
    throw new ApiError(
      400,
      "Maximum uses cannot be lower than existing redemptions."
    );
  }

  if (
    payload.expiryType === COUPON_EXPIRY_TYPES.LIMITED &&
    payload.expiryDate &&
    payload.expiryDate < todayStr &&
    payload.expiryDate !== existing.expiryDate
  ) {
    throw new ApiError(400, "Select a valid future expiry date.");
  }

  existing.voucherType = payload.voucherType;
  existing.name = payload.name;
  existing.code = normalizedCode;
  existing.discountType = payload.discountType;
  existing.discountValue = payload.discountValue;
  existing.applicableProgram = payload.applicableProgram;
  existing.usageType = payload.usageType;
  existing.usageLimit =
    payload.usageType === COUPON_USAGE_TYPES.LIMITED
      ? Number(payload.usageLimit)
      : 0;
  existing.expiryType = payload.expiryType;
  existing.expiryDate =
    payload.expiryType === COUPON_EXPIRY_TYPES.LIMITED
      ? payload.expiryDate
      : "";
  existing.status = payload.status || existing.status;
  existing.internalNote = payload.internalNote || "";

  await existing.save();
  return formatCouponRecord(existing.toObject(), todayStr);
};

export const deleteCoupon = async (id) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(404, "Coupon / voucher not found.");
  }
  const existing = await Coupon.findById(id);
  if (!existing) {
    throw new ApiError(404, "Coupon / voucher not found.");
  }
  if (Number(existing.usedCount || 0) > 0) {
    throw new ApiError(
      400,
      "This voucher has redemption history. Deactivate it instead of deleting it."
    );
  }
  await Coupon.deleteOne({ _id: existing._id });
  return { id: String(existing._id), code: existing.code };
};

export const calculateCouponDiscount = (
  coupon,
  baseAmount,
  { minFinalAmount = 1 } = {}
) => {
  const numericBase = Number(baseAmount);
  if (!Number.isFinite(numericBase) || numericBase <= 0) {
    throw new ApiError(400, "Invalid base amount for coupon calculation.");
  }

  const rawDiscount =
    coupon.discountType === COUPON_DISCOUNT_TYPES.PERCENTAGE
      ? Math.round((numericBase * Number(coupon.discountValue || 0)) / 100)
      : Math.round(Number(coupon.discountValue || 0));

  const floor = Math.max(0, Math.min(numericBase, Number(minFinalAmount) || 0));
  const maxAllowedDiscount = Math.max(0, numericBase - floor);
  const discountAmount = Math.max(0, Math.min(rawDiscount, maxAllowedDiscount));
  const finalAmount = numericBase - discountAmount;

  return {
    baseAmount: numericBase,
    discountAmount,
    finalAmount,
  };
};

export const validateCouponForProgram = async ({
  code,
  program,
  baseAmount,
  minFinalAmount = 1,
  now = new Date(),
}) => {
  const normalizedCode = String(code || "").trim().toUpperCase();
  if (!normalizedCode) {
    throw new ApiError(400, "Enter a coupon or voucher code.", "COUPON_REQUIRED");
  }

  const coupon = await Coupon.findOne({ code: normalizedCode }).lean();
  if (!coupon) {
    throw new ApiError(404, "Invalid coupon or voucher code.", "COUPON_NOT_FOUND");
  }

  if (coupon.status === COUPON_STATUSES.INACTIVE) {
    throw new ApiError(400, "This coupon or voucher is currently inactive.", "COUPON_INACTIVE");
  }

  const todayStr = getTodayDateString(now);
  if (
    coupon.expiryType === COUPON_EXPIRY_TYPES.LIMITED &&
    coupon.expiryDate &&
    coupon.expiryDate < todayStr
  ) {
    throw new ApiError(400, "This coupon or voucher has expired.", "COUPON_EXPIRED");
  }

  if (
    coupon.usageType === COUPON_USAGE_TYPES.LIMITED &&
    Number(coupon.usedCount || 0) >= Number(coupon.usageLimit || 0)
  ) {
    throw new ApiError(
      400,
      "This coupon or voucher has reached its maximum usage limit.",
      "COUPON_EXHAUSTED"
    );
  }

  if (
    coupon.applicableProgram !== COUPON_PROGRAMS.BOTH &&
    coupon.applicableProgram !== program
  ) {
    throw new ApiError(
      400,
      `This coupon or voucher is only valid for ${coupon.applicableProgram}.`,
      "COUPON_PROGRAM_MISMATCH"
    );
  }

  const pricing = calculateCouponDiscount(coupon, baseAmount, { minFinalAmount });
  return {
    couponId: String(coupon._id),
    voucherId: coupon.voucherId || "",
    voucherType: coupon.voucherType,
    name: coupon.name,
    code: coupon.code,
    discountType: coupon.discountType,
    discountValue: Number(coupon.discountValue),
    applicableProgram: coupon.applicableProgram,
    ...pricing,
  };
};

export const redeemCouponForVerifiedPayment = async (payment, PaymentModel) => {
  if (!payment?.couponCode || payment.couponRedeemed) {
    return false;
  }

  const marked = await PaymentModel.findOneAndUpdate(
    { _id: payment._id, couponRedeemed: { $ne: true } },
    { $set: { couponRedeemed: true } },
    { new: true }
  );

  if (!marked) {
    return false;
  }

  await Coupon.findOneAndUpdate(
    {
      code: String(payment.couponCode).trim().toUpperCase(),
      $or: [
        { usageType: COUPON_USAGE_TYPES.UNLIMITED },
        { $expr: { $lt: ["$usedCount", "$usageLimit"] } },
      ],
    },
    { $inc: { usedCount: 1 } }
  );

  return true;
};
