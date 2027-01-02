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
      });
      throw new Error("Invalid payment signature.");
    }
  }

  const resolvedPaymentId = razorpay_payment_id || `pay_sim_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
  const resolvedSignature = razorpay_signature || "simulated_signature";

  let resolvedTransactionMode = existing.transactionMode || null;
  if (isSimulated) {
    resolvedTransactionMode = resolvedTransactionMode || "Simulated Online";
  } else if (razorpay_payment_id) {
    const razorpay = getRazorpayClient();
    if (razorpay?.payments?.fetch) {
      let fetchTimerId = null;
      try {
        const rzPayment = await Promise.race([
          razorpay.payments.fetch(razorpay_payment_id),
          new Promise((_, reject) => {
            fetchTimerId = setTimeout(
              () => reject(new Error("Razorpay payment fetch timed out")),
              2000,
            );
          }),
        ]);
        const mapped = formatRazorpayMethod(rzPayment?.method);
        if (mapped) {
          resolvedTransactionMode = mapped;
        }
      } catch (err) {
        console.warn("Unable to fetch Razorpay payment method:", err?.message);
      } finally {
        if (fetchTimerId) clearTimeout(fetchTimerId);
      }
    }
  }

  // Update the payment log to SUCCESS in the database
  const updatedPayment = await paymentRepository.updatePaymentStatus(razorpay_order_id, {
    paymentStatus: PAYMENT_STATUSES.SUCCESS,
    razorpayPaymentId: resolvedPaymentId,
    razorpaySignature: resolvedSignature,
    paymentDate: new Date(),
    ...(resolvedTransactionMode ? { transactionMode: resolvedTransactionMode } : {}),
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
