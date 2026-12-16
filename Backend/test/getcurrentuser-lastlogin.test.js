import assert from "node:assert/strict";
import test, { mock } from "node:test";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret";

const state = {
  userById: null,
  userByEmail: null,
  subAdminProfile: null,
  latestSession: null,
  updatedCurrentUser: { id: "user-1", fullName: "Updated Name" },
};

const resetState = () => {
  state.userById = null;
  state.userByEmail = null;
  state.subAdminProfile = null;
  state.latestSession = null;
  state.updatedCurrentUser = { id: "user-1", fullName: "Updated Name" };
};

await mock.module("../src/modules/auth/repositories/auth.repository.js", {
  namedExports: {
    findUserById: async () => state.userById,
    findUserByEmail: async () => state.userByEmail,
    createUser: async (doc) => ({ _id: "u-1", ...doc }),
    findOtp: async () => null,
    createOtp: async (doc) => doc,
    deleteOtp: async () => {},
    createOrUpdateOtp: async (doc) => doc,
    updateOtp: async (_id, doc) => doc,
    findUserForPasswordReset: async () => state.userByEmail,
    findOtpByEmailAndPurpose: async () => null,
    updatePasswordAndClearToken: async (user) => user,
    findUserByEmailWithoutPassword: async () => null,
    updateUserById: async () => state.userById,
    findUserByIdWithPassword: async () => state.userById,
    updatePassword: async () => state.userById,
    updateEmail: async () => null,
    findUserByGoogleId: async () => null,
    createGoogleUser: async (doc) => doc,
  },
});

await mock.module("../src/modules/auth/models/user.model.js", {
  defaultExport: {
    updateOne: async () => ({ modifiedCount: 1 }),
    findOne: async () => null,
    findById: async () => null,
  },
});

await mock.module("../src/modules/admin/access-management/models/adminProfile.model.js", {
  defaultExport: {
    findOne: () => ({
      select: () => ({
        lean: async () => state.subAdminProfile,
      }),
    }),
  },
});

await mock.module("../src/modules/admin/settings/models/session.model.js", {
  defaultExport: {
    findOne: () => ({
      sort: () => ({
        select: () => ({
          lean: async () => state.latestSession,
        }),
      }),
    }),
    create: async (doc) => ({
      _id: "session-1",
      ...doc,
      save: async () => ({}),
    }),
    updateMany: async () => ({}),
  },
});

await mock.module("../src/modules/recruiter/models/recruiter.model.js", {
  defaultExport: { findOne: () => ({ lean: async () => null }) },
});

await mock.module("../src/modules/admin/hrmanager-management/models/manager.model.js", {
  defaultExport: { findOne: () => ({ lean: async () => null }) },
});

await mock.module("../src/modules/admin/recruiter-management/services/recruiter-access.service.js", {
  namedExports: {
    buildAccessMessage: () => null,
    applyRecruiterAccessAction: async () => null,
    recordRecruiterRejection: async () => null,
    getAccessSummaries: async () => new Map(),
    getAccessBlockMessage: async () => null,
    verifyRecruiterPortalExpiry: async () => {},
  },
});

await mock.module("../src/utils/refreshTokenRedis.util.js", {
  namedExports: {
    storeRefreshToken: async () => {},
    getRefreshToken: async () => null,
    deleteRefreshToken: async () => {},
    isRefreshTokenValid: async () => false,
    getRefreshTokenTtl: async () => 0,
    REFRESH_TOKEN_TTL: 604800,
  },
});

await mock.module("../src/modules/auth/services/updateprofile.service.js", {
  namedExports: {
    updateOwnProfileService: async (userId, payload) => ({
      ...state.updatedCurrentUser,
      id: userId,
      fullName: payload?.fullName || state.updatedCurrentUser.fullName,
    }),
  },
});

const { default: ApiError } = await import("../src/utils/apiError.util.js");
const { getCurrentUser } = await import("../src/modules/auth/services/getcurrentuser.service.js");
const { loginUser } = await import("../src/modules/auth/services/login.service.js");
const { updateOwnProfileController } = await import("../src/modules/auth/controllers/auth.controller.js");

test.beforeEach(resetState);

test("getCurrentUser handles missing userId/user and returns lastLogin with valid session IP", async () => {
  await assert.rejects(
    () => getCurrentUser(null),
    (err) => err instanceof ApiError && err.statusCode === 401
  );

  await assert.rejects(
    () => getCurrentUser("missing"),
    (err) => err instanceof ApiError && err.statusCode === 404
  );

  const lastLogin = new Date("2026-12-15T06:30:00.000Z");
  state.userById = {
    _id: "user-sub-1",
    email: "subadmin@example.com",
    role: "subadmin",
    isEmailVerified: true,
    isActive: true,
    lastLogin,
    createdAt: new Date("2026-12-01T00:00:00.000Z"),
  };
  state.subAdminProfile = {
    fullName: "Neha Verma",
    permissions: [{ module: "dashboard", actions: ["view"] }],
    expiryDate: null,
    canExportCsv: true,
  };
  state.latestSession = { ipAddress: "198.51.100.4" };

  const current = await getCurrentUser("user-sub-1");
  assert.equal(current.lastLogin.toISOString(), lastLogin.toISOString());
  assert.equal(current.lastLoginIp, "198.51.100.4");
  assert.equal(current.fullName, "Neha Verma");

  state.latestSession = { ipAddress: "Unknown" };
  const unknownIp = await getCurrentUser("user-sub-1");
  assert.equal("lastLoginIp" in unknownIp, false);
});

test("loginUser returns lastLogin and valid lastLoginIp", async () => {
  state.userByEmail = {
    _id: "user-sub-1",
    email: "subadmin@example.com",
    role: "subadmin",
    provider: "LOCAL",
    isActive: true,
    isEmailVerified: true,
    comparePassword: async () => true,
  };
  state.subAdminProfile = {
    isActive: true,
    expiryDate: null,
    fullName: "Neha Verma",
    permissions: [],
    canExportCsv: false,
  };

  const withIp = await loginUser(
    { email: "subadmin@example.com", password: "Password@123" },
    { ipAddress: "203.0.113.10", userAgent: "Mozilla/5.0" }
  );
  assert.ok(withIp.user.lastLogin instanceof Date);
  assert.equal(withIp.user.lastLoginIp, "203.0.113.10");

  const withoutIp = await loginUser(
    { email: "subadmin@example.com", password: "Password@123" },
    {}
  );
  assert.ok(withoutIp.user.lastLogin instanceof Date);
  assert.equal("lastLoginIp" in withoutIp.user, false);
});

test("updateOwnProfileController returns updated profile with status 200", async () => {
  let statusCode;
  let jsonBody;
  const req = { user: { id: "user-sub-1" }, body: { fullName: "Asha Rao" } };
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(body) {
      jsonBody = body;
      return this;
    },
  };

  await updateOwnProfileController(req, res, (err) => {
    if (err) throw err;
  });

  assert.equal(statusCode, 200);
  assert.equal(jsonBody.data.fullName, "Asha Rao");
  assert.equal(jsonBody.message, "Profile updated successfully");
});
