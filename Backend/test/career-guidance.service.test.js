import test, { mock } from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const sendEnrollmentConfirmationEmail = async () => {};
mock.module(new URL("../src/services/email.service.js", import.meta.url).href, {
  namedExports: { sendEnrollmentConfirmationEmail },
  defaultExport: { sendEnrollmentConfirmationEmail },
});

const { default: careerGuidanceService } = await import(
  "../src/modules/career-guidance/services/career-guidance.service.js"
);
const enrollmentEmailService = (
  await import("../src/services/enrollment-email.service.js")
).default;
const careerGuidanceRepository = await import(
  "../src/modules/career-guidance/repositories/career-guidance.repository.js"
);
const { default: careerGuidanceController } = await import(
  "../src/modules/career-guidance/controllers/career-guidance.controller.js"
);
const { default: Candidate } = await import(
  "../src/modules/candidate/models/candidate.model.js"
);
const {
  default: CareerGuidance,
  PAYMENT_STATUSES,
} = await import("../src/modules/career-guidance/models/career-guidance.model.js");
const { default: CareerSupportTicketCounter } = await import(
  "../src/modules/career-guidance/models/career-support-ticket-counter.model.js"
);
const { backfillLegacyTicketIds } = await import(
  "../src/modules/career-guidance/career-support-ticket-id.util.js"
);
const { default: Payment } = await import(
  "../src/modules/payment/models/payment.model.js"
);
const { default: PricingModel, PRICING_KEYS } = await import(
  "../src/modules/admin/content-management/models/pricing-model.model.js"
);
const { default: paymentService } = await import(
  "../src/modules/payment/services/payment.service.js"
);
const paymentRepository = (
  await import("../src/modules/payment/repositories/payment.repository.js")
).default;
const { default: env } = await import("../src/config/env.config.js");
const {
  validateCreateTicket,
  validateTicketId,
  validatePaymentOrder,
} = await import(
  "../src/modules/career-guidance/validations/career-guidance.validation.js"
);

const USER_ID = "user-id";
const CANDIDATE_ID = "candidate-id";
const CONSULTATION_ID = "consultation-id";

const overridesByTest = new WeakMap();

const stub = (t, target, key, replacement) => {
  let overrides = overridesByTest.get(t);
  if (!overrides) {
    overrides = [];
    overridesByTest.set(t, overrides);
    t.after(() => {
      for (const { original, target: overriddenTarget, key: overriddenKey } of overrides) {
        overriddenTarget[overriddenKey] = original;
      }
    });
  }

  if (!overrides.some((entry) => entry.target === target && entry.key === key)) {
    overrides.push({ target, key, original: target[key] });
  }
  target[key] = replacement;
};

const activeBooking = (overrides = {}) => ({
  _id: CONSULTATION_ID,
  paymentStatus: PAYMENT_STATUSES.SUCCESS,
  paymentDate: new Date(),
  planId: "threeMonths",
  planDuration: "3 Months",
  totalSessions: 5,
  tickets: [],
  ...overrides,
});

const pricing = (plans, isActive = true) => ({ isActive, plans });

const runValidator = (validator, req) => {
  let nextError;
  validator(req, {}, (error) => {
    nextError = error;
  });
  return nextError;
};

test("career guidance plan lookup and order creation use configured pricing", async (t) => {
  stub(t, Candidate, "findOne", async () => ({ _id: CANDIDATE_ID }));
  stub(
    t,
    careerGuidanceRepository.default,
    "getCareerGuidancePricing",
    async () => pricing({ oneMonth: { price: "99" } }),
  );
  stub(
    t,
    careerGuidanceRepository.default,
    "getConsultationDetailsById",
    async () => ({ _id: CONSULTATION_ID }),
  );

  let savedPlan;
  stub(
    t,
    careerGuidanceRepository.default,
    "updateConsultationPlan",
    async (_id, candidateId, plan) => {
      savedPlan = { candidateId, ...plan };
      return { _id: CONSULTATION_ID, ...plan };
    },
  );

  let orderOptions;
  stub(t, paymentService, "createPaymentOrder", async (options) => {
    orderOptions = options;
    return { id: "order-1" };
  });

  assert.equal((await careerGuidanceService.getCareerGuidancePlans()).length, 1);
  assert.deepEqual(
    await careerGuidanceService.createPaymentOrder(
      CONSULTATION_ID,
      "oneMonth",
      USER_ID,
    ),
    { id: "order-1" },
  );
  assert.deepEqual(orderOptions, {
    userId: USER_ID,
    amount: 99,
    currency: "INR",
    moduleType: "CareerGuidance",
    referenceId: CONSULTATION_ID,
  });
  assert.deepEqual(savedPlan, {
    candidateId: CANDIDATE_ID,
    planId: "oneMonth",
    planName: "1 Month Career Support",
    planPrice: 99,
    planDuration: "1 Month",
    totalSessions: 2,
    razorpayOrderId: "order-1",
  });
});

test("career guidance order creation rejects missing candidate, consultation, plan, or update", async (t) => {
  stub(t, Candidate, "findOne", async () => null);
  await assert.rejects(
    careerGuidanceService.createPaymentOrder(
      CONSULTATION_ID,
      "oneMonth",
      USER_ID,
    ),
    (error) => error.statusCode === 404,
  );

  stub(t, Candidate, "findOne", async () => ({ _id: CANDIDATE_ID }));
  stub(
    t,
    careerGuidanceRepository.default,
    "getConsultationDetailsById",
    async () => null,
  );
  await assert.rejects(
    careerGuidanceService.createPaymentOrder(
      CONSULTATION_ID,
      "oneMonth",
      USER_ID,
    ),
    (error) => error.statusCode === 404,
  );

  stub(
    t,
    careerGuidanceRepository.default,
    "getConsultationDetailsById",
    async () => ({ _id: CONSULTATION_ID }),
  );
  stub(
    t,
    careerGuidanceRepository.default,
    "getCareerGuidancePricing",
    async () => pricing({}),
  );
  await assert.rejects(
    careerGuidanceService.createPaymentOrder(
      CONSULTATION_ID,
      "oneMonth",
      USER_ID,
    ),
    (error) => error.statusCode === 404,
  );

  stub(
    t,
    careerGuidanceRepository.default,
    "getCareerGuidancePricing",
    async () => pricing({ oneMonth: { price: 99 } }),
  );
  stub(t, paymentService, "createPaymentOrder", async () => ({ id: "order-2" }));
  stub(
    t,
    careerGuidanceRepository.default,
    "updateConsultationPlan",
    async () => null,
  );
  await assert.rejects(
    careerGuidanceService.createPaymentOrder(
      CONSULTATION_ID,
      "oneMonth",
      USER_ID,
    ),
    (error) => error.statusCode === 404,
  );
});

test("career guidance sends one confirmation after the first successful payment", async (t) => {
  const paymentRecord = {
    userId: USER_ID,
    moduleType: "CareerGuidance",
    paymentStatus: PAYMENT_STATUSES.PENDING,
    referenceId: CONSULTATION_ID,
  };
  const sentEmails = [];

  stub(t, Candidate, "findOne", async () => ({
    _id: CANDIDATE_ID,
    firstName: "Aditi",
    lastName: "Sharma",
  }));
  stub(
    t,
    paymentRepository,
    "findPaymentByOrderId",
    async () => paymentRecord,
  );
  stub(
    t,
    careerGuidanceRepository.default,
    "getConsultationDetailsById",
    async () => ({ _id: CONSULTATION_ID }),
  );
  stub(t, paymentService, "verifyPayment", async () => ({
    paymentStatus: PAYMENT_STATUSES.SUCCESS,
    referenceId: CONSULTATION_ID,
    razorpayOrderId: "order-career",
    razorpayPaymentId: "payment-career",
    paymentDate: new Date(),
  }));
  stub(
    t,
    careerGuidanceRepository.default,
    "updatePaymentStatus",
    async (_id, update) => ({
      _id: CONSULTATION_ID,
      planName: "3 Months",
      planDuration: "3 Months",
      planPrice: 599,
      ...update,
    }),
  );
  stub(
    t,
    enrollmentEmailService,
    "sendEnrollmentConfirmationSafely",
    async (data) => sentEmails.push(data),
  );

  const payload = {
    razorpay_order_id: "order-career",
    razorpay_payment_id: "payment-career",
    razorpay_signature: "signature",
  };
  const firstResult = await careerGuidanceService.verifyPayment(payload, USER_ID);
  assert.equal(firstResult.paymentStatus, PAYMENT_STATUSES.SUCCESS);
  assert.equal(sentEmails.length, 1);
  assert.equal(sentEmails[0].userId, USER_ID);
  assert.equal(sentEmails[0].programName, "Career Support");
  assert.equal(sentEmails[0].planName, "3 Months");
  assert.equal(sentEmails[0].planDuration, "3 Months");

  paymentRecord.paymentStatus = PAYMENT_STATUSES.SUCCESS;
  await careerGuidanceService.verifyPayment(payload, USER_ID);
  assert.equal(sentEmails.length, 1);
});

test("career guidance dashboard returns paid-plan activity and usage", async (t) => {
  stub(t, Candidate, "findOne", async () => null);
  assert.equal(
    await careerGuidanceService.getCandidateDashboardData(USER_ID),
    null,
  );

  stub(t, Candidate, "findOne", async () => ({ _id: CANDIDATE_ID }));
  stub(
    t,
    careerGuidanceRepository.default,
    "getMyBooking",
    async () => null,
  );
  assert.equal(
    await careerGuidanceService.getCandidateDashboardData(USER_ID),
    null,
  );

  stub(
    t,
    careerGuidanceRepository.default,
    "getMyBooking",
    async () => activeBooking({ paymentStatus: PAYMENT_STATUSES.PENDING }),
  );
  assert.equal(
    await careerGuidanceService.getCandidateDashboardData(USER_ID),
    null,
  );

  stub(
    t,
    careerGuidanceRepository.default,
    "getMyBooking",
    async () =>
      activeBooking({
        tickets: [
          { ticketId: "done", status: "Completed", topic: "Interview" },
          { ticketId: "active", status: "In Progress", topic: "Resume" },
        ],
      }),
  );
  const result = await careerGuidanceService.getCandidateDashboardData(USER_ID);
  assert.equal(result.plan.totalSessions, 5);
  assert.equal(result.plan.isActive, true);
  assert.equal(result.sessionUsage.sessionsUsed, 1);
  assert.equal(result.sessionUsage.remaining, 4);
  assert.equal(result.activeTicket.ticketId, "active");
  assert.equal(result.sessionHistory[0].id, "done");
  assert.equal(result.sessionHistory[0].ticketId, "done");
});

test("career guidance ticket creation enforces expiry, sessions, and active-ticket rules", async (t) => {
  stub(t, Candidate, "findOne", async () => ({ _id: CANDIDATE_ID }));

  stub(
    t,
    careerGuidanceRepository.default,
    "getMyBooking",
    async () => null,
  );
  await assert.rejects(
    careerGuidanceService.createTicket(USER_ID, { topic: "Resume" }),
    (error) => error.statusCode === 403,
  );

  stub(
    t,
    careerGuidanceRepository.default,
    "getMyBooking",
    async () =>
      activeBooking({ paymentDate: new Date("2020-01-01T00:00:00.000Z") }),
  );
  await assert.rejects(
    careerGuidanceService.createTicket(USER_ID, { topic: "Resume" }),
    (error) => error.statusCode === 403,
  );

  stub(
    t,
    careerGuidanceRepository.default,
    "getMyBooking",
    async () => activeBooking({ tickets: [{ status: "In Progress" }] }),
  );
  await assert.rejects(
    careerGuidanceService.createTicket(USER_ID, { topic: "Resume" }),
    (error) => error.statusCode === 400,
  );

  stub(
    t,
    careerGuidanceRepository.default,
    "getMyBooking",
    async () =>
      activeBooking({
        totalSessions: 1,
        tickets: [{ status: "Completed" }],
      }),
  );
  await assert.rejects(
    careerGuidanceService.createTicket(USER_ID, { topic: "Resume" }),
    (error) => error.statusCode === 403,
  );

  stub(
    t,
    careerGuidanceRepository.default,
    "getMyBooking",
    async () => activeBooking(),
  );
  let seq = 0;
  stub(
    t,
    CareerSupportTicketCounter,
    "findOneAndUpdate",
    async () => ({ sequence: ++seq }),
  );
  stub(
    t,
    careerGuidanceRepository.default,
    "addTicket",
    async () => null,
  );
  await assert.rejects(
    careerGuidanceService.createTicket(USER_ID, { topic: "Resume" }),
    (error) => error.statusCode === 409,
  );

  seq = 0;
  let inserted;
  stub(
    t,
    careerGuidanceRepository.default,
    "addTicket",
    async (_id, ticket) => {
      inserted = ticket;
      return activeBooking();
    },
  );
  const ticket = await careerGuidanceService.createTicket(USER_ID, {
    topic: "Resume",
    availability: "2 PM–4 PM",
    summary: "Review experience",
  });
  const currentYear = new Date().getFullYear();
  assert.equal(ticket.ticketId, `HS-${currentYear}-0001`);
  assert.deepEqual(inserted, ticket);

  stub(
    t,
    careerGuidanceRepository.default,
    "getMyBooking",
    async () =>
      activeBooking({
        paymentDate: null,
        createdAt: new Date(),
        tickets: null,
      }),
  );
  const fallbackTicket = await careerGuidanceService.createTicket(USER_ID, {
    topic: "Portfolio",
    availability: "4 PM–6 PM",
  });
  assert.equal(fallbackTicket.topic, "Portfolio");
  assert.equal(fallbackTicket.ticketId, `HS-${currentYear}-0002`);
});

test("legacy career support ticket backfill arranges existing tickets sequentially by creation time", async (t) => {
  stub(t, CareerSupportTicketCounter, "findOne", () => ({ lean: async () => null }));

  const bookingsData = [
    {
      _id: "b1",
      tickets: [
        { _id: "692f00000000000000000002", ticketId: "HS-2026-9812", topic: "Second", status: "In Progress" },
      ],
    },
    {
      _id: "b2",
      tickets: [
        { _id: "692e00000000000000000001", ticketId: "HS-2026-4410", topic: "First", status: "Completed" },
        { _id: "692f50000000000000000003", ticketId: "HS-2026-1200", topic: "Third", status: "In Progress" },
      ],
    },
  ];

  stub(t, CareerGuidance, "find", () => ({
    select: () => ({ lean: async () => bookingsData }),
  }));

  const bookingUpdates = new Map();
  stub(t, CareerGuidance, "updateOne", async (filter, update) => {
    bookingUpdates.set(filter._id, update.$set.tickets);
    return { acknowledged: true };
  });

  const counterUpdates = [];
  stub(t, CareerSupportTicketCounter, "updateOne", async (filter, update) => {
    counterUpdates.push({ filter, update });
    return { acknowledged: true };
  });

  const result = await backfillLegacyTicketIds();
  assert.equal(result.skipped, false);
  assert.equal(result.updatedCount, 3);
  assert.equal(bookingUpdates.get("b2")[0].ticketId, "HS-2026-0001");
  assert.equal(bookingUpdates.get("b1")[0].ticketId, "HS-2026-0002");
  assert.equal(bookingUpdates.get("b2")[1].ticketId, "HS-2026-0003");

  const yearCounterUpdate = counterUpdates.find((u) => u.filter.key === "career_support_ticket_2026");
  assert.equal(yearCounterUpdate.update.$max.sequence, 3);
  const markerUpdate = counterUpdates.find((u) => u.filter.key === "career_support_ticket_backfill_v1");
  assert.equal(markerUpdate.update.$set.sequence, 1);
});

test("career guidance repository writes pricing, orders, plans, and tickets", async (t) => {
  let pricingQuery;
  stub(t, PricingModel, "findOne", (query) => {
    pricingQuery = query;
    return { lean: async () => ({ isActive: true }) };
  });
  let consultationUpdates = [];
  stub(t, CareerGuidance, "findOneAndUpdate", async (...args) => {
    consultationUpdates.push(args);
    return { _id: CONSULTATION_ID };
  });
  let paymentData;
  stub(t, Payment, "create", async (data) => {
    paymentData = data;
    return { _id: "payment-id", ...data };
  });

  await careerGuidanceRepository.default.getCareerGuidancePricing();
  assert.deepEqual(pricingQuery, { key: PRICING_KEYS.CAREER_GUIDANCE });

  await careerGuidanceRepository.default.updateConsultationPlan(
    CONSULTATION_ID,
    CANDIDATE_ID,
    { planId: "oneMonth" },
  );
  assert.deepEqual(consultationUpdates[0][0], {
    _id: CONSULTATION_ID,
    candidateId: CANDIDATE_ID,
  });
  assert.deepEqual(consultationUpdates[0][1], {
    $set: { planId: "oneMonth" },
  });

  await careerGuidanceRepository.default.createPaymentOrder(
    USER_ID,
    99,
    "INR",
    "CareerGuidance",
    CONSULTATION_ID,
  );
  assert.deepEqual(paymentData, {
    userId: USER_ID,
    amount: 99,
    currency: "INR",
    moduleType: "CareerGuidance",
    referenceId: CONSULTATION_ID,
    paymentStatus: "PENDING",
  });

  await careerGuidanceRepository.default.addTicket(CONSULTATION_ID, {
    ticketId: "ticket-1",
  });
  assert.equal(consultationUpdates[1][0].paymentStatus, PAYMENT_STATUSES.SUCCESS);
  assert.deepEqual(consultationUpdates[1][0].tickets, {
    $not: { $elemMatch: { status: "In Progress" } },
  });
});

test("career guidance ticket and payment validators normalize and reject invalid input", () => {
  const ticketRequest = {
    body: { topic: "  Resume review ", availability: "2 PM–4 PM" },
  };
  assert.equal(runValidator(validateCreateTicket, ticketRequest), undefined);
  assert.deepEqual(ticketRequest.body, {
    topic: "Resume review",
    availability: "2 PM–4 PM",
    summary: "",
  });
  assert.equal(
    runValidator(validateCreateTicket, {
      body: { topic: " ", availability: "invalid" },
    }).statusCode,
    400,
  );

  const ticketIdRequest = { params: { ticketId: " ticket-1 " } };
  assert.equal(runValidator(validateTicketId, ticketIdRequest), undefined);
  assert.deepEqual(ticketIdRequest.params, { ticketId: "ticket-1" });
  assert.equal(
    runValidator(validateTicketId, { params: { ticketId: " " } }).statusCode,
    400,
  );

  const orderRequest = {
    body: {
      consultationId: "64b000000000000000000001",
      planId: "oneMonth",
    },
  };
  assert.equal(runValidator(validatePaymentOrder, orderRequest), undefined);
  assert.equal(orderRequest.body.planId, "oneMonth");
  assert.equal(
    runValidator(validatePaymentOrder, {
      body: {
        consultationId: "64b000000000000000000001",
        planId: "not-a-plan",
      },
    }).statusCode,
    400,
  );
});

test("payment-order controller includes the configured public key", async (t) => {
  const previousKeyId = env.RAZORPAY_KEY_ID;
  t.after(() => {
    env.RAZORPAY_KEY_ID = previousKeyId;
  });
  env.RAZORPAY_KEY_ID = "rzp_public_key";
  stub(t, careerGuidanceService, "createPaymentOrder", async () => ({
    id: "order-1",
    amount: 9900,
  }));

  const response = {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  await careerGuidanceController.createPaymentOrder(
    {
      user: { id: USER_ID },
      body: { consultationId: CONSULTATION_ID, planId: "oneMonth" },
    },
    response,
  );
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body.data, {
    id: "order-1",
    amount: 9900,
    keyId: "rzp_public_key",
  });
});

// ---------------------------------------------------------------------------
// The price the candidate saw must be the price that is charged
// ---------------------------------------------------------------------------

const stubOrderFlow = (t, plans) => {
  stub(t, Candidate, "findOne", async () => ({ _id: CANDIDATE_ID }));
  stub(
    t,
    careerGuidanceRepository.default,
    "getCareerGuidancePricing",
    async () => pricing(plans),
  );
  stub(
    t,
    careerGuidanceRepository.default,
    "getConsultationDetailsById",
    async () => ({ _id: CONSULTATION_ID }),
  );
  stub(
    t,
    careerGuidanceRepository.default,
    "updateConsultationPlan",
    async (_id, _candidateId, plan) => ({ _id: CONSULTATION_ID, ...plan }),
  );

  const orders = [];
  stub(t, paymentService, "createPaymentOrder", async (options) => {
    orders.push(options);
    return { id: "order-x" };
  });
  return orders;
};

test("an order is refused, and nothing is charged, when the admin changed the price after the candidate saw it", async (t) => {
  const orders = stubOrderFlow(t, { oneMonth: { price: "349" } });

  await assert.rejects(
    () => careerGuidanceService.createPaymentOrder(CONSULTATION_ID, "oneMonth", USER_ID, 299),
    (error) => {
      assert.equal(error.statusCode, 409);
      assert.equal(error.code, "PRICE_CHANGED");
      assert.match(error.message, /changed to ₹349/);
      return true;
    },
  );
  assert.equal(orders.length, 0);
});

test("an order is created when the price the candidate saw is still the current price", async (t) => {
  const orders = stubOrderFlow(t, { oneMonth: { price: "349" } });

  await careerGuidanceService.createPaymentOrder(CONSULTATION_ID, "oneMonth", USER_ID, 349);

  assert.equal(orders.length, 1);
  assert.equal(orders[0].amount, 349);
});

test("a request without the seen price still works, as older pages send none", async (t) => {
  const orders = stubOrderFlow(t, { oneMonth: { price: "349" } });

  await careerGuidanceService.createPaymentOrder(CONSULTATION_ID, "oneMonth", USER_ID);
  await careerGuidanceService.createPaymentOrder(CONSULTATION_ID, "oneMonth", USER_ID, null);

  assert.equal(orders.length, 2);
});

test("a refused price change does not touch the saved consultation plan", async (t) => {
  stubOrderFlow(t, { oneMonth: { price: "349" } });
  const saved = [];
  stub(
    t,
    careerGuidanceRepository.default,
    "updateConsultationPlan",
    async (...args) => {
      saved.push(args);
      return { _id: CONSULTATION_ID };
    },
  );

  await assert.rejects(
    () => careerGuidanceService.createPaymentOrder(CONSULTATION_ID, "oneMonth", USER_ID, 299),
    { statusCode: 409 },
  );
  assert.equal(saved.length, 0);
});

test("the payment-order controller passes the seen price on and reports a price change with its code", async (t) => {
  const { default: ApiError } = await import("../src/utils/apiError.util.js");
  const received = [];
  stub(t, careerGuidanceService, "createPaymentOrder", async (...args) => {
    received.push(args);
    throw new ApiError(409, "The price of this plan has changed to ₹349.", "PRICE_CHANGED");
  });

  const response = {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  await careerGuidanceController.createPaymentOrder(
    {
      user: { id: USER_ID },
      body: { consultationId: CONSULTATION_ID, planId: "oneMonth", expectedAmount: 299 },
    },
    response,
  );

  assert.deepEqual(received[0], [CONSULTATION_ID, "oneMonth", USER_ID, 299]);
  assert.equal(response.statusCode, 409);
  assert.deepEqual(response.body, {
    success: false,
    message: "The price of this plan has changed to ₹349.",
    code: "PRICE_CHANGED",
  });
});

test("an error without a code is reported without one", async (t) => {
  const { default: ApiError } = await import("../src/utils/apiError.util.js");
  stub(t, careerGuidanceService, "createPaymentOrder", async () => {
    throw new ApiError(404, "Selected Career Support plan is unavailable.");
  });

  const response = {
    body: null,
    status() {
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  await careerGuidanceController.createPaymentOrder(
    { user: { id: USER_ID }, body: { consultationId: CONSULTATION_ID, planId: "oneMonth" } },
    response,
  );

  assert.deepEqual(response.body, {
    success: false,
    message: "Selected Career Support plan is unavailable.",
  });
});

test("the seen price in a payment-order request must be a positive number", () => {
  const base = { consultationId: "64b000000000000000000001", planId: "oneMonth" };

  assert.equal(runValidator(validatePaymentOrder, { body: base }), undefined);
  assert.equal(runValidator(validatePaymentOrder, { body: { ...base, expectedAmount: 299 } }), undefined);

  for (const expectedAmount of ["299", 0, -5, Number.POSITIVE_INFINITY]) {
    assert.equal(
      runValidator(validatePaymentOrder, { body: { ...base, expectedAmount } }).statusCode,
      400,
      `expectedAmount ${String(expectedAmount)} should be rejected`,
    );
  }
});
