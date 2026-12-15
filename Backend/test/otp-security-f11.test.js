import assert from "node:assert/strict";
import test, { mock } from "node:test";
import bcrypt from "bcrypt";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";
process.env.SMTP_HOST = "";
process.env.SMTP_USER = "";
process.env.SMTP_PASS = "";

const captured = {
  storedOtps: [],
  sentEmails: [],
  loggerInfos: [],
  loggerErrors: [],
  consoleLogs: [],
};

mock.module(new URL("../src/config/logger.config.js", import.meta.url).href, {
  defaultExport: {
    info: (...args) => captured.loggerInfos.push(args),
    warn: () => {},
    error: (...args) => captured.loggerErrors.push(args),
  },
});

mock.module(new URL("../src/modules/auth/repositories/auth.repository.js", import.meta.url).href, {
  namedExports: {
    findUserByEmailWithoutPassword: async () => null,
    findUserByEmail: async () => null,
    findUserById: async () => null,
    createUser: async () => null,
    findOtp: async () => null,
    createOtp: async () => null,
    deleteOtp: async () => true,
    createOrUpdateOtp: async () => null,
    updateOtp: async () => null,
    findUserForPasswordReset: async () => null,
    findOtpByEmailAndPurpose: async () => null,
    updatePasswordAndClearToken: async () => null,
    updateUserById: async () => null,
    findUserByIdWithPassword: async () => null,
    updateEmail: async () => null,
    findUserByGoogleId: async () => null,
    createGoogleUser: async () => null,
  },
});

mock.module(new URL("../src/utils/otpRedis.util.js", import.meta.url).href, {
  namedExports: {
    storeOtp: async (record) => {
      captured.storedOtps.push(record);
      return true;
    },
    deleteOtp: async () => true,
    getOtp: async () => null,
    updateOtp: async () => null,
    incrementOtpAttempts: async () => null,
    hasExceededOtpAttempts: async () => false,
    markOtpVerified: async () => null,
    consumeVerifiedOtps: async () => true,
  },
});

mock.module(new URL("../src/services/email.service.js", import.meta.url).href, {
  namedExports: {
    sendMail: async () => ({ message: "ok" }),
    sendOtpEmail: async (email, otp, expiryMinutes) => {
      captured.sentEmails.push({ email, otp, expiryMinutes });
    },
    sendWelcomeEmail: async () => ({ message: "ok" }),
  },
});

const { generateOTP } = await import("../src/utils/generateOtp.js");
const { sendOtp } = await import("../src/modules/auth/services/otp.service.js");
const { OTP_PURPOSE } = await import("../src/constants/otp.constant.js");

test("F-11: generateOTP uses CSPRNG (not Math.random) and always returns 6 digits", (t) => {
  t.mock.method(Math, "random", () => {
    throw new Error("Math.random must not be used for OTP generation");
  });

  for (let i = 0; i < 25; i += 1) {
    const otp = generateOTP();
    assert.match(otp, /^[1-9]\d{5}$/);
    const num = Number(otp);
    assert.ok(num >= 100000 && num <= 999999);
  }
});

test("F-11: sendOtp never logs plaintext OTPs or PII for email or phone flows", async (t) => {
  captured.storedOtps.length = 0;
  captured.sentEmails.length = 0;
  captured.loggerInfos.length = 0;
  captured.loggerErrors.length = 0;
  captured.consoleLogs.length = 0;

  t.mock.method(console, "log", (...args) => {
    captured.consoleLogs.push(args.join(" "));
  });

  await sendOtp({ email: "SecretUser@Example.com", purpose: OTP_PURPOSE.REGISTER });
  await new Promise((resolve) => setImmediate(resolve));

  const emailOtp = captured.sentEmails[0]?.otp;
  assert.match(emailOtp, /^[1-9]\d{5}$/);
  assert.equal(await bcrypt.compare(emailOtp, captured.storedOtps[0].otpHash), true);

  await sendOtp({ phone: "+14155559999", purpose: OTP_PURPOSE.PHONE_VERIFICATION });
  assert.equal(captured.storedOtps.length, 2);

  const allLogs = [
    ...captured.consoleLogs,
    ...captured.loggerInfos.map((entry) => JSON.stringify(entry)),
    ...captured.loggerErrors.map((entry) => JSON.stringify(entry)),
  ].join("\n");

  assert.equal(allLogs.includes(emailOtp), false, "Email OTP must never appear in logs");
  assert.equal(allLogs.includes("secretuser@example.com"), false, "Email address must not be logged");
  assert.equal(allLogs.includes("+14155559999"), false, "Phone number must not be logged");
  assert.match(allLogs, /OTP generated successfully/);
});
