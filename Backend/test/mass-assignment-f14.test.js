import test, { mock } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret-f14";

mock.module(new URL("../src/cron/listingExpiry.cron.js", import.meta.url).href, {
  defaultExport: {},
});

const { default: app } = await import("../src/app.js");
const { default: User } = await import("../src/modules/auth/models/user.model.js");
const { default: Session } = await import(
  "../src/modules/admin/settings/models/session.model.js"
);
const { ROLES } = await import("../src/constants/roles.constant.js");

const { default: Candidate } = await import(
  "../src/modules/candidate/models/candidate.model.js"
);
const { default: candidateRepository } = await import(
  "../src/modules/candidate/repositories/candidate.repository.js"
);
const { default: PremiumApplication } = await import(
  "../src/modules/premium/models/premiumApplication.model.js"
);
const { default: premiumService } = await import(
  "../src/modules/premium/services/premium.service.js"
);
const { default: premiumRepository } = await import(
  "../src/modules/premium/repositories/premium.repository.js"
);

const { default: AuditLog } = await import(
  "../src/modules/admin/audit-logs/models/auditLog.model.js"
);
const { createAuditLogService } = await import(
  "../src/modules/admin/audit-logs/services/audit-logs.service.js"
);

const { default: CareerGuidance } = await import(
  "../src/modules/career-guidance/models/career-guidance.model.js"
);
const { createGuidanceRequestService } = await import(
  "../src/modules/admin/career-guidance-management/services/career-guidance-management.service.js"
);

const { default: IndustryPartner } = await import(
  "../src/modules/admin/industry-partner-management/models/industry-partner.model.js"
);
const { createPartnerService } = await import(
  "../src/modules/admin/industry-partner-management/services/industry-partner-management.service.js"
);

const { default: Subscription } = await import(
  "../src/modules/admin/subscription-management/models/subscription.model.js"
);
const { createSubscriptionService } = await import(
  "../src/modules/admin/subscription-management/services/subscription-management.service.js"
);

const { default: PricingModel } = await import(
  "../src/modules/admin/content-management/models/pricing-model.model.js"
);
const { createPricingModelController } = await import(
  "../src/modules/admin/content-management/controllers/content-management.controller.js"
);

const oid = () => new mongoose.Types.ObjectId();

const stubAuthUser = (role) => {
  const userId = oid();
  const originalFindById = User.findById;
  const originalSessionFindOne = Session.findOne;

  User.findById = (id) => ({
    select: async () =>
      String(id) === String(userId)
        ? {
            _id: userId,
            role,
            email: `${role}@f14.hireshala.com`,
            name: "Security Tester",
            isActive: true,
            isDeleted: false,
          }
        : null,
  });

  Session.findOne = async ({ _id, isActive }) =>
    _id === "session-f14" && isActive
      ? { _id: "session-f14", isActive: true, lastActivityAt: null, save: async () => {} }
      : null;

  const token = jwt.sign(
    { id: String(userId), role, sessionId: "session-f14" },
    process.env.JWT_SECRET,
    { expiresIn: "1h" },
  );

  return {
    userId,
    token,
    restore: () => {
      User.findById = originalFindById;
      Session.findOne = originalSessionFindOne;
    },
  };
};

test("F-14: POST /api/v1/premium/application rejects unknown fields and service strips protected fields on SAVE_DRAFT", async (t) => {
  const auth = stubAuthUser(ROLES.CANDIDATE);
  const candidateId = oid();

  t.mock.method(candidateRepository, "getProfile", async () => ({
    _id: candidateId,
    userId: auth.userId,
  }));
  t.mock.method(premiumRepository, "findByCandidateId", async () => null);

  let capturedUpdate = null;
  t.mock.method(premiumRepository, "updateApplication", async (_cid, data) => {
    capturedUpdate = data;
    return { candidateId, ...data };
  });

  try {
    const res = await request(app)
      .post("/api/v1/premium/application")
      .set("Authorization", `Bearer ${auth.token}`)
      .send({
        action: "SAVE_DRAFT",
        reviewStatus: "ACCEPTED",
        submittedAt: new Date().toISOString(),
        candidateId: oid().toString(),
      });

    assert.equal(res.status, 400);

    await premiumService.updatePremiumApplication(auth.userId, "SAVE_DRAFT", {
      reviewStatus: "ACCEPTED",
      submittedAt: new Date(),
      candidateId: oid(),
      applicationStatus: "SUBMITTED",
      roleReadiness: {
        projectExperience: "Built REST APIs",
        extraInjectedField: "hack",
      },
    });

    assert.equal(capturedUpdate.applicationStatus, "DRAFT");
    assert.equal("reviewStatus" in capturedUpdate, false);
    assert.equal("submittedAt" in capturedUpdate, false);
    assert.equal("candidateId" in capturedUpdate, false);
    assert.equal(capturedUpdate.roleReadiness.projectExperience, "Built REST APIs");
    assert.equal("extraInjectedField" in capturedUpdate.roleReadiness, false);
  } finally {
    auth.restore();
  }
});

test("F-14: POST /api/v1/admin/audit-logs enforces strict schema and prevents user identity spoofing", async (t) => {
  const auth = stubAuthUser(ROLES.ADMIN);
  let capturedDoc = null;

  t.mock.method(AuditLog, "create", async (data) => {
    capturedDoc = data;
    return { _id: oid(), ...data };
  });

  try {
    const rejected = await request(app)
      .post("/api/v1/admin/audit-logs")
      .set("Authorization", `Bearer ${auth.token}`)
      .send({
        action: "LOGIN",
        userId: oid().toString(),
        userRole: "super-admin",
      });

    assert.equal(rejected.status, 400);

    const created = await request(app)
      .post("/api/v1/admin/audit-logs")
      .set("Authorization", `Bearer ${auth.token}`)
      .send({
        action: "UPDATE_SETTINGS",
        module: "settings",
        description: "Updated config",
      });

    assert.equal(created.status, 201);
    assert.equal(String(capturedDoc.userId), String(auth.userId));
    assert.equal(capturedDoc.userEmail, "admin@f14.hireshala.com");

    await createAuditLogService({
      action: "CREATE_LOG",
      injectedField: "bad",
    });
    assert.equal("injectedField" in capturedDoc, false);
  } finally {
    auth.restore();
  }
});

test("F-14: POST /api/v1/admin/career-guidance validates body and service strips unallowed fields", async (t) => {
  const auth = stubAuthUser(ROLES.ADMIN);
  let capturedDoc = null;

  t.mock.method(CareerGuidance, "create", async (data) => {
    capturedDoc = data;
    return { _id: oid(), ...data };
  });

  try {
    const rejected = await request(app)
      .post("/api/v1/admin/career-guidance")
      .set("Authorization", `Bearer ${auth.token}`)
      .send({
        candidateId: oid().toString(),
        fullName: "Asha Rao",
        mobileNumber: "9876543210",
        emailAddress: "asha@example.com",
        goalsAndChallenges: "Switch to backend",
        razorpayPaymentId: "pay_spoofed",
      });

    assert.equal(rejected.status, 400);

    await createGuidanceRequestService({
      candidateId: oid(),
      fullName: "Asha Rao",
      mobileNumber: "9876543210",
      emailAddress: "asha@example.com",
      goalsAndChallenges: "Switch to backend",
      razorpayPaymentId: "pay_spoofed",
      tickets: [{ ticketId: "T-1" }],
    });

    assert.equal("razorpayPaymentId" in capturedDoc, false);
    assert.equal("tickets" in capturedDoc, false);
  } finally {
    auth.restore();
  }
});

test("F-14: Industry Partner & Subscription endpoints enforce strict validation and service whitelists", async (t) => {
  const auth = stubAuthUser(ROLES.ADMIN);
  let capturedPartner = null;
  let capturedSub = null;

  t.mock.method(IndustryPartner, "create", async (data) => {
    capturedPartner = data;
    return { _id: oid(), ...data };
  });
  t.mock.method(Subscription, "create", async (data) => {
    capturedSub = data;
    return { _id: oid(), ...data };
  });

  try {
    const partnerRejected = await request(app)
      .post("/api/v1/admin/industry-partners")
      .set("Authorization", `Bearer ${auth.token}`)
      .send({ name: "Acme", addedAt: new Date().toISOString(), extraFlag: true });
    assert.equal(partnerRejected.status, 400);

    await createPartnerService({ name: "Acme", extraFlag: true, addedAt: new Date() });
    assert.equal(capturedPartner.name, "Acme");
    assert.equal("extraFlag" in capturedPartner, false);
    assert.equal("addedAt" in capturedPartner, false);

    const subRejected = await request(app)
      .post("/api/v1/admin/subscriptions")
      .set("Authorization", `Bearer ${auth.token}`)
      .send({
        userName: "Asha",
        userEmail: "asha@example.com",
        planName: "Pro",
        price: 999,
        paymentId: "pay_spoofed",
        uniqueId: "SUB-FAKE",
      });
    assert.equal(subRejected.status, 400);

    await createSubscriptionService({
      userName: "Asha",
      userEmail: "asha@example.com",
      planName: "Pro",
      price: 999,
      paymentId: "pay_spoofed",
      uniqueId: "SUB-FAKE",
    });
    assert.equal(capturedSub.planName, "Pro");
    assert.equal("paymentId" in capturedSub, false);
    assert.equal("uniqueId" in capturedSub, false);
  } finally {
    auth.restore();
  }
});

test("F-14: PATCH /api/v1/admin/candidate-management/students/:id rejects unknown fields and PricingModel create uses req.validatedBody", async (t) => {
  const auth = stubAuthUser(ROLES.ADMIN);

  t.mock.method(Candidate, "findById", async () => null);
  let capturedPricing = null;
  t.mock.method(PricingModel, "create", async (data) => {
    capturedPricing = data;
    return { _id: oid(), ...data };
  });

  try {
    const res = await request(app)
      .patch(`/api/v1/admin/candidate-management/students/${oid().toString()}`)
      .set("Authorization", `Bearer ${auth.token}`)
      .send({
        firstName: "Asha",
        profileCompleted: true,
        isBlocked: false,
      });

    assert.equal(res.status, 400);

    const jsonCalls = [];
    await createPricingModelController(
      {
        validatedBody: { key: "JOB_POSTING", name: "Job", description: "Desc", price: 100 },
        body: { key: "JOB_POSTING", name: "Spoof", description: "Spoof", price: 0, extra: true },
      },
      {
        status: () => ({
          json: (payload) => jsonCalls.push(payload),
        }),
      },
      (err) => {
        throw err;
      },
    );

    assert.equal(capturedPricing.name, "Job");
    assert.equal("extra" in capturedPricing, false);
  } finally {
    auth.restore();
  }
});
