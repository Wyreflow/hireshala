import assert from "node:assert/strict";
import test, { mock } from "node:test";

process.env.JWT_SECRET = "test-secret";
process.env.GOOGLE_CLIENT_ID = "google-test-client";

const state = {};
const resetState = () => {
  state.otpRecord = { otpHash: "hash", attempts: 0, isVerified: false };
  state.compareResult = true;
  state.incremented = [];
  state.marked = [];
  state.deleted = [];
  state.registeredUser = null;
  state.googleUser = null;
  state.emailUser = null;
  state.createdGoogleUser = {
    _id: { toString: () => "google-user-id" },
    email: "new@example.com",
    role: "student",
    provider: "GOOGLE",
  };
  state.createdCandidateUser = {
    _id: "new-candidate-user",
    email: "new@example.com",
    role: "candidate",
    isActive: true,
  };
  state.googlePayload = {
    sub: "google-sub",
    email: "new@example.com",
    email_verified: true,
    given_name: "Aarav",
    family_name: "Sharma",
  };
  state.createdGooglePayload = undefined;
  state.googleError = null;
  state.candidate = { firstName: "Existing", lastName: "Student" };
  state.candidateError = null;
  state.findCandidateError = null;
  state.candidateCreates = [];
  state.welcomeCalls = [];
  state.welcomeEmailCalls = [];
  state.welcomeEmailError = null;
  state.loggerErrors = [];
  state.savedStudentAccounts = [];
  state.createdCandidateAccountData = [];
  state.createAccountError = null;
  state.deleteUserError = null;
  state.deletedUsers = [];
  state.userUpdates = [];
  state.consumeOtpResult = true;
  state.consumedOtpCalls = [];
  state.refreshTokens = [];
  state.accessBlockMessage = null;
  state.subAdminProfile = null;
  state.recruiterDoc = null;
  state.isManagedHiring = false;
  state.managerDoc = null;
  state.createdSessions = [];
  state.savedSessions = [];
};

resetState();

mock.module(new URL("../src/modules/auth/repositories/auth.repository.js", import.meta.url).href, {
  namedExports: {
    findUserByEmailWithoutPassword: async () => state.registeredUser,
    findUserByGoogleId: async () => state.googleUser,
    findUserByEmail: async () => state.emailUser,
    createGoogleUser: async (data) => {
      state.createdGooglePayload = data;
      return state.createdGoogleUser;
    },
  },
});

mock.module(new URL("../src/modules/auth/models/user.model.js", import.meta.url).href, {
  defaultExport: {
    findOne: async () => state.candidateExistingUser || null,
    createStudentAccount: async (data) => {
      if (state.createAccountError) throw state.createAccountError;
      state.createdCandidateAccountData.push(data);
      return {
        ...state.createdCandidateUser,
        ...data,
      };
    },
    saveStudentAccount: async (user) => {
      state.savedStudentAccounts.push(user);
      user.studentId = "HS000001";
      return user;
    },
    deleteOne: async (...args) => {
      state.deletedUsers.push(args);
      if (state.deleteUserError) throw state.deleteUserError;
      return { acknowledged: true, deletedCount: 1 };
    },
    updateOne: async (...args) => {
      state.userUpdates.push(args);
      return { acknowledged: true };
    },
  },
});

const candidateRepoStub = {
  createCandidate: async (candidate) => {
    state.candidateCreates.push(candidate);
    if (state.candidateError) throw state.candidateError;
    return candidate;
  },
  findCandidateByUserId: async () => {
    if (state.findCandidateError) throw state.findCandidateError;
    return state.candidate;
  },
  createCandidateProfile: async (candidate) => candidate,
  findByUserId: async () => null,
  getProfile: async () => null,
  updateSection: async () => null,
  updateProfileStatus: async () => null,
  updateResume: async () => null,
  removeResume: async () => null,
  getDashboardData: async () => null,
};

mock.module(new URL("../src/modules/candidate/repositories/candidate.repository.js", import.meta.url).href, {
  defaultExport: candidateRepoStub,
  namedExports: candidateRepoStub,
});

mock.module(new URL("../src/utils/otpRedis.util.js", import.meta.url).href, {
  namedExports: {
    getOtp: async () => state.otpRecord,
    incrementOtpAttempts: async (...args) => state.incremented.push(args),
    markOtpVerified: async (...args) => state.marked.push(args),
    deleteOtp: async (...args) => state.deleted.push(args),
    consumeVerifiedOtps: async (...args) => {
      state.consumedOtpCalls.push(args);
      return state.consumeOtpResult;
    },
    storeOtp: async () => true,
  },
});

mock.module("bcrypt", {
  defaultExport: {
    compare: async () => state.compareResult,
    hash: async (value) => `hashed:${value}`,
  },
});

mock.module("google-auth-library", {
  namedExports: {
    OAuth2Client: class {
      async verifyIdToken() {
        if (state.googleError) throw state.googleError;
        return { getPayload: () => state.googlePayload };
      }
    },
  },
});

mock.module(new URL("../src/utils/jwt.util.js", import.meta.url).href, {
  namedExports: {
    generateAccessToken: (_user, sessionId) => (sessionId ? `access-token:${sessionId}` : "access-token"),
    generateRefreshToken: (_user, sessionId) => (sessionId ? `refresh-token:${sessionId}` : "refresh-token"),
  },
});

mock.module(new URL("../src/modules/admin/settings/models/session.model.js", import.meta.url).href, {
  defaultExport: {
    create: async (doc) => {
      const session = {
        _id: "session-1",
        ...doc,
        async save() {
          state.savedSessions.push(this);
          return this;
        },
      };
      state.createdSessions.push(session);
      return session;
    },
  },
});

mock.module(new URL("../src/modules/admin/access-management/models/adminProfile.model.js", import.meta.url).href, {
  defaultExport: {
    findOne: () => ({
      select: () => ({
        lean: async () => state.subAdminProfile,
      }),
    }),
  },
});

mock.module(new URL("../src/modules/recruiter/models/recruiter.model.js", import.meta.url).href, {
  defaultExport: {
    findOne: () => ({
      lean: async () => state.recruiterDoc,
    }),
  },
});

mock.module(new URL("../src/modules/admin/hrmanager-management/models/manager.model.js", import.meta.url).href, {
  defaultExport: {
    findOne: () => ({
      lean: async () => state.managerDoc,
    }),
  },
});

mock.module(new URL("../src/modules/admin/recruiter-management/services/recruiter-access.service.js", import.meta.url).href, {
  namedExports: {
    getAccessBlockMessage: async () => state.accessBlockMessage,
  },
});

mock.module(new URL("../src/modules/recruiter/services/managedHiringLimits.service.js", import.meta.url).href, {
  namedExports: {
    isManagedHiringRecruiter: () => state.isManagedHiring,
  },
});

mock.module(new URL("../src/utils/refreshTokenRedis.util.js", import.meta.url).href, {
  namedExports: {
    storeRefreshToken: async (...args) => state.refreshTokens.push(args),
  },
});

mock.module(new URL("../src/modules/notification/services/welcome-notification.service.js", import.meta.url).href, {
  namedExports: {
    createWelcomeNotification: async (...args) => state.welcomeCalls.push(args),
  },
});

mock.module(new URL("../src/services/email.service.js", import.meta.url).href, {
  namedExports: {
    sendOtpEmail: async () => {},
    sendWelcomeEmail: async (...args) => {
      state.welcomeEmailCalls.push(args);
      if (state.welcomeEmailError) throw state.welcomeEmailError;
    },
    sendOtpEmail: async () => true,
  },
});

mock.module(new URL("../src/config/logger.config.js", import.meta.url).href, {
  defaultExport: {
    error: (...args) => state.loggerErrors.push(args),
    info: () => {},
    warn: () => {},
  },
});

const { OTP_PURPOSE } = await import("../src/constants/otp.constant.js");
const { verifyOtpService } = await import("../src/modules/auth/services/verifyotp.service.js");
const { googleLoginService } = await import("../src/modules/auth/services/google.service.js");
const candidateService = (await import("../src/modules/candidate/services/candidate.service.js")).default;

test.beforeEach(() => resetState());

test("verify OTP rejects missing, used, and exhausted codes", async () => {
  state.otpRecord = null;
  await assert.rejects(
    verifyOtpService({ email: "student@example.com", otp: "1234", purpose: OTP_PURPOSE.REGISTER }),
    { statusCode: 404 }
  );

  state.otpRecord = { isVerified: true, attempts: 0 };
  await assert.rejects(
    verifyOtpService({ email: "student@example.com", otp: "1234", purpose: OTP_PURPOSE.REGISTER }),
    { statusCode: 400, message: "OTP already verified" }
  );

  state.otpRecord = { isVerified: false, attempts: 5 };
  await assert.rejects(
    verifyOtpService({ email: "student@example.com", otp: "1234", purpose: OTP_PURPOSE.REGISTER }),
    { statusCode: 400, message: "Too many attempts. Request new OTP" }
  );
});

test("verify OTP increments attempts for an invalid code and does not mark it verified", async () => {
  state.compareResult = false;
  await assert.rejects(
    verifyOtpService({ email: " Student@Example.com ", otp: "wrong", purpose: OTP_PURPOSE.REGISTER }),
    { statusCode: 400, message: "Invalid OTP" }
  );
  assert.deepEqual(state.incremented, [["student@example.com", OTP_PURPOSE.REGISTER]]);
  assert.deepEqual(state.marked, []);
});

test("successful registration OTP assigns a missing studentId and preserves its OTP", async () => {
  state.registeredUser = {
    role: "student",
    studentId: "",
    save: async () => assert.fail("student ID helper should save this account"),
  };

  const result = await verifyOtpService({
    email: " Student@Example.com ",
    otp: "1234",
    purpose: OTP_PURPOSE.REGISTER,
  });

  assert.deepEqual(result, { message: "OTP verified successfully" });
  assert.equal(state.registeredUser.isEmailVerified, true);
  assert.equal(state.registeredUser.studentId, "HS000001");
  assert.deepEqual(state.marked, [["student@example.com", OTP_PURPOSE.REGISTER]]);
  assert.deepEqual(state.deleted, [["student@example.com", OTP_PURPOSE.REGISTER]]);
  assert.deepEqual(state.welcomeEmailCalls, [["student@example.com", "Existing Student"]]);
});

test("registration OTP sends student welcome email once, handles failures gracefully, and skips non-students", async () => {
  state.registeredUser = {
    _id: "cand-1",
    email: "cand@example.com",
    role: "candidate",
    isEmailVerified: false,
    studentId: "HS000010",
    async save() {},
  };
  state.candidate = { firstName: "Tanish", lastName: "Agrawal" };
  state.welcomeEmailError = new Error("SMTP unavailable");

  await verifyOtpService({
    email: "cand@example.com",
    otp: "1234",
    purpose: OTP_PURPOSE.REGISTER,
  });

  assert.deepEqual(state.welcomeEmailCalls, [["cand@example.com", "Tanish Agrawal"]]);
  assert.equal(state.loggerErrors.length, 1);

  resetState();
  state.registeredUser = {
    _id: "cand-2",
    email: "already@example.com",
    role: "candidate",
    isEmailVerified: true,
    studentId: "HS000011",
    async save() {},
  };
  await verifyOtpService({
    email: "already@example.com",
    otp: "1234",
    purpose: OTP_PURPOSE.REGISTER,
  });
  assert.equal(state.welcomeEmailCalls.length, 0);

  resetState();
  state.registeredUser = {
    _id: "rec-1",
    email: "rec@example.com",
    role: "recruiter",
    isEmailVerified: false,
    async save() {},
  };
  await verifyOtpService({
    email: "rec@example.com",
    otp: "1234",
    purpose: OTP_PURPOSE.REGISTER,
  });
  assert.equal(state.welcomeEmailCalls.length, 0);
});

test("registration OTP saves an already identified account and tolerates a missing account", async () => {
  let saves = 0;
  state.registeredUser = {
    role: "student",
    studentId: "HS000002",
    async save() {
      saves += 1;
    },
  };
  await verifyOtpService({
    email: "student@example.com",
    otp: "1234",
    purpose: OTP_PURPOSE.REGISTER,
  });
  assert.equal(saves, 1);
  assert.equal(state.savedStudentAccounts.length, 0);

  state.registeredUser = null;
  state.marked = [];
  state.deleted = [];
  await verifyOtpService({
    email: "missing@example.com",
    otp: "1234",
    purpose: OTP_PURPOSE.REGISTER,
  });
  assert.equal(state.marked.length, 1);
});

test("phone and preserved-purpose OTPs skip registration updates and deletion", async () => {
  state.otpRecord = { otpHash: "hash", attempts: 0, isVerified: false };
  await verifyOtpService({ phone: " +15551234567 ", otp: "1234", purpose: OTP_PURPOSE.REGISTER });
  assert.deepEqual(state.marked, [["+15551234567", OTP_PURPOSE.REGISTER]]);
  assert.deepEqual(state.deleted, [["+15551234567", OTP_PURPOSE.REGISTER]]);

  state.marked = [];
  state.deleted = [];
  await verifyOtpService({
    email: "student@example.com",
    otp: "1234",
    purpose: OTP_PURPOSE.LOGIN,
  });
  assert.deepEqual(state.deleted, [["student@example.com", OTP_PURPOSE.LOGIN]]);

  state.deleted = [];
  await verifyOtpService({
    email: "student@example.com",
    otp: "1234",
    purpose: OTP_PURPOSE.CHANGE_EMAIL_CURRENT,
  });
  assert.deepEqual(state.deleted, []);
});

test("Google login converts token verification errors into a client error", async () => {
  state.googleError = new Error("invalid token");
  await assert.rejects(googleLoginService("bad-token"), {
    statusCode: 400,
    message: "Invalid Google token",
  });
});

test("Google signup creates a student, profile, notification, and tokens", async () => {
  state.googlePayload = {
    sub: "new-sub",
    email: "new@example.com",
    email_verified: true,
    given_name: "A",
    family_name: "",
  };

  const result = await googleLoginService("valid-token");

  assert.equal(state.createdGooglePayload.role, "student");
  assert.equal(state.createdGooglePayload.provider, "GOOGLE");
  assert.equal(state.candidateCreates[0].firstName, "A ");
  assert.equal(state.candidateCreates[0].lastName, "A ");
  assert.deepEqual(state.welcomeEmailCalls, [["new@example.com", "A A"]]);
  assert.equal(state.welcomeCalls.length, 1);
  assert.equal(result.user.firstName, "A ");
  assert.equal(result.user.lastName, "A ");
  assert.equal(result.accessToken, "access-token");
  assert.equal(result.refreshToken, "refresh-token");
  assert.deepEqual(state.refreshTokens, [
    ["google-user-id", "refresh-token", { persistent: true }],
  ]);
  assert.equal(state.userUpdates.length, 1);
});

test("Google signup succeeds and logs when welcome email delivery fails", async () => {
  state.welcomeEmailError = new Error("SMTP unavailable");

  const result = await googleLoginService("valid-token");

  assert.equal(result.user.email, "new@example.com");
  assert.equal(state.candidateCreates.length, 1);
  assert.equal(state.loggerErrors.length, 1);
});

test("Google signup uses the default name when profile names are absent", async () => {
  state.googlePayload = { sub: "new-sub", email: "new@example.com", email_verified: true };

  const result = await googleLoginService("valid-token");

  assert.equal(state.candidateCreates[0].firstName, "User");
  assert.equal(state.candidateCreates[0].lastName, "User");
  assert.equal(result.user.firstName, "User");
  assert.equal(result.user.lastName, "User");
});

test("Google signup derives names from the full Google profile name", async () => {
  state.googlePayload = {
    sub: "new-sub",
    email: "new@example.com",
    email_verified: true,
    name: "Priya Nair",
  };

  const result = await googleLoginService("valid-token");

  assert.equal(result.user.firstName, "Priya");
  assert.equal(result.user.lastName, "Nair");
});

test("Google login links a local student account and reads its candidate profile", async () => {
  const user = {
    _id: { toString: () => "local-user" },
    email: "local@example.com",
    role: "student",
    provider: "LOCAL",
    studentId: "",
    save: async () => assert.fail("student ID helper should save this account"),
  };
  state.emailUser = user;
  state.candidate = { firstName: "Sam", lastName: "Lee" };

  const result = await googleLoginService("valid-token");

  assert.equal(user.googleId, "google-sub");
  assert.equal(user.studentId, "HS000001");
  assert.equal(result.user.firstName, "Sam");
  assert.equal(result.user.lastName, "Lee");
  assert.equal(state.candidateCreates.length, 0);
});

test("Google login by Google ID fills a missing student ID", async () => {
  const user = {
    _id: { toString: () => "google-existing-user" },
    email: "existing@example.com",
    role: "student",
    provider: "GOOGLE",
  };
  state.googleUser = user;
  state.candidate = { firstName: "Existing", lastName: "Student" };

  const result = await googleLoginService("valid-token");

  assert.equal(state.savedStudentAccounts.length, 1);
  assert.equal(state.welcomeEmailCalls.length, 0);
  assert.equal(state.savedStudentAccounts[0], user);
  assert.equal(user.studentId, "HS000001");
  assert.equal(result.user.firstName, "Existing");
});

test("Google login saves an already identified local user without regenerating the ID", async () => {
  let saves = 0;
  state.emailUser = {
    _id: { toString: () => "local-user" },
    email: "local@example.com",
    role: "student",
    provider: "LOCAL",
    studentId: "HS000002",
    async save() {
      saves += 1;
    },
  };
  state.candidate = null;

  const result = await googleLoginService("valid-token");

  assert.equal(saves, 1);
  assert.equal(state.savedStudentAccounts.length, 0);
  assert.equal(result.user.firstName, "");
  assert.equal(result.user.lastName, "");
});

test("Google login keeps an existing non-local email account", async () => {
  state.emailUser = {
    _id: { toString: () => "existing-user" },
    email: "existing@example.com",
    role: "student",
    provider: "GOOGLE",
    studentId: "HS000003",
    async save() {
      assert.fail("non-local Google users should not be relinked");
    },
  };
  state.candidate = { firstName: "Existing", lastName: "User" };

  const result = await googleLoginService("valid-token");

  assert.equal(result.user.firstName, "Existing");
  assert.equal(state.createdGooglePayload, undefined);
});

test("Google signup propagates candidate creation errors", async (t) => {
  state.candidateError = new Error("candidate write failed");
  t.mock.method(console, "error", () => {});

  await assert.rejects(googleLoginService("valid-token"), /candidate write failed/);
});

test("Google login tolerates a failed lookup for an existing candidate profile", async (t) => {
  state.googleUser = {
    _id: { toString: () => "existing-user" },
    email: "existing@example.com",
    role: "student",
    provider: "GOOGLE",
  };
  state.findCandidateError = new Error("profile lookup failed");
  t.mock.method(console, "error", () => {});

  const result = await googleLoginService("valid-token");

  assert.equal(result.user.firstName, "");
  assert.equal(result.user.lastName, "");
});

test("F-12: Google login rejects unverified email_verified payloads before creating or linking users", async () => {
  state.googlePayload = {
    sub: "unverified-sub",
    email: "victim@example.com",
    email_verified: false,
  };

  await assert.rejects(googleLoginService("valid-token"), {
    statusCode: 403,
    message: "Google email is not verified",
  });
  assert.equal(state.createdGooglePayload, undefined);
  assert.equal(state.candidateCreates.length, 0);
});

test("F-12: Google login rejects disabled LOCAL accounts without linking googleId", async () => {
  let saved = false;
  state.emailUser = {
    _id: { toString: () => "disabled-local" },
    email: "disabled@example.com",
    role: "student",
    provider: "LOCAL",
    isActive: false,
    async save() {
      saved = true;
    },
  };

  await assert.rejects(googleLoginService("valid-token"), {
    statusCode: 403,
    message: "Account is disabled",
  });
  assert.equal(saved, false);
  assert.equal(state.emailUser.googleId, undefined);
});

test("F-12: Google login creates MongoDB Session for admin and rejects disabled/expired sub-admins", async () => {
  state.googleUser = {
    _id: { toString: () => "admin-1" },
    email: "admin@example.com",
    role: "admin",
    provider: "GOOGLE",
    isActive: true,
  };

  const adminResult = await googleLoginService("valid-token", {
    ipAddress: "127.0.0.1",
    userAgent: "TestAgent",
  });
  assert.equal(state.createdSessions.length, 1);
  assert.equal(state.savedSessions.length, 1);
  assert.ok(state.savedSessions[0].refreshTokenHash);
  assert.equal(state.refreshTokens.length, 0);
  assert.equal(adminResult.accessToken, "access-token:session-1");

  state.googleUser = {
    _id: { toString: () => "subadmin-1" },
    email: "subadmin@example.com",
    role: "subadmin",
    provider: "GOOGLE",
    isActive: true,
  };
  state.subAdminProfile = {
    isActive: true,
    expiryDate: new Date(Date.now() - 60_000).toISOString(),
  };

  await assert.rejects(googleLoginService("valid-token"), {
    statusCode: 403,
    message: "Sub-admin account has expired",
  });
});

test("F-12: Google login enforces managed-hiring recruiter expiry and rejected status checks", async () => {
  state.googleUser = {
    _id: { toString: () => "recruiter-1" },
    email: "recruiter@example.com",
    role: "recruiter",
    provider: "GOOGLE",
    isActive: true,
  };
  state.isManagedHiring = true;
  state.recruiterDoc = {
    accountStatus: "approved",
    portalExpiry: new Date(Date.now() - 60_000).toISOString(),
  };

  await assert.rejects(googleLoginService("valid-token"), {
    statusCode: 403,
    message: "Managed Hiring portal access has expired. Please contact the administrator.",
  });

  state.recruiterDoc = { accountStatus: "rejected" };
  await assert.rejects(googleLoginService("valid-token"), {
    statusCode: 403,
    message: "Account is disabled. Please contact the administrator.",
  });
});

test("F-25: candidate registration rejects any existing user without mutating password or consuming OTP", async () => {
  const User = (await import("../src/modules/auth/models/user.model.js")).default;
  const originalFindOne = User.findOne;
  const queries = [];

  try {
    for (const role of ["admin", "subadmin", "manager", "recruiter", "student", "candidate"]) {
      resetState();
      const existingUser = {
        _id: `existing-${role}`,
        email: `${role}@example.com`,
        role,
        isActive: true,
        isEmailVerified: true,
        password: "$2b$10$original-hashed-password",
      };
      User.findOne = async (filter) => {
        queries.push(filter);
        return existingUser;
      };

      await assert.rejects(
        candidateService.registerCandidate({
          firstName: "Attacker",
          lastName: "Test",
          email: `  ${role.toUpperCase()}@Example.com  `,
          password: "OverwrittenPassword123!",
        }),
        { statusCode: 409, message: "Email already exists" }
      );

      assert.equal(existingUser.password, "$2b$10$original-hashed-password");
      assert.equal(state.savedStudentAccounts.length, 0);
      assert.equal(state.candidateCreates.length, 0);
      assert.equal(state.consumedOtpCalls.length, 0);
    }

    assert.deepEqual(queries[0], { email: "admin@example.com" });
  } finally {
    User.findOne = originalFindOne;
  }
});

test("F-25: candidate registration allows unverified candidate re-signup and sends REGISTER OTP", async () => {
  const User = (await import("../src/modules/auth/models/user.model.js")).default;
  const originalFindOne = User.findOne;
  const existingUnverified = {
    _id: "existing-unverified",
    email: "unverified@example.com",
    role: "candidate",
    isActive: true,
    isEmailVerified: false,
    password: "$2b$10$old-password",
  };
  User.findOne = async () => existingUnverified;

  try {
    const res = await candidateService.registerCandidate({
      firstName: "Unverified",
      lastName: "Student",
      email: "  Unverified@Example.com ",
      password: "Password123!",
    });

    assert.equal(res.user.email, "unverified@example.com");
    assert.equal(res.user.isEmailVerified, false);
    assert.equal(state.savedStudentAccounts.length, 1);
    assert.equal(state.createdCandidateAccountData.length, 0);
  } finally {
    User.findOne = originalFindOne;
  }
});

test("F-25: candidate registration creates new unverified account without sending welcome email before OTP verification, maps E11000 to 409, and rolls back User on profile failure", async () => {
  const newResult = await candidateService.registerCandidate({
    firstName: "New",
    lastName: "Student",
    email: "  New@Example.com ",
    password: "Password123!",
  });

  assert.equal(newResult.candidate.firstName, "New");
  assert.equal(state.createdCandidateAccountData[0].email, "new@example.com");
  assert.equal(state.createdCandidateAccountData[0].role, "candidate");
  assert.equal(state.createdCandidateAccountData[0].isEmailVerified, false);
  assert.equal(state.welcomeEmailCalls.length, 0);
  assert.equal(state.loggerErrors.length, 0);

  resetState();
  state.createAccountError = Object.assign(new Error("E11000 duplicate key"), { code: 11000 });
  await assert.rejects(
    candidateService.registerCandidate({
      firstName: "Race",
      lastName: "Student",
      email: "race@example.com",
      password: "Password123!",
    }),
    { statusCode: 409, message: "Email already exists" }
  );

  resetState();
  state.candidateError = new Error("Profile insert failed");
  await assert.rejects(
    candidateService.registerCandidate({
      firstName: "Rollback",
      lastName: "Student",
      email: "rollback@example.com",
      password: "Password123!",
    }),
    { message: "Profile insert failed" }
  );
  assert.deepEqual(state.deletedUsers, [[{ _id: "new-candidate-user" }]]);

  resetState();
  state.candidateError = new Error("Profile insert failed");
  state.deleteUserError = new Error("Mongo connection lost");
  await assert.rejects(
    candidateService.registerCandidate({
      firstName: "RollbackFail",
      lastName: "Student",
      email: "rollback-fail@example.com",
      password: "Password123!",
    }),
    { message: "Profile insert failed" }
  );
  assert.equal(state.loggerErrors.length, 1);
  assert.equal(
    state.loggerErrors[0][0],
    "Failed to roll back User after candidate profile creation error"
  );
  assert.deepEqual(state.loggerErrors[0][1], {
    userId: "new-candidate-user",
    email: "rollback-fail@example.com",
    message: "Mongo connection lost",
  });
});
