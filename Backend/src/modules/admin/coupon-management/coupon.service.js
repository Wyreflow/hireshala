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
import BrokerVoucher, {
  BROKER_STUDENT_DISCOUNT_FLAGS,
} from "./brokerVoucher.model.js";
import AffiliateVoucher from "./affiliateVoucher.model.js";
import Payment, { PAYMENT_MODULES, PAYMENT_STATUSES } from "../../payment/models/payment.model.js";
import Candidate from "../../candidate/models/candidate.model.js";
import LaunchpadEnrollment from "../enrollment-management/models/launchpad-enrollment.model.js";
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

export const fetchAppliedCandidatesByCode = async (
  codes = [],
  { includeBrokerDetails = false, brokersByCode = null } = {}
) => {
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
      .select("userId firstName lastName personal.contactNumber")
      .lean();
    for (const cand of candidates || []) {
      const fullName = [cand.firstName, cand.lastName]
        .filter((part) => typeof part === "string" && part.trim())
        .map((part) => part.trim())
        .join(" ");
      if (cand.userId) {
        candidateByUserId.set(String(cand.userId), {
          candidateId: String(cand._id || ""),
          name: fullName,
          mobile: cand.personal?.contactNumber || "",
        });
      }
    }
  }

  const launchpadEnrollmentByCandidateId = new Map();
  if (
    includeBrokerDetails &&
    canQueryModel(LaunchpadEnrollment, "find") &&
    payments.some((p) => p.moduleType === PAYMENT_MODULES.CORPORATE_LAUNCHPAD)
  ) {
    const candidateIds = [
      ...new Set(
        payments
          .filter((p) => p.moduleType === PAYMENT_MODULES.CORPORATE_LAUNCHPAD)
          .map((p) => {
            const uid =
              p.userId?._id ? String(p.userId._id) : p.userId ? String(p.userId) : "";
            return (
              candidateByUserId.get(uid)?.candidateId ||
              (p.referenceId ? String(p.referenceId) : "")
            );
          })
          .filter((id) => mongoose.Types.ObjectId.isValid(id))
      ),
    ];
    if (candidateIds.length) {
      const enrollments = await LaunchpadEnrollment.find({
        candidateId: { $in: candidateIds },
      })
        .select("candidateId status totalFee payments")
        .lean();
      for (const enroll of enrollments || []) {
        if (enroll?.candidateId) {
          launchpadEnrollmentByCandidateId.set(
            String(enroll.candidateId),
            enroll
          );
        }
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
    const candidateProfile = userIdStr ? candidateByUserId.get(userIdStr) : null;
    const candidateName =
      candidateProfile?.name ||
      payment.payerName ||
      userObj?.email ||
      "Candidate";
    const appliedDateRaw = payment.paymentDate || payment.createdAt || null;

    let brokerExtra = null;
    if (includeBrokerDetails) {
      const isLaunchpad =
        payment.moduleType === PAYMENT_MODULES.CORPORATE_LAUNCHPAD;
      let totalFee = Number(payment.amount || 0);
      let paidAmount = Number(payment.amount || 0);
      let remainingAmount = 0;
      let paymentComplete = true;

      if (isLaunchpad) {
        const candidateIdStr =
          candidateProfile?.candidateId ||
          (payment.referenceId ? String(payment.referenceId) : "");
        const enroll = candidateIdStr
          ? launchpadEnrollmentByCandidateId.get(candidateIdStr)
          : null;
        const remainingAfterDiscount = Math.max(
          0,
          Number(payment.originalAmount || 0) - Number(payment.discountAmount || 0)
        );
        const portalPaid = Number(payment.amount || 0);

        if (enroll) {
          const offlinePaid = (Array.isArray(enroll.payments) ? enroll.payments : [])
            .filter(
              (p) =>
                p &&
                p.isOffline !== false &&
                String(p.verification || "Verified")
                  .trim()
                  .toLowerCase()
                  .startsWith("verified")
            )
            .reduce((sum, p) => sum + Number(p.amount || 0), 0);
          totalFee =
            Number(enroll.totalFee || 0) > 0
              ? Number(enroll.totalFee)
              : portalPaid + remainingAfterDiscount;
          paidAmount = portalPaid + offlinePaid;
          remainingAmount = Math.max(0, totalFee - paidAmount);
          paymentComplete =
            remainingAmount <= 0 ||
            enroll.status === "COMPLETED" ||
            enroll.status === "ONBOARDED";
        } else {
          totalFee = portalPaid + remainingAfterDiscount;
          paidAmount = portalPaid;
          paymentComplete =
            Boolean(payment.brokerCommissionGranted) ||
            (Number(payment.originalAmount || 0) > 0 &&
              remainingAfterDiscount === 0);
          remainingAmount = paymentComplete ? 0 : remainingAfterDiscount;
        }
      }

      const commissionGranted = isLaunchpad ? paymentComplete : true;
      const brokerConfig =
        brokersByCode instanceof Map ? brokersByCode.get(code) : null;
      const confirmedCommission = commissionGranted
        ? Number(payment.brokerCommissionEarned || 0) > 0
          ? Number(payment.brokerCommissionEarned)
          : computeBrokerCommissionAmount(brokerConfig, payment)
        : 0;

      brokerExtra = {
        mobile: payment.payerMobile || candidateProfile?.mobile || "",
        paidAmount,
        totalFee,
        remainingAmount,
        paymentComplete,
        commissionGranted,
        commissionStatus:
          isLaunchpad && !paymentComplete ? "Pending Payment" : "Granted",
        commissionEarned: confirmedCommission,
        transactionId: payment.transactionId || payment.razorpayOrderId || "",
      };
    }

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
      ...(brokerExtra || {}),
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

const canQueryModel = (Model, method = "findOne") =>
  mongoose.connection.readyState === 1 ||
  Model[method] !== mongoose.Model[method];

const PARTNER_VOUCHER_SOURCES = [
  {
    Model: BrokerVoucher,
    kind: "broker",
    defaultVoucherType: "Broker Voucher",
    excludeKey: "excludeBrokerId",
    collisionMessage: "This code is already registered as a broker voucher.",
  },
  {
    Model: AffiliateVoucher,
    kind: "affiliate",
    defaultVoucherType: "Affiliate Voucher",
    excludeKey: "excludeAffiliateId",
    collisionMessage: "This code is already registered as an affiliate voucher.",
  },
];

const findPartnerVoucherByCode = async (normalizedCode) => {
  for (const source of PARTNER_VOUCHER_SOURCES) {
    if (!canQueryModel(source.Model, "findOne")) continue;
    const doc = await source.Model.findOne({ code: normalizedCode }).lean();
    if (doc) {
      return { partner: doc, source };
    }
  }
  return null;
};

export const assertUniqueVoucherCode = async (
  normalizedCode,
  { excludeCouponId = null, excludeBrokerId = null, excludeAffiliateId = null } = {}
) => {
  const codePattern = new RegExp(`^${escapeRegex(normalizedCode)}$`, "i");
  const excludeIds = { excludeBrokerId, excludeAffiliateId };

  if (canQueryModel(Coupon, "findOne")) {
    const couponQuery = excludeCouponId
      ? { _id: { $ne: excludeCouponId }, code: codePattern }
      : { code: codePattern };
    const existingCoupon = await Coupon.findOne(couponQuery).lean();
    if (existingCoupon) {
      throw new ApiError(409, "This coupon / voucher code already exists.");
    }
  }

  for (const source of PARTNER_VOUCHER_SOURCES) {
    if (!canQueryModel(source.Model, "findOne")) continue;
    const excludeId = excludeIds[source.excludeKey];
    const query = excludeId
      ? { _id: { $ne: excludeId }, code: codePattern }
      : { code: codePattern };
    const existing = await source.Model.findOne(query).lean();
    if (existing) {
      throw new ApiError(409, source.collisionMessage);
    }
  }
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
  await assertUniqueVoucherCode(normalizedCode);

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

  await assertUniqueVoucherCode(normalizedCode, {
    excludeCouponId: existing._id,
  });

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

const assertVoucherEligibility = (voucher, program, now) => {
  if (voucher.status === COUPON_STATUSES.INACTIVE) {
    throw new ApiError(400, "This coupon or voucher is currently inactive.", "COUPON_INACTIVE");
  }

  const todayStr = getTodayDateString(now);
  if (
    voucher.expiryType === COUPON_EXPIRY_TYPES.LIMITED &&
    voucher.expiryDate &&
    voucher.expiryDate < todayStr
  ) {
    throw new ApiError(400, "This coupon or voucher has expired.", "COUPON_EXPIRED");
  }

  if (
    voucher.usageType === COUPON_USAGE_TYPES.LIMITED &&
    Number(voucher.usedCount || 0) >= Number(voucher.usageLimit || 0)
  ) {
    throw new ApiError(
      400,
      "This coupon or voucher has reached its maximum usage limit.",
      "COUPON_EXHAUSTED"
    );
  }

  if (
    voucher.applicableProgram !== COUPON_PROGRAMS.BOTH &&
    voucher.applicableProgram !== program
  ) {
    throw new ApiError(
      400,
      `This coupon or voucher is only valid for ${voucher.applicableProgram}.`,
      "COUPON_PROGRAM_MISMATCH"
    );
  }
};

export const computeBrokerCommissionAmount = (broker, payment) => {
  if (!broker) return 0;
  if (broker.commissionType === COUPON_DISCOUNT_TYPES.FIXED_AMOUNT) {
    return Math.round(Number(broker.commissionValue || 0) * 100) / 100;
  }

  const netPaid = Number(payment?.amount || 0);
  const netFee =
    payment?.moduleType === PAYMENT_MODULES.CORPORATE_LAUNCHPAD &&
    Number(payment?.originalAmount || 0) > 0
      ? netPaid +
        Math.max(
          0,
          Number(payment.originalAmount || 0) - Number(payment.discountAmount || 0)
        )
      : netPaid;

  if (!Number.isFinite(netFee) || netFee <= 0) return 0;
  return (
    Math.round(((netFee * Number(broker.commissionValue || 0)) / 100) * 100) /
    100
  );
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

  const coupon = canQueryModel(Coupon, "findOne")
    ? await Coupon.findOne({ code: normalizedCode }).lean()
    : null;
  if (coupon) {
    assertVoucherEligibility(coupon, program, now);
    const pricing = calculateCouponDiscount(coupon, baseAmount, { minFinalAmount });
    return {
      couponId: String(coupon._id),
      isBrokerVoucher: false,
      voucherId: coupon.voucherId || "",
      voucherType: coupon.voucherType,
      name: coupon.name,
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: Number(coupon.discountValue),
      applicableProgram: coupon.applicableProgram,
      ...pricing,
    };
  }

  const match = await findPartnerVoucherByCode(normalizedCode);

  if (!match) {
    throw new ApiError(404, "Invalid coupon or voucher code.", "COUPON_NOT_FOUND");
  }

  const { partner, source } = match;
  assertVoucherEligibility(partner, program, now);

  const hasStudentDiscount =
    partner.studentDiscount === BROKER_STUDENT_DISCOUNT_FLAGS.YES &&
    partner.studentDiscountType &&
    Number(partner.studentDiscountValue || 0) > 0;

  const numericBase = Number(baseAmount);
  const pricing = hasStudentDiscount
    ? calculateCouponDiscount(
        {
          discountType: partner.studentDiscountType,
          discountValue: partner.studentDiscountValue,
        },
        numericBase,
        { minFinalAmount }
      )
    : {
        baseAmount: numericBase,
        discountAmount: 0,
        finalAmount: numericBase,
      };

  const partnerNameField =
    source.kind === "affiliate"
      ? { affiliateName: partner.name }
      : { brokerName: partner.name };

  return {
    couponId: String(partner._id),
    isBrokerVoucher: source.kind === "broker",
    isAffiliateVoucher: source.kind === "affiliate",
    voucherId: "",
    voucherType: partner.voucherType || source.defaultVoucherType,
    name: partner.voucherName || partner.name,
    ...partnerNameField,
    code: partner.code,
    discountType: hasStudentDiscount ? partner.studentDiscountType : "None",
    discountValue: hasStudentDiscount
      ? Number(partner.studentDiscountValue)
      : 0,
    applicableProgram: partner.applicableProgram,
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

  const normalizedCode = String(payment.couponCode).trim().toUpperCase();
  const usageFilter = {
    code: normalizedCode,
    $or: [
      { usageType: COUPON_USAGE_TYPES.UNLIMITED },
      { $expr: { $lt: ["$usedCount", "$usageLimit"] } },
    ],
  };

  const redeemedCoupon = canQueryModel(Coupon, "findOneAndUpdate")
    ? await Coupon.findOneAndUpdate(usageFilter, { $inc: { usedCount: 1 } })
    : null;

  if (!redeemedCoupon) {
    const match = await findPartnerVoucherByCode(normalizedCode);
    if (match) {
      const { partner, source } = match;
      const isLaunchpad =
        payment.moduleType === PAYMENT_MODULES.CORPORATE_LAUNCHPAD;
      const remainingAfterDiscount = Math.max(
        0,
        Number(payment.originalAmount || 0) - Number(payment.discountAmount || 0)
      );
      const isFullPaymentComplete =
        !isLaunchpad ||
        (Number(payment.originalAmount || 0) > 0 && remainingAfterDiscount === 0);

      const earned = isFullPaymentComplete
        ? computeBrokerCommissionAmount(partner, payment)
        : 0;

      await source.Model.findOneAndUpdate(usageFilter, {
        $inc: earned > 0 ? { usedCount: 1, totalCommission: earned } : { usedCount: 1 },
      });

      if (typeof PaymentModel.updateOne === "function") {
        await PaymentModel.updateOne(
          { _id: payment._id },
          {
            $set: {
              brokerCommissionEarned: earned,
              brokerCommissionGranted: isFullPaymentComplete,
            },
          }
        );
      }
    }
  }

  return true;
};

/**
 * Grants or revokes partner (broker/affiliate) referral commission for a Corporate Launchpad
 * candidate based on whether the candidate has completed their full remaining program payment.
 */
export const syncBrokerCommissionForLaunchpadCandidate = async ({
  candidateId,
  totalPaid,
  totalFee,
  enrollmentStatus = "",
}) => {
  if (
    !candidateId ||
    !canQueryModel(Payment, "findOne") ||
    !PARTNER_VOUCHER_SOURCES.some((s) => canQueryModel(s.Model, "findOne"))
  ) {
    return { updated: false };
  }

  const payment = await Payment.findOne({
    referenceId: candidateId,
    moduleType: PAYMENT_MODULES.CORPORATE_LAUNCHPAD,
    paymentStatus: PAYMENT_STATUSES.SUCCESS,
    couponCode: { $ne: null },
  })
    .sort({ paymentDate: -1, createdAt: -1 })
    .lean();

  if (!payment?.couponCode) {
    return { updated: false };
  }

  const normalizedCode = String(payment.couponCode).trim().toUpperCase();
  const match = await findPartnerVoucherByCode(normalizedCode);
  if (!match) {
    return { updated: false };
  }
  const { partner, source } = match;

  const isPaymentComplete =
    (Number(totalFee) > 0 && Number(totalPaid) >= Number(totalFee)) ||
    enrollmentStatus === "COMPLETED" ||
    enrollmentStatus === "ONBOARDED";

  if (isPaymentComplete && !payment.brokerCommissionGranted) {
    const earned = computeBrokerCommissionAmount(partner, payment);
    const claimed = await Payment.findOneAndUpdate(
      { _id: payment._id, brokerCommissionGranted: { $ne: true } },
      {
        $set: {
          brokerCommissionEarned: earned,
          brokerCommissionGranted: true,
        },
      },
      { new: true }
    );
    if (!claimed) return { updated: false };

    if (earned > 0) {
      await source.Model.findOneAndUpdate(
        { _id: partner._id },
        { $inc: { totalCommission: earned } }
      );
    }
    return { updated: true, granted: true, commissionEarned: earned };
  }

  if (!isPaymentComplete && payment.brokerCommissionGranted) {
    const previousEarned = Number(payment.brokerCommissionEarned || 0);
    const reverted = await Payment.findOneAndUpdate(
      { _id: payment._id, brokerCommissionGranted: true },
      {
        $set: {
          brokerCommissionEarned: 0,
          brokerCommissionGranted: false,
        },
      },
      { new: true }
    );
    if (!reverted) return { updated: false };

    if (previousEarned > 0) {
      const nextCommission = Math.max(
        0,
        Number(partner.totalCommission || 0) - previousEarned
      );
      await source.Model.findOneAndUpdate(
        { _id: partner._id },
        { $set: { totalCommission: nextCommission } }
      );
    }
    return { updated: true, granted: false, commissionEarned: 0 };
  }

  return { updated: false };
};
