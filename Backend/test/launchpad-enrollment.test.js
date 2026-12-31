import test, { mock } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const sendEnrollmentConfirmationEmail = async () => {};
mock.module(new URL("../src/services/email.service.js", import.meta.url).href, {
  namedExports: { sendEnrollmentConfirmationEmail },
  defaultExport: { sendEnrollmentConfirmationEmail },
});

import paymentRepository from "../src/modules/payment/repositories/payment.repository.js";
import paymentService from "../src/modules/payment/services/payment.service.js";
import {
  PAYMENT_MODULES,
  PAYMENT_STATUSES,
} from "../src/modules/payment/models/payment.model.js";
import Candidate from "../src/modules/candidate/models/candidate.model.js";
import PricingModel from "../src/modules/admin/content-management/models/pricing-model.model.js";
import CorporateLaunchpadApplication from "../src/modules/premium/models/corporateLaunchpadApplication.model.js";
import LaunchpadEnrollment from "../src/modules/admin/enrollment-management/models/launchpad-enrollment.model.js";
import LaunchpadEnrollmentCounter from "../src/modules/admin/enrollment-management/models/launchpadEnrollmentCounter.model.js";
import enrollmentRepository from "../src/modules/admin/enrollment-management/repositories/enrollment-management.repository.js";
import {
  createLaunchpadEnrollment,
  updateLaunchpadApplicationReviewStatus,
  getLaunchpadEnrollmentStats,
  getLaunchpadEnrollments,
  getLaunchpadEnrollmentProfile,
  enrichLaunchpadEnrollment,
  updateLaunchpadEnrollmentStatus,
  recordLaunchpadOfflinePayment,
  updateLaunchpadOfflinePayment,
  deleteLaunchpadOfflinePayment,
} from "../src/modules/admin/enrollment-management/services/enrollment-management.service.js";
import enrollmentController from "../src/modules/admin/enrollment-management/controllers/enrollment-management.controller.js";
import enrollmentRoutes from "../src/modules/admin/enrollment-management/routes/enrollment-management.routes.js";
import {
  reviewApplicationSchema,
  updateLaunchpadStatusSchema,
  recordLaunchpadPaymentSchema,
  updateLaunchpadPaymentSchema,
} from "../src/modules/admin/enrollment-management/validations/enrollment-management.validation.js";

const { default: corporateLaunchpadPaymentService } = await import(
  "../src/modules/premium/services/corporateLaunchpadPayment.service.js"
);
const enrollmentEmailService = (
  await import("../src/services/enrollment-email.service.js")
).default;

const createMockRes = () => {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
};

test("corporateLaunchpadPaymentService.verifyPayment auto-creates application and enrollment on new payment", async () => {
  const origFindOrder = paymentRepository.findPaymentByOrderId;
  const origVerify = paymentService.verifyPayment;
  const origCandFindOne = Candidate.findOne;
  const origCandFindById = Candidate.findById;
  const origAppFindOne = CorporateLaunchpadApplication.findOne;
  const origAppUpdateOne = CorporateLaunchpadApplication.updateOne;
  const origAppInsertOne = CorporateLaunchpadApplication.collection.insertOne;
  const origAppFindById = CorporateLaunchpadApplication.findById;
  const origEnrollFindOne = LaunchpadEnrollment.findOne;
  const origEnrollCreate = LaunchpadEnrollment.create;
  const origCounterUpdate = LaunchpadEnrollmentCounter.findOneAndUpdate;
  const origSendEnrollmentEmail =
    enrollmentEmailService.sendEnrollmentConfirmationSafely;
  const sentEmails = [];

  try {
    enrollmentEmailService.sendEnrollmentConfirmationSafely = async (data) => {
      sentEmails.push(data);
    };
    const userId = new mongoose.Types.ObjectId();
    const candidateId = new mongoose.Types.ObjectId();
    const appId = new mongoose.Types.ObjectId();

    paymentRepository.findPaymentByOrderId = async () => ({
      userId,
      moduleType: PAYMENT_MODULES.CORPORATE_LAUNCHPAD,
      paymentStatus: PAYMENT_STATUSES.PENDING,
      razorpayOrderId: "order_123",
      amount: 121000,
      currency: "INR",
    });

    paymentService.verifyPayment = async () => ({
      paymentStatus: PAYMENT_STATUSES.SUCCESS,
      razorpayOrderId: "order_123",
      razorpayPaymentId: "pay_123",
      amount: 121000,
      currency: "INR",
    });

    Candidate.findOne = async () => ({ _id: candidateId, userId });

    CorporateLaunchpadApplication.findOne = async () => null;
    CorporateLaunchpadApplication.updateOne = async () => ({ modifiedCount: 1 });
    CorporateLaunchpadApplication.collection.insertOne = async () => ({
      insertedId: appId,
    });
    CorporateLaunchpadApplication.findById = async () => ({
      _id: appId,
      candidateId,
      applicationStatus: "SUBMITTED",
    });

    LaunchpadEnrollment.findOne = async () => null;
    LaunchpadEnrollmentCounter.findOneAndUpdate = async () => ({ sequence: 7 });

    let createdPayload = null;
    LaunchpadEnrollment.create = async (data) => {
      createdPayload = data;
      return data;
    };

    const result = await corporateLaunchpadPaymentService.verifyPayment(userId, {
      razorpay_order_id: "order_123",
      razorpay_payment_id: "pay_123",
      razorpay_signature: "sig_123",
    });

    assert.strictEqual(result.paymentStatus, PAYMENT_STATUSES.SUCCESS);
    assert.strictEqual(result.razorpayPaymentId, "pay_123");
    assert.ok(createdPayload);
    assert.strictEqual(createdPayload.status, "PENDING");
    assert.strictEqual(String(createdPayload.candidateId), String(candidateId));
    assert.strictEqual(String(createdPayload.applicationId), String(appId));
    assert.match(createdPayload.enrollmentId, /^LPE-\d{4}-0007$/);
    assert.equal(sentEmails.length, 1);
    assert.equal(sentEmails[0].programName, "Corporate Launchpad");
    assert.equal(String(sentEmails[0].userId), String(userId));
  } finally {
    paymentRepository.findPaymentByOrderId = origFindOrder;
    paymentService.verifyPayment = origVerify;
    Candidate.findOne = origCandFindOne;
    Candidate.findById = origCandFindById;
    CorporateLaunchpadApplication.findOne = origAppFindOne;
    CorporateLaunchpadApplication.updateOne = origAppUpdateOne;
    CorporateLaunchpadApplication.collection.insertOne = origAppInsertOne;
    CorporateLaunchpadApplication.findById = origAppFindById;
    LaunchpadEnrollment.findOne = origEnrollFindOne;
    LaunchpadEnrollment.create = origEnrollCreate;
    LaunchpadEnrollmentCounter.findOneAndUpdate = origCounterUpdate;
    enrollmentEmailService.sendEnrollmentConfirmationSafely = origSendEnrollmentEmail;
  }
});

test("corporateLaunchpadPaymentService.verifyPayment locks admin PricingModel programFee on created LaunchpadEnrollment", async () => {
  const origFindOrder = paymentRepository.findPaymentByOrderId;
  const origVerify = paymentService.verifyPayment;
  const origCandFindOne = Candidate.findOne;
  const origCandFindById = Candidate.findById;
  const origAppFindOne = CorporateLaunchpadApplication.findOne;
  const origAppUpdateOne = CorporateLaunchpadApplication.updateOne;
  const origAppInsertOne = CorporateLaunchpadApplication.collection.insertOne;
  const origAppFindById = CorporateLaunchpadApplication.findById;
  const origEnrollFindOne = LaunchpadEnrollment.findOne;
  const origEnrollCreate = LaunchpadEnrollment.create;
  const origCounterUpdate = LaunchpadEnrollmentCounter.findOneAndUpdate;
  const origPricingFindOne = PricingModel.findOne;
  const origSendEnrollmentEmail =
    enrollmentEmailService.sendEnrollmentConfirmationSafely;
  const sentEmails = [];

  try {
    enrollmentEmailService.sendEnrollmentConfirmationSafely = async (data) => {
      sentEmails.push(data);
    };
    const userId = new mongoose.Types.ObjectId();
    const candidateId = new mongoose.Types.ObjectId();
    const appId = new mongoose.Types.ObjectId();

    paymentRepository.findPaymentByOrderId = async () => ({
      userId,
      moduleType: PAYMENT_MODULES.CORPORATE_LAUNCHPAD,
      paymentStatus: PAYMENT_STATUSES.PENDING,
      razorpayOrderId: "order_lock_1",
      amount: 6,
      currency: "INR",
    });

    paymentService.verifyPayment = async () => ({
      paymentStatus: PAYMENT_STATUSES.SUCCESS,
      razorpayOrderId: "order_lock_1",
      razorpayPaymentId: "pay_lock_1",
      amount: 6,
      currency: "INR",
    });

    PricingModel.findOne = () => ({
      lean: async () => ({
        price: 131313,
        registrationCharge: 6,
        currency: "INR",
      }),
    });

    Candidate.findOne = async () => ({ _id: candidateId, userId });
    CorporateLaunchpadApplication.findOne = async () => null;
    CorporateLaunchpadApplication.updateOne = async () => ({ modifiedCount: 1 });
    CorporateLaunchpadApplication.collection.insertOne = async () => ({
      insertedId: appId,
    });
    CorporateLaunchpadApplication.findById = async () => ({
      _id: appId,
      candidateId,
      applicationStatus: "SUBMITTED",
    });

    LaunchpadEnrollment.findOne = async () => null;
    LaunchpadEnrollmentCounter.findOneAndUpdate = async () => ({ sequence: 8 });

    let createdPayload = null;
    LaunchpadEnrollment.create = async (data) => {
      createdPayload = data;
      return data;
    };

    await corporateLaunchpadPaymentService.verifyPayment(userId, {
      razorpay_order_id: "order_lock_1",
      razorpay_payment_id: "pay_lock_1",
      razorpay_signature: "sig_lock_1",
    });

    assert.ok(createdPayload);
    assert.strictEqual(createdPayload.totalFee, 131313);
    assert.strictEqual(sentEmails.length, 1);
    assert.strictEqual(sentEmails[0].totalFee, 131313);
    assert.strictEqual(sentEmails[0].remainingAmount, 131307);
  } finally {
    paymentRepository.findPaymentByOrderId = origFindOrder;
    paymentService.verifyPayment = origVerify;
    Candidate.findOne = origCandFindOne;
    Candidate.findById = origCandFindById;
    CorporateLaunchpadApplication.findOne = origAppFindOne;
    CorporateLaunchpadApplication.updateOne = origAppUpdateOne;
    CorporateLaunchpadApplication.collection.insertOne = origAppInsertOne;
    CorporateLaunchpadApplication.findById = origAppFindById;
    LaunchpadEnrollment.findOne = origEnrollFindOne;
    LaunchpadEnrollment.create = origEnrollCreate;
    LaunchpadEnrollmentCounter.findOneAndUpdate = origCounterUpdate;
    PricingModel.findOne = origPricingFindOne;
    enrollmentEmailService.sendEnrollmentConfirmationSafely = origSendEnrollmentEmail;
  }
});

test("corporateLaunchpadPaymentService.verifyPayment handles idempotent retry, draft application, existing enrollment, and non-fatal auto-enroll error", async () => {
  const origFindOrder = paymentRepository.findPaymentByOrderId;
  const origVerify = paymentService.verifyPayment;
  const origCandFindOne = Candidate.findOne;
  const origCandFindById = Candidate.findById;
  const origAppFindOne = CorporateLaunchpadApplication.findOne;
  const origEnrollFindOne = LaunchpadEnrollment.findOne;
  const origSendEnrollmentEmail =
    enrollmentEmailService.sendEnrollmentConfirmationSafely;
  const sentEmails = [];

  try {
    enrollmentEmailService.sendEnrollmentConfirmationSafely = async (data) => {
      sentEmails.push(data);
    };
    const userId = new mongoose.Types.ObjectId();
    const candidateId = new mongoose.Types.ObjectId();
    const appId = new mongoose.Types.ObjectId();

    // 1. Idempotent retry when already paid with same paymentId & draft app upgraded
    let appSaved = false;
    paymentRepository.findPaymentByOrderId = async () => ({
      userId,
      moduleType: PAYMENT_MODULES.CORPORATE_LAUNCHPAD,
      paymentStatus: PAYMENT_STATUSES.SUCCESS,
      razorpayOrderId: "order_paid",
      razorpayPaymentId: "pay_same",
      amount: 121000,
      currency: "INR",
    });
    Candidate.findOne = async () => ({ _id: candidateId, userId });
    CorporateLaunchpadApplication.findOne = async () => ({
      _id: appId,
      applicationStatus: "DRAFT",
      async save() {
        appSaved = true;
      },
    });
    LaunchpadEnrollment.findOne = async () => ({
      enrollmentId: "LPE-2026-0001",
    });

    const retryRes = await corporateLaunchpadPaymentService.verifyPayment(userId, {
      razorpay_order_id: "order_paid",
      razorpay_payment_id: "pay_same",
    });
    assert.strictEqual(retryRes.paymentStatus, PAYMENT_STATUSES.SUCCESS);
    assert.strictEqual(appSaved, true);
    assert.equal(sentEmails.length, 0, "an existing enrollment must not resend the email");

    // 2. Non-fatal error inside autoCreateEnrollmentOnPayment on new payment
    paymentRepository.findPaymentByOrderId = async () => ({
      userId,
      moduleType: PAYMENT_MODULES.CORPORATE_LAUNCHPAD,
      paymentStatus: PAYMENT_STATUSES.PENDING,
      razorpayOrderId: "order_new",
    });
    paymentService.verifyPayment = async () => ({
      paymentStatus: PAYMENT_STATUSES.SUCCESS,
      razorpayOrderId: "order_new",
      razorpayPaymentId: "pay_new",
      amount: 121000,
      currency: "INR",
    });
    CorporateLaunchpadApplication.findOne = async () => {
      throw new Error("DB error during auto-enroll");
    };

    const nonFatalRes = await corporateLaunchpadPaymentService.verifyPayment(userId, {
      razorpay_order_id: "order_new",
      razorpay_payment_id: "pay_new",
    });
    assert.strictEqual(nonFatalRes.paymentStatus, PAYMENT_STATUSES.SUCCESS);
  } finally {
    paymentRepository.findPaymentByOrderId = origFindOrder;
    paymentService.verifyPayment = origVerify;
    Candidate.findOne = origCandFindOne;
    Candidate.findById = origCandFindById;
    CorporateLaunchpadApplication.findOne = origAppFindOne;
    LaunchpadEnrollment.findOne = origEnrollFindOne;
    enrollmentEmailService.sendEnrollmentConfirmationSafely = origSendEnrollmentEmail;
  }
});

test("enrollmentRepository.activateLaunchpadEnrollment updates status to ONGOING and sets startDate", async () => {
  const origFindByIdAndUpdate = LaunchpadEnrollment.findByIdAndUpdate;
  try {
    let capturedArgs = null;
    LaunchpadEnrollment.findByIdAndUpdate = async (id, update, opts) => {
      capturedArgs = { id, update, opts };
      return { _id: id, status: "ONGOING", startDate: update.$set.startDate };
    };

    const id = new mongoose.Types.ObjectId();
    const updated = await enrollmentRepository.activateLaunchpadEnrollment(id);
    assert.strictEqual(updated.status, "ONGOING");
    assert.ok(capturedArgs.update.$set.startDate instanceof Date);
    assert.strictEqual(capturedArgs.opts.new, true);
  } finally {
    LaunchpadEnrollment.findByIdAndUpdate = origFindByIdAndUpdate;
  }
});

test("enrollment-management service & controller handle Launchpad enrollment lifecycle", async () => {
  const origFindAppById = enrollmentRepository.findApplicationById;
  const origUpdateReview = enrollmentRepository.updateApplicationReviewStatus;
  const origFindEnrollByApp = enrollmentRepository.findEnrollmentByApplicationId;
  const origActivateEnroll = enrollmentRepository.activateLaunchpadEnrollment;
  const origCreateEnroll = enrollmentRepository.createLaunchpadEnrollment;
  const origGetStats = enrollmentRepository.getLaunchpadEnrollmentStats;
  const origGetEnrollments = enrollmentRepository.getLaunchpadEnrollments;
  const origFindById = enrollmentRepository.findLaunchpadEnrollmentById;
  const origCounterUpdate = LaunchpadEnrollmentCounter.findOneAndUpdate;
  const origCandFindOne = Candidate.findOne;

  try {
    Candidate.findOne = async () => null;
    const appId = new mongoose.Types.ObjectId();
    const candidateId = new mongoose.Types.ObjectId();
    const enrollMongoId = new mongoose.Types.ObjectId();

    // 1. updateLaunchpadApplicationReviewStatus -> ACCEPTED when enrollment already exists (activates it)
    enrollmentRepository.findApplicationById = async () => ({
      _id: appId,
      candidateId,
      applicationStatus: "SUBMITTED",
      reviewStatus: "ACCEPTED",
    });
    enrollmentRepository.updateApplicationReviewStatus = async (id, status) => ({
      _id: id,
      reviewStatus: status,
    });
    enrollmentRepository.findEnrollmentByApplicationId = async () => ({
      _id: enrollMongoId,
      enrollmentId: "LPE-2026-0001",
    });
    let activatedId = null;
    enrollmentRepository.activateLaunchpadEnrollment = async (id) => {
      activatedId = id;
      return { _id: id, status: "ONGOING" };
    };

    const reviewRes = await updateLaunchpadApplicationReviewStatus(String(appId), "ACCEPTED");
    assert.strictEqual(reviewRes.reviewStatus, "ACCEPTED");
    assert.strictEqual(String(activatedId), String(enrollMongoId));

    // 2. updateLaunchpadApplicationReviewStatus -> ACCEPTED when no enrollment exists (legacy create)
    enrollmentRepository.findEnrollmentByApplicationId = async () => null;
    LaunchpadEnrollmentCounter.findOneAndUpdate = async () => ({ sequence: 2 });
    enrollmentRepository.createLaunchpadEnrollment = async (data) => data;

    const legacyRes = await updateLaunchpadApplicationReviewStatus(String(appId), "ACCEPTED");
    assert.strictEqual(legacyRes.reviewStatus, "ACCEPTED");

    // 3. createLaunchpadEnrollment service
    const createdEnroll = await createLaunchpadEnrollment(String(appId));
    assert.match(createdEnroll.enrollmentId, /^LPE-\d{4}-0002$/);

    // 4. Stats, list, profile services
    enrollmentRepository.getLaunchpadEnrollmentStats = async () => ({ totalCandidates: 4 });
    enrollmentRepository.getLaunchpadEnrollments = async () => ({
      enrollments: [{ enrollmentId: "LPE-2026-0001" }],
      pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
    });
    enrollmentRepository.findLaunchpadEnrollmentById = async () => ({
      enrollmentId: "LPE-2026-0001",
    });

    const stats = await getLaunchpadEnrollmentStats();
    assert.strictEqual(stats.totalCandidates, 4);

    const list = await getLaunchpadEnrollments({ page: 1, limit: 10 });
    assert.strictEqual(list.enrollments.length, 1);

    const profile = await getLaunchpadEnrollmentProfile("LPE-2026-0001");
    assert.strictEqual(profile.enrollmentId, "LPE-2026-0001");

    // 5. Controller handlers
    const res1 = createMockRes();
    await enrollmentController.createLaunchpadEnrollment(
      { params: { applicationId: String(appId) } },
      res1,
      () => {}
    );
    assert.strictEqual(res1.statusCode, 201);

    const res2 = createMockRes();
    await enrollmentController.updateLaunchpadApplicationReviewStatus(
      { params: { applicationId: String(appId) }, body: { reviewStatus: "ACCEPTED" } },
      res2,
      () => {}
    );
    assert.strictEqual(res2.statusCode, 200);

    const res3 = createMockRes();
    await enrollmentController.getLaunchpadEnrollmentStats({}, res3, () => {});
    assert.strictEqual(res3.statusCode, 200);

    const res4 = createMockRes();
    await enrollmentController.getLaunchpadEnrollments({ query: {} }, res4, () => {});
    assert.strictEqual(res4.statusCode, 200);

    const res5 = createMockRes();
    await enrollmentController.getLaunchpadEnrollmentProfile(
      { params: { enrollmentId: "LPE-2026-0001" } },
      res5,
      () => {}
    );
    assert.strictEqual(res5.statusCode, 200);
  } finally {
    enrollmentRepository.findApplicationById = origFindAppById;
    enrollmentRepository.updateApplicationReviewStatus = origUpdateReview;
    enrollmentRepository.findEnrollmentByApplicationId = origFindEnrollByApp;
    enrollmentRepository.activateLaunchpadEnrollment = origActivateEnroll;
    enrollmentRepository.createLaunchpadEnrollment = origCreateEnroll;
    enrollmentRepository.getLaunchpadEnrollmentStats = origGetStats;
    enrollmentRepository.getLaunchpadEnrollments = origGetEnrollments;
    enrollmentRepository.findLaunchpadEnrollmentById = origFindById;
    LaunchpadEnrollmentCounter.findOneAndUpdate = origCounterUpdate;
    Candidate.findOne = origCandFindOne;
  }
});

test("enrichLaunchpadEnrollment computes portal, offline, remainingDue, lastOfflinePayment, and latestPaymentMode", () => {
  const enrichedPortalOnly = enrichLaunchpadEnrollment({
    enrollmentId: "LPE-2026-0006",
    createdAt: "2026-11-28T00:00:00.000Z",
    portalPayments: [
      {
        amount: 1000,
        razorpayPaymentId: "RZP-908412771",
        paymentDate: "2026-11-28T00:00:00.000Z",
      },
    ],
    payments: [],
  });

  assert.strictEqual(enrichedPortalOnly.totalFee, 120000);
  assert.strictEqual(enrichedPortalOnly.portalPaid, 1000);
  assert.strictEqual(enrichedPortalOnly.offlinePaid, 0);
  assert.strictEqual(enrichedPortalOnly.totalPaid, 1000);
  assert.strictEqual(enrichedPortalOnly.remainingDue, 119000);
  assert.strictEqual(enrichedPortalOnly.lastOfflinePayment, null);
  assert.strictEqual(enrichedPortalOnly.latestPaymentMode, "Portal Online");
  assert.strictEqual(enrichedPortalOnly.portalTxnId, "RZP-908412771");

  const enrichedWithOffline = enrichLaunchpadEnrollment({
    enrollmentId: "LPE-2026-0005",
    createdAt: "2026-11-26T00:00:00.000Z",
    payments: [
      {
        date: "2026-11-28T00:00:00.000Z",
        amount: 40000,
        mode: "Bank Transfer / NEFT / IMPS",
        reference: "NEFT-AXIS-88392011",
        remarks: "1st installment",
        recordedBy: "Admin",
        isOffline: true,
      },
    ],
  });

  assert.strictEqual(enrichedWithOffline.portalPaid, 1000);
  assert.strictEqual(enrichedWithOffline.offlinePaid, 40000);
  assert.strictEqual(enrichedWithOffline.totalPaid, 41000);
  assert.strictEqual(enrichedWithOffline.remainingDue, 79000);
  assert.strictEqual(enrichedWithOffline.lastOfflinePayment.amount, 40000);
  assert.strictEqual(enrichedWithOffline.latestPaymentMode, "Bank Transfer / NEFT / IMPS");
});

test("recordLaunchpadOfflinePayment and updateLaunchpadEnrollmentStatus persist payments, completion, and lifecycle transitions", async () => {
  const origFindDoc = enrollmentRepository.findLaunchpadEnrollmentDocById;
  const origFindById = enrollmentRepository.findLaunchpadEnrollmentById;
  const origUpdateById = enrollmentRepository.updateLaunchpadEnrollmentById;
  const origUpdateReview = enrollmentRepository.updateApplicationReviewStatus;

  try {
    const enrollMongoId = new mongoose.Types.ObjectId();
    const appId = new mongoose.Types.ObjectId();

    const doc = {
      _id: enrollMongoId,
      enrollmentId: "LPE-2026-0010",
      applicationId: appId,
      status: "ONGOING",
      totalFee: 120000,
      payments: [],
      completedAt: null,
      createdAt: new Date("2026-11-26T00:00:00.000Z"),
      async save() {
        return this;
      },
    };

    enrollmentRepository.findLaunchpadEnrollmentDocById = async () => doc;
    enrollmentRepository.findLaunchpadEnrollmentById = async () => ({
      enrollmentId: doc.enrollmentId,
      status: doc.status,
      totalFee: doc.totalFee,
      payments: doc.payments,
      completedAt: doc.completedAt,
      createdAt: doc.createdAt,
    });

    // Exceeding remaining balance fails
    await assert.rejects(
      () =>
        recordLaunchpadOfflinePayment("LPE-2026-0010", {
          amount: 120000,
          date: "2026-11-30",
          mode: "UPI / QR",
          reference: "UPI-ERR",
        }),
      /cannot exceed remaining balance/i
    );

    // Partial payment keeps status ONGOING
    const partialRes = await recordLaunchpadOfflinePayment(
      "LPE-2026-0010",
      {
        amount: 50000,
        date: "2026-11-29",
        mode: "UPI / QR",
        reference: "UPI-12345",
        remarks: "1st installment",
      },
      "Admin User"
    );
    assert.strictEqual(partialRes.totalPaid, 51000);
    assert.strictEqual(partialRes.remainingDue, 69000);
    assert.strictEqual(doc.status, "ONGOING");

    // Final payment completes full fee and moves status to COMPLETED
    const finalRes = await recordLaunchpadOfflinePayment("LPE-2026-0010", {
      amount: 69000,
      date: "2026-11-30",
      mode: "Bank Transfer / NEFT / IMPS",
      reference: "NEFT-99999",
    });
    assert.strictEqual(finalRes.totalPaid, 120000);
    assert.strictEqual(finalRes.remainingDue, 0);
    assert.strictEqual(doc.status, "COMPLETED");
    assert.ok(doc.completedAt instanceof Date);

    // Status update to ONBOARDED via controller & service
    let updatedStatusSet = null;
    enrollmentRepository.updateLaunchpadEnrollmentById = async (_id, updateSet) => {
      updatedStatusSet = updateSet;
      doc.status = updateSet.status;
      return doc;
    };
    enrollmentRepository.updateApplicationReviewStatus = async () => ({});

    const onboardRes = createMockRes();
    await enrollmentController.updateLaunchpadEnrollmentStatus(
      { params: { enrollmentId: "LPE-2026-0010" }, body: { status: "ONBOARDED" } },
      onboardRes,
      () => {}
    );
    assert.strictEqual(onboardRes.statusCode, 200);
    assert.strictEqual(updatedStatusSet.status, "ONBOARDED");

    const payCtrlRes = createMockRes();
    doc.status = "ONGOING";
    doc.payments = [];
    await enrollmentController.recordLaunchpadOfflinePayment(
      {
        params: { enrollmentId: "LPE-2026-0010" },
        body: {
          amount: 10000,
          date: "2026-11-30",
          mode: "Cash",
          account: "Cash Counter",
          verification: "Verified — Receipt confirmed",
          reference: "CASH-001",
        },
        user: { fullName: "Super Admin" },
      },
      payCtrlRes,
      () => {}
    );
    assert.strictEqual(payCtrlRes.statusCode, 201);
    assert.strictEqual(payCtrlRes.body.data.offlinePaid, 10000);
    assert.strictEqual(payCtrlRes.body.data.payments[1].account, "Cash Counter");
    assert.strictEqual(
      payCtrlRes.body.data.payments[1].verification,
      "Verified — Receipt confirmed"
    );

    // Pending verification payment does not reduce remainingDue until verified, then edit & delete work
    const pendingPayId = new mongoose.Types.ObjectId();
    doc.payments = [
      {
        _id: pendingPayId,
        date: new Date("2026-11-30"),
        amount: 119000,
        mode: "UPI / QR",
        account: "Company UPI",
        verification: "Pending",
        reference: "UPI-PEND-1",
        remarks: "Awaiting bank confirmation",
        recordedBy: "Admin",
        isOffline: true,
      },
    ];
    const beforeVerify = await getLaunchpadEnrollmentProfile("LPE-2026-0010");
    assert.strictEqual(beforeVerify.offlinePaid, 0);
    assert.strictEqual(beforeVerify.remainingDue, 119000);

    // Update payment to Verified — completes full fee
    const updateCtrlRes = createMockRes();
    await enrollmentController.updateLaunchpadOfflinePayment(
      {
        params: {
          enrollmentId: "LPE-2026-0010",
          paymentId: String(pendingPayId),
        },
        body: {
          amount: 119000,
          date: "2026-11-30",
          mode: "UPI / QR",
          account: "Company UPI",
          verification: "Verified — Receipt confirmed",
          reference: "UPI-PEND-1",
          remarks: "Confirmed",
        },
        user: { fullName: "Super Admin" },
      },
      updateCtrlRes,
      () => {}
    );
    assert.strictEqual(updateCtrlRes.statusCode, 200);
    assert.strictEqual(updateCtrlRes.body.data.totalPaid, 120000);
    assert.strictEqual(updateCtrlRes.body.data.remainingDue, 0);
    assert.strictEqual(doc.status, "COMPLETED");

    // Delete payment reverts COMPLETED -> ONGOING and restores remainingDue
    const delCtrlRes = createMockRes();
    await enrollmentController.deleteLaunchpadOfflinePayment(
      {
        params: {
          enrollmentId: "LPE-2026-0010",
          paymentId: String(pendingPayId),
        },
      },
      delCtrlRes,
      () => {}
    );
    assert.strictEqual(delCtrlRes.statusCode, 200);
    assert.strictEqual(delCtrlRes.body.data.totalPaid, 1000);
    assert.strictEqual(delCtrlRes.body.data.remainingDue, 119000);
    assert.strictEqual(doc.status, "ONGOING");
    assert.strictEqual(doc.completedAt, null);
  } finally {
    enrollmentRepository.findLaunchpadEnrollmentDocById = origFindDoc;
    enrollmentRepository.findLaunchpadEnrollmentById = origFindById;
    enrollmentRepository.updateLaunchpadEnrollmentById = origUpdateById;
    enrollmentRepository.updateApplicationReviewStatus = origUpdateReview;
  }
});

test("corporateLaunchpadPaymentService.getPaymentQuote charges registrationCharge (1000) when configured alongside 120000 program price", async () => {
  const origCandFindOne = Candidate.findOne;
  const origPricingFindOne = PricingModel.findOne;
  const origFindSuccess = paymentRepository.findSuccessfulPayment;

  try {
    const userId = new mongoose.Types.ObjectId();
    const candidateId = new mongoose.Types.ObjectId();

    Candidate.findOne = async () => ({ _id: candidateId, userId });
    PricingModel.findOne = () => ({
      lean: async () => ({
        key: "CAREER_LAUNCHPAD",
        price: 120000,
        registrationCharge: 1000,
        currency: "INR",
      }),
    });
    paymentRepository.findSuccessfulPayment = async () => null;

    const quote = await corporateLaunchpadPaymentService.getPaymentQuote(userId);
    assert.strictEqual(quote.amount, 1000);
    assert.strictEqual(quote.programFee, 120000);
    assert.strictEqual(quote.registrationCharge, 1000);
    assert.strictEqual(quote.remainingFee, 119000);
    assert.strictEqual(quote.currency, "INR");
    assert.strictEqual(quote.paymentRequired, true);

    PricingModel.findOne = () => ({
      lean: async () => ({
        key: "CAREER_LAUNCHPAD",
        price: 120000,
        registrationCharge: 0,
        currency: "INR",
      }),
    });
    const fallbackQuote = await corporateLaunchpadPaymentService.getPaymentQuote(userId);
    assert.strictEqual(fallbackQuote.amount, 120000);
    assert.strictEqual(fallbackQuote.registrationCharge, 0);
    assert.strictEqual(fallbackQuote.remainingFee, 0);

    PricingModel.findOne = () => ({
      lean: async () => ({
        key: "CAREER_LAUNCHPAD",
        price: 120000,
        registrationCharge: 130000,
        currency: "INR",
      }),
    });
    await assert.rejects(
      () => corporateLaunchpadPaymentService.getPaymentQuote(userId),
      (error) => error.statusCode === 503 && error.code === "PRICING_INVALID"
    );
  } finally {
    Candidate.findOne = origCandFindOne;
    PricingModel.findOne = origPricingFindOne;
    paymentRepository.findSuccessfulPayment = origFindSuccess;
  }
});

test("enrollmentRepository Launchpad queries and updates build proper Mongoose operations", async () => {
  const origAgg = LaunchpadEnrollment.aggregate;
  const origFindOne = LaunchpadEnrollment.findOne;
  const origFindOneAndUpdate = LaunchpadEnrollment.findOneAndUpdate;
  const origFindByIdAndUpdate = LaunchpadEnrollment.findByIdAndUpdate;

  try {
    const validObjId = new mongoose.Types.ObjectId();

    LaunchpadEnrollment.aggregate = async (pipeline) => {
      if (pipeline[0]?.$group) {
        return [{ totalCandidates: 3, totalCompanies: 1, ongoingLaunchpad: 1, completedLaunchpad: 1, pendingLaunchpad: 1, onboardedLaunchpad: 0, rejectedLaunchpad: 0 }];
      }
      if (pipeline.some((stage) => stage.$facet)) {
        return [{ data: [{ enrollmentId: "LPE-2026-0001" }], total: [{ count: 1 }] }];
      }
      return [{ enrollmentId: "LPE-2026-0001" }];
    };

    const stats = await enrollmentRepository.getLaunchpadEnrollmentStats();
    assert.strictEqual(stats.totalCandidates, 3);

    LaunchpadEnrollment.aggregate = async () => [];
    const emptyStats = await enrollmentRepository.getLaunchpadEnrollmentStats();
    assert.strictEqual(emptyStats.onboardedLaunchpad, 0);

    LaunchpadEnrollment.aggregate = async () => [
      { data: [{ enrollmentId: "LPE-2026-0001" }], total: [{ count: 1 }] },
    ];
    const listRes = await enrollmentRepository.getLaunchpadEnrollments({
      page: 1,
      limit: 10,
      search: "Aarav",
      status: "ONGOING",
      companyId: String(validObjId),
      sortBy: "createdAt",
      sortOrder: "asc",
    });
    assert.strictEqual(listRes.pagination.total, 1);

    LaunchpadEnrollment.aggregate = async () => [{ enrollmentId: "LPE-2026-0001" }];
    const byCode = await enrollmentRepository.findLaunchpadEnrollmentById("LPE-2026-0001");
    assert.strictEqual(byCode.enrollmentId, "LPE-2026-0001");

    LaunchpadEnrollment.aggregate = async () => [];
    const byObj = await enrollmentRepository.findLaunchpadEnrollmentById(String(validObjId));
    assert.strictEqual(byObj, null);

    let capturedQuery = null;
    LaunchpadEnrollment.findOne = async (q) => {
      capturedQuery = q;
      return { enrollmentId: "LPE-2026-0001" };
    };
    await enrollmentRepository.findLaunchpadEnrollmentDocById("LPE-2026-0001");
    assert.deepStrictEqual(capturedQuery, { enrollmentId: "LPE-2026-0001" });
    await enrollmentRepository.findLaunchpadEnrollmentDocById(String(validObjId));
    assert.ok(Array.isArray(capturedQuery.$or));

    LaunchpadEnrollment.findOneAndUpdate = async (_q, update) => update.$set;
    const appUpdate = await enrollmentRepository.updateLaunchpadEnrollmentStatusByApplicationId(
      validObjId,
      { status: "REJECTED", rejectionReason: "Deferred" }
    );
    assert.strictEqual(appUpdate.status, "REJECTED");

    LaunchpadEnrollment.findByIdAndUpdate = async (_id, update) => update.$set;
    const idUpdate = await enrollmentRepository.updateLaunchpadEnrollmentById(validObjId, {
      status: "COMPLETED",
    });
    assert.strictEqual(idUpdate.status, "COMPLETED");
  } finally {
    LaunchpadEnrollment.aggregate = origAgg;
    LaunchpadEnrollment.findOne = origFindOne;
    LaunchpadEnrollment.findOneAndUpdate = origFindOneAndUpdate;
    LaunchpadEnrollment.findByIdAndUpdate = origFindByIdAndUpdate;
  }
});

test("enrollment-management Launchpad service & validation error paths", async () => {
  const origFindAppById = enrollmentRepository.findApplicationById;
  const origUpdateReview = enrollmentRepository.updateApplicationReviewStatus;
  const origStatusByApp = enrollmentRepository.updateLaunchpadEnrollmentStatusByApplicationId;
  const origFindDoc = enrollmentRepository.findLaunchpadEnrollmentDocById;
  const origFindById = enrollmentRepository.findLaunchpadEnrollmentById;
  const origUpdateById = enrollmentRepository.updateLaunchpadEnrollmentById;

  try {
    const appId = new mongoose.Types.ObjectId();
    enrollmentRepository.findApplicationById = async () => ({
      _id: appId,
      applicationStatus: "SUBMITTED",
    });
    enrollmentRepository.updateApplicationReviewStatus = async () => ({
      _id: appId,
      reviewStatus: "REJECTED",
    });
    let syncedRejection = null;
    enrollmentRepository.updateLaunchpadEnrollmentStatusByApplicationId = async (_id, set) => {
      syncedRejection = set;
      return set;
    };

    await updateLaunchpadApplicationReviewStatus(String(appId), "REJECTED", "Not eligible");
    assert.strictEqual(syncedRejection.status, "REJECTED");
    assert.strictEqual(syncedRejection.rejectionReason, "Not eligible");

    await assert.rejects(() => updateLaunchpadEnrollmentStatus("", { status: "ONGOING" }), /Enrollment ID is required/i);

    enrollmentRepository.findLaunchpadEnrollmentDocById = async () => null;
    await assert.rejects(() => updateLaunchpadEnrollmentStatus("LPE-MISSING", { status: "ONGOING" }), /not found/i);

    const portalId = new mongoose.Types.ObjectId();
    const offlineId = new mongoose.Types.ObjectId();
    const doc = {
      _id: new mongoose.Types.ObjectId(),
      enrollmentId: "LPE-2026-0099",
      applicationId: appId,
      status: "PENDING",
      totalFee: 120000,
      startDate: null,
      completedAt: null,
      payments: [
        { _id: portalId, amount: 1000, mode: "Portal Online", isOffline: false },
        { _id: offlineId, amount: 20000, mode: "Cash", account: "Cash Counter", verification: "Verified — Receipt confirmed", isOffline: true },
      ],
      async save() {
        return this;
      },
    };
    enrollmentRepository.findLaunchpadEnrollmentDocById = async () => doc;
    enrollmentRepository.findLaunchpadEnrollmentById = async () => ({
      enrollmentId: doc.enrollmentId,
      status: doc.status,
      totalFee: doc.totalFee,
      payments: doc.payments,
      createdAt: new Date("2026-11-26"),
    });
    enrollmentRepository.updateLaunchpadEnrollmentById = async (_id, set) => {
      Object.assign(doc, set);
      return doc;
    };

    // Lifecycle transitions: ONGOING, REJECTED, COMPLETED, PENDING
    await updateLaunchpadEnrollmentStatus("LPE-2026-0099", { status: "ONGOING" });
    assert.strictEqual(doc.status, "ONGOING");
    await updateLaunchpadEnrollmentStatus("LPE-2026-0099", { status: "REJECTED", rejectionReason: "Test" });
    assert.strictEqual(doc.status, "REJECTED");
    await assert.rejects(() => recordLaunchpadOfflinePayment("LPE-2026-0099", { amount: 1000, date: "2026-11-30", mode: "Cash", account: "Cash Counter" }), /rejected enrollment/i);

    await assert.rejects(() => updateLaunchpadEnrollmentStatus("LPE-2026-0099", { status: "COMPLETED" }), /Remaining Due is greater than 0/i);

    const extraPaymentId = new mongoose.Types.ObjectId();
    doc.payments.push({ _id: extraPaymentId, amount: 99000, mode: "Cash", account: "Cash Counter", verification: "Verified — Receipt confirmed", isOffline: true });
    await updateLaunchpadEnrollmentStatus("LPE-2026-0099", { status: "COMPLETED" });
    assert.ok(doc.completedAt instanceof Date);
    doc.payments.pop();

    await updateLaunchpadEnrollmentStatus("LPE-2026-0099", { status: "PENDING" });
    assert.strictEqual(doc.completedAt, null);
    await assert.rejects(() => recordLaunchpadOfflinePayment("LPE-2026-0099", { amount: 1000, date: "2026-11-30", mode: "Cash", account: "Cash Counter" }), /approved before recording/i);

    doc.status = "ONGOING";
    await assert.rejects(() => recordLaunchpadOfflinePayment("LPE-2026-0099", { amount: -5, date: "2026-11-30", mode: "Cash", account: "Cash Counter" }), /greater than 0/i);
    await assert.rejects(() => recordLaunchpadOfflinePayment("LPE-2026-0099", { amount: 1000, date: "bad-date", mode: "Cash", account: "Cash Counter" }), /Invalid payment date/i);

    await assert.rejects(() => updateLaunchpadOfflinePayment("LPE-2026-0099", "", {}), /Payment ID is required/i);
    await assert.rejects(() => updateLaunchpadOfflinePayment("LPE-2026-0099", String(new mongoose.Types.ObjectId()), {}), /Payment record not found/i);
    await assert.rejects(() => updateLaunchpadOfflinePayment("LPE-2026-0099", String(portalId), { amount: 1000, date: "2026-11-30", mode: "Cash", account: "Cash Counter" }), /cannot be modified/i);
    await assert.rejects(() => updateLaunchpadOfflinePayment("LPE-2026-0099", String(offlineId), { amount: 200000, date: "2026-11-30", mode: "Cash", account: "Cash Counter" }), /cannot exceed remaining balance/i);
    await assert.rejects(() => deleteLaunchpadOfflinePayment("LPE-2026-0099", String(portalId)), /cannot be deleted/i);
  } finally {
    enrollmentRepository.findApplicationById = origFindAppById;
    enrollmentRepository.updateApplicationReviewStatus = origUpdateReview;
    enrollmentRepository.updateLaunchpadEnrollmentStatusByApplicationId = origStatusByApp;
    enrollmentRepository.findLaunchpadEnrollmentDocById = origFindDoc;
    enrollmentRepository.findLaunchpadEnrollmentById = origFindById;
    enrollmentRepository.updateLaunchpadEnrollmentById = origUpdateById;
  }
});

test("enrollment-management validation schemas and routes expose Launchpad status and payment endpoints", () => {
  const reviewOk = reviewApplicationSchema.parse({
    reviewStatus: "REJECTED",
    rejectionReason: "Incomplete docs",
  });
  assert.strictEqual(reviewOk.reviewStatus, "REJECTED");

  const statusOk = updateLaunchpadStatusSchema.parse({
    status: "ONBOARDED",
  });
  assert.strictEqual(statusOk.status, "ONBOARDED");

  const payOk = recordLaunchpadPaymentSchema.parse({
    amount: "50000",
    date: "2026-11-30",
    mode: "UPI / QR",
    account: "Company UPI",
    verification: "Verified — Receipt confirmed",
    reference: "UTR123",
  });
  assert.strictEqual(payOk.amount, 50000);
  assert.ok(updateLaunchpadPaymentSchema);

  const routePaths = enrollmentRoutes.stack
    .filter((layer) => layer.route)
    .map((layer) => `${Object.keys(layer.route.methods).join(",").toUpperCase()} ${layer.route.path}`);

  assert.ok(routePaths.includes("PATCH /corporate-launchpad/:enrollmentId/status"));
  assert.ok(routePaths.includes("POST /corporate-launchpad/:enrollmentId/payments"));
  assert.ok(routePaths.includes("PATCH /corporate-launchpad/:enrollmentId/payments/:paymentId"));
  assert.ok(routePaths.includes("DELETE /corporate-launchpad/:enrollmentId/payments/:paymentId"));
});

test("Corporate Launchpad list and profile pipelines and enrichLaunchpadEnrollment include studentId alongside enrollmentId", async () => {
  const origAggregate = LaunchpadEnrollment.aggregate;

  try {
    const capturedPipelines = [];
    LaunchpadEnrollment.aggregate = async (pipeline) => {
      capturedPipelines.push(pipeline);
      if (pipeline.some((stage) => stage.$facet)) {
        return [
          {
            data: [
              {
                _id: new mongoose.Types.ObjectId(),
                enrollmentId: "LPE-2026-0008",
                studentId: "HS-STU-0042",
                candidate: { _id: new mongoose.Types.ObjectId(), studentId: "HS-STU-0042" },
              },
            ],
            total: [{ count: 1 }],
          },
        ];
      }
      return [
        {
          _id: new mongoose.Types.ObjectId(),
          enrollmentId: "LPE-2026-0008",
          studentId: "HS-STU-0042",
          candidate: { _id: new mongoose.Types.ObjectId(), studentId: "HS-STU-0042" },
        },
      ];
    };

    const listRes = await enrollmentRepository.getLaunchpadEnrollments({
      page: 1,
      limit: 10,
      search: "HS-STU",
      sortBy: "createdAt",
      sortOrder: "desc",
    });

    const listSearchMatch = capturedPipelines[0].find((s) => s.$match && s.$match.$or);
    assert.ok(
      listSearchMatch.$match.$or.some((clause) => Object.hasOwn(clause, "user.studentId")),
      "list search should include user.studentId",
    );
    const listProject = capturedPipelines[0]
      .find((s) => s.$facet)
      .$facet.data.find((s) => s.$project).$project;
    assert.ok(listProject.studentId, "list projection should include top-level studentId");
    assert.ok(listProject.candidate.studentId, "list projection should include candidate.studentId");
    assert.strictEqual(listRes.enrollments[0].studentId, "HS-STU-0042");

    const profileRes = await enrollmentRepository.findLaunchpadEnrollmentById("LPE-2026-0008");
    const profileProject = capturedPipelines[1].find((s) => s.$project).$project;
    assert.ok(profileProject.studentId, "profile projection should include top-level studentId");
    assert.ok(profileProject.candidate.studentId, "profile projection should include candidate.studentId");
    assert.strictEqual(profileRes.studentId, "HS-STU-0042");

    const fromCandidateFallback = enrichLaunchpadEnrollment({
      enrollmentId: "LPE-2026-0009",
      candidate: { _id: "c1", uniqueId: "HS-STU-0099" },
    });
    assert.strictEqual(fromCandidateFallback.studentId, "HS-STU-0099");
    assert.strictEqual(fromCandidateFallback.candidate.studentId, "HS-STU-0099");
  } finally {
    LaunchpadEnrollment.aggregate = origAggregate;
  }
});

test("Corporate Launchpad saves immutable per-enrollment commitment & registrationStartDate snapshots and isolates existing/legacy records", async () => {
  const origFindOrder = paymentRepository.findPaymentByOrderId;
  const origVerify = paymentService.verifyPayment;
  const origCandFindOne = Candidate.findOne;
  const origCandFindById = Candidate.findById;
  const origAppFindOne = CorporateLaunchpadApplication.findOne;
  const origAppUpdateOne = CorporateLaunchpadApplication.updateOne;
  const origAppInsertOne = CorporateLaunchpadApplication.collection.insertOne;
  const origAppFindById = CorporateLaunchpadApplication.findById;
  const origEnrollFindOne = LaunchpadEnrollment.findOne;
  const origEnrollCreate = LaunchpadEnrollment.create;
  const origCounterUpdate = LaunchpadEnrollmentCounter.findOneAndUpdate;
  const origPricingFindOne = PricingModel.findOne;
  const origFindSuccess = paymentRepository.findSuccessfulPayment;
  const origAgg = LaunchpadEnrollment.aggregate;
  const origFindDoc = enrollmentRepository.findLaunchpadEnrollmentDocById;
  const origFindById = enrollmentRepository.findLaunchpadEnrollmentById;
  const origUpdateById = enrollmentRepository.updateLaunchpadEnrollmentById;
  const origUpdateReview = enrollmentRepository.updateApplicationReviewStatus;
  const origSendEmail = enrollmentEmailService.sendEnrollmentConfirmationSafely;

  try {
    enrollmentEmailService.sendEnrollmentConfirmationSafely = async () => {};
    paymentRepository.findSuccessfulPayment = async () => null;

    let currentCommitment = 30;
    PricingModel.findOne = () => ({
      lean: async () => ({
        key: "CAREER_LAUNCHPAD",
        price: 120000,
        registrationCharge: 1000,
        currency: "INR",
        deploymentCommitment: currentCommitment,
      }),
    });

    const userA = new mongoose.Types.ObjectId();
    const candA = new mongoose.Types.ObjectId();
    const appA = new mongoose.Types.ObjectId();
    const payDateA = new Date("2026-12-01T09:15:00.000Z");

    const enrollmentsStore = new Map();
    let seqCounter = 10;

    Candidate.findOne = async (q) => ({
      _id: String(q.userId) === String(userA) ? candA : new mongoose.Types.ObjectId(),
      userId: q.userId,
    });
    Candidate.findById = () => ({
      select: () => ({
        lean: async () => null,
      }),
    });

    const quoteA = await corporateLaunchpadPaymentService.getPaymentQuote(userA);
    assert.strictEqual(quoteA.deploymentCommitment, 30);

    CorporateLaunchpadApplication.findOne = async ({ candidateId }) =>
      String(candidateId) === String(candA) ? null : { _id: new mongoose.Types.ObjectId(), candidateId, applicationStatus: "SUBMITTED" };
    CorporateLaunchpadApplication.collection.insertOne = async () => ({ insertedId: appA });
    CorporateLaunchpadApplication.findById = async () => ({
      _id: appA,
      candidateId: candA,
      applicationStatus: "SUBMITTED",
    });

    LaunchpadEnrollmentCounter.findOneAndUpdate = async () => ({ sequence: ++seqCounter });
    LaunchpadEnrollment.findOne = async ({ applicationId }) =>
      enrollmentsStore.get(String(applicationId)) || null;
    LaunchpadEnrollment.create = async (data) => {
      const saved = { ...data, _id: new mongoose.Types.ObjectId(), createdAt: data.createdAt || new Date() };
      enrollmentsStore.set(String(data.applicationId), saved);
      return saved;
    };

    // Student A registers when admin pricing = 30 days
    paymentRepository.findPaymentByOrderId = async () => ({
      userId: userA,
      moduleType: PAYMENT_MODULES.CORPORATE_LAUNCHPAD,
      paymentStatus: PAYMENT_STATUSES.PENDING,
      razorpayOrderId: "order_A",
      amount: 1000,
    });
    paymentService.verifyPayment = async () => ({
      paymentStatus: PAYMENT_STATUSES.SUCCESS,
      razorpayOrderId: "order_A",
      razorpayPaymentId: "pay_A",
      paymentDate: payDateA,
      amount: 1000,
      createdAt: new Date("2026-11-30T00:00:00.000Z"),
    });

    await corporateLaunchpadPaymentService.verifyPayment(userA, {
      razorpay_order_id: "order_A",
      razorpay_payment_id: "pay_A",
      razorpay_signature: "sig_A",
    });

    const enrollA = enrollmentsStore.get(String(appA));
    assert.strictEqual(enrollA.deploymentCommitmentDays, 30);
    assert.strictEqual(enrollA.timeCycleMode, "SNAPSHOT");
    assert.strictEqual(new Date(enrollA.registrationStartDate).toISOString(), payDateA.toISOString());

    // Admin updates global setting to 60 days; Student B registers without paymentDate -> uses createdAt
    currentCommitment = 60;
    const quoteB = await corporateLaunchpadPaymentService.getPaymentQuote(new mongoose.Types.ObjectId());
    assert.strictEqual(quoteB.deploymentCommitment, 60);

    const userB = new mongoose.Types.ObjectId();
    const candB = new mongoose.Types.ObjectId();
    const appB = new mongoose.Types.ObjectId();
    Candidate.findOne = async () => ({ _id: candB, userId: userB });
    CorporateLaunchpadApplication.findOne = async () => ({ _id: appB, candidateId: candB, applicationStatus: "SUBMITTED" });
    paymentRepository.findPaymentByOrderId = async () => ({
      userId: userB,
      moduleType: PAYMENT_MODULES.CORPORATE_LAUNCHPAD,
      paymentStatus: PAYMENT_STATUSES.PENDING,
      razorpayOrderId: "order_B",
      amount: 1000,
    });
    paymentService.verifyPayment = async () => ({
      paymentStatus: PAYMENT_STATUSES.SUCCESS,
      razorpayOrderId: "order_B",
      razorpayPaymentId: "pay_B",
      paymentDate: null,
      amount: 1000,
      createdAt: new Date("2026-12-05T00:00:00.000Z"),
    });

    await corporateLaunchpadPaymentService.verifyPayment(userB, {
      razorpay_order_id: "order_B",
      razorpay_payment_id: "pay_B",
      razorpay_signature: "sig_B",
    });

    const enrollB = enrollmentsStore.get(String(appB));
    assert.strictEqual(enrollB.deploymentCommitmentDays, 60);
    assert.strictEqual(enrollB.timeCycleMode, "SNAPSHOT");
    assert.strictEqual(
      new Date(enrollB.registrationStartDate).toISOString(),
      new Date(enrollB.createdAt).toISOString()
    );
    assert.strictEqual(enrollA.deploymentCommitmentDays, 30, "Student A must retain 30-day snapshot");

    // Admin updates global setting to 120 days + duplicate verification retry for Student A must NOT alter snapshot
    currentCommitment = 120;
    Candidate.findOne = async () => ({ _id: candA, userId: userA });
    CorporateLaunchpadApplication.findOne = async () => ({ _id: appA, candidateId: candA, applicationStatus: "SUBMITTED" });
    paymentRepository.findPaymentByOrderId = async () => ({
      userId: userA,
      moduleType: PAYMENT_MODULES.CORPORATE_LAUNCHPAD,
      paymentStatus: PAYMENT_STATUSES.SUCCESS,
      razorpayOrderId: "order_A",
      razorpayPaymentId: "pay_A",
      paymentDate: new Date("2026-12-10T00:00:00.000Z"),
    });

    await corporateLaunchpadPaymentService.verifyPayment(userA, {
      razorpay_order_id: "order_A",
      razorpay_payment_id: "pay_A",
      razorpay_signature: "sig_A",
    });

    assert.strictEqual(enrollA.deploymentCommitmentDays, 30);
    assert.strictEqual(new Date(enrollA.registrationStartDate).toISOString(), payDateA.toISOString());
    assert.strictEqual(enrollB.deploymentCommitmentDays, 60);

    // Status transitions (ONGOING, COMPLETED, ONBOARDED, PENDING) and offline payments never overwrite snapshot fields
    const docA = {
      ...enrollA,
      payments: [{ _id: new mongoose.Types.ObjectId(), amount: 1000, isOffline: false }],
      async save() { return this; },
    };
    enrollmentRepository.findLaunchpadEnrollmentDocById = async () => docA;
    enrollmentRepository.updateLaunchpadEnrollmentById = async (_id, set) => {
      Object.assign(docA, set);
      return docA;
    };
    enrollmentRepository.updateApplicationReviewStatus = async () => ({ _id: appA, reviewStatus: "ACCEPTED" });
    enrollmentRepository.findLaunchpadEnrollmentById = async () => ({ ...docA });

    await updateLaunchpadEnrollmentStatus(docA.enrollmentId, { status: "ONGOING" });
    await recordLaunchpadOfflinePayment(docA.enrollmentId, {
      amount: 119000,
      date: "2026-12-12",
      mode: "UPI / QR",
      account: "Company UPI",
    });
    await updateLaunchpadEnrollmentStatus(docA.enrollmentId, { status: "ONBOARDED" });

    assert.strictEqual(docA.deploymentCommitmentDays, 30);
    assert.strictEqual(docA.timeCycleMode, "SNAPSHOT");
    assert.strictEqual(new Date(docA.registrationStartDate).toISOString(), payDateA.toISOString());

    // Repository projections include snapshot metadata while keeping legacy records unchanged
    enrollmentRepository.findLaunchpadEnrollmentById = origFindById;
    const capturedPipelines = [];
    LaunchpadEnrollment.aggregate = async (pipeline) => {
      capturedPipelines.push(pipeline);
      if (pipeline.some((stage) => stage.$facet)) {
        return [{ data: [docA], total: [{ count: 1 }] }];
      }
      return [docA];
    };
    await enrollmentRepository.getLaunchpadEnrollments({ page: 1, limit: 10, sortBy: "createdAt", sortOrder: "desc" });
    await enrollmentRepository.findLaunchpadEnrollmentById(docA.enrollmentId);
    const listProject = capturedPipelines[0].find((s) => s.$facet).$facet.data.find((s) => s.$project).$project;
    const detailProject = capturedPipelines[1].find((s) => s.$project).$project;
    assert.strictEqual(listProject.deploymentCommitmentDays, 1);
    assert.strictEqual(listProject.registrationStartDate, 1);
    assert.strictEqual(listProject.timeCycleMode, 1);
    assert.strictEqual(detailProject.deploymentCommitmentDays, 1);
    assert.strictEqual(detailProject.registrationStartDate, 1);
    assert.strictEqual(detailProject.timeCycleMode, 1);

    // Legacy enrollment without snapshot fields stays untagged by enrichLaunchpadEnrollment
    const legacyEnriched = enrichLaunchpadEnrollment({
      enrollmentId: "LPE-2026-0001",
      status: "ONGOING",
      startDate: "2026-11-26T00:00:00.000Z",
      createdAt: "2026-11-25T00:00:00.000Z",
      payments: [],
    });
    assert.strictEqual(legacyEnriched.deploymentCommitmentDays, undefined);
    assert.strictEqual(legacyEnriched.registrationStartDate, undefined);
    assert.strictEqual(legacyEnriched.timeCycleMode, undefined);
  } finally {
    paymentRepository.findPaymentByOrderId = origFindOrder;
    paymentService.verifyPayment = origVerify;
    Candidate.findOne = origCandFindOne;
    Candidate.findById = origCandFindById;
    CorporateLaunchpadApplication.findOne = origAppFindOne;
    CorporateLaunchpadApplication.updateOne = origAppUpdateOne;
    CorporateLaunchpadApplication.collection.insertOne = origAppInsertOne;
    CorporateLaunchpadApplication.findById = origAppFindById;
    LaunchpadEnrollment.findOne = origEnrollFindOne;
    LaunchpadEnrollment.create = origEnrollCreate;
    LaunchpadEnrollmentCounter.findOneAndUpdate = origCounterUpdate;
    PricingModel.findOne = origPricingFindOne;
    paymentRepository.findSuccessfulPayment = origFindSuccess;
    LaunchpadEnrollment.aggregate = origAgg;
    enrollmentRepository.findLaunchpadEnrollmentDocById = origFindDoc;
    enrollmentRepository.findLaunchpadEnrollmentById = origFindById;
    enrollmentRepository.updateLaunchpadEnrollmentById = origUpdateById;
    enrollmentRepository.updateApplicationReviewStatus = origUpdateReview;
    enrollmentEmailService.sendEnrollmentConfirmationSafely = origSendEmail;
  }
});
