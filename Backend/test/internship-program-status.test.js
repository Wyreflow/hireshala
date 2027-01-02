import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import http from "node:http";

process.env.SKIP_DB_CONNECTION = "true";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret";
process.env.RAZORPAY_KEY_ID = "rzp_test_key";
process.env.RAZORPAY_KEY_SECRET = "rzp_test_secret";

const { default: internshipProgramPaymentService } = await import(
  "../src/modules/premium/services/internshipProgramPayment.service.js"
);
const { default: premiumRoutes } = await import(
  "../src/modules/premium/routes/premium.routes.js"
);
const { default: errorHandler } = await import(
  "../src/middlewares/errorHandler.middleware.js"
);
const { default: Candidate } = await import(
  "../src/modules/candidate/models/candidate.model.js"
);
const { default: PricingModel } = await import(
  "../src/modules/admin/content-management/models/pricing-model.model.js"
);
const { default: InternshipEnrollment } = await import(
  "../src/modules/admin/enrollment-management/models/internship-enrollment.model.js"
);
const { default: paymentRepository } = await import(
  "../src/modules/payment/repositories/payment.repository.js"
);
const { default: paymentService } = await import(
  "../src/modules/payment/services/payment.service.js"
);

const USER_ID = "64b000000000000000000001";
const CANDIDATE_ID = "64b0000000000000000000c1";
const ENROLLMENT_ID = "64b0000000000000000000e1";

const thenable = (value) => ({
  then: (resolve, reject) => Promise.resolve(value).then(resolve, reject),
  populate() {
    return this;
  },
  select() {
    return this;
  },
  lean() {
    return Promise.resolve(value);
  },
});

const originals = {
  candidateFindOne: Candidate.findOne,
  pricingFindOne: PricingModel.findOne,
  enrollmentFindOneAndUpdate: InternshipEnrollment.findOneAndUpdate,
  enrollmentFindOne: InternshipEnrollment.findOne,
  findSuccessfulPayment: paymentRepository.findSuccessfulPayment,
  findPaymentByOrderId: paymentRepository.findPaymentByOrderId,
  verifyPayment: paymentService.verifyPayment,
  createPaymentOrder: paymentService.createPaymentOrder,
};

const restore = () => {
  Candidate.findOne = originals.candidateFindOne;
  PricingModel.findOne = originals.pricingFindOne;
  InternshipEnrollment.findOneAndUpdate = originals.enrollmentFindOneAndUpdate;
  InternshipEnrollment.findOne = originals.enrollmentFindOne;
  paymentRepository.findSuccessfulPayment = originals.findSuccessfulPayment;
  paymentRepository.findPaymentByOrderId = originals.findPaymentByOrderId;
  paymentService.verifyPayment = originals.verifyPayment;
  paymentService.createPaymentOrder = originals.createPaymentOrder;
};

const makeSuccessPayment = (overrides = {}) => ({
  _id: "64b0000000000000000000p1",
  userId: USER_ID,
  moduleType: "InternshipProgram",
  referenceId: CANDIDATE_ID,
  amount: 10000,
  currency: "INR",
  paymentStatus: "SUCCESS",
  razorpayOrderId: "order_123",
  razorpayPaymentId: "pay_123",
  paymentDate: new Date("2026-12-01T00:00:00.000Z"),
  selectedProfile: "Full-Stack Developer",
  selectedCandidateType: "Student",
  ...overrides,
});

const makeEnrollment = (overrides = {}) => ({
  _id: ENROLLMENT_ID,
  candidateId: CANDIDATE_ID,
  status: "PENDING",
  timeCycle: 0,
  createdAt: new Date("2026-12-01T00:00:00.000Z"),
  ...overrides,
});

const setupMocks = ({
  candidate = { _id: CANDIDATE_ID, userId: USER_ID },
  payment = makeSuccessPayment(),
  enrollment = makeEnrollment(),
  pricing = { name: "Premium Internship Program", price: 12000, currency: "INR", selectionTimeline: 100 },
} = {}) => {
  Candidate.findOne = () => thenable(candidate);
  paymentRepository.findSuccessfulPayment = async () => payment;
  InternshipEnrollment.findOneAndUpdate = async () => ({
    value: enrollment,
    lastErrorObject: { updatedExisting: true },
  });
  PricingModel.findOne = () => thenable(pricing);
};

test("status: missing candidate throws 404", async (t) => {
  t.after(restore);
  setupMocks({ candidate: null });
  await assert.rejects(
    internshipProgramPaymentService.getInternshipProgramStatus(USER_ID),
    (err) => err.statusCode === 404
  );
});

test("status: no successful payment returns enrolled=false and never creates enrollment", async (t) => {
  t.after(restore);
  let upsertCalled = false;
  setupMocks({ payment: null });
  InternshipEnrollment.findOneAndUpdate = async () => {
    upsertCalled = true;
    return { value: makeEnrollment() };
  };

  const res = await internshipProgramPaymentService.getInternshipProgramStatus(USER_ID);
  assert.deepEqual(res, { enrolled: false });
  assert.equal(upsertCalled, false);
});

test("status: successful payment with missing enrollment self-heals without creating a second payment/order", async (t) => {
  t.after(restore);
  let upsertCalls = 0;
  let createOrderCalls = 0;
  setupMocks();
  InternshipEnrollment.findOneAndUpdate = async () => {
    upsertCalls += 1;
    return {
      value: makeEnrollment({ enrolledDurationDays: 30 }),
      lastErrorObject: { upserted: CANDIDATE_ID },
    };
  };
  paymentService.createPaymentOrder = async () => {
    createOrderCalls += 1;
    return { id: "should_not_create" };
  };

  const now = new Date("2026-12-06T00:00:00.000Z");
  const res = await internshipProgramPaymentService.getInternshipProgramStatus(USER_ID, now);

  assert.equal(upsertCalls, 1);
  assert.equal(createOrderCalls, 0);
  assert.equal(res.enrolled, true);
  assert.equal(res.enrollmentId, "INT-2026-0000E1");
  assert.equal(res.selectedRole, "Full-Stack Developer");
  assert.equal(res.selectedCandidateType, "Student");
  assert.equal(res.daysPassed, 5);
  assert.equal(res.remainingDays, 25);
  assert.equal(res.currentProgramFee, 12000);
  assert.equal(res.amount, 10000);
  assert.equal(res.isExpired, false);
});

test("status: existing enrollments preserve their configured commitment timeline", async (t) => {
  t.after(restore);
  const now = new Date("2026-12-15T00:00:00.000Z");

  setupMocks({
    enrollment: makeEnrollment({ enrolledDurationDays: 30 }),
    payment: makeSuccessPayment({ paymentDate: new Date("2026-12-10T00:00:00.000Z") }),
    pricing: { name: "Premium Internship Program", selectionTimeline: 30 },
  });
  const existingThirtyDayEnrollment =
    await internshipProgramPaymentService.getInternshipProgramStatus(USER_ID, now);
  assert.equal(existingThirtyDayEnrollment.commitmentDays, 30);
  assert.equal(existingThirtyDayEnrollment.daysPassed, 5);
  assert.equal(existingThirtyDayEnrollment.remainingDays, 25);
  assert.equal(existingThirtyDayEnrollment.selectionDeadline, "2027-01-09T00:00:00.000Z");

  setupMocks({
    enrollment: makeEnrollment({ enrolledDurationDays: 45 }),
    payment: makeSuccessPayment({ paymentDate: new Date("2026-11-20T00:00:00.000Z") }),
    pricing: { name: "Premium Internship Program", selectionTimeline: 45 },
  });
  const existingFortyFiveDayEnrollment =
    await internshipProgramPaymentService.getInternshipProgramStatus(USER_ID, now);
  assert.equal(existingFortyFiveDayEnrollment.commitmentDays, 45);
  assert.equal(existingFortyFiveDayEnrollment.daysPassed, 25);
  assert.equal(existingFortyFiveDayEnrollment.remainingDays, 20);
  assert.equal(existingFortyFiveDayEnrollment.selectionDeadline, "2027-01-04T00:00:00.000Z");
});

test("status: supports all enrollment statuses and expired timeline handling", async (t) => {
  t.after(restore);
  const now = new Date("2027-02-01T00:00:00.000Z");

  const expectedLabels = {
    PENDING: "Waiting List",
    SELECTED: "Selected",
    REFUND: "Refund",
    ONGOING: "Ongoing",
    RUNNING: "Running",
    COMPLETED: "Completed",
  };

  for (const [status, label] of Object.entries(expectedLabels)) {
    setupMocks({
      enrollment: makeEnrollment({ status, enrolledDurationDays: 30 }),
      payment: makeSuccessPayment({ paymentDate: new Date("2026-12-01T00:00:00.000Z") }),
    });
    const res = await internshipProgramPaymentService.getInternshipProgramStatus(USER_ID, now);
    assert.equal(res.status, status);
    assert.equal(res.statusLabel, label);
    assert.equal(res.daysPassed, 30);
    assert.equal(res.remainingDays, 0);
    assert.equal(
      res.isExpired,
      !["SELECTED", "COMPLETED", "REFUND"].includes(status)
    );
  }
});

test("status: repeated status requests are deterministic and handle duplicate key conflict safely", async (t) => {
  t.after(restore);
  setupMocks();
  InternshipEnrollment.findOneAndUpdate = async () => {
    const err = new Error("dup");
    err.code = 11000;
    throw err;
  };
  InternshipEnrollment.findOne = async () => makeEnrollment();

  const now = new Date("2026-12-10T00:00:00.000Z");
  const first = await internshipProgramPaymentService.getInternshipProgramStatus(USER_ID, now);
  const second = await internshipProgramPaymentService.getInternshipProgramStatus(USER_ID, now);

  assert.deepEqual(first, second);
  assert.equal(first.enrollmentId, "INT-2026-0000E1");
});

test("status: preserves recorded timelines and falls back to pricing timeline for legacy enrollments", async (t) => {
  t.after(restore);
  const now = new Date("2026-12-11T00:00:00.000Z");

  // Existing snapshots shorter than 100 days are preserved without clamping.
  setupMocks({
    enrollment: makeEnrollment({ enrolledDurationDays: 65 }),
    payment: makeSuccessPayment({ paymentDate: new Date("2026-12-01T00:00:00.000Z") }),
    pricing: { name: "Premium Internship Program", selectionTimeline: 100 },
  });
  const preserved = await internshipProgramPaymentService.getInternshipProgramStatus(USER_ID, now);
  assert.equal(preserved.commitmentDays, 65);
  assert.equal(preserved.daysPassed, 10);
  assert.equal(preserved.remainingDays, 55);

  // Legacy enrollments without a duration snapshot fall back to Pricing Management selectionTimeline.
  setupMocks({
    enrollment: makeEnrollment({ enrolledDurationDays: null }),
    payment: makeSuccessPayment({ paymentDate: new Date("2026-12-01T00:00:00.000Z") }),
    pricing: { name: "Premium Internship Program", selectionTimeline: 45 },
  });
  const legacy = await internshipProgramPaymentService.getInternshipProgramStatus(USER_ID, now);
  assert.equal(legacy.enrolled, true);
  assert.equal(legacy.commitmentDays, 45);
  assert.equal(legacy.daysPassed, 10);
  assert.equal(legacy.remainingDays, 35);
  assert.equal(legacy.selectionDeadline, "2027-01-15T00:00:00.000Z");
  assert.equal(legacy.isExpired, false);
});

test("verifyPayment: fails with 500 ENROLLMENT_CREATION_FAILED if enrollment persistence fails, then recovers on retry", async (t) => {
  t.after(restore);
  Candidate.findOne = () => thenable({ _id: CANDIDATE_ID, userId: USER_ID });
  paymentRepository.findPaymentByOrderId = async () => ({
    userId: USER_ID,
    moduleType: "InternshipProgram",
    paymentStatus: "PENDING",
    razorpayOrderId: "order_123",
    amount: 10000,
    currency: "INR",
  });
  paymentService.verifyPayment = async () => ({
    paymentStatus: "SUCCESS",
    razorpayOrderId: "order_123",
    razorpayPaymentId: "pay_123",
    amount: 10000,
    currency: "INR",
  });
  InternshipEnrollment.findOneAndUpdate = async () => {
    throw new Error("DB write failed");
  };

  await assert.rejects(
    internshipProgramPaymentService.verifyPayment(USER_ID, {
      razorpay_order_id: "order_123",
      razorpay_payment_id: "pay_123",
      razorpay_signature: "sig_123",
    }),
    (err) => err.statusCode === 500 && err.code === "ENROLLMENT_CREATION_FAILED"
  );

  // Retry after payment is already marked SUCCESS
  paymentRepository.findPaymentByOrderId = async () => makeSuccessPayment();
  InternshipEnrollment.findOneAndUpdate = async () => ({
    value: makeEnrollment(),
    lastErrorObject: { upserted: CANDIDATE_ID },
  });

  const retryRes = await internshipProgramPaymentService.verifyPayment(USER_ID, {
    razorpay_order_id: "order_123",
    razorpay_payment_id: "pay_123",
    razorpay_signature: "sig_123",
  });
  assert.equal(retryRes.paymentStatus, "SUCCESS");
});

test("route: GET /api/v1/premium/internship-program/status rejects unauthenticated requests with 401", async () => {
  const app = express();
  app.use("/api/v1/premium", premiumRoutes);
  app.use(errorHandler);

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();

  try {
    const res = await fetch(
      `http://127.0.0.1:${port}/api/v1/premium/internship-program/status`
    );
    assert.equal(res.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
