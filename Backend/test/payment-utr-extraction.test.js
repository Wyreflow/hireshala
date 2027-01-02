import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { extractRazorpayUtr } from "../src/modules/payment/services/payment.service.js";
import { normalizeOnlinePayment } from "../src/modules/admin/payment-management/utils/payment-management.utils.js";
import { PAYMENT_MODULES, PAYMENT_STATUSES } from "../src/modules/payment/models/payment.model.js";

test("extractRazorpayUtr extracts distinct bank/NPCI references across Razorpay methods", () => {
  assert.equal(
    extractRazorpayUtr({
      method: "upi",
      acquirer_data: { rrn: "600212345678", upi_transaction_id: "UPI9988" },
    }),
    "600212345678"
  );

  assert.equal(
    extractRazorpayUtr({
      method: "upi",
      acquirer_data: { rrn: "", upi_transaction_id: "UPI99887766" },
    }),
    "UPI99887766"
  );

  assert.equal(
    extractRazorpayUtr({
      method: "netbanking",
      acquirer_data: { bank_transaction_id: "HDFC987654321" },
    }),
    "HDFC987654321"
  );

  assert.equal(
    extractRazorpayUtr({
      method: "bank_transfer",
      acquirer_data: { utr: "HDFCR52027010212345678" },
    }),
    "HDFCR52027010212345678"
  );

  assert.equal(
    extractRazorpayUtr({
      method: "card",
      acquirer_data: { auth_code: "AUTH4512" },
    }),
    "AUTH4512"
  );

  assert.equal(extractRazorpayUtr({ method: "upi", acquirer_data: {} }), null);
  assert.equal(extractRazorpayUtr(null), null);
});

test("normalizeOnlinePayment keeps Transaction ID and UTR No separate and never falls back utrNo to razorpayPaymentId", () => {
  const withRealUtr = normalizeOnlinePayment({
    _id: new mongoose.Types.ObjectId(),
    moduleType: PAYMENT_MODULES.CAREER_GUIDANCE,
    amount: 499,
    paymentStatus: PAYMENT_STATUSES.SUCCESS,
    razorpayOrderId: "order_abc123",
    razorpayPaymentId: "pay_UJQGx7U4N7PBQ9",
    transactionId: "pay_UJQGx7U4N7PBQ9",
    utrNo: "600212345678",
    transactionMode: "UPI / QR",
    paymentDate: new Date(),
  });

  assert.equal(withRealUtr.transactionId, "pay_UJQGx7U4N7PBQ9");
  assert.equal(withRealUtr.utrNo, "600212345678");

  const withoutUtr = normalizeOnlinePayment({
    _id: new mongoose.Types.ObjectId(),
    moduleType: PAYMENT_MODULES.JOB,
    amount: 299,
    paymentStatus: PAYMENT_STATUSES.SUCCESS,
    razorpayOrderId: "order_xyz456",
    razorpayPaymentId: "pay_LegacyNoUtr123",
    transactionMode: "Netbanking",
    paymentDate: new Date(),
  });

  assert.equal(withoutUtr.transactionId, "pay_LegacyNoUtr123");
  assert.equal(withoutUtr.utrNo, "—");
});
