import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

process.env.SKIP_DB_CONNECTION = "true";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret";
process.env.RAZORPAY_KEY_ID = "rzp_test_key";
process.env.RAZORPAY_KEY_SECRET = "rzp_test_secret";

const { default: managedPaymentService } = await import("../src/modules/managed-payment/services/managed-payment.service.js");
const { opportunityRefSchema, verifyPaymentSchema } = await import("../src/modules/managed-payment/validations/managed-payment.validation.js");
const { default: paymentService } = await import("../src/modules/payment/services/payment.service.js");
const { default: paymentRepository } = await import("../src/modules/payment/repositories/payment.repository.js");
const { default: applicationRepository } = await import("../src/modules/application/repositories/application.repository.js");
const { PAYMENT_MODULES, PAYMENT_STATUSES } = await import("../src/modules/payment/models/payment.model.js");
const { default: PricingModel } = await import("../src/modules/admin/content-management/models/pricing-model.model.js");
const { default: Job } = await import("../src/modules/job/models/job.model.js");
const { default: Internship } = await import("../src/modules/internship/models/internship.model.js");
const { default: Candidate } = await import("../src/modules/candidate/models/candidate.model.js");

const USER_ID = "64b000000000000000000001";
const OTHER_USER_ID = "64b000000000000000000002";
const JOB_ID = "64b0000000000000000000a1";
const INTERNSHIP_ID = "64b0000000000000000000b1";
const future = () => new Date(Date.now() + 86_400_000);
const past = () => new Date(Date.now() - 86_400_000);

const thenable = (value) => ({ then: (resolve, reject) => Promise.resolve(value).then(resolve, reject), populate() { return this; } });

// Keep originals so every test restores a clean state
const originals = {
  jobFindById: Job.findById,
  internshipFindById: Internship.findById,
  candidateFindOne: Candidate.findOne,
  pricingFindOne: PricingModel.findOne,
  createPaymentOrder: paymentService.createPaymentOrder,
  verifyPayment: paymentService.verifyPayment,
  findPaymentByOrderId: paymentRepository.findPaymentByOrderId,
  findSuccessfulPayment: paymentRepository.findSuccessfulPayment,
  updatePaymentStatus: paymentRepository.updatePaymentStatus,
  findExistingApplication: applicationRepository.findExistingApplication,
};

const restore = () => {
  Job.findById = originals.jobFindById;
  Internship.findById = originals.internshipFindById;
  Candidate.findOne = originals.candidateFindOne;
  PricingModel.findOne = originals.pricingFindOne;
  paymentService.createPaymentOrder = originals.createPaymentOrder;
  paymentService.verifyPayment = originals.verifyPayment;
  paymentRepository.findPaymentByOrderId = originals.findPaymentByOrderId;
  paymentRepository.findSuccessfulPayment = originals.findSuccessfulPayment;
  paymentRepository.updatePaymentStatus = originals.updatePaymentStatus;
  applicationRepository.findExistingApplication = originals.findExistingApplication;
};

const completeCandidate = (overrides = {}) => ({
  _id: "64b0000000000000000000c1",
  userId: USER_ID,
  firstName: "Asha",
  lastName: "Rao",
  personal: {
    gender: "Female",
    contactNumber: "9876543210",
    whatsappNumber: "9876543210",
    currentAddress: {
      addressLine1: "12 MG Road",
      city: "Bengaluru",
      state: "Karnataka",
      pincode: "560001",
    },
    permanentAddress: { sameAsCurrent: true },
  },
  academics: {
    schoolEducation: {
      tenth: { percentageRange: "80-90%" },
      twelfthOrDiploma: { type: "12th", percentageRange: "80-90%" },
    },
    higherEducation: {
      collegeName: "ABC Institute",
      collegeLocation: "Bengaluru",
      degree: "B.Tech",
      branch: "CSE",
      passingYear: 2025,
    },
  },
  experience: {
    workingExperience: "Fresher",
    totalExperience: "Fresher",
    hasInternshipExperience: false,
    hasFullTimeExperience: false,
  },
  preferences: {
    preferredJobTypes: ["Full-Time"],
    preferredLocations: ["Bengaluru"],
    preferredRoles: ["Software Engineer"],
    workMode: ["Hybrid"],
  },
  resume: { url: "https://example.com/resume.pdf" },
  profileCompletionPercentage: 100,
  profileCompleted: true,
  ...overrides,
});

let lastPaidQuery = null;
const setup = ({
  job = { _id: JOB_ID, status: "PUBLISHED", postedByType: "MANAGED_BY_HIRESHALA", applicationEndDate: future() },
  internship = null,
  completion = 100,
  price = 199,
  paid = null,
  application = null,
} = {}) => {
  Job.findById = () => thenable(job);
  Internship.findById = () => thenable(internship);
  Candidate.findOne = () =>
    thenable(
      completion === null
        ? null
        : completion >= 100
          ? completeCandidate({ profileCompletionPercentage: completion, profileCompleted: true })
          : completeCandidate({
              profileCompletionPercentage: completion,
              profileCompleted: false,
              resume: null,
            }),
    );
  PricingModel.findOne = () => ({ lean: async () => (price === null ? null : { price, currency: "INR" }) });
  paymentRepository.findSuccessfulPayment = async (query) => {
    lastPaidQuery = query;
    return paid;
  };
  applicationRepository.findExistingApplication = async () => application;
};

const rejectsWith = async (promise, statusCode, code) => {
  await assert.rejects(promise, (error) => {
    assert.equal(error.statusCode, statusCode, `expected ${statusCode}, got ${error.statusCode}: ${error.message}`);
    if (code) assert.equal(error.code, code);
    return true;
  });
};

const jobRef = { opportunityType: "JOB", opportunityId: JOB_ID };

/* ----------------------------- validation ------------------------------ */

test("opportunity reference validation", () => {
  assert.equal(opportunityRefSchema.safeParse(jobRef).success, true);
  assert.equal(opportunityRefSchema.safeParse({ opportunityType: "OFFER", opportunityId: JOB_ID }).success, false);
  assert.equal(opportunityRefSchema.safeParse({ opportunityType: "JOB", opportunityId: "not-an-id" }).success, false);
  assert.equal(verifyPaymentSchema.safeParse({ razorpay_order_id: "o" }).success, false);
});

/* -------------------------------- quote -------------------------------- */

test("quote: normal opportunity needs no payment", async (t) => {
  t.after(restore);
  setup({ job: { _id: JOB_ID, status: "PUBLISHED", postedByType: "POSTED_DIRECTLY_BY_COMPANY" } });
  assert.deepEqual(await managedPaymentService.getPaymentQuote(USER_ID, jobRef), { paymentRequired: false });
});

test("quote: managed opportunity uses the admin price", async (t) => {
  t.after(restore);
  setup({ price: 349 });
  const quote = await managedPaymentService.getPaymentQuote(USER_ID, jobRef);
  assert.deepEqual(quote, { paymentRequired: true, amount: 349, currency: "INR", alreadyPaid: false, alreadyApplied: false });
});

test("quote: fee not configured returns 503", async (t) => {
  t.after(restore);
  setup({ price: null });
  await rejectsWith(managedPaymentService.getPaymentQuote(USER_ID, jobRef), 503);
});

/* ------------------------------- create order --------------------------- */

test("order: amount comes from pricing, not from the client", async (t) => {
  t.after(restore);
  setup({ price: 199 });
  let received;
  paymentService.createPaymentOrder = async (args) => {
    received = args;
    return { id: "order_123", amount: 19900, currency: "INR" };
  };

  const order = await managedPaymentService.createOrder(USER_ID, { ...jobRef, amount: 1 });

  assert.equal(received.amount, 199);
  assert.equal(received.userId, USER_ID);
  assert.equal(received.moduleType, PAYMENT_MODULES.JOB);
  assert.equal(String(received.referenceId), JOB_ID);
  assert.equal(received.opportunityType, undefined);
  assert.equal(order.id, "order_123");
  assert.equal(order.amount, 19900);
  assert.equal(order.keyId, process.env.RAZORPAY_KEY_ID);
});

test("order: internship works too", async (t) => {
  t.after(restore);
  setup({
    job: null,
    internship: { _id: INTERNSHIP_ID, status: "PUBLISHED", isActive: true, postedByType: "MANAGED_BY_HIRESHALA", applicationDeadline: future() },
  });
  let seen;
  paymentService.createPaymentOrder = async (args) => {
    seen = args;
    return { id: "order_i", amount: 19900, currency: "INR" };
  };
  const order = await managedPaymentService.createOrder(USER_ID, { opportunityType: "INTERNSHIP", opportunityId: INTERNSHIP_ID });
  assert.equal(order.opportunityType, "INTERNSHIP");
  assert.equal(seen.moduleType, PAYMENT_MODULES.INTERNSHIP);
  assert.equal(lastPaidQuery.moduleType, PAYMENT_MODULES.INTERNSHIP);
});

test("order: incomplete profile is blocked with 403 PROFILE_INCOMPLETE before any charge", async (t) => {
  t.after(restore);
  setup({ completion: 40 });
  let called = false;
  paymentService.createPaymentOrder = async () => { called = true; };
  await rejectsWith(managedPaymentService.createOrder(USER_ID, jobRef), 403, "PROFILE_INCOMPLETE");
  assert.equal(called, false);
});

test("order: non-managed opportunity is rejected", async (t) => {
  t.after(restore);
  setup({ job: { _id: JOB_ID, status: "PUBLISHED", postedByType: "POSTED_DIRECTLY_BY_COMPANY" } });
  await rejectsWith(managedPaymentService.createOrder(USER_ID, jobRef), 400);
});

test("order: expired or unpublished opportunity is rejected", async (t) => {
  t.after(restore);
  setup({ job: { _id: JOB_ID, status: "PUBLISHED", postedByType: "MANAGED_BY_HIRESHALA", applicationEndDate: past() } });
  await rejectsWith(managedPaymentService.createOrder(USER_ID, jobRef), 400);
  setup({ job: { _id: JOB_ID, status: "CLOSED", postedByType: "MANAGED_BY_HIRESHALA" } });
  await rejectsWith(managedPaymentService.createOrder(USER_ID, jobRef), 400);
});

test("order: already applied and already paid are rejected with 409", async (t) => {
  t.after(restore);
  setup({ application: { _id: "a1" } });
  await rejectsWith(managedPaymentService.createOrder(USER_ID, jobRef), 409);
  setup({ paid: { _id: "p1" } });
  await rejectsWith(managedPaymentService.createOrder(USER_ID, jobRef), 409, "ALREADY_PAID");
});

test("order: gateway not configured / failing maps to 503 / 502", async (t) => {
  t.after(restore);
  setup();
  paymentService.createPaymentOrder = async () => { throw new Error("Razorpay payment gateway is not configured on this server."); };
  await rejectsWith(managedPaymentService.createOrder(USER_ID, jobRef), 503);
  paymentService.createPaymentOrder = async () => { throw new Error("boom"); };
  await rejectsWith(managedPaymentService.createOrder(USER_ID, jobRef), 502);
});

/* --------------------------------- verify ------------------------------- */

const sign = (orderId, paymentId) =>
  crypto.createHmac("sha256", process.env.RAZORPAY_KEY_SECRET).update(`${orderId}|${paymentId}`).digest("hex");

const pendingPayment = (overrides = {}) => ({
  moduleType: PAYMENT_MODULES.JOB,
  userId: USER_ID,
  referenceId: JOB_ID,
  amount: 199,
  currency: "INR",
  paymentStatus: PAYMENT_STATUSES.PENDING,
  razorpayOrderId: "order_1",
  ...overrides,
});

test("verify: valid signature marks the payment as paid", async (t) => {
  t.after(restore);
  const payload = { razorpay_order_id: "order_1", razorpay_payment_id: "pay_1", razorpay_signature: sign("order_1", "pay_1") };
  paymentRepository.findPaymentByOrderId = async () => pendingPayment();
  paymentRepository.updatePaymentStatus = async (orderId, update) => pendingPayment({ ...update, razorpayOrderId: orderId });

  const result = await managedPaymentService.verifyPayment(USER_ID, payload);
  assert.equal(result.paymentStatus, PAYMENT_STATUSES.SUCCESS);
  assert.equal(result.opportunityType, "JOB");
  assert.equal(result.opportunityId, JOB_ID);
});

test("verify: invalid signature is rejected and marked FAILED", async (t) => {
  t.after(restore);
  let failedUpdate = null;
  paymentRepository.findPaymentByOrderId = async () => pendingPayment();
  paymentRepository.updatePaymentStatus = async (_id, update) => { failedUpdate = update; return pendingPayment(update); };
  await rejectsWith(
    managedPaymentService.verifyPayment(USER_ID, { razorpay_order_id: "order_1", razorpay_payment_id: "pay_1", razorpay_signature: "bad" }),
    400,
    "PAYMENT_VERIFICATION_FAILED",
  );
  assert.equal(failedUpdate.paymentStatus, PAYMENT_STATUSES.FAILED);
});

test("verify: another user's payment, wrong module and unknown order are rejected", async (t) => {
  t.after(restore);
  const payload = { razorpay_order_id: "order_1", razorpay_payment_id: "pay_1", razorpay_signature: sign("order_1", "pay_1") };

  paymentRepository.findPaymentByOrderId = async () => pendingPayment({ userId: OTHER_USER_ID });
  await rejectsWith(managedPaymentService.verifyPayment(USER_ID, payload), 403);

  paymentRepository.findPaymentByOrderId = async () => pendingPayment({ userId: null });
  await rejectsWith(managedPaymentService.verifyPayment(USER_ID, payload), 403);

  paymentRepository.findPaymentByOrderId = async () => pendingPayment({ moduleType: PAYMENT_MODULES.CAREER_GUIDANCE });
  await rejectsWith(managedPaymentService.verifyPayment(USER_ID, payload), 400);

  paymentRepository.findPaymentByOrderId = async () => null;
  await rejectsWith(managedPaymentService.verifyPayment(USER_ID, payload), 404);
});

test("verify: repeated verification of a paid order is idempotent", async (t) => {
  t.after(restore);
  const paid = pendingPayment({ paymentStatus: PAYMENT_STATUSES.SUCCESS, razorpayPaymentId: "pay_1" });
  paymentRepository.findPaymentByOrderId = async () => paid;
  let verifyCalled = false;
  paymentService.verifyPayment = async () => { verifyCalled = true; };

  const result = await managedPaymentService.verifyPayment(USER_ID, {
    razorpay_order_id: "order_1", razorpay_payment_id: "pay_1", razorpay_signature: sign("order_1", "pay_1"),
  });
  assert.equal(result.paymentStatus, PAYMENT_STATUSES.SUCCESS);
  assert.equal(verifyCalled, false);

  await rejectsWith(
    managedPaymentService.verifyPayment(USER_ID, { razorpay_order_id: "order_1", razorpay_payment_id: "pay_OTHER", razorpay_signature: "x" }),
    409,
  );
});

/* ------------------------------ apply gate ------------------------------ */

test("apply gate: managed opportunity without payment returns 402", async (t) => {
  t.after(restore);
  setup({ paid: null });
  await rejectsWith(
    managedPaymentService.assertPaymentCompleted({ userId: USER_ID, applicationType: "JOB", jobId: JOB_ID }),
    402,
    "PAYMENT_REQUIRED",
  );
});

test("apply gate: paid managed opportunity and normal opportunity pass", async (t) => {
  t.after(restore);
  setup({ paid: { _id: "p1" } });
  await assert.doesNotReject(
    managedPaymentService.assertPaymentCompleted({ userId: USER_ID, applicationType: "JOB", jobId: JOB_ID }),
  );

  setup({ job: { _id: JOB_ID, postedByType: "POSTED_DIRECTLY_BY_COMPANY" }, paid: null });
  await assert.doesNotReject(
    managedPaymentService.assertPaymentCompleted({ userId: USER_ID, applicationType: "JOB", jobId: JOB_ID }),
  );

  setup({ job: null });
  await assert.doesNotReject(
    managedPaymentService.assertPaymentCompleted({ userId: USER_ID, applicationType: "JOB", jobId: JOB_ID }),
  );
});