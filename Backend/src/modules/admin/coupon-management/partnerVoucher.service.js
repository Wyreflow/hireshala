import mongoose from "mongoose";
import ApiError from "../../../utils/apiError.util.js";
import {
  COUPON_EXPIRY_TYPES,
  COUPON_STATUSES,
  COUPON_USAGE_TYPES,
} from "./coupon.model.js";
import { PARTNER_STUDENT_DISCOUNT_FLAGS } from "./partnerVoucher.model.js";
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

const buildPartnersByCodeMap = (docs = []) =>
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

/**
 * Formats a partner voucher database document into the admin API response shape.
 */
export const formatPartnerVoucherRecord = (
  partner,
  todayStr = getTodayDateString(),
  appliedUsers = [],
  { reconcileCommission = false, defaultVoucherType = "Broker Voucher" } = {}
) => {
  const effectiveStatus = resolveEffectiveCouponStatus(partner, todayStr);
  const used = Number(partner.usedCount || 0);
  const limit = Number(partner.usageLimit || 0);
  const totalCommission = reconcileCommission
    ? computeConfirmedCommission(appliedUsers)
    : Number(partner.totalCommission || 0);
  const transfers = Array.isArray(partner.transfers)
    ? partner.transfers.map((t) => ({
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
    partner.studentDiscount === PARTNER_STUDENT_DISCOUNT_FLAGS.YES;

  return {
    id: String(partner._id),
    _id: String(partner._id),
    name: partner.name,
    email: partner.email,
    mobile: partner.mobile,
    whatsapp: partner.whatsapp || "",
    instagram: partner.instagram || "",
    linkedin: partner.linkedin || "",
    address: partner.address || "",
    voucherType: partner.voucherType || defaultVoucherType,
    voucherName: partner.voucherName,
    code: partner.code,
    applicableProgram: partner.applicableProgram,
    usageType: partner.usageType,
    usageLimit: limit,
    usedCount: used,
    remainingUses:
      partner.usageType === COUPON_USAGE_TYPES.UNLIMITED
        ? null
        : Math.max(0, limit - used),
    expiryType: partner.expiryType,
    expiryDate:
      partner.expiryType === COUPON_EXPIRY_TYPES.LIMITED
        ? partner.expiryDate || ""
        : "",
    commissionType: partner.commissionType,
    commissionValue: Number(partner.commissionValue || 0),
    studentDiscount: hasStudentDiscount
      ? PARTNER_STUDENT_DISCOUNT_FLAGS.YES
      : PARTNER_STUDENT_DISCOUNT_FLAGS.NO,
    studentDiscountType: hasStudentDiscount
      ? partner.studentDiscountType || ""
      : "",
    studentDiscountValue: hasStudentDiscount
      ? Number(partner.studentDiscountValue || 0)
      : 0,
    accountHolder: partner.accountHolder || "",
    accountNumber: partner.accountNumber || "",
    bankName: partner.bankName || "",
    ifsc: partner.ifsc || "",
    branch: partner.branch || "",
    status: partner.status || COUPON_STATUSES.ACTIVE,
    effectiveStatus,
    note: partner.note || "",
    totalCommission,
    transferredAmount,
    pendingCommission,
    pendingPaymentCount,
    transfers,
    appliedUsers,
    createdAt: partner.createdAt
      ? new Date(partner.createdAt).toISOString().slice(0, 10)
      : todayStr,
    updatedAt: partner.updatedAt || null,
  };
};

const normalizePartnerWritePayload = (
  payload,
  normalizedCode,
  defaultVoucherType
) => {
  const studentYes =
    payload.studentDiscount === PARTNER_STUDENT_DISCOUNT_FLAGS.YES;
  return {
    name: payload.name,
    email: String(payload.email || "").trim().toLowerCase(),
    mobile: payload.mobile,
    whatsapp: payload.whatsapp || "",
    instagram: payload.instagram || "",
    linkedin: payload.linkedin || "",
    address: payload.address || "",
    voucherType: payload.voucherType || defaultVoucherType,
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
      ? PARTNER_STUDENT_DISCOUNT_FLAGS.YES
      : PARTNER_STUDENT_DISCOUNT_FLAGS.NO,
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

/**
 * Builds CRUD and transfer-recording service functions for a partner voucher model.
 */
export const createPartnerVoucherService = ({
  Model,
  partnerLabel,
  defaultVoucherType,
  listKey,
  totalKey,
  activeKey,
  excludeKey,
}) => {
  const partnerLower = partnerLabel.toLowerCase();
  const notFoundMsg = `${partnerLabel} voucher not found.`;

  const formatRecord = (
    doc,
    todayStr = getTodayDateString(),
    appliedUsers = [],
    options = {}
  ) =>
    formatPartnerVoucherRecord(doc, todayStr, appliedUsers, {
      defaultVoucherType,
      ...options,
    });

  const computeStats = (list) => ({
    [totalKey]: list.length,
    [activeKey]: list.filter((item) => item.effectiveStatus === "Active").length,
    totalReferrals: list.reduce(
      (sum, item) => sum + Number(item.usedCount || 0),
      0
    ),
    totalCommission: list.reduce(
      (sum, item) => sum + Number(item.totalCommission || 0),
      0
    ),
  });

  const listRecords = async ({
    search = "",
    status = "",
    applicableProgram = "",
  } = {}) => {
    const docs = await Model.find({}).sort({ createdAt: -1 }).lean();
    const todayStr = getTodayDateString();
    const reconcileCommission = canReconcileCommissionFromPayments();
    const appliedByCode = await fetchAppliedCandidatesByCode(
      docs.map((doc) => doc.code),
      {
        includeBrokerDetails: true,
        brokersByCode: buildPartnersByCodeMap(docs),
      }
    );
    const allFormatted = docs.map((doc) =>
      formatRecord(
        doc,
        todayStr,
        appliedByCode.get(String(doc.code || "").toUpperCase()) || [],
        { reconcileCommission }
      )
    );
    const stats = computeStats(allFormatted);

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
      [listKey]: filtered,
      stats,
    };
  };

  const getRecordById = async (id) => {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ApiError(404, notFoundMsg);
    }
    const doc = await Model.findById(id).lean();
    if (!doc) {
      throw new ApiError(404, notFoundMsg);
    }
    const reconcileCommission = canReconcileCommissionFromPayments();
    const appliedByCode = await fetchAppliedCandidatesByCode([doc.code], {
      includeBrokerDetails: true,
      brokersByCode: buildPartnersByCodeMap([doc]),
    });
    return formatRecord(
      doc,
      getTodayDateString(),
      appliedByCode.get(String(doc.code || "").toUpperCase()) || [],
      { reconcileCommission }
    );
  };

  const createRecord = async (payload, userId = null) => {
    const todayStr = getTodayDateString();
    if (
      payload.expiryType === COUPON_EXPIRY_TYPES.LIMITED &&
      payload.expiryDate < todayStr
    ) {
      throw new ApiError(400, "Select a valid future expiry date.");
    }

    const normalizedCode = String(payload.code || "").trim().toUpperCase();
    await assertUniqueVoucherCode(normalizedCode);

    const created = await Model.create({
      ...normalizePartnerWritePayload(
        payload,
        normalizedCode,
        defaultVoucherType
      ),
      usedCount: 0,
      totalCommission: 0,
      transfers: [],
      createdBy: userId || null,
    });

    return formatRecord(created.toObject(), todayStr);
  };

  const updateRecord = async (id, payload) => {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ApiError(404, notFoundMsg);
    }

    const existing = await Model.findById(id);
    if (!existing) {
      throw new ApiError(404, notFoundMsg);
    }

    const todayStr = getTodayDateString();
    const normalizedCode = String(payload.code || "").trim().toUpperCase();
    await assertUniqueVoucherCode(normalizedCode, {
      [excludeKey]: existing._id,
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

    Object.assign(
      existing,
      normalizePartnerWritePayload(payload, normalizedCode, defaultVoucherType)
    );
    await existing.save();

    const reconcileCommission = canReconcileCommissionFromPayments();
    const appliedByCode = await fetchAppliedCandidatesByCode([existing.code], {
      includeBrokerDetails: true,
      brokersByCode: buildPartnersByCodeMap([existing]),
    });
    return formatRecord(
      existing.toObject(),
      todayStr,
      appliedByCode.get(normalizedCode) || [],
      { reconcileCommission }
    );
  };

  const deleteRecord = async (id) => {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ApiError(404, notFoundMsg);
    }
    const existing = await Model.findById(id);
    if (!existing) {
      throw new ApiError(404, notFoundMsg);
    }
    if (
      Number(existing.usedCount || 0) > 0 ||
      (Array.isArray(existing.transfers) && existing.transfers.length > 0)
    ) {
      throw new ApiError(
        400,
        `This ${partnerLower} has referral or payout history. Deactivate the ${partnerLower} voucher instead of deleting it.`
      );
    }
    await Model.deleteOne({ _id: existing._id });
    return { id: String(existing._id), code: existing.code };
  };

  const recordTransfer = async (id, payload) => {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ApiError(404, notFoundMsg);
    }

    const partner = await Model.findById(id);
    if (!partner) {
      throw new ApiError(404, notFoundMsg);
    }

    const reconcileCommission = canReconcileCommissionFromPayments();
    const normalizedCode = String(partner.code || "").trim().toUpperCase();
    const appliedByCode = await fetchAppliedCandidatesByCode([partner.code], {
      includeBrokerDetails: true,
      brokersByCode: buildPartnersByCodeMap([partner]),
    });
    const appliedList = appliedByCode.get(normalizedCode) || [];
    const confirmedTotal = reconcileCommission
      ? computeConfirmedCommission(appliedList)
      : Number(partner.totalCommission || 0);
    partner.totalCommission = confirmedTotal;

    const pending = Math.max(
      0,
      confirmedTotal - totalTransferredFor(partner.transfers)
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
      (partner.transfers || []).some(
        (t) => String(t?.txn || "").trim().toLowerCase() === normalizedTxn
      )
    ) {
      throw new ApiError(
        409,
        `This transaction ID / UTR is already recorded for this ${partnerLower}.`
      );
    }

    partner.transfers.push({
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

    await partner.save();
    return formatRecord(
      partner.toObject(),
      getTodayDateString(),
      appliedList,
      { reconcileCommission }
    );
  };

  return {
    formatRecord,
    listRecords,
    getRecordById,
    createRecord,
    updateRecord,
    deleteRecord,
    recordTransfer,
  };
};
