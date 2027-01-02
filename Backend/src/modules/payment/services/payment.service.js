import Razorpay from "razorpay";
import crypto from "node:crypto";

import env from "../../../config/env.config.js";
import paymentRepository from "../repositories/payment.repository.js";
import { PAYMENT_STATUSES } from "../models/payment.model.js";

const isSimulationAllowed = () =>
  (process.env.NODE_ENV || env.NODE_ENV) !== "production" &&
  process.env.ALLOW_SIMULATED_PAYMENTS === "true";

const getRazorpayKeyId = () => process.env.RAZORPAY_KEY_ID || env.RAZORPAY_KEY_ID || "";
const getRazorpaySecret = () => process.env.RAZORPAY_KEY_SECRET || env.RAZORPAY_KEY_SECRET || "";

const RAZORPAY_METHOD_LABELS = {
  upi: "UPI / QR",
  card: "Card",
  netbanking: "Netbanking",
  wallet: "Wallet",
  emi: "EMI",
  paylater: "Pay Later",
  cardless_emi: "Cardless EMI",
  bank_transfer: "Bank Transfer",
};

export const formatRazorpayMethod = (method) => {
  const normalized = String(method || "").trim().toLowerCase();
  if (!normalized) return null;
  if (RAZORPAY_METHOD_LABELS[normalized]) return RAZORPAY_METHOD_LABELS[normalized];
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
};

/**
 * Extracts the bank/NPCI UTR (or RRN / bank reference) from Razorpay's acquirer_data.
 */
export const extractRazorpayUtr = (rzPayment) => {
  const acquirer = rzPayment?.acquirer_data;
  if (!acquirer || typeof acquirer !== "object") return null;

  const candidates = [
    acquirer.rrn,
    acquirer.utr,
    acquirer.upi_transaction_id,
    acquirer.bank_transaction_id,
    acquirer.arn,
    acquirer.auth_code,
    acquirer.transaction_id,
  ];

  for (const value of candidates) {
    if (value !== undefined && value !== null) {
      const trimmed = String(value).trim();
      if (trimmed) return trimmed;
    }
  }
  return null;
};

/**
 * Extracts a readable failure reason from a Razorpay payment entity.
 */
export const extractRazorpayFailureReason = (rzPayment) => {
  if (!rzPayment || typeof rzPayment !== "object") return null;
  const description = String(rzPayment.error_description || "").trim();
  const reason = String(rzPayment.error_reason || "").trim();
  const code = String(rzPayment.error_code || "").trim();

  if (description && code) return `${description} (${code})`;
  if (description) return description;
  if (reason && code) return `${reason} (${code})`;
  return reason || code || null;
};

/**
 * Server-side fetch of Razorpay payment details using secret credentials.
 * Never exposes gateway credentials or trusts client-submitted UTR values.
 */
export const fetchRazorpayPaymentDetails = async (paymentId) => {
  if (!paymentId || String(paymentId).startsWith("pay_sim_")) {
    return { method: null, utrNo: null, failureReason: null };
  }

  const razorpay = getRazorpayClient();
  if (!razorpay?.payments?.fetch) {
    return { method: null, utrNo: null, failureReason: null };
  }

  let fetchTimerId = null;
  try {
    const rzPayment = await Promise.race([
      razorpay.payments.fetch(paymentId),
      new Promise((_, reject) => {
        fetchTimerId = setTimeout(
          () => reject(new Error("Razorpay payment fetch timed out")),
          2000,
        );
      }),
    ]);

    return {
      method: formatRazorpayMethod(rzPayment?.method),
      utrNo: extractRazorpayUtr(rzPayment),
      failureReason:
        rzPayment?.status === "failed"
          ? extractRazorpayFailureReason(rzPayment)
          : null,
    };
  } catch (err) {
    console.warn("Unable to fetch Razorpay payment details:", err?.message);
    return { method: null, utrNo: null, failureReason: null };
  } finally {
    if (fetchTimerId) clearTimeout(fetchTimerId);
  }
};

/**
 * Server-side diagnostic lookup for a Razorpay order when no payment_id was recorded
 * (e.g. customer failed/abandoned inside checkout before verifyPayment was invoked).
 */
export const fetchRazorpayOrderDiagnostics = async (orderId) => {
  if (!orderId || String(orderId).startsWith("order_sim_")) {
    return { method: null, failureReason: null };
  }

  const razorpay = getRazorpayClient();
  if (!razorpay?.orders?.fetchPayments) {
    return { method: null, failureReason: null };
  }

  let fetchTimerId = null;
  try {
    const result = await Promise.race([
      razorpay.orders.fetchPayments(orderId),
      new Promise((_, reject) => {
        fetchTimerId = setTimeout(
          () => reject(new Error("Razorpay order payments fetch timed out")),
          2000,
        );
      }),
    ]);

    const items = Array.isArray(result?.items) ? result.items : [];
    const failedAttempt = [...items]
      .reverse()
      .find((item) => item?.status === "failed");

    if (!failedAttempt) {
      return { method: null, failureReason: null };
    }

    return {
      method: formatRazorpayMethod(failedAttempt.method),
      failureReason:
        extractRazorpayFailureReason(failedAttempt) || "Payment failed at gateway.",
    };
  } catch (err) {
    console.warn("Unable to fetch Razorpay order diagnostics:", err?.message);
    return { method: null, failureReason: null };
  } finally {
    if (fetchTimerId) clearTimeout(fetchTimerId);
  }
};

const getRazorpayClient = () => {
  const keyId = getRazorpayKeyId();
  const keySecret = getRazorpaySecret();
  if (!keyId || !keySecret) return null;
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
};

const createPaymentOrder = async ({
  userId = null,
  amount,
  currency = "INR",
  moduleType,
  referenceId,
  payerName = null,
  payerEmail = null,
  payerMobile = null,
  selectedProfile = null,
  selectedCandidateType = null,
  couponCode = null,
  discountAmount = null,
  originalAmount = null,
  referralCode = null,
}) => {
  // Razorpay expects amount in minor units (paise)
  const razorpayAmount = Math.round(amount * 100);
  let order = null;

  const keyId = getRazorpayKeyId();
  const razorpay = getRazorpayClient();
  const optionalPaymentDetails = Object.fromEntries(
    Object.entries({
      payerName,
      payerEmail,
      payerMobile,
      selectedProfile,
      selectedCandidateType,
      couponCode,
      discountAmount,
      originalAmount,
      referralCode,
    }).filter(([, value]) => value != null)
  );

  if (razorpay) {
    try {
      const options = {
        amount: razorpayAmount,
        currency,
        receipt: `receipt_${String(moduleType || "pay").toLowerCase()}_${Date.now()}`.slice(0, 40),
      };
      order = await razorpay.orders.create(options);
    } catch (err) {
      console.warn("Razorpay live order creation failed, falling back to simulated order:", err?.message);
    }
  }

  // Fallback / simulation order only when explicitly opted-in outside production
  if (!order?.id) {
    if (!isSimulationAllowed()) {
      throw new Error(
        razorpay
          ? "Failed to create Razorpay payment order."
          : "Razorpay payment gateway is not configured on this server."
      );
    }
    const simId = `order_sim_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
    order = {
      id: simId,
      amount: razorpayAmount,
      currency,
      status: "created",
      receipt: `receipt_${String(moduleType || "pay").toLowerCase()}_${Date.now()}`.slice(0, 40),
      isSimulated: true,
      keyId: keyId || "rzp_test_simulated",
    };
  }

  // Save the pending payment log in the database
  await paymentRepository.createPayment({
    userId,
    moduleType,
    referenceId,
    amount,
    currency,
    paymentStatus: PAYMENT_STATUSES.PENDING,
    razorpayOrderId: order.id,
    ...optionalPaymentDetails,
  });

  return {
    ...order,
    keyId: order.keyId || keyId || "rzp_test_simulated",
  };
};

const verifyPayment = async (payload) => {
  const {
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
  } = payload;

  if (!razorpay_order_id) {
    throw new Error("Missing required payment verification details: order_id is required.");
  }

  const existing = await paymentRepository.findPaymentByOrderId(razorpay_order_id);
  if (!existing) {
    throw new Error("Payment record not found.");
  }

  if (
    existing.paymentStatus === PAYMENT_STATUSES.SUCCESS &&
    existing.razorpayPaymentId &&
    razorpay_payment_id &&
    existing.razorpayPaymentId !== razorpay_payment_id
  ) {
    throw new Error("Payment order has already been verified with another payment.");
  }

  const keySecret = getRazorpaySecret();
  const isSimulated =
    isSimulationAllowed() &&
    String(razorpay_order_id).startsWith("order_sim_") &&
    String(existing.razorpayOrderId || "").startsWith("order_sim_");

  if (!isSimulated) {
    if (!keySecret) {
      throw new Error("Payment gateway is not configured for signature verification.");
    }
    if (!razorpay_payment_id || !razorpay_signature) {
      throw new Error("Missing required payment verification details.");
    }

    const body = `${razorpay_order_id}|${razorpay_payment_id}`;

    const expectedSignature = crypto
      .createHmac("sha256", keySecret)
      .update(body)
      .digest("hex");

    const expectedBuffer = Buffer.from(expectedSignature, "utf-8");
    const actualBuffer = Buffer.from(razorpay_signature, "utf-8");

    if (
      expectedBuffer.length !== actualBuffer.length ||
      !crypto.timingSafeEqual(expectedBuffer, actualBuffer)
    ) {
      await paymentRepository.updatePaymentStatus(razorpay_order_id, {
        paymentStatus: PAYMENT_STATUSES.FAILED,
        failureReason: "Invalid payment signature.",
      });
      throw new Error("Invalid payment signature.");
    }
  }

  const resolvedPaymentId = razorpay_payment_id || `pay_sim_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
  const resolvedSignature = razorpay_signature || "simulated_signature";

  let resolvedTransactionMode = existing.transactionMode || null;
  let resolvedUtrNo = existing.utrNo || null;
  if (isSimulated) {
    resolvedTransactionMode = resolvedTransactionMode || "Simulated Online";
    resolvedUtrNo = resolvedUtrNo || `SIMUTR${Date.now()}`;
  } else if (razorpay_payment_id) {
    const { method, utrNo } = await fetchRazorpayPaymentDetails(razorpay_payment_id);
    if (method) {
      resolvedTransactionMode = method;
    }
    if (utrNo) {
      resolvedUtrNo = utrNo;
    }
  }

  // Update the payment log to SUCCESS in the database
  const updatedPayment = await paymentRepository.updatePaymentStatus(razorpay_order_id, {
    paymentStatus: PAYMENT_STATUSES.SUCCESS,
    razorpayPaymentId: resolvedPaymentId,
    transactionId: resolvedPaymentId,
    razorpaySignature: resolvedSignature,
    paymentDate: new Date(),
    ...(resolvedTransactionMode ? { transactionMode: resolvedTransactionMode } : {}),
    ...(resolvedUtrNo ? { utrNo: resolvedUtrNo } : {}),
  });

  if (!updatedPayment) {
    throw new Error("Payment record not found.");
  }

  return updatedPayment;
};

const getDashboardStatistics = async () => {
  return await paymentRepository.getDashboardStatistics();
};

export default {
  createPaymentOrder,
  verifyPayment,
  getDashboardStatistics,
};
