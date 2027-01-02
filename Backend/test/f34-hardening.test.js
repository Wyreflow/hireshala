import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { extractStreamToken } = await import("../src/utils/sessionEvents.util.js");
const { default: errorHandler } = await import("../src/middlewares/errorHandler.middleware.js");
const { default: ApiError } = await import("../src/utils/apiError.util.js");
const { default: logger } = await import("../src/config/logger.config.js");
const { default: env } = await import("../src/config/env.config.js");
const { default: paymentService } = await import("../src/modules/payment/services/payment.service.js");
const { default: paymentRepository } = await import("../src/modules/payment/repositories/payment.repository.js");
const { default: managedPaymentService } = await import("../src/modules/managed-payment/services/managed-payment.service.js");
const { default: Job } = await import("../src/modules/job/models/job.model.js");
const { PAYMENT_STATUSES } = await import("../src/modules/payment/models/payment.model.js");

const makeRes = () => {
  const res = {
    statusCode: null,
    body: null,
    clearedCookies: [],
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    clearCookie(name) {
      this.clearedCookies.push(name);
    },
  };
  return res;
};

test("F-34: extractStreamToken accepts cookie and Bearer header, and ignores query-string ?token=", () => {
  assert.equal(
    extractStreamToken({ query: { token: "leaked-query-jwt" }, cookies: {}, headers: {} }),
    null
  );
  assert.equal(
    extractStreamToken({
      query: { token: "query-jwt" },
      cookies: { accessToken: "cookie-jwt" },
      headers: {},
    }),
    "cookie-jwt"
  );
  assert.equal(
    extractStreamToken({
      query: { token: "query-jwt" },
      cookies: {},
      headers: { authorization: "Bearer header-jwt" },
    }),
    "header-jwt"
  );
});

test("F-34: errorHandler masks internal 500 errors in production while preserving 4xx operational ApiErrors", (t) => {
  const prevNodeEnv = process.env.NODE_ENV;
  const logged = [];
  t.mock.method(logger, "error", (...args) => logged.push(args));

  try {
    process.env.NODE_ENV = "production";

    const internalRes = makeRes();
    const internalErr = new Error("MongoServerError: E11000 secret index details");
    errorHandler(internalErr, {}, internalRes, () => {});
    assert.equal(internalRes.statusCode, 500);
    assert.deepEqual(internalRes.body, {
      success: false,
      code: "INTERNAL_SERVER_ERROR",
      message: "Internal Server Error",
      errors: [],
    });
    assert.equal(logged.length, 1);
    assert.match(logged[0][0], /MongoServerError/);

    const clientRes = makeRes();
    const clientErr = new ApiError(400, "Validation failed", "VALIDATION_ERROR", [
      { field: "email", message: "Email is invalid" },
    ]);
    errorHandler(clientErr, {}, clientRes, () => {});
    assert.equal(clientRes.statusCode, 400);
    assert.deepEqual(clientRes.body, {
      success: false,
      code: "VALIDATION_ERROR",
      message: "Validation failed",
      errors: [{ field: "email", message: "Email is invalid" }],
    });
    assert.equal(logged.length, 1);
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
  }
});

test("F-34: env.config.js defaults NODE_ENV to production when unset", () => {
  const envUrl = pathToFileURL(path.resolve("src/config/env.config.js")).href;
  const cleanEnv = { ...process.env };
  delete cleanEnv.NODE_ENV;
  const res = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", `import env from ${JSON.stringify(envUrl)}; console.log(env.NODE_ENV);`],
    { cwd: os.tmpdir(), env: cleanEnv, encoding: "utf8" }
  );
  assert.equal(res.status, 0, res.stderr);
  assert.equal(res.stdout.trim(), "production");
});

test("F-34: managed payment bypass requires explicit non-production opt-in and never works in production", async (t) => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevBypass = process.env.BYPASS_MANAGED_PAYMENT;
  const origJobFindById = Job.findById;
  const origFindPaid = paymentRepository.findSuccessfulPayment;

  t.after(() => {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    if (prevBypass === undefined) delete process.env.BYPASS_MANAGED_PAYMENT;
    else process.env.BYPASS_MANAGED_PAYMENT = prevBypass;
    Job.findById = origJobFindById;
    paymentRepository.findSuccessfulPayment = origFindPaid;
  });

  Job.findById = () => ({
    then: (resolve) =>
      Promise.resolve({ _id: "64b0000000000000000000a1", postedByType: "MANAGED_BY_HIRESHALA" }).then(resolve),
  });
  paymentRepository.findSuccessfulPayment = async () => null;

  // Development without explicit bypass flag must enforce payment (402)
  process.env.NODE_ENV = "development";
  delete process.env.BYPASS_MANAGED_PAYMENT;
  await assert.rejects(
    managedPaymentService.assertPaymentCompleted({
      userId: "64b000000000000000000001",
      applicationType: "JOB",
      jobId: "64b0000000000000000000a1",
    }),
    { statusCode: 402, code: "PAYMENT_REQUIRED" }
  );

  // Production with bypass flag set must STILL enforce payment (402)
  process.env.NODE_ENV = "production";
  process.env.BYPASS_MANAGED_PAYMENT = "true";
  await assert.rejects(
    managedPaymentService.assertPaymentCompleted({
      userId: "64b000000000000000000001",
      applicationType: "JOB",
      jobId: "64b0000000000000000000a1",
    }),
    { statusCode: 402, code: "PAYMENT_REQUIRED" }
  );

  // Non-production with explicit opt-in allows bypass
  process.env.NODE_ENV = "development";
  process.env.BYPASS_MANAGED_PAYMENT = "true";
  await assert.doesNotReject(
    managedPaymentService.assertPaymentCompleted({
      userId: "64b000000000000000000001",
      applicationType: "JOB",
      jobId: "64b0000000000000000000a1",
    })
  );
});

test("F-34: simulated payment creation and verification require explicit non-production opt-in", async (t) => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevAllowSim = process.env.ALLOW_SIMULATED_PAYMENTS;
  const prevKeyId = process.env.RAZORPAY_KEY_ID;
  const prevKeySecret = process.env.RAZORPAY_KEY_SECRET;
  const prevEnvKeyId = env.RAZORPAY_KEY_ID;
  const prevEnvKeySecret = env.RAZORPAY_KEY_SECRET;
  const origFindByOrderId = paymentRepository.findPaymentByOrderId;

  t.after(() => {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    if (prevAllowSim === undefined) delete process.env.ALLOW_SIMULATED_PAYMENTS;
    else process.env.ALLOW_SIMULATED_PAYMENTS = prevAllowSim;
    if (prevKeyId === undefined) delete process.env.RAZORPAY_KEY_ID;
    else process.env.RAZORPAY_KEY_ID = prevKeyId;
    if (prevKeySecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = prevKeySecret;
    env.RAZORPAY_KEY_ID = prevEnvKeyId;
    env.RAZORPAY_KEY_SECRET = prevEnvKeySecret;
    paymentRepository.findPaymentByOrderId = origFindByOrderId;
  });

  delete process.env.RAZORPAY_KEY_ID;
  delete process.env.RAZORPAY_KEY_SECRET;
  env.RAZORPAY_KEY_ID = "";
  env.RAZORPAY_KEY_SECRET = "";
  paymentRepository.findPaymentByOrderId = async () => ({
    razorpayOrderId: "order_sim_test_1",
    paymentStatus: PAYMENT_STATUSES.PENDING,
  });

  // Development without ALLOW_SIMULATED_PAYMENTS must reject both simulated order creation and verification
  process.env.NODE_ENV = "development";
  delete process.env.ALLOW_SIMULATED_PAYMENTS;
  await assert.rejects(
    paymentService.createPaymentOrder({ amount: 100, moduleType: "JOB", referenceId: "r1" }),
    /not configured/i
  );
  await assert.rejects(
    paymentService.verifyPayment({ razorpay_order_id: "order_sim_test_1" }),
    /not configured/i
  );

  // Production with ALLOW_SIMULATED_PAYMENTS=true must STILL reject simulation
  process.env.NODE_ENV = "production";
  process.env.ALLOW_SIMULATED_PAYMENTS = "true";
  await assert.rejects(
    paymentService.createPaymentOrder({ amount: 100, moduleType: "JOB", referenceId: "r1" }),
    /not configured/i
  );
  await assert.rejects(
    paymentService.verifyPayment({ razorpay_order_id: "order_sim_test_1" }),
    /not configured/i
  );
});
