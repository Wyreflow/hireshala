import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import http from "node:http";
import jwt from "jsonwebtoken";

process.env.SKIP_DB_CONNECTION = "true";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret";
process.env.RAZORPAY_KEY_ID = "rzp_test_key";
process.env.RAZORPAY_KEY_SECRET = "rzp_test_secret";

const {
  requireCompletedCandidateProfile,
  PROFILE_INCOMPLETE_MESSAGE,
} = await import("../src/middlewares/requireCompletedCandidateProfile.middleware.js");
const { default: errorHandler } = await import("../src/middlewares/errorHandler.middleware.js");
const { default: careerGuidanceRoutes } = await import("../src/modules/career-guidance/routes/career-guidance.routes.js");
const { default: premiumRoutes } = await import("../src/modules/premium/routes/premium.routes.js");
const { default: managedPaymentRoutes } = await import("../src/modules/managed-payment/routes/managed-payment.routes.js");
const { default: User } = await import("../src/modules/auth/models/user.model.js");
const { default: Candidate } = await import("../src/modules/candidate/models/candidate.model.js");
const { default: paymentService } = await import("../src/modules/payment/services/payment.service.js");
const { default: careerGuidanceService } = await import("../src/modules/career-guidance/services/career-guidance.service.js");
const { default: corporateLaunchpadPaymentService } = await import("../src/modules/premium/services/corporateLaunchpadPayment.service.js");
const { default: internshipProgramPaymentService } = await import("../src/modules/premium/services/internshipProgramPayment.service.js");
const { default: managedPaymentService } = await import("../src/modules/managed-payment/services/managed-payment.service.js");

const USER_ID = "64b000000000000000000001";
const CONSULTATION_ID = "64b0000000000000000000d1";
const JOB_ID = "64b0000000000000000000a1";

const buildCompleteCandidate = (overrides = {}) => ({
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
  userFindById: User.findById,
  candidateFindOne: Candidate.findOne,
  createPaymentOrder: paymentService.createPaymentOrder,
  cgCreateConsultation: careerGuidanceService.createConsultationDetails,
  cgCreateOrder: careerGuidanceService.createPaymentOrder,
  cgVerify: careerGuidanceService.verifyPayment,
  clCreateOrder: corporateLaunchpadPaymentService.createOrder,
  clVerify: corporateLaunchpadPaymentService.verifyPayment,
  ipCreateOrder: internshipProgramPaymentService.createOrder,
  ipVerify: internshipProgramPaymentService.verifyPayment,
  mpCreateOrder: managedPaymentService.createOrder,
  mpVerify: managedPaymentService.verifyPayment,
};

const restore = () => {
  User.findById = originals.userFindById;
  Candidate.findOne = originals.candidateFindOne;
  paymentService.createPaymentOrder = originals.createPaymentOrder;
  careerGuidanceService.createConsultationDetails = originals.cgCreateConsultation;
  careerGuidanceService.createPaymentOrder = originals.cgCreateOrder;
  careerGuidanceService.verifyPayment = originals.cgVerify;
  corporateLaunchpadPaymentService.createOrder = originals.clCreateOrder;
  corporateLaunchpadPaymentService.verifyPayment = originals.clVerify;
  internshipProgramPaymentService.createOrder = originals.ipCreateOrder;
  internshipProgramPaymentService.verifyPayment = originals.ipVerify;
  managedPaymentService.createOrder = originals.mpCreateOrder;
  managedPaymentService.verifyPayment = originals.mpVerify;
};

const createApp = () => {
  const app = express();
  app.use(express.json());
  app.use("/api/v1/career-guidance", careerGuidanceRoutes);
  app.use("/api/v1/premium", premiumRoutes);
  app.use("/api/v1/managed-opportunities/payment", managedPaymentRoutes);
  app.use(errorHandler);
  return app;
};

const requestJson = (app, method, path, { body, token } = {}) =>
  new Promise((resolve, reject) => {
    const server = http.createServer(app);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      const payload = body ? JSON.stringify(body) : null;
      const req = http.request(
        {
          hostname: "127.0.0.1",
          port,
          path,
          method,
          headers: {
            ...(payload ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) } : {}),
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        },
        (res) => {
          let raw = "";
          res.on("data", (chunk) => {
            raw += chunk;
          });
          res.on("end", () => {
            server.close(() => {
              resolve({ status: res.statusCode, body: raw ? JSON.parse(raw) : null });
            });
          });
        },
      );
      req.on("error", (err) => {
        server.close(() => reject(err));
      });
      if (payload) req.write(payload);
      req.end();
    });
  });

const makeStudentToken = () =>
  jwt.sign({ id: USER_ID, role: "candidate" }, process.env.JWT_SECRET, { expiresIn: "1h" });

/* ------------------- middleware unit tests ------------------- */

test("middleware: unauthenticated request returns 401", async (t) => {
  t.after(restore);
  let nextErr = null;
  await requireCompletedCandidateProfile({ user: null }, {}, (err) => {
    nextErr = err;
  });
  assert.equal(nextErr.statusCode, 401);
});

test("middleware: missing candidate returns 404 CANDIDATE_PROFILE_NOT_FOUND", async (t) => {
  t.after(restore);
  Candidate.findOne = () => thenable(null);
  let nextErr = null;
  await requireCompletedCandidateProfile({ user: { id: USER_ID } }, {}, (err) => {
    nextErr = err;
  });
  assert.equal(nextErr.statusCode, 404);
  assert.equal(nextErr.code, "CANDIDATE_PROFILE_NOT_FOUND");
});

test("middleware: stale profileCompleted=true with incomplete sections is blocked with 403 PROFILE_INCOMPLETE", async (t) => {
  t.after(restore);
  Candidate.findOne = () =>
    thenable(
      buildCompleteCandidate({
        profileCompleted: true,
        profileCompletionPercentage: 100,
        resume: null,
      }),
    );

  let nextErr = null;
  await requireCompletedCandidateProfile({ user: { id: USER_ID } }, {}, (err) => {
    nextErr = err;
  });
  assert.equal(nextErr.statusCode, 403);
  assert.equal(nextErr.code, "PROFILE_INCOMPLETE");
  assert.equal(nextErr.message, PROFILE_INCOMPLETE_MESSAGE);
});

test("middleware: all 5 sections complete calls next() without error", async (t) => {
  t.after(restore);
  Candidate.findOne = () => thenable(buildCompleteCandidate());
  let nextErr = "NOT_CALLED";
  await requireCompletedCandidateProfile({ user: { id: USER_ID } }, {}, (err) => {
    nextErr = err;
  });
  assert.equal(nextErr, undefined);
});

/* ------------------- route-level bypass & verification tests ------------------- */

test("routes: unauthenticated order requests return 401", async (t) => {
  t.after(restore);
  const app = createApp();
  const res = await requestJson(app, "POST", "/api/v1/premium/corporate-launchpad/payment/order", {
    body: { profile: "Backend" },
  });
  assert.equal(res.status, 401);
});

test("routes: incomplete student is blocked with 403 PROFILE_INCOMPLETE on all 5 purchase endpoints and creates no Razorpay order", async (t) => {
  t.after(restore);
  User.findById = () => thenable({ _id: USER_ID, email: "asha@example.com", role: "candidate", isActive: true });
  Candidate.findOne = () => thenable(buildCompleteCandidate({ profileCompleted: false, resume: null }));

  let razorpayCalls = 0;
  paymentService.createPaymentOrder = async () => {
    razorpayCalls += 1;
    return { id: "order_should_not_exist" };
  };

  const app = createApp();
  const token = makeStudentToken();

  const endpoints = [
    ["POST", "/api/v1/career-guidance/consultation-details", {
      fullName: "Asha Rao",
      mobileNumber: "9876543210",
      emailAddress: "asha@example.com",
      goalsAndChallenges: "Looking for placement guidance and mock interviews.",
    }],
    ["POST", "/api/v1/career-guidance/payment/order", { consultationId: CONSULTATION_ID, planId: "oneMonth" }],
    ["POST", "/api/v1/premium/corporate-launchpad/payment/order", { profile: "Backend" }],
    ["POST", "/api/v1/premium/internship-program/payment/order", { profile: "Frontend" }],
    ["POST", "/api/v1/managed-opportunities/payment/order", { opportunityType: "JOB", opportunityId: JOB_ID }],
  ];

  for (const [method, path, body] of endpoints) {
    const res = await requestJson(app, method, path, { token, body });
    assert.equal(res.status, 403, `Expected 403 for ${method} ${path}, got ${res.status}`);
    assert.equal(res.body?.success, false);
    assert.equal(res.body?.code, "PROFILE_INCOMPLETE");
    assert.equal(res.body?.message, PROFILE_INCOMPLETE_MESSAGE);
  }

  assert.equal(razorpayCalls, 0);
});

test("routes: complete student is allowed through all 5 purchase endpoints", async (t) => {
  t.after(restore);
  User.findById = () => thenable({ _id: USER_ID, email: "asha@example.com", role: "candidate", isActive: true });
  Candidate.findOne = () => thenable(buildCompleteCandidate());

  careerGuidanceService.createConsultationDetails = async () => ({ _id: CONSULTATION_ID });
  careerGuidanceService.createPaymentOrder = async () => ({ id: "order_cg", amount: 34900, currency: "INR" });
  corporateLaunchpadPaymentService.createOrder = async () => ({ id: "order_cl", amount: 100000, currency: "INR" });
  internshipProgramPaymentService.createOrder = async () => ({ id: "order_ip", amount: 1000000, currency: "INR" });
  managedPaymentService.createOrder = async () => ({ id: "order_mp", amount: 19900, currency: "INR" });

  const app = createApp();
  const token = makeStudentToken();

  const cgConsult = await requestJson(app, "POST", "/api/v1/career-guidance/consultation-details", {
    token,
    body: {
      fullName: "Asha Rao",
      mobileNumber: "9876543210",
      emailAddress: "asha@example.com",
      goalsAndChallenges: "Looking for placement guidance and mock interviews.",
    },
  });
  assert.equal(cgConsult.status, 201);

  const cgOrder = await requestJson(app, "POST", "/api/v1/career-guidance/payment/order", {
    token,
    body: { consultationId: CONSULTATION_ID, planId: "oneMonth" },
  });
  assert.equal(cgOrder.status, 200);

  const clOrder = await requestJson(app, "POST", "/api/v1/premium/corporate-launchpad/payment/order", {
    token,
    body: { profile: "Backend" },
  });
  assert.equal(clOrder.status, 201);

  const ipOrder = await requestJson(app, "POST", "/api/v1/premium/internship-program/payment/order", {
    token,
    body: { profile: "Frontend" },
  });
  assert.equal(ipOrder.status, 201);

  const mpOrder = await requestJson(app, "POST", "/api/v1/managed-opportunities/payment/order", {
    token,
    body: { opportunityType: "JOB", opportunityId: JOB_ID },
  });
  assert.equal(mpOrder.status, 201);
});

test("routes: all 4 payment verification endpoints remain unaffected when profile is incomplete", async (t) => {
  t.after(restore);
  User.findById = () => thenable({ _id: USER_ID, email: "asha@example.com", role: "candidate", isActive: true });
  Candidate.findOne = () => thenable(buildCompleteCandidate({ profileCompleted: false, resume: null }));

  careerGuidanceService.verifyPayment = async () => ({ status: "SUCCESS" });
  corporateLaunchpadPaymentService.verifyPayment = async () => ({ status: "SUCCESS" });
  internshipProgramPaymentService.verifyPayment = async () => ({ status: "SUCCESS" });
  managedPaymentService.verifyPayment = async () => ({ status: "SUCCESS" });

  const app = createApp();
  const token = makeStudentToken();
  const verifyPayload = {
    razorpay_order_id: "order_123",
    razorpay_payment_id: "pay_123",
    razorpay_signature: "sig_123",
  };

  for (const path of [
    "/api/v1/career-guidance/payment/verify",
    "/api/v1/premium/corporate-launchpad/payment/verify",
    "/api/v1/premium/internship-program/payment/verify",
    "/api/v1/managed-opportunities/payment/verify",
  ]) {
    const res = await requestJson(app, "POST", path, { token, body: verifyPayload });
    assert.equal(res.status, 200, `Expected 200 for ${path}, got ${res.status}`);
  }
});
