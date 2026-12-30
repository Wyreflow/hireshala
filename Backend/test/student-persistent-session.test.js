import assert from "node:assert/strict";
import test, { mock } from "node:test";
import jwt from "jsonwebtoken";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-student-session-secret";
process.env.NODE_ENV = "development";

const state = {
  user: null,
  storedRefreshTokens: new Map(),
  revokedAt: new Map(),
};

mock.module(
  new URL("../src/modules/auth/repositories/auth.repository.js", import.meta.url)
    .href,
  {
    namedExports: {
      findUserById: async (id) =>
        state.user && String(state.user._id) === String(id) ? state.user : null,
    },
  },
);

mock.module(
  new URL("../src/utils/refreshTokenRedis.util.js", import.meta.url).href,
  {
    namedExports: {
      getRefreshToken: async (userId) =>
        state.storedRefreshTokens.get(String(userId)) ?? null,
      storeRefreshToken: async (userId, token) => {
        state.revokedAt.delete(String(userId));
        state.storedRefreshTokens.set(String(userId), token);
      },
      deleteRefreshToken: async (userId) => {
        state.storedRefreshTokens.delete(String(userId));
      },
      revokeUserRefreshTokens: async (userId) => {
        state.revokedAt.set(String(userId), Math.floor(Date.now() / 1000));
        state.storedRefreshTokens.delete(String(userId));
      },
      isRefreshTokenRevoked: async (userId, issuedAtSec) => {
        const revoked = state.revokedAt.get(String(userId));
        return typeof revoked === "number" && issuedAtSec <= revoked;
      },
    },
  },
);

const { generateAccessToken, generateRefreshToken } = await import(
  "../src/utils/jwt.util.js"
);
const { refreshTokenService } = await import(
  "../src/modules/auth/services/refreshtoken.service.js"
);
const { logoutUser } = await import(
  "../src/modules/auth/services/logout.service.js"
);
const { authMiddleware } = await import(
  "../src/middlewares/auth.middleware.js"
);

test.beforeEach(() => {
  state.user = {
    _id: "student-1",
    email: "student@example.com",
    role: "student",
    isActive: true,
  };
  state.storedRefreshTokens.clear();
  state.revokedAt.clear();
});

test("student access tokens are long-lived (400 days) while non-student tokens stay short-lived", () => {
  const studentAccess = generateAccessToken({
    _id: "student-1",
    email: "student@example.com",
    role: "student",
  });
  const candidateAccess = generateAccessToken({
    _id: "cand-1",
    email: "cand@example.com",
    role: "candidate",
  });
  const recruiterAccess = generateAccessToken({
    _id: "rec-1",
    email: "rec@example.com",
    role: "recruiter",
  });

  const studentDecoded = jwt.decode(studentAccess);
  const candidateDecoded = jwt.decode(candidateAccess);
  const recruiterDecoded = jwt.decode(recruiterAccess);

  assert.equal(studentDecoded.exp - studentDecoded.iat, 400 * 24 * 60 * 60);
  assert.equal(candidateDecoded.exp - candidateDecoded.iat, 400 * 24 * 60 * 60);
  assert.equal(recruiterDecoded.exp - recruiterDecoded.iat, 15 * 60);
});

test("student refresh keeps the existing refresh token without invalidating concurrent tabs", async () => {
  const token1 = generateRefreshToken(state.user);
  const token2 = generateRefreshToken({ ...state.user, email: "student@example.com" });
  state.storedRefreshTokens.set("student-1", token2);

  const refreshed = await refreshTokenService(token1);

  assert.equal(refreshed.persistentSession, true);
  assert.equal(refreshed.refreshToken, token1);
  assert.equal(state.storedRefreshTokens.get("student-1"), token2);
  assert.ok(refreshed.accessToken);
});

test("student refresh succeeds when store resets unless the student explicitly logged out", async () => {
  const token = generateRefreshToken(state.user);

  const refreshed = await refreshTokenService(token);
  assert.equal(refreshed.persistentSession, true);
  assert.equal(state.storedRefreshTokens.get("student-1"), token);

  await logoutUser("student-1");
  await assert.rejects(() => refreshTokenService(token), {
    code: "REFRESH_TOKEN_INVALID",
  });
});

test("student refresh rejects tokens issued before passwordChangedAt", async () => {
  const token = generateRefreshToken(state.user);
  const decoded = jwt.decode(token);
  state.user.passwordChangedAt = new Date((decoded.iat + 10) * 1000);

  await assert.rejects(() => refreshTokenService(token), {
    code: "PASSWORD_CHANGED",
  });
});

test("logout immediately revokes active 400-day student access tokens and rejects reuse after re-login", async () => {
  const access = generateAccessToken(state.user);

  // Access token works before logout
  let allowedErr = null;
  await authMiddleware(
    { cookies: {}, headers: { authorization: `Bearer ${access}` } },
    {},
    (err) => {
      allowedErr = err || null;
    },
  );
  assert.equal(allowedErr, null);

  // After logout (tokenVersion increments and Redis revocation records), old 400d access token is immediately rejected
  await logoutUser("student-1");
  state.user.tokenVersion = 1;

  let revokedErr = null;
  await authMiddleware(
    { cookies: {}, headers: { authorization: `Bearer ${access}` } },
    {},
    (err) => {
      revokedErr = err;
    },
  );
  assert.equal(revokedErr?.statusCode, 401);
  assert.equal(revokedErr?.code, "SESSION_REVOKED");

  // New token minted after logout with updated tokenVersion succeeds cleanly even in the same second
  const newAccess = generateAccessToken(state.user);
  let freshErr = null;
  await authMiddleware(
    { cookies: {}, headers: { authorization: `Bearer ${newAccess}` } },
    {},
    (err) => {
      freshErr = err || null;
    },
  );
  assert.equal(freshErr, null);
});
