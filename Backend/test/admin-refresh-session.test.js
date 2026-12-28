import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret";

const { default: User } = await import(
  "../src/modules/auth/models/user.model.js"
);
const { default: Session } = await import(
  "../src/modules/admin/settings/models/session.model.js"
);
const { default: ROLES } = await import("../src/constants/roles.constant.js");
const { generateRefreshToken, verifyToken } = await import("../src/utils/jwt.util.js");
const { refreshTokenService } = await import(
  "../src/modules/auth/services/refreshtoken.service.js"
);

const sha256 = (value) =>
  crypto.createHash("sha256").update(value).digest("hex");

test("Session schema hides refreshTokenHash by default so refresh must opt in with select", () => {
  assert.equal(Session.schema.path("refreshTokenHash").options.select, false);
});

test("student refresh tokens have no fixed expiry while recruiter tokens retain their expiry", () => {
  for (const role of [ROLES.STUDENT, ROLES.CANDIDATE]) {
    const token = generateRefreshToken({
      _id: "64b000000000000000000010",
      role,
    });
    assert.equal(verifyToken(token).exp, undefined);
  }

  const recruiterToken = generateRefreshToken({
    _id: "64b000000000000000000011",
    role: ROLES.RECRUITER,
  });
  assert.ok(verifyToken(recruiterToken).exp > Math.floor(Date.now() / 1000));
});

test("refreshTokenService selects +refreshTokenHash and rotates admin/sub-admin tokens", async () => {
  const originalUserFindById = User.findById;
  const originalSessionFindById = Session.findById;

  for (const role of [ROLES.ADMIN, ROLES.SUB_ADMIN]) {
    const userId = "64b000000000000000000001";
    const sessionId = "64b000000000000000000099";
    const refreshToken = generateRefreshToken({ _id: userId, role }, sessionId);
    const storedHash = sha256(refreshToken);

    let saved = false;
    let selectedFields = null;

    const buildSessionDoc = (includeHash) => ({
      _id: sessionId,
      userId,
      userType: role,
      isActive: true,
      expiresAt: new Date(Date.now() + 60_000),
      ...(includeHash ? { refreshTokenHash: storedHash } : {}),
      async save() {
        saved = true;
        return this;
      },
    });

    User.findById = () => ({
      select: async () => ({
        _id: userId,
        email: `${role}@hireshala.com`,
        role,
        isActive: true,
      }),
    });

    Session.findById = () => {
      const query = {
        select(fields) {
          selectedFields = fields;
          const includeHash =
            typeof fields === "string" && fields.includes("+refreshTokenHash");
          return Promise.resolve(buildSessionDoc(includeHash));
        },
        then(resolve, reject) {
          return Promise.resolve(buildSessionDoc(false)).then(resolve, reject);
        },
      };
      return query;
    };

    try {
      const tokens = await refreshTokenService(refreshToken);

      assert.equal(selectedFields, "+refreshTokenHash");
      assert.equal(saved, true);
      assert.ok(tokens.accessToken);
      assert.ok(tokens.refreshToken);
    } finally {
      User.findById = originalUserFindById;
      Session.findById = originalSessionFindById;
    }
  }
});

test("refreshTokenService rejects admin refresh token when hash mismatches", async () => {
  const originalUserFindById = User.findById;
  const originalSessionFindById = Session.findById;

  const userId = "64b000000000000000000002";
  const sessionId = "64b000000000000000000098";
  const refreshToken = generateRefreshToken(
    { _id: userId, role: ROLES.ADMIN },
    sessionId,
  );

  User.findById = () => ({
    select: async () => ({
      _id: userId,
      email: "admin@hireshala.com",
      role: ROLES.ADMIN,
      isActive: true,
    }),
  });

  Session.findById = () => ({
    select: async () => ({
      _id: sessionId,
      userId,
      userType: ROLES.ADMIN,
      isActive: true,
      expiresAt: new Date(Date.now() + 60_000),
      refreshTokenHash: sha256("different-token"),
      async save() {
        return this;
      },
    }),
  });

  try {
    await assert.rejects(
      refreshTokenService(refreshToken),
      (err) => err.statusCode === 401 && err.code === "REFRESH_TOKEN_INVALID",
    );
  } finally {
    User.findById = originalUserFindById;
    Session.findById = originalSessionFindById;
  }
});
