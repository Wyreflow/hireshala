import assert from "node:assert/strict";
import test from "node:test";

process.env.NODE_ENV = "development";

const { getCookieOptions, getRefreshTokenCookieOptions } = await import(
  "../src/utils/cookie.util.js"
);

test("refresh cookies persist for students and roll forward for 400 days", () => {
  const options = getRefreshTokenCookieOptions("7d", true);

  assert.equal(options.maxAge, 400 * 24 * 60 * 60 * 1000);
  assert.equal(options.httpOnly, true);
  assert.equal(options.sameSite, "lax");
});

test("non-persistent refresh cookies keep the configured expiry", () => {
  assert.deepEqual(
    getRefreshTokenCookieOptions("7d"),
    getCookieOptions("7d"),
  );
});
