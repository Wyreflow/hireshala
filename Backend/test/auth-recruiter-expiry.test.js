import test, { mock } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";

process.env.SKIP_DB_CONNECTION = "true";
process.env.REDIS_ENABLED = "false";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret";

const { default: ApiError } = await import("../src/utils/apiError.util.js");
const { default: jwtConfig } = await import("../src/config/jwt.config.js");

const state = {
  expired: false,
  verifyCalls: 0,
};

mock.module(new URL("../src/modules/auth/repositories/auth.repository.js", import.meta.url).href, {
  namedExports: {
    findUserById: async (id) => ({
      _id: id,
      email: "hr@hireshala.com",
      role: "recruiter",
      isActive: true,
    }),
  },
});

mock.module(
  new URL(
    "../src/modules/admin/recruiter-management/services/recruiter-access.service.js",
    import.meta.url
  ).href,
  {
    namedExports: {
      getAccessBlockMessage: async () => null,
      verifyRecruiterPortalExpiry: async () => {
        state.verifyCalls += 1;
        if (state.expired) {
          throw new ApiError(403, "Portal access has expired", "PORTAL_EXPIRED");
        }
      },
    },
  }
);

const { authMiddleware } = await import("../src/middlewares/auth.middleware.js");

const makeRecruiterReq = () => {
  const token = jwt.sign(
    { id: "rec-user-1", email: "hr@hireshala.com", role: "recruiter" },
    jwtConfig.secret,
    { expiresIn: "15m" }
  );
  return {
    headers: { authorization: `Bearer ${token}` },
    cookies: {},
  };
};

test("F-04: authMiddleware invokes verifyRecruiterPortalExpiry and blocks expired recruiter tokens", async () => {
  state.verifyCalls = 0;
  state.expired = true;

  let nextErr;
  await authMiddleware(makeRecruiterReq(), {}, (err) => {
    nextErr = err;
  });

  assert.equal(state.verifyCalls, 1);
  assert.equal(nextErr?.statusCode, 403);
  assert.equal(nextErr?.code, "PORTAL_EXPIRED");
});

test("F-04: authMiddleware allows active non-expired recruiter after verifying expiry", async () => {
  state.verifyCalls = 0;
  state.expired = false;

  const req = makeRecruiterReq();
  let nextErr;
  await authMiddleware(req, {}, (err) => {
    nextErr = err;
  });

  assert.equal(state.verifyCalls, 1);
  assert.equal(nextErr, undefined);
  assert.equal(req.user?.role, "recruiter");
});
