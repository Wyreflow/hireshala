import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret";
process.env.RAZORPAY_KEY_ID = "rzp_test_key";
process.env.RAZORPAY_KEY_SECRET = "rzp_test_secret";

const {
  PREMIUM_REAPPLY_COOLDOWN_DAYS,
  REAPPLY_COOLDOWN_ERROR_CODE,
  evaluatePremiumReapplyState,
  formatReapplyCooldownMessage,
} = await import("../src/modules/application/utils/reapplyCooldown.util.js");

const { default: managedPaymentService } = await import(
  "../src/modules/managed-payment/services/managed-payment.service.js"
);
const { default: applicationService } = await import(
  "../src/modules/application/services/application.service.js"
);
const { default: paymentService } = await import(
  "../src/modules/payment/services/payment.service.js"
);
const { default: paymentRepository } = await import(
  "../src/modules/payment/repositories/payment.repository.js"
);
const { default: applicationRepository } = await import(
  "../src/modules/application/repositories/application.repository.js"
);
const { default: emailService } = await import(
  "../src/services/email.service.js"
);
const { PAYMENT_STATUSES } = await import(
  "../src/modules/payment/models/payment.model.js"
);
const { default: PricingModel } = await import(
  "../src/modules/admin/content-management/models/pricing-model.model.js"
);
const { default: Job } = await import("../src/modules/job/models/job.model.js");
const { default: Internship } = await import(
  "../src/modules/internship/models/internship.model.js"
);
const { default: Candidate } = await import(
  "../src/modules/candidate/models/candidate.model.js"
);
const { default: User } = await import("../src/modules/auth/models/user.model.js");
const { default: Notification } = await import(
  "../src/modules/notification/models/notification.model.js"
);
const { getProgramPricingController } = await import(
  "../src/modules/premium/controllers/programPricing.controller.js"
);

const DAY_MS = 24 * 60 * 60 * 1000;
const USER_ID = "64b000000000000000000101";
const JOB_ID = "64b0000000000000000001a1";
const INTERNSHIP_ID = "64b0000000000000000001b1";

const thenable = (value) => ({
  then: (resolve, reject) => Promise.resolve(value).then(resolve, reject),
  populate() {
    return this;
  },
  select() {
    return this;
  },
  lean: async () => value,
});

const completeCandidate = (overrides = {}) => ({
  _id: "64b0000000000000000001c1",
  userId: USER_ID,
  firstName: "Asha",
  lastName: "Rao",
  profileCompletionPercentage: 100,
  profileCompleted: true,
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
  ...overrides,
});

const originals = {
  jobFindById: Job.findById,
  jobFindOne: Job.findOne,
  internshipFindById: Internship.findById,
  internshipFindOne: Internship.findOne,
  candidateFindOne: Candidate.findOne,
  pricingFindOne: PricingModel.findOne,
  userFindById: User.findById,
  notificationCreate: Notification.create,
  sendMail: emailService.sendMail,
  createPaymentOrder: paymentService.createPaymentOrder,
  findSuccessfulPayment: paymentRepository.findSuccessfulPayment,
  findExistingApplication: applicationRepository.findExistingApplication,
  createApplication: applicationRepository.createApplication,
  reactivateRejectedApplication: applicationRepository.reactivateRejectedApplication,
};

const restore = () => {
  Job.findById = originals.jobFindById;
  Job.findOne = originals.jobFindOne;
  Internship.findById = originals.internshipFindById;
  Internship.findOne = originals.internshipFindOne;
  Candidate.findOne = originals.candidateFindOne;
  PricingModel.findOne = originals.pricingFindOne;
  User.findById = originals.userFindById;
  Notification.create = originals.notificationCreate;
  emailService.sendMail = originals.sendMail;
  paymentService.createPaymentOrder = originals.createPaymentOrder;
  paymentRepository.findSuccessfulPayment = originals.findSuccessfulPayment;
  applicationRepository.findExistingApplication = originals.findExistingApplication;
  applicationRepository.createApplication = originals.createApplication;
  applicationRepository.reactivateRejectedApplication = originals.reactivateRejectedApplication;
};

/* ----------------------------- unit helpers ----------------------------- */

test("reapplyCooldown helper: evaluates non-rejected, in-cooldown, expired-cooldown, and multi-cycle rejections", () => {
  const now = new Date("2026-01-10T10:00:00.000Z");

  const active = evaluatePremiumReapplyState({ status: "APPLIED" }, now);
  assert.equal(active.isRejected, false);
  assert.equal(active.inCooldown, false);
  assert.equal(active.canReapply, false);

  const rejectedFiveDaysAgo = {
    status: "REJECTED",
    statusHistory: [
      { status: "APPLIED", changedAt: new Date("2026-01-01T10:00:00.000Z") },
      { status: "REJECTED", changedAt: new Date("2026-01-05T10:00:00.000Z") },
    ],
  };
  const midCooldown = evaluatePremiumReapplyState(rejectedFiveDaysAgo, now);
  assert.equal(midCooldown.isRejected, true);
  assert.equal(midCooldown.inCooldown, true);
  assert.equal(midCooldown.canReapply, false);
  assert.equal(midCooldown.daysRemaining, 10);
  assert.equal(midCooldown.cooldownDays, PREMIUM_REAPPLY_COOLDOWN_DAYS);
  assert.equal(midCooldown.reapplyAvailableAt.toISOString(), "2026-01-20T10:00:00.000Z");
  assert.match(formatReapplyCooldownMessage(midCooldown), /10 days/);

  const unlockedAt = new Date("2026-01-20T10:00:00.000Z");
  const unlocked = evaluatePremiumReapplyState(rejectedFiveDaysAgo, unlockedAt);
  assert.equal(unlocked.isRejected, true);
  assert.equal(unlocked.inCooldown, false);
  assert.equal(unlocked.canReapply, true);
  assert.equal(unlocked.daysRemaining, 0);

  // Second rejection resets cooldown from the newest REJECTED timestamp
  const secondRejection = {
    status: "REJECTED",
    statusHistory: [
      { status: "APPLIED", changedAt: new Date("2026-01-01T10:00:00.000Z") },
      { status: "REJECTED", changedAt: new Date("2026-01-05T10:00:00.000Z") },
      { status: "APPLIED", changedAt: new Date("2026-01-21T10:00:00.000Z") },
      { status: "REJECTED", changedAt: new Date("2026-01-25T10:00:00.000Z") },
    ],
  };
  const secondCooldown = evaluatePremiumReapplyState(
    secondRejection,
    new Date("2026-01-30T10:00:00.000Z"),
  );
  assert.equal(secondCooldown.inCooldown, true);
  assert.equal(secondCooldown.daysRemaining, 10);
  assert.equal(
    secondCooldown.reapplyAvailableAt.toISOString(),
    "2026-02-09T10:00:00.000Z",
  );
});

/* ------------------------- managed payment service ---------------------- */

test("managedPaymentService: blocks createOrder and reports cooldown metadata during 15-day window", async (t) => {
  t.after(restore);

  const rejectedAt = new Date(Date.now() - 5 * DAY_MS);
  const priorPayment = {
    _id: "pay-old",
    paymentStatus: PAYMENT_STATUSES.SUCCESS,
    createdAt: new Date(Date.now() - 10 * DAY_MS),
    paymentDate: new Date(Date.now() - 10 * DAY_MS),
  };

  Job.findById = () =>
    thenable({
      _id: JOB_ID,
      status: "PUBLISHED",
      postedByType: "MANAGED_BY_HIRESHALA",
      applicationEndDate: new Date(Date.now() + 20 * DAY_MS),
    });
  Candidate.findOne = () => thenable(completeCandidate());
  PricingModel.findOne = () => ({ lean: async () => ({ price: 199, currency: "INR" }) });
  applicationRepository.findExistingApplication = async () => ({
    _id: "app-1",
    status: "REJECTED",
    statusHistory: [{ status: "REJECTED", changedAt: rejectedAt }],
  });
  paymentRepository.findSuccessfulPayment = async (query) => {
    // Mongo query with afterDate > rejectedAt must not match priorPayment
    if (query?.afterDate) return null;
    return priorPayment;
  };

  let orderCreated = false;
  paymentService.createPaymentOrder = async () => {
    orderCreated = true;
    return { id: "order_new", amount: 19900, currency: "INR" };
  };

  const quote = await managedPaymentService.getPaymentQuote(USER_ID, {
    opportunityType: "JOB",
    opportunityId: JOB_ID,
  });
  assert.equal(quote.paymentRequired, true);
  assert.equal(quote.isRejected, true);
  assert.equal(quote.inCooldown, true);
  assert.equal(quote.canReapply, false);
  assert.equal(quote.alreadyPaid, false);
  assert.equal(quote.daysRemaining, 10);

  await assert.rejects(
    () =>
      managedPaymentService.createOrder(USER_ID, {
        opportunityType: "JOB",
        opportunityId: JOB_ID,
      }),
    (err) => err.statusCode === 400 && err.code === REAPPLY_COOLDOWN_ERROR_CODE,
  );
  assert.equal(orderCreated, false);
});

test("managedPaymentService: after 15 days on open opportunity, requires fresh payment and ignores prior payment", async (t) => {
  t.after(restore);

  const rejectedAt = new Date(Date.now() - 16 * DAY_MS);
  const oldPayment = {
    _id: "pay-old",
    paymentStatus: PAYMENT_STATUSES.SUCCESS,
    createdAt: new Date(Date.now() - 20 * DAY_MS),
    paymentDate: new Date(Date.now() - 20 * DAY_MS),
  };

  Job.findById = () =>
    thenable({
      _id: JOB_ID,
      status: "PUBLISHED",
      postedByType: "MANAGED_BY_HIRESHALA",
      applicationEndDate: new Date(Date.now() + 10 * DAY_MS),
    });
  Candidate.findOne = () => thenable(completeCandidate());
  PricingModel.findOne = () => ({ lean: async () => ({ price: 249, currency: "INR" }) });
  applicationRepository.findExistingApplication = async () => ({
    _id: "app-1",
    status: "REJECTED",
    statusHistory: [{ status: "REJECTED", changedAt: rejectedAt }],
  });

  // Even if repository returned oldPayment with earlier createdAt, JS guard ignores it
  paymentRepository.findSuccessfulPayment = async () => oldPayment;

  const quoteBeforeRepay = await managedPaymentService.getPaymentQuote(USER_ID, {
    opportunityType: "JOB",
    opportunityId: JOB_ID,
  });
  assert.equal(quoteBeforeRepay.canReapply, true);
  assert.equal(quoteBeforeRepay.inCooldown, false);
  assert.equal(quoteBeforeRepay.alreadyPaid, false);

  let receivedOrderArgs;
  paymentService.createPaymentOrder = async (args) => {
    receivedOrderArgs = args;
    return { id: "order_reapply_1", amount: 24900, currency: "INR" };
  };

  const order = await managedPaymentService.createOrder(USER_ID, {
    opportunityType: "JOB",
    opportunityId: JOB_ID,
  });
  assert.equal(order.id, "order_reapply_1");
  assert.equal(receivedOrderArgs.amount, 249);

  // Old payment alone fails assertPaymentCompleted with afterDate
  await assert.rejects(
    () =>
      managedPaymentService.assertPaymentCompleted({
        userId: USER_ID,
        applicationType: "JOB",
        jobId: JOB_ID,
        afterDate: rejectedAt,
      }),
    (err) => err.statusCode === 402 && err.code === "PAYMENT_REQUIRED",
  );

  // Incomplete profile (<100%) on Premium Opportunity is blocked on re-apply createOrder before any charge
  Candidate.findOne = () =>
    thenable(completeCandidate({ resume: null, profileCompletionPercentage: 80 }));
  await assert.rejects(
    () =>
      managedPaymentService.createOrder(USER_ID, {
        opportunityType: "JOB",
        opportunityId: JOB_ID,
      }),
    (err) => err.statusCode === 403 && err.code === "PROFILE_INCOMPLETE",
  );

  // Complete profile + fresh post-rejection payment passes assertPaymentCompleted
  Candidate.findOne = () => thenable(completeCandidate());
  paymentRepository.findSuccessfulPayment = async () => ({
    _id: "pay-fresh",
    paymentStatus: PAYMENT_STATUSES.SUCCESS,
    paymentDate: new Date(),
  });
  await assert.doesNotReject(() =>
    managedPaymentService.assertPaymentCompleted({
      userId: USER_ID,
      applicationType: "JOB",
      jobId: JOB_ID,
      afterDate: rejectedAt,
    }),
  );
});

test("managedPaymentService: permanently blocks re-apply once opportunity closes or deadline passes", async (t) => {
  t.after(restore);

  Candidate.findOne = () => thenable(completeCandidate());
  Job.findById = () =>
    thenable({
      _id: JOB_ID,
      status: "CLOSED",
      postedByType: "MANAGED_BY_HIRESHALA",
      applicationEndDate: new Date(Date.now() + 10 * DAY_MS),
    });
  await assert.rejects(
    () =>
      managedPaymentService.createOrder(USER_ID, {
        opportunityType: "JOB",
        opportunityId: JOB_ID,
      }),
    (err) => err.statusCode === 400,
  );

  Job.findById = () =>
    thenable({
      _id: JOB_ID,
      status: "PUBLISHED",
      postedByType: "MANAGED_BY_HIRESHALA",
      applicationEndDate: new Date(Date.now() - DAY_MS),
    });
  await assert.rejects(
    () =>
      managedPaymentService.getPaymentQuote(USER_ID, {
        opportunityType: "JOB",
        opportunityId: JOB_ID,
      }),
    (err) => err.statusCode === 400,
  );
});

/* ------------------------ full applyForOpportunity ---------------------- */

test("applicationService: preserves regular job duplicate rejection and unlocks managed job re-apply after 15d", async (t) => {
  t.after(restore);

  const rejectedAt = new Date(Date.now() - 16 * DAY_MS);
  Candidate.findOne = () => thenable(completeCandidate());
  User.findById = () => thenable({ _id: USER_ID, email: "student@example.com" });
  Notification.create = async (data) => ({ _id: "notif-1", ...data });
  emailService.sendMail = async () => ({ messageId: "m1" });

  // 1. Regular (non-managed) job stays permanently blocked even if status is REJECTED after 16d
  Job.findOne = () =>
    thenable({
      _id: JOB_ID,
      title: "Direct Role",
      postedByType: "POSTED_DIRECTLY_BY_COMPANY",
      isManaged: false,
      applicationEndDate: new Date(Date.now() + 10 * DAY_MS),
    });
  applicationRepository.findExistingApplication = async () => ({
    _id: "app-direct",
    status: "REJECTED",
    statusHistory: [{ status: "REJECTED", changedAt: rejectedAt }],
  });

  await assert.rejects(
    () =>
      applicationService.applyForOpportunity(USER_ID, {
        applicationType: "JOB",
        jobId: JOB_ID,
      }),
    (err) => err.statusCode === 400 && /Already applied/.test(err.message),
  );

  // 2. Premium job during cooldown is blocked with REAPPLY_COOLDOWN_ACTIVE
  Job.findOne = () =>
    thenable({
      _id: JOB_ID,
      title: "Premium Role",
      postedByType: "MANAGED_BY_HIRESHALA",
      isManaged: true,
      status: "PUBLISHED",
      applicationEndDate: new Date(Date.now() + 10 * DAY_MS),
    });
  Job.findById = () =>
    thenable({
      _id: JOB_ID,
      title: "Premium Role",
      postedByType: "MANAGED_BY_HIRESHALA",
      isManaged: true,
      status: "PUBLISHED",
      applicationEndDate: new Date(Date.now() + 10 * DAY_MS),
    });
  applicationRepository.findExistingApplication = async () => ({
    _id: "app-prem",
    status: "REJECTED",
    statusHistory: [{ status: "REJECTED", changedAt: new Date(Date.now() - 4 * DAY_MS) }],
  });

  await assert.rejects(
    () =>
      applicationService.applyForOpportunity(USER_ID, {
        applicationType: "JOB",
        jobId: JOB_ID,
      }),
    (err) => err.statusCode === 400 && err.code === REAPPLY_COOLDOWN_ERROR_CODE,
  );

  // 3. Premium job on Day 16 requires fresh payment after rejectedAt and reactivates application
  applicationRepository.findExistingApplication = async () => ({
    _id: "app-prem",
    status: "REJECTED",
    statusHistory: [
      { status: "APPLIED", changedAt: new Date(Date.now() - 20 * DAY_MS) },
      { status: "REJECTED", changedAt: rejectedAt },
    ],
  });

  const capturedQueries = [];
  paymentRepository.findSuccessfulPayment = async (query) => {
    capturedQueries.push(query);
    return {
      _id: "pay-fresh-2",
      paymentStatus: PAYMENT_STATUSES.SUCCESS,
      amount: 199,
      currency: "INR",
      paymentDate: new Date(),
    };
  };

  let createCalled = false;
  let reactivatedArgs = null;
  applicationRepository.createApplication = async () => {
    createCalled = true;
    return null;
  };
  applicationRepository.reactivateRejectedApplication = async (id, payload) => {
    reactivatedArgs = { id, payload };
    return {
      _id: id,
      applicationType: "JOB",
      jobId: JOB_ID,
      applicationCode: "APP-26-09",
      status: "APPLIED",
    };
  };

  const result = await applicationService.applyForOpportunity(USER_ID, {
    applicationType: "JOB",
    jobId: JOB_ID,
  });

  assert.equal(createCalled, false);
  assert.equal(reactivatedArgs.id, "app-prem");
  assert.equal(result.status, "APPLIED");
  assert.ok(capturedQueries.some((q) => q.afterDate?.getTime() === rejectedAt.getTime()));
});

test("applicationService: unlocks managed internship re-apply after 15d too", async (t) => {
  t.after(restore);

  const rejectedAt = new Date(Date.now() - 17 * DAY_MS);
  Candidate.findOne = () => thenable(completeCandidate());
  User.findById = () => thenable({ _id: USER_ID, email: "student@example.com" });
  Notification.create = async (data) => ({ _id: "notif-2", ...data });
  emailService.sendMail = async () => ({ messageId: "m2" });

  const openInternship = {
    _id: INTERNSHIP_ID,
    title: "Premium Intern",
    postedByType: "MANAGED_BY_HIRESHALA",
    isManaged: true,
    status: "PUBLISHED",
    isActive: true,
    applicationDeadline: new Date(Date.now() + 10 * DAY_MS),
  };

  Internship.findOne = () => thenable(openInternship);
  Internship.findById = () => thenable(openInternship);
  applicationRepository.findExistingApplication = async () => ({
    _id: "app-prem-int",
    status: "REJECTED",
    statusHistory: [{ status: "REJECTED", changedAt: rejectedAt }],
  });
  paymentRepository.findSuccessfulPayment = async () => ({
    _id: "pay-fresh-int",
    paymentStatus: PAYMENT_STATUSES.SUCCESS,
    paymentDate: new Date(),
  });

  let reactivatedId = null;
  applicationRepository.reactivateRejectedApplication = async (id) => {
    reactivatedId = id;
    return {
      _id: id,
      applicationType: "INTERNSHIP",
      internshipId: INTERNSHIP_ID,
      applicationCode: "APP-26-10",
      status: "APPLIED",
    };
  };

  const result = await applicationService.applyForOpportunity(USER_ID, {
    applicationType: "INTERNSHIP",
    internshipId: INTERNSHIP_ID,
  });
  assert.equal(reactivatedId, "app-prem-int");
  assert.equal(result.status, "APPLIED");
});

test("admin-configurable cooldown: supports HOURS (e.g. 1 hour) and 0 immediate re-apply", async (t) => {
  t.after(restore);

  const rejectedAt = new Date("2026-01-10T10:00:00.000Z");
  const rejectedApp = {
    status: "REJECTED",
    statusHistory: [{ status: "REJECTED", changedAt: rejectedAt }],
  };

  // 1-hour cooldown configured by admin
  const halfHourLater = new Date("2026-01-10T10:30:00.000Z");
  const lockedOneHour = evaluatePremiumReapplyState(rejectedApp, halfHourLater, {
    value: 1,
    unit: "HOURS",
  });
  assert.equal(lockedOneHour.inCooldown, true);
  assert.equal(lockedOneHour.canReapply, false);
  assert.equal(lockedOneHour.hoursRemaining, 1);
  assert.equal(lockedOneHour.cooldownUnit, "HOURS");
  assert.match(formatReapplyCooldownMessage(lockedOneHour), /30 minutes/);

  const twoHoursLater = new Date("2026-01-10T11:05:00.000Z");
  const unlockedOneHour = evaluatePremiumReapplyState(rejectedApp, twoHoursLater, {
    value: 1,
    unit: "HOURS",
  });
  assert.equal(unlockedOneHour.inCooldown, false);
  assert.equal(unlockedOneHour.canReapply, true);

  // 0 cooldown unlocks immediately
  const immediate = evaluatePremiumReapplyState(rejectedApp, rejectedAt, {
    value: 0,
    unit: "HOURS",
  });
  assert.equal(immediate.inCooldown, false);
  assert.equal(immediate.canReapply, true);

  // Service-level integration with PricingModel set to 1 HOUR
  Job.findById = () =>
    thenable({
      _id: JOB_ID,
      status: "PUBLISHED",
      postedByType: "MANAGED_BY_HIRESHALA",
      applicationEndDate: new Date(Date.now() + 10 * DAY_MS),
    });
  Candidate.findOne = () => thenable(completeCandidate());
  PricingModel.findOne = () => ({
    lean: async () => ({
      price: 199,
      currency: "INR",
      reapplyCooldownValue: 1,
      reapplyCooldownUnit: "HOURS",
    }),
  });
  paymentRepository.findSuccessfulPayment = async () => null;
  applicationRepository.findExistingApplication = async () => ({
    _id: "app-hr",
    status: "REJECTED",
    statusHistory: [{ status: "REJECTED", changedAt: new Date(Date.now() - 30 * 60 * 1000) }],
  });

  const quoteInHour = await managedPaymentService.getPaymentQuote(USER_ID, {
    opportunityType: "JOB",
    opportunityId: JOB_ID,
  });
  assert.equal(quoteInHour.inCooldown, true);
  assert.equal(quoteInHour.cooldownValue, 1);
  assert.equal(quoteInHour.cooldownUnit, "HOURS");
  assert.equal(quoteInHour.hoursRemaining, 1);

  await assert.rejects(
    () =>
      managedPaymentService.createOrder(USER_ID, {
        opportunityType: "JOB",
        opportunityId: JOB_ID,
      }),
    (err) => err.statusCode === 400 && err.code === REAPPLY_COOLDOWN_ERROR_CODE,
  );
});

test("admin-configurable cooldown: supports MINUTES (e.g. 5 minutes) end-to-end", async (t) => {
  t.after(restore);

  const rejectedAt = new Date("2026-01-10T10:00:00.000Z");
  const rejectedApp = {
    status: "REJECTED",
    statusHistory: [{ status: "REJECTED", changedAt: rejectedAt }],
  };

  // At 3 minutes after rejection (2 minutes left)
  const threeMinsLater = new Date("2026-01-10T10:03:00.000Z");
  const lockedMin = evaluatePremiumReapplyState(rejectedApp, threeMinsLater, {
    value: 5,
    unit: "MINUTES",
  });
  assert.equal(lockedMin.inCooldown, true);
  assert.equal(lockedMin.canReapply, false);
  assert.equal(lockedMin.minutesRemaining, 2);
  assert.equal(lockedMin.secondsRemaining, 120);
  assert.equal(lockedMin.cooldownUnit, "MINUTES");
  assert.match(formatReapplyCooldownMessage(lockedMin), /2 minutes/);

  // Under 1 minute remaining displays seconds cleanly
  const fourMinsThirtyLater = new Date("2026-01-10T10:04:30.000Z");
  const subMinute = evaluatePremiumReapplyState(rejectedApp, fourMinsThirtyLater, {
    value: 5,
    unit: "MINUTES",
  });
  assert.equal(subMinute.inCooldown, true);
  assert.equal(subMinute.secondsRemaining, 30);
  assert.match(formatReapplyCooldownMessage(subMinute), /30 seconds/);

  // Service integration with PricingModel set to 5 MINUTES: locked -> unlocked -> reactivated
  const openJob = {
    _id: JOB_ID,
    title: "Minute Cooldown Role",
    postedByType: "MANAGED_BY_HIRESHALA",
    isManaged: true,
    status: "PUBLISHED",
    applicationEndDate: new Date(Date.now() + 10 * DAY_MS),
  };
  Job.findById = () => thenable(openJob);
  Job.findOne = () => thenable(openJob);
  Candidate.findOne = () => thenable(completeCandidate());
  User.findById = () => thenable({ _id: USER_ID, email: "student@example.com" });
  Notification.create = async (data) => ({ _id: "notif-min", ...data });
  emailService.sendMail = async () => ({ messageId: "m-min" });
  PricingModel.findOne = () => ({
    lean: async () => ({
      price: 199,
      currency: "INR",
      reapplyCooldownValue: 5,
      reapplyCooldownUnit: "MINUTES",
    }),
  });
  paymentRepository.findSuccessfulPayment = async () => null;
  applicationRepository.findExistingApplication = async () => ({
    _id: "app-min",
    status: "REJECTED",
    statusHistory: [{ status: "REJECTED", changedAt: new Date(Date.now() - 3 * 60 * 1000) }],
  });

  const lockedQuote = await managedPaymentService.getPaymentQuote(USER_ID, {
    opportunityType: "JOB",
    opportunityId: JOB_ID,
  });
  assert.equal(lockedQuote.inCooldown, true);
  assert.equal(lockedQuote.cooldownValue, 5);
  assert.equal(lockedQuote.cooldownUnit, "MINUTES");
  assert.equal(lockedQuote.minutesRemaining, 2);

  await assert.rejects(
    () =>
      applicationService.applyForOpportunity(USER_ID, {
        applicationType: "JOB",
        jobId: JOB_ID,
      }),
    (err) => err.statusCode === 400 && err.code === REAPPLY_COOLDOWN_ERROR_CODE,
  );

  // After 6 minutes, cooldown unlocks and application reactivates with fresh payment
  const unlockedRejectedAt = new Date(Date.now() - 6 * 60 * 1000);
  applicationRepository.findExistingApplication = async () => ({
    _id: "app-min",
    status: "REJECTED",
    statusHistory: [{ status: "REJECTED", changedAt: unlockedRejectedAt }],
  });
  paymentRepository.findSuccessfulPayment = async () => ({
    _id: "pay-min-2",
    paymentStatus: PAYMENT_STATUSES.SUCCESS,
    amount: 199,
  });
  let reactivatedId = null;
  applicationRepository.reactivateRejectedApplication = async (id) => {
    reactivatedId = id;
    return {
      _id: id,
      applicationType: "JOB",
      jobId: JOB_ID,
      applicationCode: "APP-26-MIN",
      status: "APPLIED",
    };
  };

  const unlockedQuote = await managedPaymentService.getPaymentQuote(USER_ID, {
    opportunityType: "JOB",
    opportunityId: JOB_ID,
  });
  assert.equal(unlockedQuote.inCooldown, false);
  assert.equal(unlockedQuote.canReapply, true);

  const reapplied = await applicationService.applyForOpportunity(USER_ID, {
    applicationType: "JOB",
    jobId: JOB_ID,
  });
  assert.equal(reactivatedId, "app-min");
  assert.equal(reapplied.status, "APPLIED");
});

test("public program-pricing endpoint selects and returns reapplyCooldownValue and reapplyCooldownUnit", async (t) => {
  const origFind = PricingModel.find;
  t.after(() => {
    PricingModel.find = origFind;
    restore();
  });

  let capturedSelect = "";
  PricingModel.find = () => ({
    select(fields) {
      capturedSelect = fields;
      return this;
    },
    lean: async () => [
      {
        _id: "pm-1",
        key: "PREMIUM_OPPORTUNITY",
        name: "Premium Opportunities",
        price: 933,
        isActive: true,
        reapplyCooldownValue: 2,
        reapplyCooldownUnit: "MINUTES",
      },
    ],
  });

  const payloadHolder = { headers: {}, statusCode: 200, body: null };
  const res = {
    set(k, v) {
      payloadHolder.headers[k] = v;
    },
    status(code) {
      payloadHolder.statusCode = code;
      return this;
    },
    json(data) {
      payloadHolder.body = data;
      return this;
    },
  };

  await getProgramPricingController({}, res, () => {});
  assert.match(capturedSelect, /\breapplyCooldownValue\b/);
  assert.match(capturedSelect, /\breapplyCooldownUnit\b/);
  assert.equal(payloadHolder.statusCode, 200);
  const prem = payloadHolder.body.data.find((d) => d.key === "PREMIUM_OPPORTUNITY");
  assert.equal(prem.reapplyCooldownValue, 2);
  assert.equal(prem.reapplyCooldownUnit, "MINUTES");
});
