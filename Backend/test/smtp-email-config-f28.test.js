import test, { mock } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";
import jwt from "jsonwebtoken";

process.env.SKIP_DB_CONNECTION = "true";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret-f28";
process.env.SWAGGER_ENABLED = "true";
process.env.API_BASE_URL = "http://localhost:5000";
process.env.SMTP_HOST = "smtp.test.hireshala.com";
process.env.SMTP_PORT = "587";
process.env.SMTP_SECURE = "true";
process.env.SMTP_USER = "mailer@hireshala.com";
process.env.SMTP_PASS = "super-secret-smtp-pass-9876";
process.env.MAIL_FROM_NAME = "HireShala Team";
process.env.MAIL_FROM_ADDRESS = "no-reply@hireshala.com";

const state = {
  usersById: new Map([
    ["admin-1", { _id: "admin-1", email: "admin@hireshala.com", role: "admin", isActive: true }],
    ["subadmin-allowed", { _id: "subadmin-allowed", email: "sub1@hireshala.com", role: "subadmin", isActive: true }],
    ["subadmin-denied", { _id: "subadmin-denied", email: "sub2@hireshala.com", role: "subadmin", isActive: true }],
    ["candidate-1", { _id: "candidate-1", email: "student@hireshala.com", role: "candidate", isActive: true }],
  ]),
  platformSettings: {
    key: "platform_settings",
    email: { smtpAuthenticated: false, smtpLastCheckedAt: null },
  },
  sendMailResult: {
    messageId: "msg-f28-1",
    envelope: { from: "no-reply@hireshala.com", to: ["admin@hireshala.com"] },
    response: "250 OK internal-secret-relay",
  },
  sendMailError: null,
  loggerErrors: [],
};

mock.module(new URL("../src/modules/auth/repositories/auth.repository.js", import.meta.url).href, {
  namedExports: {
    findUserById: async (id) => state.usersById.get(id) || null,
  },
});

mock.module(
  new URL("../src/modules/admin/settings/models/session.model.js", import.meta.url).href,
  {
    defaultExport: {
      findOne: async ({ _id, isActive }) =>
        _id === "session-f28-1" && isActive
          ? { _id, isActive: true, lastActivityAt: null, save: async () => {} }
          : null,
    },
  },
);

mock.module(
  new URL("../src/modules/admin/access-management/services/access-management.service.js", import.meta.url).href,
  {
    namedExports: {
      getSubAdminAuthState: async (userId) => ({
        userId,
        status: "active",
        canViewSettings: userId === "subadmin-allowed",
      }),
      assertSubAdminPermission: (profile, module, action) => {
        if (!profile.canViewSettings || module !== "settings") {
          const err = new Error(`Missing ${module}:${action}`);
          err.statusCode = 403;
          throw err;
        }
      },
    },
  },
);

mock.module(
  new URL("../src/modules/admin/settings/models/platformSettingsGeneral.model.js", import.meta.url).href,
  {
    defaultExport: {
      findOne: async () => state.platformSettings,
      create: async (doc) => doc,
      findOneAndUpdate: async (_filter, update) => {
        if (update?.$set) {
          state.platformSettings.email = {
            ...state.platformSettings.email,
            smtpAuthenticated: update.$set["email.smtpAuthenticated"],
            smtpLastCheckedAt: update.$set["email.smtpLastCheckedAt"],
          };
        }
        return state.platformSettings;
      },
    },
  },
);

mock.module(
  new URL("../src/modules/admin/settings/models/adminProfile.model.js", import.meta.url).href,
  {
    defaultExport: {
      findOne: () => ({
        populate: async () => ({
          name: "HireShala Admin",
          userId: { email: "admin@hireshala.com" },
        }),
      }),
    },
  },
);

mock.module(new URL("../src/services/email.service.js", import.meta.url).href, {
  namedExports: {
    sendMail: async () => {
      if (state.sendMailError) throw state.sendMailError;
      return state.sendMailResult;
    },
  },
});

mock.module(new URL("../src/config/logger.config.js", import.meta.url).href, {
  defaultExport: {
    error: (...args) => state.loggerErrors.push(args),
    warn: () => {},
    info: () => {},
  },
});

const env = (await import("../src/config/env.config.js")).default;
const jwtConfig = (await import("../src/config/jwt.config.js")).default;
const emailService = await import("../src/modules/admin/settings/services/smtpEmailConfig.service.js");
const emailController = await import("../src/modules/admin/settings/controllers/smtpEmailConfig.controller.js");
const { default: emailRouter } = await import("../src/modules/admin/settings/routes/smtpEmailConfig.routes.js");
const { default: errorHandler } = await import("../src/middlewares/errorHandler.middleware.js");
const { default: swaggerSpec } = await import("../src/config/swagger.config.js");

const app = express();
app.use(express.json());
app.use("/api/v1/admin/settings/email", emailRouter);
app.use((_req, res) => res.status(404).json({ success: false, message: "Not Found" }));
app.use(errorHandler);

const makeToken = (user) =>
  jwt.sign(
    { id: user._id, email: user.email, role: user.role, sessionId: "session-f28-1" },
    jwtConfig.secret,
    { expiresIn: "15m" },
  );

test("F-28: reveal-key exports and Swagger definitions are completely removed", () => {
  assert.equal(emailService.revealApiKey, undefined);
  assert.equal(emailController.revealApiKeyController, undefined);
  assert.equal(swaggerSpec.paths["/api/v1/admin/settings/email/reveal-key"], undefined);
  assert.equal(swaggerSpec.components?.schemas?.RevealApiKeyResponse, undefined);
});

test("F-28: /api/v1/admin/settings/email requires auth and settings RBAC even when mounted standalone", async () => {
  const unauthGet = await request(app).get("/api/v1/admin/settings/email");
  assert.equal(unauthGet.status, 401);

  const unauthReveal = await request(app).post("/api/v1/admin/settings/email/reveal-key");
  assert.equal(unauthReveal.status, 401);

  const candidateToken = makeToken(state.usersById.get("candidate-1"));
  const candidateGet = await request(app)
    .get("/api/v1/admin/settings/email")
    .set("Authorization", `Bearer ${candidateToken}`);
  assert.equal(candidateGet.status, 403);

  const deniedSubAdminToken = makeToken(state.usersById.get("subadmin-denied"));
  const deniedGet = await request(app)
    .get("/api/v1/admin/settings/email")
    .set("Authorization", `Bearer ${deniedSubAdminToken}`);
  assert.equal(deniedGet.status, 403);
});

test("F-28: reveal-key route is removed (404) even for Super Admin and authorized Sub-Admin", async () => {
  for (const id of ["admin-1", "subadmin-allowed"]) {
    const token = makeToken(state.usersById.get(id));

    const postReveal = await request(app)
      .post("/api/v1/admin/settings/email/reveal-key")
      .set("Authorization", `Bearer ${token}`);
    assert.equal(postReveal.status, 404);
    assert.equal(JSON.stringify(postReveal.body).includes("9876"), false);

    const getReveal = await request(app)
      .get("/api/v1/admin/settings/email/reveal-key")
      .set("Authorization", `Bearer ${token}`);
    assert.equal(getReveal.status, 404);
  }
});

test("F-28: GET /api/v1/admin/settings/email returns masked status with zero characters or length of SMTP_PASS", async () => {
  env.SMTP_PASS = "super-secret-smtp-pass-9876";
  const adminToken = makeToken(state.usersById.get("admin-1"));

  const res = await request(app)
    .get("/api/v1/admin/settings/email")
    .set("Authorization", `Bearer ${adminToken}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.data.isSmtpPassConfigured, true);
  assert.equal(res.body.data.apiKeyMasked, "••••••••••••••••");
  const serialized = JSON.stringify(res.body);
  assert.equal(serialized.includes("super-secret"), false);
  assert.equal(serialized.includes("9876"), false);

  env.SMTP_PASS = "";
  const unsetRes = await request(app)
    .get("/api/v1/admin/settings/email")
    .set("Authorization", `Bearer ${adminToken}`);
  assert.equal(unsetRes.status, 200);
  assert.equal(unsetRes.body.data.isSmtpPassConfigured, false);
  assert.equal(unsetRes.body.data.apiKeyMasked, "Not configured");
});

test("F-28: POST /api/v1/admin/settings/email/test sanitizes success payload and hides internal SMTP errors", async () => {
  const adminToken = makeToken(state.usersById.get("admin-1"));
  state.sendMailError = null;

  const okRes = await request(app)
    .post("/api/v1/admin/settings/email/test")
    .set("Authorization", `Bearer ${adminToken}`);

  assert.equal(okRes.status, 200);
  assert.equal(okRes.body.data.messageId, "msg-f28-1");
  assert.equal(okRes.body.data.smtpAuthenticated, true);
  assert.equal(okRes.body.data.result, undefined);
  assert.equal(JSON.stringify(okRes.body).includes("internal-secret-relay"), false);

  state.sendMailError = new Error("535 auth failed for secret-user with super-secret-smtp-pass-9876");
  const failRes = await request(app)
    .post("/api/v1/admin/settings/email/test")
    .set("Authorization", `Bearer ${adminToken}`);

  assert.equal(failRes.status, 400);
  assert.equal(failRes.body.message, "Failed to send test email. Please check your SMTP configuration.");
  assert.equal(JSON.stringify(failRes.body).includes("9876"), false);
  assert.equal(state.platformSettings.email.smtpAuthenticated, false);
  assert.equal(state.loggerErrors.length > 0, true);
});
