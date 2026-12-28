import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "task5-test-jwt-secret-key-at-least-32-chars";

import {
  SECURITY_CATEGORIES,
  SECURITY_SEVERITIES,
  detectCsrfOriginViolation,
  detectOwnershipViolation,
  detectRbacViolation,
  recordSecurityEventBestEffort,
  runWithSecurityRequestContext,
} from "../src/modules/security/index.js";
import {
  getDetectionMemoryStats,
  resetDetectionMemoryFallbackForTest,
} from "../src/modules/security/utils/detectionRedis.util.js";
import { protectCookieAuthenticatedRequests } from "../src/middlewares/cors-security.middleware.js";
import { allowRecruiter, allowAdmin } from "../src/modules/job/permissions/job.permissions.js";
import { createNotificationServices } from "../src/modules/notification/services/notification.service.js";
import Manager from "../src/modules/admin/hrmanager-management/models/manager.model.js";
import Job from "../src/modules/job/models/job.model.js";
import { getManagedOpportunityById } from "../src/modules/admin/hrmanager-management/repositories/manager.repository.js";

const captureRecorder = () => {
  const events = [];
  const recorder = async (payload) => {
    events.push(payload);
    return { durablyRecorded: true, created: true, duplicate: false, event: payload };
  };
  return { events, recorder };
};

test("1. RBAC violation detection ignores isolated denials, flags burst >=3 and privileged abuse >=2", async () => {
  resetDetectionMemoryFallbackForTest();
  const { events, recorder } = captureRecorder();
  const studentUser = { id: "65f1a2b3c4d5e6f708090b01", role: "student", email: "s@example.com" };

  // 1-2 denials on ordinary module: silent (stale tab / typo bookmark safeguard)
  await detectRbacViolation(
    { user: studentUser, requiredRole: "recruiter", requiredModule: "job-posted-list", requestMeta: { ipAddress: "203.0.113.10" } },
    { eventRecorder: recorder },
  );
  await detectRbacViolation(
    { user: studentUser, requiredRole: "recruiter", requiredModule: "job-posted-list", requestMeta: { ipAddress: "203.0.113.10" } },
    { eventRecorder: recorder },
  );
  assert.equal(events.length, 0);

  // 3rd denial crosses RBAC_PERMISSION_DENIED_BURST (MEDIUM)
  await detectRbacViolation(
    { user: studentUser, requiredRole: "recruiter", requiredModule: "job-posted-list", requestMeta: { ipAddress: "203.0.113.10" } },
    { eventRecorder: recorder },
  );
  assert.equal(events.length, 1);
  assert.equal(events[0].category, SECURITY_CATEGORIES.RBAC);
  assert.equal(events[0].eventType, "RBAC_PERMISSION_DENIED_BURST");
  assert.equal(events[0].severity, SECURITY_SEVERITIES.MEDIUM);

  // Privileged module / admin escalation (>= 2 triggers HIGH)
  const recruiterUser = { id: "65f1a2b3c4d5e6f708090b02", role: "recruiter" };
  await detectRbacViolation(
    { user: recruiterUser, requiredRole: "admin", requiredModule: "roles-and-permissions", requestMeta: { ipAddress: "203.0.113.11" } },
    { eventRecorder: recorder },
  );
  await detectRbacViolation(
    { user: recruiterUser, requiredRole: "admin", requiredModule: "audit-logs", requestMeta: { ipAddress: "203.0.113.11" } },
    { eventRecorder: recorder },
  );
  const priv = events.find((e) => e.eventType === "RBAC_PRIVILEGED_PORTAL_ABUSE");
  assert.ok(priv);
  assert.equal(priv.severity, SECURITY_SEVERITIES.HIGH);
});

test("2. Sub-admin boundary probe detects >=3 distinct ungranted admin modules", async () => {
  resetDetectionMemoryFallbackForTest();
  const { events, recorder } = captureRecorder();
  const subAdmin = { id: "65f1a2b3c4d5e6f708090b03", role: "subadmin", email: "sub@hireshala.com" };

  for (const mod of ["payment-management", "manager-management", "settings"]) {
    await detectRbacViolation(
      { user: subAdmin, requiredRole: "subadmin", requiredModule: mod, requiredAction: "edit", requestMeta: { ipAddress: "203.0.113.12" } },
      { eventRecorder: recorder },
    );
  }

  const probe = events.find((e) => e.eventType === "RBAC_SUBADMIN_SCOPE_PROBE");
  assert.ok(probe);
  assert.equal(probe.severity, SECURITY_SEVERITIES.MEDIUM);
  assert.equal(probe.evidence.observedCount, 3);
  assert.equal(probe.actor.portal, "sub_admin");
});

test("3. IDOR, resource enumeration, cross-company/cross-tenant, and missing-resource false-positive safeguard", async () => {
  resetDetectionMemoryFallbackForTest();
  const { events, recorder } = captureRecorder();
  const recruiterA = { id: "65f1a2b3c4d5e6f708090b04", role: "recruiter" };
  const tenantA = "65f1a2b3c4d5e6f708090c01";
  const tenantB = "65f1a2b3c4d5e6f708090c02";
  const tenantC = "65f1a2b3c4d5e6f708090c03";

  // 3a. Missing / unassigned resources (ownerExists: false) must NEVER trigger IDOR or cross-tenant
  for (let i = 0; i < 6; i += 1) {
    const res = await detectOwnershipViolation(
      {
        user: recruiterA,
        resourceType: "JOB",
        resourceId: `missing-job-${i}`,
        ownerExists: false,
        isCrossTenant: true,
        actorTenantId: tenantA,
        targetTenantId: null,
      },
      { eventRecorder: recorder },
    );
    assert.equal(res.skippedMissingOrUnassigned, true);
  }
  assert.equal(events.length, 0);

  // 3b. Cross-tenant / foreign company IDOR hits (2 foreign tenants -> CROSS_TENANT; 3 hits -> IDOR; 4 targets -> ENUMERATION)
  await detectOwnershipViolation(
    { user: recruiterA, resourceType: "JOB", resourceId: "job-foreign-1", ownerExists: true, isCrossTenant: true, actorTenantId: tenantA, targetTenantId: tenantB },
    { eventRecorder: recorder },
  );
  await detectOwnershipViolation(
    { user: recruiterA, resourceType: "JOB", resourceId: "job-foreign-2", ownerExists: true, isCrossTenant: true, actorTenantId: tenantA, targetTenantId: tenantC },
    { eventRecorder: recorder },
  );
  assert.ok(events.some((e) => e.eventType === "RBAC_CROSS_TENANT_ATTEMPT" && e.severity === SECURITY_SEVERITIES.HIGH));

  await detectOwnershipViolation(
    { user: recruiterA, resourceType: "JOB", resourceId: "job-foreign-3", ownerExists: true, isCrossTenant: true, actorTenantId: tenantA, targetTenantId: tenantB },
    { eventRecorder: recorder },
  );
  assert.ok(events.some((e) => e.eventType === "RBAC_IDOR_OWNERSHIP_VIOLATION"));

  await detectOwnershipViolation(
    { user: recruiterA, resourceType: "APPLICATION", resourceId: "app-foreign-4", ownerExists: true, isCrossTenant: true, actorTenantId: tenantA, targetTenantId: tenantB },
    { eventRecorder: recorder },
  );
  const enumEvt = events.find((e) => e.eventType === "RBAC_RESOURCE_ENUMERATION");
  assert.ok(enumEvt);
  assert.equal(enumEvt.severity, SECURITY_SEVERITIES.HIGH);
  // Raw foreign resource IDs and raw tenant IDs must never appear in serialized event
  assert.ok(!JSON.stringify(events).includes("job-foreign-1"));
  assert.ok(!JSON.stringify(events).includes(tenantB));
});

test("4. CSRF origin violation: distinguishes untrusted origins vs missing origin, protects cookies/headers, preserves sync middleware", async () => {
  resetDetectionMemoryFallbackForTest();
  const { events, recorder } = captureRecorder();

  // Untrusted origin hit #1 silent, hit #2 triggers MEDIUM CSRF_ORIGIN_VALIDATION_FAILED
  await detectCsrfOriginViolation(
    { originState: "UNTRUSTED_ORIGIN", observedOrigin: "https://evil.attacker.com/steal", requestMeta: { ipAddress: "203.0.113.80", method: "POST", path: "/api/v1/recruiter/profile" } },
    { eventRecorder: recorder },
  );
  assert.equal(events.length, 0);

  await detectCsrfOriginViolation(
    { originState: "UNTRUSTED_ORIGIN", observedOrigin: "https://evil.attacker.com/steal", requestMeta: { ipAddress: "203.0.113.80", method: "POST", path: "/api/v1/recruiter/profile" } },
    { eventRecorder: recorder },
  );
  assert.equal(events.length, 1);
  assert.equal(events[0].category, SECURITY_CATEGORIES.INJECTION);
  assert.equal(events[0].eventType, "CSRF_ORIGIN_VALIDATION_FAILED");
  assert.equal(events[0].evidence.metadata.observedOrigin, "https://evil.attacker.com");

  // Missing origin requires >=5 hits and starts at LOW (reduces non-browser false positives)
  for (let i = 0; i < 4; i += 1) {
    await detectCsrfOriginViolation(
      { originState: "MISSING_ORIGIN", requestMeta: { ipAddress: "203.0.113.81", method: "POST", path: "/api/v1/jobs" } },
      { eventRecorder: recorder },
    );
  }
  assert.equal(events.length, 1);
  await detectCsrfOriginViolation(
    { originState: "MISSING_ORIGIN", requestMeta: { ipAddress: "203.0.113.81", method: "POST", path: "/api/v1/jobs" } },
    { eventRecorder: recorder },
  );
  assert.equal(events.length, 2);
  assert.equal(events[1].severity, SECURITY_SEVERITIES.LOW);

  // Actual protectCookieAuthenticatedRequests middleware stays synchronous, preserves Bearer bypass & GET bypass
  let bearerErr = null;
  protectCookieAuthenticatedRequests(
    {
      method: "POST",
      cookies: { accessToken: "secret-cookie-jwt" },
      headers: { authorization: "Bearer raw-bearer-secret" },
      body: {},
      get: (k) => (k.toLowerCase() === "origin" ? "https://evil.attacker.com" : undefined),
    },
    null,
    (err) => {
      bearerErr = err;
    },
  );
  assert.equal(bearerErr, undefined);

  let csrfErr = null;
  protectCookieAuthenticatedRequests(
    {
      method: "POST",
      cookies: { accessToken: "secret-cookie-jwt" },
      headers: { origin: "https://evil.attacker.com" },
      body: {},
      get: (k) => (k.toLowerCase() === "origin" ? "https://evil.attacker.com" : undefined),
    },
    null,
    (err) => {
      csrfErr = err;
    },
  );
  assert.equal(csrfErr?.statusCode, 403);
  assert.equal(csrfErr?.code, "CSRF_ORIGIN_NOT_ALLOWED");
  assert.ok(!JSON.stringify(events).includes("secret-cookie-jwt"));
  assert.ok(!JSON.stringify(events).includes("raw-bearer-secret"));
});

test("5. Per-request deduplication via AsyncLocalStorage suppresses double counting across middleware layers", async () => {
  resetDetectionMemoryFallbackForTest();
  const { events, recorder } = captureRecorder();
  const user = { id: "65f1a2b3c4d5e6f708090b09", role: "student" };

  for (let attempt = 0; attempt < 3; attempt += 1) {
    await runWithSecurityRequestContext(
      { method: "DELETE", originalUrl: "/api/v1/jobs/123", ip: "203.0.113.90", headers: {} },
      async () => {
        await detectRbacViolation({ user, requiredRole: "recruiter", decisionSource: "outer" }, { eventRecorder: recorder });
        const second = await detectRbacViolation(
          { user, requiredRole: "recruiter", decisionSource: "inner" },
          { eventRecorder: recorder },
        );
        assert.equal(second.alreadyTrackedInRequest, true);
      },
    );
  }

  // Should count 3 (one per request), NOT 6 (only outer layer counted per request)
  assert.equal(events.length, 1);
  assert.equal(events[0].evidence.observedCount, 3);
});

test("6. Real endpoint & service contract compatibility: notification, manager cross-tenant, and job permissions", async () => {
  resetDetectionMemoryFallbackForTest();

  // Notification owner access succeeds; foreign user receives exact 403 without breaking on DB persistence down
  const ownerId = new mongoose.Types.ObjectId("65f1a2b3c4d5e6f708090d01");
  const otherId = new mongoose.Types.ObjectId("65f1a2b3c4d5e6f708090d02");
  const notifService = createNotificationServices({
    repository: {
      findNotificationById: async () => ({
        _id: new mongoose.Types.ObjectId("65f1a2b3c4d5e6f708090d10"),
        recipient: ownerId,
        isRead: false,
      }),
      markAsRead: async (id) => ({ _id: id, isRead: true }),
    },
  });

  const okRes = await notifService.markAsRead({ id: ownerId }, "65f1a2b3c4d5e6f708090d10");
  assert.equal(okRes.isRead, true);

  await assert.rejects(
    () => notifService.markAsRead({ id: otherId }, "65f1a2b3c4d5e6f708090d10"),
    (err) => err.statusCode === 403 && err.message === "You can only access your own notifications.",
  );

  // Manager cross-tenant boundary preserves exact 403 FORBIDDEN while missing opportunity keeps 404
  const origFindOneJob = Job.findOne;
  const origFindByIdMgr = Manager.findById;
  const origFindOneMgr = Manager.findOne;
  try {
    const oppId = new mongoose.Types.ObjectId("65f1a2b3c4d5e6f708090e01");
    const myMgrId = new mongoose.Types.ObjectId("65f1a2b3c4d5e6f708090e02");
    const otherMgrId = new mongoose.Types.ObjectId("65f1a2b3c4d5e6f708090e03");

    Job.findOne = () => ({
      populate: () => ({
        populate: () => ({
          lean: async () => null,
        }),
      }),
    });
    await assert.rejects(
      () => getManagedOpportunityById("job", String(oppId), { managerUserId: String(myMgrId) }),
      (err) => err.statusCode === 404 && err.code === "OPPORTUNITY_NOT_FOUND",
    );

    Job.findOne = () => ({
      populate: () => ({
        populate: () => ({
          lean: async () => ({
            _id: oppId,
            recruiterId: { _id: new mongoose.Types.ObjectId(), manager: otherMgrId },
          }),
        }),
      }),
    });
    Manager.findById = () => ({ populate: async () => ({ _id: myMgrId }) });
    Manager.findOne = () => ({ populate: async () => ({ _id: myMgrId }), lean: async () => ({ _id: myMgrId }) });

    await assert.rejects(
      () => getManagedOpportunityById("job", String(oppId), { managerUserId: String(myMgrId) }),
      (err) => err.statusCode === 403 && err.code === "FORBIDDEN",
    );
  } finally {
    Job.findOne = origFindOneJob;
    Manager.findById = origFindByIdMgr;
    Manager.findOne = origFindOneMgr;
  }

  // Job RBAC guards preserve exact synchronous throw behavior
  assert.throws(
    () => allowRecruiter({ user: { role: "student" } }, {}, () => {}),
    (err) => err.statusCode === 403,
  );
  assert.throws(
    () => allowAdmin({ user: { role: "recruiter" } }, {}, () => {}),
    (err) => err.statusCode === 403,
  );
});

test("7. Redis unavailable fallback & Task 3 persistence failure never alter access-control outcome", async () => {
  resetDetectionMemoryFallbackForTest();
  const res = await detectRbacViolation(
    { user: { id: "65f1a2b3c4d5e6f708090b55", role: "student" }, requiredRole: "admin" },
    { redisClientProvider: () => ({ isOpen: false }), eventRecorder: captureRecorder().recorder },
  );
  assert.ok(Array.isArray(res));
  assert.ok(getDetectionMemoryStats().counters >= 1);

  const passive = await recordSecurityEventBestEffort(
    {
      category: SECURITY_CATEGORIES.RBAC,
      eventType: "RBAC_PERMISSION_DENIED_BURST",
      severity: SECURITY_SEVERITIES.MEDIUM,
      riskScore: 45,
      actor: { portal: "student", isAuthenticated: true },
      evidence: { ruleId: "RULE_RBAC_DENIAL_BURST", signals: ["rbac_permission_denied_burst"] },
    },
    { connection: { readyState: 0 } },
  );
  assert.equal(passive.durablyRecorded, false);
  assert.equal(passive.errorCode, "DB_UNAVAILABLE");
});
