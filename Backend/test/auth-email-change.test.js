import assert from "node:assert/strict";
import test, { mock } from "node:test";
import bcrypt from "bcrypt";

const state = {};
const resetState = () => {
  state.user = {
    _id: { toString: () => "user-1" },
    id: "user-1",
    email: "current@example.com",
  };
  state.usersByEmail = new Map([["current@example.com", state.user]]);
  state.otpRecordsConsumed = true;
  state.consumedOtpPairs = [];
  state.otpRecords = new Map();
  state.storedOtps = [];
  state.deletedOtps = [];
  state.sentEmails = [];
  state.recruiterProfile = null;
  state.recruiterProfileLookups = [];
  state.candidateProfile = null;
  state.candidateProfileLookups = [];
  state.sendEmailError = null;
  state.deleteOtpError = null;
  state.updateEmailError = null;
  state.updateEmailResult = { email: "new@example.com" };
  state.updatedEmails = [];
  state.authMiddlewareCalls = 0;
};

resetState();

mock.module(new URL("../src/modules/auth/repositories/auth.repository.js", import.meta.url).href, {
  namedExports: {
    findUserByEmail: async () => null,
    findUserById: async () => state.user,
    findUserByEmailWithoutPassword: async (email) => state.usersByEmail.get(email) ?? null,
    createUser: async () => null,
    findOtp: async () => null,
    createOtp: async () => null,
    deleteOtp: async () => true,
    createOrUpdateOtp: async () => null,
    updateOtp: async () => null,
    findUserForPasswordReset: async (email) => state.usersByEmail.get(email) ?? null,
    findOtpByEmailAndPurpose: async () => null,
    updatePasswordAndClearToken: async () => null,
    updateUserById: async () => null,
    findUserByIdWithPassword: async () => null,
    updateEmail: async (userId, newEmail) => {
      state.updatedEmails.push([userId, newEmail]);
      if (state.updateEmailError) throw state.updateEmailError;
      return state.updateEmailResult;
    },
    findUserByGoogleId: async () => null,
    createGoogleUser: async () => null,
  },
});

mock.module(new URL("../src/modules/recruiter/repositories/recruiter.repository.js", import.meta.url).href, {
  namedExports: {
    findRecruiterByUserId: async (userId) => {
      state.recruiterProfileLookups.push(userId);
      return state.recruiterProfile;
    },
  },
});

const findCandidateByUserId = async (userId) => {
  state.candidateProfileLookups.push(userId);
  return state.candidateProfile;
};
mock.module(new URL("../src/modules/candidate/repositories/candidate.repository.js", import.meta.url).href, {
  namedExports: {
    findCandidateByUserId,
  },
  defaultExport: {
    createCandidate: async () => state.candidateProfile,
    findCandidateByUserId,
  },
});

mock.module(new URL("../src/utils/otpRedis.util.js", import.meta.url).href, {
  namedExports: {
    consumeVerifiedOtps: async (pairs) => {
      state.consumedOtpPairs.push(pairs);
      return state.otpRecordsConsumed;
    },
    deleteOtp: async (...args) => {
      state.deletedOtps.push(args);
      if (state.deleteOtpError) throw state.deleteOtpError;
      return true;
    },
    getOtp: async (email, purpose) =>
      state.otpRecords.get(`${purpose}:${email.toLowerCase().trim()}`) ?? null,
    incrementOtpAttempts: async () => null,
    markOtpVerified: async (email, purpose) => {
      const key = `${purpose}:${email.toLowerCase().trim()}`;
      const record = state.otpRecords.get(key);
      if (record) record.isVerified = true;
      return record;
    },
    storeOtp: async (otp) => {
      state.storedOtps.push(otp);
      return true;
    },
    consumeOtp: async () => null,
    acquireOtpResendCooldown: async () => true,
    releaseOtpResendCooldown: async () => true,
    OTP_RESEND_COOLDOWN_SECONDS: 60,
    MAX_OTP_ATTEMPTS: 5,
  },
});

mock.module(new URL("../src/services/email.service.js", import.meta.url).href, {
  namedExports: {
    sendMail: async (message) => {
      state.sentEmails.push(message);
      return true;
    },
    sendWelcomeEmail: async () => true,
    sendOtpEmail: async (email, otp, expiryMinutes, registrationDetails) => {
      state.sentEmails.push({ email, otp, expiryMinutes, registrationDetails });
      if (state.sendEmailError) throw state.sendEmailError;
    },
  },
});

const { OTP_PURPOSE } = await import("../src/constants/otp.constant.js");
const { changeEmailService } = await import("../src/modules/auth/services/changeemail.service.js");
const { forgotPasswordService } = await import(
  "../src/modules/auth/services/forgotpassword.service.js"
);
const { sendOtp } = await import("../src/modules/auth/services/otp.service.js");
const { sendOtpController, verifyOtp, changeEmailController } = await import(
  "../src/modules/auth/controllers/auth.controller.js"
);
const { sendOtpSchema } = await import("../src/modules/auth/validations/otp.validation.js");
const { verifyOtpSchema } = await import("../src/modules/auth/validations/verifyotp.validation.js");

const responseStub = () => ({
  statusCode: null,
  body: null,
  clearedCookies: [],
  status(code) {
    this.statusCode = code;
    return this;
  },
  clearCookie(name, options) {
    this.clearedCookies.push({ name, options });
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

test.beforeEach(() => resetState());

test("forgot password rejects disabled accounts without creating or sending an OTP", async () => {
  state.usersByEmail.set("blocked@example.com", {
    email: "blocked@example.com",
    isActive: false,
    isEmailVerified: true,
  });

  await assert.rejects(
    () => forgotPasswordService("blocked@example.com"),
    (err) => err.statusCode === 403 && /disabled/i.test(err.message),
  );

  assert.equal(state.deletedOtps.length, 0);
  assert.equal(state.storedOtps.length, 0);
  assert.equal(state.sentEmails.length, 0);
});

test("forgot password sends the personalized reset template for an active candidate", async () => {
  state.usersByEmail.set("candidate@example.com", {
    _id: "candidate-user-id",
    email: "candidate@example.com",
    role: "candidate",
    provider: "LOCAL",
    isActive: true,
    isEmailVerified: true,
  });
  state.candidateProfile = {
    firstName: "Asha",
    lastName: "Rao",
  };

  await forgotPasswordService("candidate@example.com");

  assert.equal(state.storedOtps.length, 1);
  assert.equal(state.sentEmails.length, 1);
  assert.equal(state.sentEmails[0].subject, "Password Reset OTP – Hireshala");
  assert.match(state.sentEmails[0].html, /Hi <strong>Asha Rao<\/strong>/);
  assert.match(state.sentEmails[0].text, /Hi Asha Rao,/);
  assert.match(state.sentEmails[0].text, /valid for 10 minutes/i);
});

test("change email normalizes the new address and consumes both verified OTPs", async () => {
  state.usersByEmail.set("new@example.com", state.user);
  const updated = await changeEmailService("user-1", " New@Example.com ");

  assert.equal(updated, true);
  assert.deepEqual(state.consumedOtpPairs, [[
    { email: "current@example.com", purpose: OTP_PURPOSE.CHANGE_EMAIL_CURRENT },
    { email: "new@example.com", purpose: OTP_PURPOSE.CHANGE_EMAIL },
  ]]);
  assert.deepEqual(state.updatedEmails, [["user-1", "new@example.com"]]);
});

test("change email rejects missing users, the current address, and addresses owned by another user", async () => {
  state.user = null;
  await assert.rejects(changeEmailService("missing", "new@example.com"), { statusCode: 404 });

  resetState();
  await assert.rejects(changeEmailService("user-1", " CURRENT@example.com "), {
    statusCode: 400,
  });

  resetState();
  state.usersByEmail.set("taken@example.com", { _id: { toString: () => "user-2" } });
  await assert.rejects(changeEmailService("user-1", "taken@example.com"), {
    statusCode: 409,
  });
});

test("change email requires both OTPs and handles missing or conflicting database updates", async () => {
  state.otpRecordsConsumed = false;
  await assert.rejects(changeEmailService("user-1", "new@example.com"), {
    statusCode: 400,
  });

  resetState();
  state.updateEmailResult = null;
  await assert.rejects(changeEmailService("user-1", "new@example.com"), {
    statusCode: 404,
  });

  resetState();
  state.updateEmailError = Object.assign(new Error("duplicate key"), { code: 11000 });
  await assert.rejects(changeEmailService("user-1", "new@example.com"), {
    statusCode: 409,
  });

  resetState();
  state.updateEmailError = new Error("database unavailable");
  await assert.rejects(changeEmailService("user-1", "new@example.com"), /database unavailable/);
});

test("change email OTP service stores and sends normalized email change codes", async () => {
  await assert.equal(
    await sendOtp({ email: " New@Example.com ", purpose: OTP_PURPOSE.CHANGE_EMAIL }),
    true,
  );
  assert.equal(state.storedOtps[0].email, "new@example.com");
  assert.equal(state.sentEmails[0].email, "new@example.com");
  assert.equal(state.storedOtps[0].isVerified, false);
});

test("OTP service validates protected purposes and cleans up codes when email delivery fails", async () => {
  state.usersByEmail.delete("current@example.com");
  await assert.rejects(
    sendOtp({ email: "current@example.com", purpose: OTP_PURPOSE.CHANGE_EMAIL_CURRENT }),
    { statusCode: 404 },
  );

  resetState();
  state.usersByEmail.set("new@example.com", { _id: { toString: () => "other" } });
  await assert.rejects(
    sendOtp({ email: "new@example.com", purpose: OTP_PURPOSE.CHANGE_EMAIL }),
    { statusCode: 409 },
  );

  resetState();
  state.sendEmailError = new Error("mailer unavailable");
  await assert.rejects(
    sendOtp({ email: "new@example.com", purpose: OTP_PURPOSE.CHANGE_EMAIL }),
    { statusCode: 503 },
  );
  assert.equal(state.deletedOtps.length, 1);
});

test("OTP service handles cleanup failures, phone OTPs, and background email delivery", async (t) => {
  state.sendEmailError = new Error("mailer unavailable");
  state.deleteOtpError = new Error("Redis unavailable");
  await assert.rejects(
    sendOtp({ email: "new@example.com", purpose: OTP_PURPOSE.CHANGE_EMAIL }),
    { statusCode: 503 },
  );

  resetState();
  t.mock.method(console, "log", () => {});
  await sendOtp({ phone: "+14155550123", purpose: OTP_PURPOSE.PHONE_VERIFICATION });
  assert.equal(state.storedOtps[0].email, "+14155550123");
  assert.equal(state.sentEmails.length, 0);

  resetState();
  state.sendEmailError = new Error("background failure");
  await sendOtp({ email: "new@example.com", purpose: OTP_PURPOSE.REGISTER });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(state.storedOtps[0].email, "new@example.com");
});

test("registration OTP requests reject already-verified emails and allow unverified resend", async () => {
  state.usersByEmail.set("verified@example.com", { isEmailVerified: true });
  state.usersByEmail.set("unverified@example.com", { isEmailVerified: false });

  await assert.rejects(
    sendOtp({ email: "verified@example.com", purpose: OTP_PURPOSE.REGISTER }),
    { statusCode: 409, message: "Email already exists" },
  );

  assert.equal(state.storedOtps.length, 0);
  assert.equal(state.sentEmails.length, 0);

  await sendOtp({ email: "unverified@example.com", purpose: OTP_PURPOSE.REGISTER });
  assert.equal(state.storedOtps.length, 1);
  assert.equal(state.sentEmails.length, 1);

  const errors = [];
  await sendOtpController(
    {
      body: { email: " Verified@Example.com ", purpose: OTP_PURPOSE.REGISTER },
    },
    responseStub(),
    (error) => errors.push(error),
  );
  assert.equal(errors[0].statusCode, 409);
  assert.equal(errors[0].message, "Email already exists");
});

test("recruiter registration OTP includes the recruiter's name and company details", async () => {
  const recruiterUser = {
    _id: "recruiter-user-id",
    role: "recruiter",
    isEmailVerified: false,
  };
  state.usersByEmail.set("recruiter@example.com", recruiterUser);
  state.recruiterProfile = {
    firstName: "Asha",
    companyName: "Acme & Co.",
  };

  await sendOtp({
    email: "recruiter@example.com",
    purpose: OTP_PURPOSE.REGISTER,
  });

  assert.deepEqual(state.recruiterProfileLookups, ["recruiter-user-id"]);
  assert.deepEqual(state.sentEmails[0].registrationDetails, {
    type: "recruiter",
    firstName: "Asha",
    companyName: "Acme & Co.",
  });
  assert.equal(state.sentEmails[0].expiryMinutes, 10);
  assert.match(state.sentEmails[0].otp, /^\d{6}$/);
});

test("student registration OTP includes the student's full name", async () => {
  state.usersByEmail.set("student@example.com", {
    _id: "student-user-id",
    role: "candidate",
    isEmailVerified: false,
  });
  state.candidateProfile = {
    firstName: "Asha",
    lastName: "Rao",
  };

  await sendOtp({
    email: "student@example.com",
    purpose: OTP_PURPOSE.REGISTER,
  });

  assert.deepEqual(state.candidateProfileLookups, ["student-user-id"]);
  assert.deepEqual(state.sentEmails[0].registrationDetails, {
    type: "student",
    studentName: "Asha Rao",
  });
  assert.equal(state.sentEmails[0].expiryMinutes, 10);
  assert.match(state.sentEmails[0].otp, /^\d{6}$/);
});

test("email change OTP schemas require an email and accept the current-email purpose", () => {
  assert.equal(
    sendOtpSchema.safeParse({
      email: " Current@Example.com ",
      purpose: OTP_PURPOSE.CHANGE_EMAIL_CURRENT,
    }).success,
    true,
  );
  assert.equal(
    sendOtpSchema.safeParse({ purpose: OTP_PURPOSE.CHANGE_EMAIL }).success,
    false,
  );
  assert.equal(
    verifyOtpSchema.safeParse({
      email: "new@example.com",
      otp: "123456",
      purpose: OTP_PURPOSE.CHANGE_EMAIL,
    }).success,
    true,
  );
  assert.equal(
    verifyOtpSchema.safeParse({
      otp: "123456",
      purpose: OTP_PURPOSE.CHANGE_EMAIL_CURRENT,
    }).success,
    false,
  );
});

test("OTP controllers enforce current-email verification before new-email OTP actions", async () => {
  const errors = [];
  const response = responseStub();

  await sendOtpController(
    {
      user: { email: "current@example.com" },
      body: { email: "wrong@example.com", purpose: OTP_PURPOSE.CHANGE_EMAIL_CURRENT },
    },
    responseStub(),
    (error) => errors.push(error),
  );
  assert.equal(errors[0].statusCode, 403);

  errors.length = 0;
  await sendOtpController(
    {
      user: { email: "current@example.com" },
      body: { email: "new@example.com", purpose: OTP_PURPOSE.CHANGE_EMAIL },
    },
    responseStub(),
    (error) => errors.push(error),
  );
  assert.equal(errors[0].statusCode, 400);

  state.otpRecords.set(
    `${OTP_PURPOSE.CHANGE_EMAIL_CURRENT}:current@example.com`,
    { isVerified: true },
  );
  await sendOtpController(
    {
      user: { email: "current@example.com" },
      body: { email: "new@example.com", purpose: OTP_PURPOSE.CHANGE_EMAIL },
    },
    response,
    (error) => errors.push(error),
  );
  assert.equal(response.statusCode, 200);
  assert.equal(state.sentEmails.length, 1);

  const currentResponse = responseStub();
  await sendOtpController(
    {
      user: { email: "current@example.com" },
      body: { email: " CURRENT@example.com ", purpose: OTP_PURPOSE.CHANGE_EMAIL_CURRENT },
    },
    currentResponse,
    (error) => errors.push(error),
  );
  assert.equal(currentResponse.statusCode, 200);
  assert.equal(state.sentEmails.length, 2);
});

test("OTP verification controller checks both addresses before saving the new email", async () => {
  const errors = [];
  const response = responseStub();
  const newAddress = "new@example.com";
  const otp = "123456";
  const otpHash = await bcrypt.hash(otp, 4);

  await verifyOtp(
    {
      user: { email: "current@example.com" },
      body: { email: "wrong@example.com", otp, purpose: OTP_PURPOSE.CHANGE_EMAIL_CURRENT },
    },
    responseStub(),
    (error) => errors.push(error),
  );
  assert.equal(errors[0].statusCode, 403);

  errors.length = 0;
  await verifyOtp(
    {
      user: { email: "current@example.com" },
      body: { email: newAddress, otp, purpose: OTP_PURPOSE.CHANGE_EMAIL },
    },
    responseStub(),
    (error) => errors.push(error),
  );
  assert.equal(errors[0].statusCode, 400);

  state.otpRecords.set(
    `${OTP_PURPOSE.CHANGE_EMAIL_CURRENT}:current@example.com`,
    { isVerified: true },
  );
  state.otpRecords.set(`${OTP_PURPOSE.CHANGE_EMAIL}:${newAddress}`, {
    attempts: 0,
    isVerified: false,
    otpHash,
  });
  await verifyOtp(
    {
      user: { email: "current@example.com" },
      body: { email: newAddress, otp, purpose: OTP_PURPOSE.CHANGE_EMAIL },
    },
    response,
    (error) => errors.push(error),
  );
  assert.equal(response.statusCode, 200);
  assert.equal(
    state.otpRecords.get(`${OTP_PURPOSE.CHANGE_EMAIL}:${newAddress}`).isVerified,
    true,
  );

  const currentOtp = "654321";
  state.otpRecords.set(`${OTP_PURPOSE.CHANGE_EMAIL_CURRENT}:current@example.com`, {
    attempts: 0,
    isVerified: false,
    otpHash: await bcrypt.hash(currentOtp, 4),
  });
  const currentResponse = responseStub();
  await verifyOtp(
    {
      user: { email: "current@example.com" },
      body: {
        email: " CURRENT@example.com ",
        otp: currentOtp,
        purpose: OTP_PURPOSE.CHANGE_EMAIL_CURRENT,
      },
    },
    currentResponse,
    (error) => errors.push(error),
  );
  assert.equal(currentResponse.statusCode, 200);
  assert.equal(
    state.otpRecords.get(`${OTP_PURPOSE.CHANGE_EMAIL_CURRENT}:current@example.com`).isVerified,
    true,
  );
});

test("change email controller returns success and forwards service errors", async () => {
  const response = responseStub();
  const errors = [];

  await changeEmailController(
    { user: { id: "user-1" }, body: { newEmail: "new@example.com" } },
    response,
    (error) => errors.push(error),
  );
  assert.equal(response.statusCode, 200);

  state.otpRecordsConsumed = false;
  await changeEmailController(
    { user: { id: "user-1" }, body: { newEmail: "another@example.com" } },
    responseStub(),
    (error) => errors.push(error),
  );
  assert.equal(errors[0].statusCode, 400);
});

test("email change auth routes authenticate only change-email OTP purposes", async () => {
  mock.module(new URL("../src/middlewares/auth.middleware.js", import.meta.url).href, {
    namedExports: {
      authMiddleware: (req, res, next) => {
        state.authMiddlewareCalls += 1;
        next();
      },
    },
  });
  const { default: router } = await import("../src/modules/auth/routes/auth.routes.js");
  const route = router.stack.find((layer) => layer.route?.path === "/send-otp").route;
  const authHandler = route.stack.find(
    (layer) => layer.name === "authenticateChangeEmailOtp"
  ).handle;

  authHandler(
    { body: { purpose: OTP_PURPOSE.CHANGE_EMAIL_CURRENT } },
    {},
    () => {},
  );
  authHandler({ body: { purpose: "LOGIN" } }, {}, () => {});

  assert.equal(state.authMiddlewareCalls, 1);
});
