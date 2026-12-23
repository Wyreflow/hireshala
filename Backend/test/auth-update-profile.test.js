import assert from "node:assert/strict";
import test, { mock } from "node:test";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const state = {};
const resetState = () => {
  state.users = new Map();
  state.profiles = new Map();
  state.queries = [];
  state.savedProfiles = [];
  state.currentUserCalls = [];
  state.currentUser = { id: "user-1", role: "subadmin", fullName: "Updated Name" };
  state.users.set("user-1", { _id: "user-1", role: "subadmin" });
  state.profiles.set("user-1", {
    user: "user-1",
    fullName: "Original Name",
    save: async function () {
      state.savedProfiles.push({ user: this.user, fullName: this.fullName });
      return this;
    },
  });
};

resetState();

await mock.module(new URL("../src/modules/auth/repositories/auth.repository.js", import.meta.url).href, {
  namedExports: {
    findUserById: async (id) => state.users.get(String(id)) ?? null,
  },
});

await mock.module(new URL("../src/modules/admin/access-management/models/adminProfile.model.js", import.meta.url).href, {
  defaultExport: {
    findOne: async (query) => {
      state.queries.push(query);
      return state.profiles.get(String(query.user)) ?? null;
    },
  },
});

await mock.module(new URL("../src/modules/auth/services/getcurrentuser.service.js", import.meta.url).href, {
  namedExports: {
    getCurrentUser: async (userId) => {
      state.currentUserCalls.push(userId);
      return state.currentUser;
    },
  },
});

const noopHandler = (req, res, next) => next();
await mock.module(new URL("../src/middlewares/auth.middleware.js", import.meta.url).href, {
  namedExports: {
    authMiddleware: function authMiddleware(req, res, next) {
      next();
    },
  },
});
await mock.module(new URL("../src/modules/auth/controllers/auth.controller.js", import.meta.url).href, {
  namedExports: {
    sendOtpController: noopHandler,
    loginController: noopHandler,
    verifyOtp: noopHandler,
    refreshTokenController: noopHandler,
    logoutController: noopHandler,
    forgotPasswordController: noopHandler,
    verifyResetOtpController: noopHandler,
    resetPasswordController: noopHandler,
    getMeController: noopHandler,
    changePasswordController: noopHandler,
    changeEmailController: noopHandler,
    updateOwnProfileController: function updateOwnProfileController(req, res) {
      res.json({ success: true });
    },
    googleLoginController: noopHandler,
    sendCandidateLoginOtpController: noopHandler,
    verifyCandidateLoginOtpController: noopHandler,
  },
});

const { default: authRouter } = await import(
  "../src/modules/auth/routes/auth.routes.js"
);
const { updateProfileSchema } = await import(
  "../src/modules/auth/validations/updateprofile.validation.js"
);
const { updateOwnProfileService } = await import(
  "../src/modules/auth/services/updateprofile.service.js"
);

test.beforeEach(() => resetState());

test("PATCH /me is authenticated and validated", () => {
  const layer = authRouter.stack.find(
    (candidate) => candidate.route?.path === "/me" && candidate.route.methods.patch,
  );
  assert.ok(layer, "PATCH /me route is registered");
  const names = layer.route.stack.map((handler) => handler.name);
  assert.equal(names[0], "authMiddleware");
  assert.equal(names.length, 3);
  assert.ok(names.includes("updateOwnProfileController"));
});

test("own profile validation accepts and sanitizes a permitted full name", () => {
  const parsed = updateProfileSchema.safeParse({ fullName: "  Asha   Rao  " });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.fullName, "Asha   Rao");

  assert.equal(updateProfileSchema.safeParse({ fullName: "A" }).success, false);
  assert.equal(updateProfileSchema.safeParse({ fullName: "x".repeat(121) }).success, false);
  assert.equal(updateProfileSchema.safeParse({ fullName: "Asha", userId: "other-user" }).data.userId, undefined);
});

test("own profile update uses the authenticated user and saves only the sanitized name", async () => {
  const result = await updateOwnProfileService("user-1", {
    fullName: "  Asha   Rao  ",
    userId: "other-user",
    role: "admin",
  });

  assert.deepEqual(state.queries, [{ user: "user-1" }]);
  assert.deepEqual(state.savedProfiles, [{ user: "user-1", fullName: "Asha Rao" }]);
  assert.deepEqual(state.currentUserCalls, ["user-1"]);
  assert.equal(result, state.currentUser);
});

test("own profile update rejects missing users, other roles, and missing profiles", async () => {
  await assert.rejects(updateOwnProfileService(null, { fullName: "Asha Rao" }), {
    statusCode: 401,
  });
  await assert.rejects(updateOwnProfileService("missing", { fullName: "Asha Rao" }), {
    statusCode: 404,
  });

  state.users.set("user-2", { _id: "user-2", role: "admin" });
  await assert.rejects(updateOwnProfileService("user-2", { fullName: "Asha Rao" }), {
    statusCode: 403,
  });

  state.users.set("user-3", { _id: "user-3", role: "subadmin" });
  await assert.rejects(updateOwnProfileService("user-3", { fullName: "Asha Rao" }), {
    statusCode: 404,
  });

  assert.equal(state.savedProfiles.length, 0);
});
