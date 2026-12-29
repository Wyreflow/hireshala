import mongoose from "mongoose";
import ApiError from "../../../utils/apiError.util.js";
import {
  COUPON_EXPIRY_TYPES,
  COUPON_STATUSES,
  COUPON_USAGE_TYPES,
} from "./coupon.model.js";
import BrokerVoucher, {
  BROKER_STUDENT_DISCOUNT_FLAGS,
} from "./brokerVoucher.model.js";
import {
  assertUniqueVoucherCode,
  fetchAppliedCandidatesByCode,
  getTodayDateString,
  resolveEffectiveCouponStatus,
} from "./coupon.service.js";
import Payment from "../../payment/models/payment.model.js";

const canReconcileCommissionFromPayments = () =>
  mongoose.connection.readyState === 1 ||
  Payment.find !== mongoose.Model.find;

const computeConfirmedCommission = (appliedUsers = []) =>
  Math.round(
    (Array.isArray(appliedUsers) ? appliedUsers : []).reduce(
      (sum, u) =>
        sum +
        (u?.commissionStatus === "Granted"
          ? Number(u?.commissionEarned || 0)
          : 0),
      0
    ) * 100
  ) / 100;

const buildBrokersByCodeMap = (docs = []) =>
  new Map(
    (Array.isArray(docs) ? docs : [])
      .filter((doc) => doc?.code)
      .map((doc) => [String(doc.code).trim().toUpperCase(), doc])
  );

const totalTransferredFor = (transfers = []) =>
  (Array.isArray(transfers) ? transfers : []).reduce(
    (sum, item) => sum + Number(item?.amount || 0),
    0
  );

export const formatBrokerVoucherRecord = (
  broker,
  todayStr = getTodayDateString(),
  appliedUsers = [],
  { reconcileCommission = false } = {}
) => {
  const effectiveStatus = resolveEffectiveCouponStatus(broker, todayStr);
  const used = Number(broker.usedCount || 0);
  const limit = Number(broker.usageLimit || 0);
  const totalCommission = reconcileCommission
    ? computeConfirmedCommission(appliedUsers)
    : Number(broker.totalCommission || 0);
  const transfers = Array.isArray(broker.transfers)
    ? broker.transfers.map((t) => ({
        id: t?._id ? String(t._id) : `${t.txn}-${t.date}`,
        amount: Number(t.amount || 0),
        date: t.date || "",
        bank: t.bank || "",
        holder: t.holder || "",
        account: t.account || "",
        ifsc: t.ifsc || "",
        mode: t.mode || "NEFT",
        txn: t.txn || "",
        remarks: t.remarks || "",
      }))
    : [];
  const transferredAmount = totalTransferredFor(transfers);
  const pendingCommission = Math.max(0, totalCommission - transferredAmount);
  const pendingPaymentCount = Array.isArray(appliedUsers)
    ? appliedUsers.filter((u) => u?.commissionStatus === "Pending Payment").length
    : 0;
  const hasStudentDiscount =
    broker.studentDiscount === BROKER_STUDENT_DISCOUNT_FLAGS.YES;

  return {
    id: String(broker._id),
    _id: String(broker._id),
    name: broker.name,
    email: broker.email,
    mobile: broker.mobile,
    whatsapp: broker.whatsapp || "",
    instagram: broker.instagram || "",
    linkedin: broker.linkedin || "",
    address: broker.address || "",
    voucherType: broker.voucherType || "Broker Voucher",
    voucherName: broker.voucherName,
    code: broker.code,
    applicableProgram: broker.applicableProgram,
    usageType: broker.usageType,
    usageLimit: limit,
    usedCount: used,
    remainingUses:
      broker.usageType === COUPON_USAGE_TYPES.UNLIMITED
        ? null
        : Math.max(0, limit - used),
    expiryType: broker.expiryType,
    expiryDate:
      broker.expiryType === COUPON_EXPIRY_TYPES.LIMITED
        ? broker.expiryDate || ""
        : "",
    commissionType: broker.commissionType,
    commissionValue: Number(broker.commissionValue || 0),
    studentDiscount: hasStudentDiscount
      ? BROKER_STUDENT_DISCOUNT_FLAGS.YES
      : BROKER_STUDENT_DISCOUNT_FLAGS.NO,
    studentDiscountType: hasStudentDiscount
      ? broker.studentDiscountType || ""
      : "",
    studentDiscountValue: hasStudentDiscount
      ? Number(broker.studentDiscountValue || 0)
      : 0,
    accountHolder: broker.accountHolder || "",
    accountNumber: broker.accountNumber || "",
    bankName: broker.bankName || "",
    ifsc: broker.ifsc || "",
    branch: broker.branch || "",
    status: broker.status || COUPON_STATUSES.ACTIVE,
    effectiveStatus,
    note: broker.note || "",
    totalCommission,
    transferredAmount,
    pendingCommission,
    pendingPaymentCount,
    transfers,
    appliedUsers,
    createdAt: broker.createdAt
      ? new Date(broker.createdAt).toISOString().slice(0, 10)
      : todayStr,
    updatedAt: broker.updatedAt || null,
  };
};

const computeBrokerStats = (list) => ({
  totalBrokers: list.length,
  activeBrokers: list.filter((item) => item.effectiveStatus === "Active").length,
  totalReferrals: list.reduce((sum, item) => sum + Number(item.usedCount || 0), 0),
  totalCommission: list.reduce(
    (sum, item) => sum + Number(item.totalCommission || 0),
    0
  ),
});

export const listBrokerVouchers = async ({
  search = "",
  status = "",
  applicableProgram = "",
} = {}) => {
  const docs = await BrokerVoucher.find({}).sort({ createdAt: -1 }).lean();
  const todayStr = getTodayDateString();
  const reconcileCommission = canReconcileCommissionFromPayments();
  const appliedByCode = await fetchAppliedCandidatesByCode(
    docs.map((doc) => doc.code),
    {
      includeBrokerDetails: true,
      brokersByCode: buildBrokersByCodeMap(docs),
    }
  );
  const allFormatted = docs.map((doc) =>
    formatBrokerVoucherRecord(
      doc,
      todayStr,
      appliedByCode.get(String(doc.code || "").toUpperCase()) || [],
      { reconcileCommission }
    )
  );
  const stats = computeBrokerStats(allFormatted);

  const q = String(search || "").trim().toLowerCase();
  const filtered = allFormatted.filter((item) => {
    if (
      q &&
      !`${item.name} ${item.voucherName} ${item.code} ${item.email} ${item.mobile}`
        .toLowerCase()
        .includes(q)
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
    return true;
  });

  return {
    brokers: filtered,
    stats,
  };
};

export const getBrokerVoucherById = async (id) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(404, "Broker voucher not found.");
  }
  const doc = await BrokerVoucher.findById(id).lean();
  if (!doc) {
    throw new ApiError(404, "Broker voucher not found.");
  }
  const reconcileCommission = canReconcileCommissionFromPayments();
  const appliedByCode = await fetchAppliedCandidatesByCode([doc.code], {
    includeBrokerDetails: true,
    brokersByCode: buildBrokersByCodeMap([doc]),
  });
  return formatBrokerVoucherRecord(
    doc,
    getTodayDateString(),
    appliedByCode.get(String(doc.code || "").toUpperCase()) || [],
    { reconcileCommission }
  );
};

const normalizeBrokerWritePayload = (payload, normalizedCode) => {
  const studentYes =
    payload.studentDiscount === BROKER_STUDENT_DISCOUNT_FLAGS.YES;
  return {
    name: payload.name,
    email: String(payload.email || "").trim().toLowerCase(),
    mobile: payload.mobile,
    whatsapp: payload.whatsapp || "",
    instagram: payload.instagram || "",
    linkedin: payload.linkedin || "",
    address: payload.address || "",
    voucherType: payload.voucherType || "Broker Voucher",
    voucherName: payload.voucherName,
    code: normalizedCode,
    applicableProgram: payload.applicableProgram,
    usageType: payload.usageType,
    usageLimit:
      payload.usageType === COUPON_USAGE_TYPES.LIMITED
        ? Number(payload.usageLimit)
        : 0,
    expiryType: payload.expiryType,
    expiryDate:
      payload.expiryType === COUPON_EXPIRY_TYPES.LIMITED
        ? payload.expiryDate
        : "",
    commissionType: payload.commissionType,
    commissionValue: Number(payload.commissionValue),
    studentDiscount: studentYes
      ? BROKER_STUDENT_DISCOUNT_FLAGS.YES
      : BROKER_STUDENT_DISCOUNT_FLAGS.NO,
    studentDiscountType: studentYes ? payload.studentDiscountType : "",
    studentDiscountValue: studentYes ? Number(payload.studentDiscountValue) : 0,
    accountHolder: payload.accountHolder,
    accountNumber: payload.accountNumber,
    bankName: payload.bankName,
    ifsc: String(payload.ifsc || "").trim().toUpperCase(),
    branch: payload.branch,
    status: payload.status || COUPON_STATUSES.ACTIVE,
    note: payload.note || "",
  };
};

export const createBrokerVoucher = async (payload, userId = null) => {
  const todayStr = getTodayDateString();
  if (
    payload.expiryType === COUPON_EXPIRY_TYPES.LIMITED &&
    payload.expiryDate < todayStr
  ) {
    throw new ApiError(400, "Select a valid future expiry date.");
  }

  const normalizedCode = String(payload.code || "").trim().toUpperCase();
  await assertUniqueVoucherCode(normalizedCode);

  const created = await BrokerVoucher.create({
    ...normalizeBrokerWritePayload(payload, normalizedCode),
    usedCount: 0,
    totalCommission: 0,
    transfers: [],
    createdBy: userId || null,
  });

  return formatBrokerVoucherRecord(created.toObject(), todayStr);
};

export const updateBrokerVoucher = async (id, payload) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(404, "Broker voucher not found.");
  }

  const existing = await BrokerVoucher.findById(id);
  if (!existing) {
    throw new ApiError(404, "Broker voucher not found.");
  }

  const todayStr = getTodayDateString();
  const normalizedCode = String(payload.code || "").trim().toUpperCase();
  await assertUniqueVoucherCode(normalizedCode, {
    excludeBrokerId: existing._id,
  });

  if (
    payload.usageType === COUPON_USAGE_TYPES.LIMITED &&
    Number(payload.usageLimit) < Number(existing.usedCount || 0)
  ) {
    throw new ApiError(
      400,
      "Maximum uses cannot be lower than existing referrals."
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

  Object.assign(existing, normalizeBrokerWritePayload(payload, normalizedCode));
  await existing.save();

  const reconcileCommission = canReconcileCommissionFromPayments();
  const appliedByCode = await fetchAppliedCandidatesByCode([existing.code], {
    includeBrokerDetails: true,
    brokersByCode: buildBrokersByCodeMap([existing]),
  });
  return formatBrokerVoucherRecord(
    existing.toObject(),
    todayStr,
    appliedByCode.get(normalizedCode) || [],
    { reconcileCommission }
  );
};

export const deleteBrokerVoucher = async (id) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(404, "Broker voucher not found.");
  }
  const existing = await BrokerVoucher.findById(id);
  if (!existing) {
    throw new ApiError(404, "Broker voucher not found.");
  }
  if (
    Number(existing.usedCount || 0) > 0 ||
    (Array.isArray(existing.transfers) && existing.transfers.length > 0)
  ) {
    throw new ApiError(
      400,
      "This broker has referral or payout history. Deactivate the broker voucher instead of deleting it."
    );
  }
  await BrokerVoucher.deleteOne({ _id: existing._id });
  return { id: String(existing._id), code: existing.code };
};

export const recordBrokerTransfer = async (id, payload) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(404, "Broker voucher not found.");
  }

  const broker = await BrokerVoucher.findById(id);
  if (!broker) {
    throw new ApiError(404, "Broker voucher not found.");
  }

  const reconcileCommission = canReconcileCommissionFromPayments();
  const normalizedCode = String(broker.code || "").trim().toUpperCase();
  const appliedByCode = await fetchAppliedCandidatesByCode([broker.code], {
    includeBrokerDetails: true,
    brokersByCode: buildBrokersByCodeMap([broker]),
  });
  const appliedList = appliedByCode.get(normalizedCode) || [];
  const confirmedTotal = reconcileCommission
    ? computeConfirmedCommission(appliedList)
    : Number(broker.totalCommission || 0);
  broker.totalCommission = confirmedTotal;

  const pending = Math.max(
    0,
    confirmedTotal - totalTransferredFor(broker.transfers)
  );
  const amount = Number(payload.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > pending) {
    throw new ApiError(
      400,
      `Enter a valid amount not exceeding pending commission of ₹${pending.toLocaleString("en-IN")}.`
    );
  }

  const normalizedTxn = String(payload.txn || "").trim().toLowerCase();
  if (
    (broker.transfers || []).some(
      (t) => String(t?.txn || "").trim().toLowerCase() === normalizedTxn
    )
  ) {
    throw new ApiError(
      409,
      "This transaction ID / UTR is already recorded for this broker."
    );
  }

  broker.transfers.push({
    amount,
    date: payload.date,
    bank: payload.bank,
    holder: payload.holder,
    account: payload.account || "",
    ifsc: String(payload.ifsc || "").trim().toUpperCase(),
    mode: payload.mode || "NEFT",
    txn: payload.txn,
    remarks: payload.remarks || "",
  });

  await broker.save();
  return formatBrokerVoucherRecord(
    broker.toObject(),
    getTodayDateString(),
    appliedList,
    { reconcileCommission }
  );
};
