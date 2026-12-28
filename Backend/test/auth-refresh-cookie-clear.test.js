import assert from "node:assert/strict";
import test, { mock } from "node:test";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

let mockRefreshImpl = async () => ({
  accessToken: "new-access",
  refreshToken: "new-refresh",
});

await mock.module(
  new URL("../src/modules/auth/services/refreshtoken.service.js", import.meta.url).href,
  {
    namedExports: {
      refreshTokenService: async (token) => mockRefreshImpl(token),
    },
  },
);

const { refreshTokenController } = await import(
  "../src/modules/auth/controllers/auth.controller.js"
);
const { getClearCookieOptions } = await import("../src/utils/cookie.util.js");
const ApiError = (await import("../src/utils/apiError.util.js")).default;

const createMockRes = () => {
  const clearedCookies = [];
  const setCookies = [];
  let statusCode = null;
  let jsonBody = null;

  return {
    clearedCookies,
    setCookies,
    get statusCode() {
      return statusCode;
    },
    get jsonBody() {
      return jsonBody;
    },
    clearCookie(name, options) {
      clearedCookies.push({ name, options });
      return this;
    },
    cookie(name, value, options) {
      setCookies.push({ name, value, options });
      return this;
    },
    status(code) {
      statusCode = code;
      return this;
    },
    json(body) {
      jsonBody = body;
      return this;
    },
  };
};

const invokeController = (req, res) =>
  new Promise((resolve) => {
    let settled = false;
    const next = (err) => {
      if (!settled) {
        settled = true;
        resolve({ err });
      }
    };
    Promise.resolve(refreshTokenController(req, res, next)).then(() => {
      if (!settled) {
        settled = true;
        resolve({ err: null });
      }
    });
  });

for (const [status, code] of [
  [401, "REFRESH_TOKEN_EXPIRED"],
  [403, "ACCOUNT_DISABLED"],
  [404, "USER_NOT_FOUND"],
]) {
  test(`refreshTokenController clears accessToken and refreshToken cookies on ${status} (${code})`, async () => {
    const expectedErr = new ApiError(status, `Permanent failure ${status}`, code);
    mockRefreshImpl = async () => {
      throw expectedErr;
    };

    const req = { cookies: { refreshToken: "stale-refresh-token" }, body: {} };
    const res = createMockRes();
    const { err } = await invokeController(req, res);

    assert.equal(err, expectedErr);
    assert.deepEqual(res.clearedCookies, [
      { name: "accessToken", options: getClearCookieOptions() },
      { name: "refreshToken", options: getClearCookieOptions() },
    ]);
    assert.equal(res.setCookies.length, 0);
  });
}

for (const status of [500, 503]) {
  test(`refreshTokenController does NOT clear cookies on transient ${status} error`, async () => {
    const transientErr = new ApiError(status, "Transient upstream failure");
    mockRefreshImpl = async () => {
      throw transientErr;
    };

    const req = { cookies: { refreshToken: "valid-refresh-token" }, body: {} };
    const res = createMockRes();
    const { err } = await invokeController(req, res);

    assert.equal(err, transientErr);
    assert.equal(res.clearedCookies.length, 0);
    assert.equal(res.setCookies.length, 0);
  });
}

test("refreshTokenController sets fresh cookies and omits refreshToken from JSON body on 200", async () => {
  mockRefreshImpl = async () => ({
    accessToken: "fresh-access-token",
    refreshToken: "fresh-refresh-token",
  });

  const req = { cookies: { refreshToken: "valid-refresh-token" }, body: {} };
  const res = createMockRes();
  const { err } = await invokeController(req, res);

  assert.equal(err, null);
  assert.equal(res.clearedCookies.length, 0);
  assert.equal(res.statusCode, 200);
  assert.equal(res.setCookies.length, 2);
  assert.equal(res.setCookies[0].name, "accessToken");
  assert.equal(res.setCookies[0].value, "fresh-access-token");
  assert.equal(res.setCookies[1].name, "refreshToken");
  assert.equal(res.setCookies[1].value, "fresh-refresh-token");
  assert.equal(res.jsonBody.data.accessToken, "fresh-access-token");
  assert.equal(res.jsonBody.data.refreshToken, undefined);
});

test("refreshTokenController rolls persistent student cookies without exposing session metadata", async () => {
  mockRefreshImpl = async () => ({
    accessToken: "fresh-access-token",
    refreshToken: "fresh-refresh-token",
    persistentSession: true,
  });

  const req = { cookies: { refreshToken: "valid-refresh-token" }, body: {} };
  const res = createMockRes();
  const { err } = await invokeController(req, res);

  assert.equal(err, null);
  assert.equal(res.setCookies[1].name, "refreshToken");
  assert.equal(res.setCookies[1].options.maxAge, 400 * 24 * 60 * 60 * 1000);
  assert.equal(res.jsonBody.data.persistentSession, undefined);
  assert.equal(res.jsonBody.data.refreshToken, undefined);
});
