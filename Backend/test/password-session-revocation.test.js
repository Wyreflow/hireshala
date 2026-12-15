import test from "node:test";
import assert from "node:assert/strict";
import { mock } from "node:test";

test("updatePasswordAndClearToken revokes Redis refresh token and MongoDB active sessions", async () => {
  let deletedUserId = null;
  let sessionFilter = null;
  let sessionUpdate = null;

  mock.module("../src/utils/refreshTokenRedis.util.js", {
    namedExports: {
      deleteRefreshToken: async (userId) => {
        deletedUserId = userId;
      },
      saveRefreshToken: async () => {},
      getRefreshToken: async () => null,
      isRefreshTokenValid: async () => false,
    },
  });

  mock.module("../src/modules/admin/settings/models/session.model.js", {
    defaultExport: {
      updateMany: async (filter, update) => {
        sessionFilter = filter;
        sessionUpdate = update;
        return { modifiedCount: 1 };
      },
    },
  });

  const { updatePasswordAndClearToken } = await import(
    "../src/modules/auth/repositories/auth.repository.js"
  );

  let saved = false;
  const user = {
    _id: { toString: () => "user-abc-123" },
    password: "OldPassword@1",
    save: async () => {
      saved = true;
      return user;
    },
  };

  await updatePasswordAndClearToken(user, "NewPassword@2");

  assert.equal(saved, true);
  assert.equal(user.password, "NewPassword@2");
  assert.equal(deletedUserId, "user-abc-123");
  assert.deepEqual(sessionFilter, { userId: user._id, isActive: true });
  assert.equal(sessionUpdate.$set.isActive, false);
  assert.ok(sessionUpdate.$set.loggedOutAt instanceof Date);

  mock.restoreAll();
});

test("changePasswordService revokes tokens and sessions via updatePasswordAndClearToken", async () => {
  let calledWith = null;

  const mockUser = {
    _id: "user-change-1",
    provider: "LOCAL",
    password: "hashed-old-password",
    comparePassword: async () => true,
  };

  mock.module("../src/modules/auth/repositories/auth.repository.js", {
    namedExports: {
      findUserByIdWithPassword: async () => mockUser,
      updatePasswordAndClearToken: async (user, newPassword) => {
        calledWith = { user, newPassword };
        return user;
      },
    },
  });

  mock.module("../src/modules/notification/services/notification.service.js", {
    namedExports: {
      createNotification: async () => ({}),
    },
  });

  mock.module("../src/utils/password.util.js", {
    namedExports: {
      comparePassword: async () => false,
    },
  });

  const { changePasswordService } = await import(
    "../src/modules/auth/services/changepassword.service.js"
  );

  const result = await changePasswordService("user-change-1", {
    currentPassword: "OldPassword@1",
    newPassword: "NewPassword@2",
    confirmPassword: "NewPassword@2",
  });

  assert.equal(result, true);
  assert.equal(calledWith.user, mockUser);
  assert.equal(calledWith.newPassword, "NewPassword@2");

  mock.restoreAll();
});

test("authMiddleware rejects access tokens issued before passwordChangedAt with 401", async () => {
  mock.module("jsonwebtoken", {
    defaultExport: {
      verify: () => ({ id: "user-rec-1", iat: 1700000000 }),
    },
  });

  mock.module("../src/modules/auth/repositories/auth.repository.js", {
    namedExports: {
      findUserById: async () => ({
        _id: "user-rec-1",
        email: "rec@example.com",
        role: "recruiter",
        isActive: true,
        passwordChangedAt: new Date(1700000100 * 1000),
      }),
    },
  });

  mock.module(
    "../src/modules/admin/recruiter-management/services/recruiter-access.service.js",
    {
      namedExports: {
        getAccessBlockMessage: async () => null,
        verifyRecruiterPortalExpiry: async () => {},
      },
    }
  );

  const { authMiddleware } = await import("../src/middlewares/auth.middleware.js");

  let caughtErr = null;
  await authMiddleware(
    { cookies: {}, headers: { authorization: "Bearer pre-change-jwt" } },
    {},
    (err) => {
      caughtErr = err;
    }
  );

  assert.equal(caughtErr?.statusCode, 401);
  assert.equal(caughtErr?.code, "PASSWORD_CHANGED");

  mock.restoreAll();
});
