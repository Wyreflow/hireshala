import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

import paymentService from "../src/modules/payment/services/payment.service.js";
import paymentRepository from "../src/modules/payment/repositories/payment.repository.js";
import Payment, { PAYMENT_MODULES, PAYMENT_STATUSES } from "../src/modules/payment/models/payment.model.js";

test("paymentService.createPaymentOrder creates simulated order when live gateway is unconfigured and simulation is enabled", async () => {
  const originalCreate = paymentRepository.createPayment;
  const prevNodeEnv = process.env.NODE_ENV;
  const prevAllowSim = process.env.ALLOW_SIMULATED_PAYMENTS;
  try {
    process.env.NODE_ENV = "test";
    process.env.ALLOW_SIMULATED_PAYMENTS = "true";
    let capturedData = null;
    paymentRepository.createPayment = async (data) => {
      capturedData = data;
      return { _id: new mongoose.Types.ObjectId(), ...data };
    };

    const order = await paymentService.createPaymentOrder({
      userId: new mongoose.Types.ObjectId(),
      amount: 299,
      currency: "INR",
      moduleType: PAYMENT_MODULES.JOB,
      referenceId: new mongoose.Types.ObjectId(),
      payerName: "Aarav Kumar",
      payerEmail: "aarav@example.com",
      payerMobile: "9876543210",
      selectedProfile: "Cloud Engineering",
      selectedCandidateType: "Student",
    });

    assert.ok(order.id.startsWith("order_"));
    assert.strictEqual(order.amount, 29900);
    assert.strictEqual(capturedData.amount, 299);
    assert.strictEqual(capturedData.paymentStatus, PAYMENT_STATUSES.PENDING);
    assert.strictEqual(capturedData.payerName, "Aarav Kumar");
    assert.strictEqual(capturedData.payerEmail, "aarav@example.com");
    assert.strictEqual(capturedData.payerMobile, "9876543210");
    assert.strictEqual(capturedData.selectedProfile, "Cloud Engineering");
    assert.strictEqual(capturedData.selectedCandidateType, "Student");
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    if (prevAllowSim === undefined) delete process.env.ALLOW_SIMULATED_PAYMENTS;
    else process.env.ALLOW_SIMULATED_PAYMENTS = prevAllowSim;
    paymentRepository.createPayment = originalCreate;
  }
});

test("paymentService.verifyPayment verifies simulated order and updates database to SUCCESS", async () => {
  const originalFindByOrderId = paymentRepository.findPaymentByOrderId;
  const originalUpdate = paymentRepository.updatePaymentStatus;
  const prevNodeEnv = process.env.NODE_ENV;
  const prevAllowSim = process.env.ALLOW_SIMULATED_PAYMENTS;

  try {
    process.env.NODE_ENV = "test";
    process.env.ALLOW_SIMULATED_PAYMENTS = "true";
    const dummyOrderId = "order_sim_test_12345";
    const dummyPayment = {
      _id: new mongoose.Types.ObjectId(),
      razorpayOrderId: dummyOrderId,
      amount: 299,
      paymentStatus: PAYMENT_STATUSES.PENDING,
    };

    paymentRepository.findPaymentByOrderId = async (orderId) => {
      if (orderId === dummyOrderId) return dummyPayment;
      return null;
    };

    let updatedArgs = null;
    paymentRepository.updatePaymentStatus = async (orderId, update) => {
      updatedArgs = { orderId, update };
      return { ...dummyPayment, ...update };
    };

    // Missing order_id throws
    await assert.rejects(
      async () => paymentService.verifyPayment({}),
      (err) => err.message.includes("order_id is required")
    );

    // Non-existent payment throws
    await assert.rejects(
      async () => paymentService.verifyPayment({ razorpay_order_id: "nonexistent" }),
      (err) => err.message.includes("Payment record not found")
    );

    // Simulated verification succeeds with simulated_signature
    const verified = await paymentService.verifyPayment({
      razorpay_order_id: dummyOrderId,
      razorpay_payment_id: "pay_sim_9999",
      razorpay_signature: "simulated_signature",
    });

    assert.strictEqual(verified.paymentStatus, PAYMENT_STATUSES.SUCCESS);
    assert.strictEqual(updatedArgs.update.paymentStatus, PAYMENT_STATUSES.SUCCESS);
    assert.strictEqual(updatedArgs.update.razorpayPaymentId, "pay_sim_9999");

    // Simulated verification without explicit paymentId generates fallback pay_sim
    const verified2 = await paymentService.verifyPayment({
      razorpay_order_id: dummyOrderId,
      razorpay_signature: "sim_test_sig",
    });
    assert.strictEqual(verified2.paymentStatus, PAYMENT_STATUSES.SUCCESS);
    assert.ok(updatedArgs.update.razorpayPaymentId.startsWith("pay_sim_"));

    // Throws if updatedPayment is null
    paymentRepository.updatePaymentStatus = async () => null;
    await assert.rejects(
      async () => paymentService.verifyPayment({ razorpay_order_id: dummyOrderId }),
      (err) => err.message.includes("Payment record not found")
    );
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    if (prevAllowSim === undefined) delete process.env.ALLOW_SIMULATED_PAYMENTS;
    else process.env.ALLOW_SIMULATED_PAYMENTS = prevAllowSim;
    paymentRepository.findPaymentByOrderId = originalFindByOrderId;
    paymentRepository.updatePaymentStatus = originalUpdate;
  }
});

test("paymentService.verifyPayment handles real signature verification and invalid signatures", async () => {
  const originalFindByOrderId = paymentRepository.findPaymentByOrderId;
  const originalUpdate = paymentRepository.updatePaymentStatus;
  const prevKeyId = process.env.RAZORPAY_KEY_ID;
  const prevKeySecret = process.env.RAZORPAY_KEY_SECRET;

  try {
    process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || "rzp_test_key";
    process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || "test-secret";

    const liveOrderId = "order_live_98765";
    const livePayment = {
      _id: new mongoose.Types.ObjectId(),
      razorpayOrderId: liveOrderId,
      amount: 499,
      paymentStatus: PAYMENT_STATUSES.PENDING,
    };

    paymentRepository.findPaymentByOrderId = async () => livePayment;

    let updatedStatus = null;
    paymentRepository.updatePaymentStatus = async (orderId, update) => {
      updatedStatus = update;
      return { ...livePayment, ...update };
    };

    // Missing payment_id or signature when live
    await assert.rejects(
      async () =>
        paymentService.verifyPayment({
          razorpay_order_id: liveOrderId,
          razorpay_payment_id: "",
          razorpay_signature: "some_sig",
        }),
      (err) => err.message.includes("Missing required payment verification details")
    );

    await assert.rejects(
      async () =>
        paymentService.verifyPayment({
          razorpay_order_id: liveOrderId,
          razorpay_payment_id: "pay_real_123",
          razorpay_signature: "",
        }),
      (err) => err.message.includes("Missing required payment verification details")
    );

    // Simulated signature or simulated payment_id must NOT bypass live order verification
    await assert.rejects(
      async () =>
        paymentService.verifyPayment({
          razorpay_order_id: liveOrderId,
          razorpay_payment_id: "pay_sim_bypass",
          razorpay_signature: "simulated_signature",
        }),
      (err) => err.message.includes("Invalid payment signature")
    );
    assert.strictEqual(updatedStatus.paymentStatus, PAYMENT_STATUSES.FAILED);

    // Invalid signature mismatch throws and marks FAILED
    const secret = process.env.RAZORPAY_KEY_SECRET;
    await assert.rejects(
      async () =>
        paymentService.verifyPayment({
          razorpay_order_id: liveOrderId,
          razorpay_payment_id: "pay_real_123",
          razorpay_signature: "invalid_hex_signature_12345",
        }),
      (err) => err.message.includes("Invalid payment signature")
    );
    assert.strictEqual(updatedStatus.paymentStatus, PAYMENT_STATUSES.FAILED);

    // Valid HMAC SHA256 signature succeeds
    const validPaymentId = "pay_real_valid_123";
    const body = `${liveOrderId}|${validPaymentId}`;
    const validSignature = crypto.createHmac("sha256", secret).update(body).digest("hex");

    const successRes = await paymentService.verifyPayment({
      razorpay_order_id: liveOrderId,
      razorpay_payment_id: validPaymentId,
      razorpay_signature: validSignature,
    });
    assert.strictEqual(successRes.paymentStatus, PAYMENT_STATUSES.SUCCESS);
  } finally {
    if (prevKeyId === undefined) delete process.env.RAZORPAY_KEY_ID;
    else process.env.RAZORPAY_KEY_ID = prevKeyId;
    if (prevKeySecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = prevKeySecret;
    paymentRepository.findPaymentByOrderId = originalFindByOrderId;
    paymentRepository.updatePaymentStatus = originalUpdate;
  }
});

test("paymentService.getDashboardStatistics delegates to repository", async () => {
  const originalGetStats = paymentRepository.getDashboardStatistics;
  try {
    paymentRepository.getDashboardStatistics = async () => ({
      totalPayments: 10,
      successfulPayments: 8,
      pendingPayments: 1,
      failedPayments: 1,
      totalRevenue: 2400,
    });

    const stats = await paymentService.getDashboardStatistics();
    assert.strictEqual(stats.totalPayments, 10);
    assert.strictEqual(stats.totalRevenue, 2400);
  } finally {
    paymentRepository.getDashboardStatistics = originalGetStats;
  }
});

test("paymentRepository methods operate correctly", async () => {
  const originalFindOne = Payment.findOne;
  const originalFindOneAndUpdate = Payment.findOneAndUpdate;
  const originalCreate = Payment.create;
  const originalCountDocuments = Payment.countDocuments;
  const originalAggregate = Payment.aggregate;

  try {
    let capturedQuery = null;
    Payment.findOne = async (query) => {
      capturedQuery = query;
      return { _id: "p1", paymentStatus: PAYMENT_STATUSES.SUCCESS };
    };

    Payment.findOneAndUpdate = async (filter, update) => ({
      _id: "p1",
      ...filter,
      ...update,
    });

    Payment.create = async (doc) => ({ _id: "created_p1", ...doc });

    // 1. findSuccessfulPayment with valid ObjectId
    const validId = new mongoose.Types.ObjectId();
    const res1 = await paymentRepository.findSuccessfulPayment({
      userId: validId.toString(),
      moduleType: PAYMENT_MODULES.JOB,
      referenceId: validId.toString(),
    });
    assert.strictEqual(res1._id, "p1");
    assert.strictEqual(capturedQuery.paymentStatus, PAYMENT_STATUSES.SUCCESS);
    assert.strictEqual(capturedQuery.moduleType, PAYMENT_MODULES.JOB);
    assert.ok(capturedQuery.userId instanceof mongoose.Types.ObjectId);
    assert.ok(capturedQuery.referenceId instanceof mongoose.Types.ObjectId);

    // 2. findSuccessfulPayment with invalid ObjectId (string fallback) and partial filters
    const res2 = await paymentRepository.findSuccessfulPayment({
      userId: "non-hex-user-string",
      referenceId: "non-hex-ref-string",
    });
    assert.strictEqual(res2._id, "p1");
    assert.strictEqual(capturedQuery.userId, "non-hex-user-string");
    assert.strictEqual(capturedQuery.referenceId, "non-hex-ref-string");
    assert.strictEqual(capturedQuery.moduleType, undefined);

    // 3. findPaymentByOrderId
    const resOrder = await paymentRepository.findPaymentByOrderId("order_abc123");
    assert.strictEqual(resOrder._id, "p1");
    assert.strictEqual(capturedQuery.razorpayOrderId.$eq, "order_abc123");

    // 4. createPayment
    const created = await paymentRepository.createPayment({ amount: 100 });
    assert.strictEqual(created._id, "created_p1");

    // 5. updatePaymentStatus
    const updated = await paymentRepository.updatePaymentStatus("order_123", { paymentStatus: PAYMENT_STATUSES.SUCCESS });
    assert.strictEqual(updated.paymentStatus, PAYMENT_STATUSES.SUCCESS);

    // 6. getDashboardStatistics with aggregate revenue
    let countCall = 0;
    Payment.countDocuments = async () => {
      countCall += 1;
      return countCall * 5;
    };
    Payment.aggregate = async () => [{ _id: null, totalRevenue: 15000 }];

    const stats1 = await paymentRepository.getDashboardStatistics();
    assert.strictEqual(stats1.totalRevenue, 15000);
    assert.strictEqual(stats1.totalPayments, 5);

    // 7. getDashboardStatistics with empty aggregate
    Payment.aggregate = async () => [];
    const stats2 = await paymentRepository.getDashboardStatistics();
    assert.strictEqual(stats2.totalRevenue, 0);
  } finally {
    Payment.findOne = originalFindOne;
    Payment.findOneAndUpdate = originalFindOneAndUpdate;
    Payment.create = originalCreate;
    Payment.countDocuments = originalCountDocuments;
    Payment.aggregate = originalAggregate;
  }
});
