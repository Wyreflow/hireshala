import test, { mock } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.SKIP_DB_CONNECTION = "true";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret-recruiter-signup";
process.env.REDIS_ENABLED = "false";

const state = {
  usersByEmail: new Map(),
  recruitersByUserId: new Map(),
  companiesById: new Map(),
  otpStore: new Map(),
  welcomeShouldFail: false,
};

const resetState = () => {
  state.usersByEmail = new Map([
    [
      "student@hireshala.com",
      {
        _id: "507f1f77bcf86cd799000011",
        email: "student@hireshala.com",
        role: "candidate",
        isEmailVerified: true,
        isActive: true,
      },
    ],
  ]);
  state.recruitersByUserId = new Map();
  state.companiesById = new Map([
    [
      "507f1f77bcf86cd799000022",
      {
        _id: "507f1f77bcf86cd799000022",
        organizationName: "Verified Corp",
        verificationStatus: "VERIFIED",
        showInDirectory: true,
      },
    ],
  ]);
  state.otpStore = new Map();
  state.welcomeShouldFail = false;
};

resetState();

const redisClient = {
  isOpen: true,
  set: async (key, value) => {
    state.otpStore.set(key, value);
    return "OK";
  },
  get: async (key) => state.otpStore.get(key) || null,
  del: async (key) => {
    state.otpStore.delete(key);
    return 1;
  },
  eval: async () => [1, 900000],
};

mock.module(new URL("../src/cron/listingExpiry.cron.js", import.meta.url).href, {
  defaultExport: {},
});

mock.module(new URL("../src/config/redis.config.js", import.meta.url).href, {
  namedExports: {
    getRedisClient: () => redisClient,
    isRedisEnabled: true,
    connectRedis: async () => redisClient,
    disconnectRedis: async () => {},
  },
});

mock.module(new URL("../src/services/email.service.js", import.meta.url).href, {
  namedExports: {
    sendOtpEmail: async () => ({ messageId: "mock-otp-id" }),
    sendWelcomeEmail: async () => ({ messageId: "mock-welcome-id" }),
    sendMail: async () => ({ messageId: "mock-mail-id" }),
    sendEnrollmentConfirmationEmail: async () => ({}),
    sendApplicationStatusUpdatedEmail: async () => ({}),
  },
  defaultExport: {
    sendOtpEmail: async () => ({ messageId: "mock-otp-id" }),
    sendWelcomeEmail: async () => ({ messageId: "mock-welcome-id" }),
    sendMail: async () => ({ messageId: "mock-mail-id" }),
    sendEnrollmentConfirmationEmail: async () => ({}),
    sendApplicationStatusUpdatedEmail: async () => ({}),
  },
});

mock.module(
  new URL("../src/modules/notification/services/welcome-notification.service.js", import.meta.url).href,
  {
    namedExports: {
      createWelcomeNotification: async () => {
        if (state.welcomeShouldFail) {
          throw new Error("Simulated welcome notification failure");
        }
        return { _id: "notif-1" };
      },
    },
  },
);

const { default: app } = await import("../src/app.js");
const { default: User } = await import("../src/modules/auth/models/user.model.js");
const { default: Recruiter } = await import("../src/modules/recruiter/models/recruiter.model.js");
const { default: Company } = await import("../src/modules/company/models/company.model.js");

const installModelMocks = (t) => {
  t.mock.method(User, "findOne", async ({ email }) => state.usersByEmail.get(email) || null);
  t.mock.method(User, "create", async (doc) => {
    if (state.usersByEmail.has(doc.email)) {
      const err = new Error("Duplicate");
      err.code = 11000;
      throw err;
    }
    const created = {
      _id: `507f1f77bcf86cd79900010${state.usersByEmail.size + 1}`,
      isActive: true,
      ...doc,
    };
    state.usersByEmail.set(doc.email, created);
    return created;
  });
  t.mock.method(User, "deleteOne", async () => ({ deletedCount: 1 }));

  t.mock.method(Recruiter, "findOne", async ({ userId }) =>
    state.recruitersByUserId.get(String(userId)) || null
  );
  t.mock.method(Recruiter, "createWithRecruiterUniqueId", async (doc) => {
    const rec = { _id: `507f1f77bcf86cd79900020${state.recruitersByUserId.size + 1}`, ...doc };
    state.recruitersByUserId.set(String(doc.userId), rec);
    return rec;
  });
  t.mock.method(Recruiter, "findByIdAndUpdate", async (id, update) => {
    for (const [uid, rec] of state.recruitersByUserId.entries()) {
      if (String(rec._id) === String(id)) {
        const next = { ...rec, ...update.$set };
        state.recruitersByUserId.set(uid, next);
        return next;
      }
    }
    return null;
  });

  t.mock.method(Company, "findById", async (id) =>
    state.companiesById.get(String(id)) || null
  );
  t.mock.method(Company, "create", async (doc) => {
    const comp = { _id: `507f1f77bcf86cd79900030${state.companiesById.size + 1}`, ...doc };
    state.companiesById.set(String(comp._id), comp);
    return comp;
  });
};

test("POST /api/v1/recruiter/signup succeeds with 201 for new recruiter even if welcome notification fails or stale cookies exist", async (t) => {
  resetState();
  installModelMocks(t);
  state.welcomeShouldFail = true;

  const res = await request(app)
    .post("/api/v1/recruiter/signup")
    .set("Cookie", ["accessToken=stale-cookie"])
    .send({
      firstName: "Asha",
      lastName: "Rao",
      companyName: "Verified Corp",
      companyId: "507f1f77bcf86cd799000022",
      email: "Asha.New@Acme.com",
      password: "Password@123",
      confirmPassword: "Password@123",
    });

  assert.equal(res.status, 201);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.user.email, "asha.new@acme.com");
  assert.equal(res.body.data.recruiter.companyName, "Verified Corp");
  assert.ok(state.otpStore.has("otp:REGISTER:asha.new@acme.com"));
});

test("POST /api/v1/recruiter/signup repairs missing recruiter profile for unverified recruiter retry and returns 201", async (t) => {
  resetState();
  installModelMocks(t);

  const orphanUser = {
    _id: "507f1f77bcf86cd799000999",
    email: "orphan@acme.com",
    role: "recruiter",
    isEmailVerified: false,
    isActive: true,
    save: async () => orphanUser,
  };
  state.usersByEmail.set("orphan@acme.com", orphanUser);

  const res = await request(app)
    .post("/api/v1/recruiter/signup")
    .send({
      firstName: "Riya",
      lastName: "Sen",
      companyName: "NewTech Pvt Ltd",
      email: "orphan@acme.com",
      password: "Password@123",
      confirmPassword: "Password@123",
    });

  assert.equal(res.status, 201);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.recruiter.firstName, "Riya");
  assert.equal(res.body.data.recruiter.companyName, "NewTech Pvt Ltd");
  assert.ok(state.otpStore.has("otp:REGISTER:orphan@acme.com"));
});
