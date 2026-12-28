import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import request from "supertest";

process.env.SKIP_DB_CONNECTION = "true";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "task10-security-dashboard-test-secret-32chars";

import jwtConfig from "../src/config/jwt.config.js";
import ROLES from "../src/constants/roles.constant.js";
import User from "../src/modules/auth/models/user.model.js";
import SubAdminProfile from "../src/modules/admin/access-management/models/adminProfile.model.js";
import Session from "../src/modules/admin/settings/models/session.model.js";
import SecurityEvent from "../src/modules/security/models/SecurityEvent.model.js";
import SecurityIncident from "../src/modules/security/models/SecurityIncident.model.js";
import SecurityInvestigationNote from "../src/modules/security/models/SecurityInvestigationNote.model.js";
import SecurityCheckpoint from "../src/modules/security/models/SecurityCheckpoint.model.js";
import SecurityChainHead from "../src/modules/security/models/SecurityChainHead.model.js";
import {
  INCIDENT_STATUSES,
  INVESTIGATION_NOTE_ACTIONS,
  RISK_LEVELS,
  SECURITY_CATEGORIES,
  SECURITY_PORTALS,
  SECURITY_SEVERITIES,
  addIncidentNoteService,
  assignIncidentService,
  escapeCsvCell,
  exportSecurityEventsService,
  formatSecurityEventsCsv,
  getSecurityDashboardStatsService,
  getSecurityEventDetailService,
  listFlaggedIpsService,
  listSecurityEventsService,
  securityDashboardRouter,
  updateIncidentLegalHoldService,
  updateIncidentStatusService,
  verifySecurityChainService,
} from "../src/modules/security/index.js";
import { projectSafeEventRecord } from "../src/modules/security/repositories/securityDashboard.repository.js";

const buildMockHttpApp = (t, usersMap, subAdminProfilesMap) => {
  t.mock.method(User, "findById", (id) => ({
    select: async () => usersMap.get(String(id)) || null,
  }));
  t.mock.method(Session, "findOne", async () => ({
    _id: "507f1f77bcf86cd799439011",
    isActive: true,
    save: async () => {},
  }));
  t.mock.method(SubAdminProfile, "findOne", (query) => {
    const uid = String(query?.user || "");
    const profile = subAdminProfilesMap.get(uid) || null;
    return {
      select: () => ({
        lean: async () => profile,
      }),
    };
  });

  const app = express();
  app.use(express.json());
  app.use("/api/v1/admin/security", securityDashboardRouter);
  app.use((err, _req, res, _next) => {
    res.status(err.statusCode || 500).json({
      success: false,
      message: err.message,
      errors: err.errors || [],
    });
  });

  const signToken = (user) =>
    jwt.sign(
      { id: String(user._id), role: user.role, sessionId: "507f1f77bcf86cd799439011" },
      jwtConfig.secret,
      { expiresIn: "1h" },
    );

  return { app, signToken };
};

test("1. RBAC enforces Admin/SubAdmin view, edit, export_csv, and Admin-only checkpoint creation cleanly", async (t) => {
  const adminId = new mongoose.Types.ObjectId();
  const viewSubId = new mongoose.Types.ObjectId();
  const fullSubId = new mongoose.Types.ObjectId();
  const studentId = new mongoose.Types.ObjectId();
  const incidentId = new mongoose.Types.ObjectId();

  const users = new Map([
    [String(adminId), { _id: adminId, role: ROLES.ADMIN, isActive: true }],
    [String(viewSubId), { _id: viewSubId, role: ROLES.SUB_ADMIN, isActive: true }],
    [String(fullSubId), { _id: fullSubId, role: ROLES.SUB_ADMIN, isActive: true }],
    [String(studentId), { _id: studentId, role: ROLES.STUDENT, isActive: true }],
  ]);
  const profiles = new Map([
    [
      String(viewSubId),
      {
        user: String(viewSubId),
        isActive: true,
        expiryDate: null,
        canExportCsv: false,
        permissions: [{ module: "audit-logs", actions: ["view"] }],
      },
    ],
    [
      String(fullSubId),
      {
        user: String(fullSubId),
        isActive: true,
        expiryDate: null,
        canExportCsv: true,
        permissions: [{ module: "audit-logs", actions: ["view", "edit"] }],
      },
    ],
  ]);

  // Mock Mongoose queries used by dashboard routes so HTTP stack exercises end-to-end without live DB
  const leanEmpty = () => ({ sort: () => ({ skip: () => ({ limit: () => ({ lean: async () => [] }) }) }) });
  t.mock.method(SecurityEvent, "find", () => ({
    select: () => ({
      ...leanEmpty(),
      sort: () => ({
        skip: () => ({ limit: () => ({ lean: async () => [] }) }),
        limit: () => ({ lean: async () => [] }),
      }),
    }),
  }));
  t.mock.method(SecurityEvent, "countDocuments", async () => 0);
  t.mock.method(SecurityEvent, "aggregate", async () => []);
  t.mock.method(SecurityIncident, "find", leanEmpty);
  t.mock.method(SecurityIncident, "countDocuments", async () => 0);
  t.mock.method(SecurityIncident, "aggregate", async () => []);
  t.mock.method(SecurityIncident, "findById", async (id) =>
    String(id) === String(incidentId)
      ? { _id: incidentId, status: INCIDENT_STATUSES.OPEN, resolvedAt: null, resolvedBy: null }
      : null,
  );
  t.mock.method(SecurityIncident, "findOneAndUpdate", async (_q, update) => ({
    _id: incidentId,
    ...(update?.$set || {}),
  }));
  t.mock.method(SecurityInvestigationNote, "create", async (doc) => ({
    _id: new mongoose.Types.ObjectId(),
    ...doc,
  }));
  t.mock.method(SecurityCheckpoint, "findOne", () => ({ sort: () => ({ lean: async () => null }) }));
  t.mock.method(SecurityChainHead, "find", () => ({
    sort: () => ({ limit: () => ({ lean: async () => [] }) }),
  }));
  t.mock.method(SecurityChainHead, "findById", async () => null);

  const { app, signToken } = buildMockHttpApp(t, users, profiles);

  // Unauthenticated -> 401
  const unauth = await request(app).get("/api/v1/admin/security/stats");
  assert.equal(unauth.status, 401);

  // Student -> 403
  const stu = await request(app)
    .get("/api/v1/admin/security/events")
    .set("Authorization", `Bearer ${signToken(users.get(String(studentId)))}`);
  assert.equal(stu.status, 403);

  // View-only SubAdmin: allowed on GET /events & /stats & /incidents, DENIED (403) on export, edit, and checkpoints
  const viewToken = signToken(users.get(String(viewSubId)));
  const viewStats = await request(app)
    .get("/api/v1/admin/security/stats")
    .set("Authorization", `Bearer ${viewToken}`);
  assert.equal(viewStats.status, 200);
  assert.equal(viewStats.body.success, true);

  const viewExport = await request(app)
    .get("/api/v1/admin/security/events/export")
    .set("Authorization", `Bearer ${viewToken}`);
  assert.equal(viewExport.status, 403);

  const viewEdit = await request(app)
    .patch(`/api/v1/admin/security/incidents/${incidentId}/status`)
    .set("Authorization", `Bearer ${viewToken}`)
    .send({ status: INCIDENT_STATUSES.INVESTIGATING, note: "Checking" });
  assert.equal(viewEdit.status, 403);

  // Edit + CSV SubAdmin: allowed on export and incident update, DENIED (403) on Admin-only checkpoint creation
  const fullSubToken = signToken(users.get(String(fullSubId)));
  const subExport = await request(app)
    .get("/api/v1/admin/security/events/export?format=csv")
    .set("Authorization", `Bearer ${fullSubToken}`);
  assert.equal(subExport.status, 200);
  assert.ok(subExport.headers["content-type"].includes("text/csv"));

  const subEdit = await request(app)
    .patch(`/api/v1/admin/security/incidents/${incidentId}/status`)
    .set("Authorization", `Bearer ${fullSubToken}`)
    .send({ status: INCIDENT_STATUSES.INVESTIGATING, note: "Analyst reviewing incident" });
  assert.equal(subEdit.status, 200);
  assert.equal(subEdit.body.data.incident.status, INCIDENT_STATUSES.INVESTIGATING);

  const subCheckpoint = await request(app)
    .post("/api/v1/admin/security/integrity/checkpoints")
    .set("Authorization", `Bearer ${fullSubToken}`)
    .send({ partitionKey: "2026-12" });
  assert.equal(subCheckpoint.status, 403);

  // Admin: reaches checkpoint creation handler (returns 400 NO_EVENTS_TO_CHECKPOINT because ChainHead is null, not 403)
  const adminToken = signToken(users.get(String(adminId)));
  const adminCheckpoint = await request(app)
    .post("/api/v1/admin/security/integrity/checkpoints")
    .set("Authorization", `Bearer ${adminToken}`)
    .send({ partitionKey: "2026-12" });
  assert.equal(adminCheckpoint.status, 400);
});

test("2. Query & body validation rejects unknown fields, invalid enums, invalid IDs, and malformed partitionKeys", async (t) => {
  const adminId = new mongoose.Types.ObjectId();
  const users = new Map([[String(adminId), { _id: adminId, role: ROLES.ADMIN, isActive: true }]]);
  const { app, signToken } = buildMockHttpApp(t, users, new Map());
  const token = signToken(users.get(String(adminId)));

  const badPortal = await request(app)
    .get("/api/v1/admin/security/events?portal=hacker_portal")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(badPortal.status, 400);

  const badStrictQuery = await request(app)
    .get("/api/v1/admin/security/events?unexpectedParam=1")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(badStrictQuery.status, 400);

  const badIncidentId = await request(app)
    .get("/api/v1/admin/security/incidents/not-an-objectid")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(badIncidentId.status, 400);

  const missingNote = await request(app)
    .patch(`/api/v1/admin/security/incidents/${new mongoose.Types.ObjectId()}/status`)
    .set("Authorization", `Bearer ${token}`)
    .send({ status: INCIDENT_STATUSES.RESOLVED });
  assert.equal(missingNote.status, 400);

  const badPartition = await request(app)
    .post("/api/v1/admin/security/integrity/verify")
    .set("Authorization", `Bearer ${token}`)
    .send({ partitionKey: "2026-13" });
  assert.equal(badPartition.status, 400);
});

test("3. Security event projection strips raw ipAddress, paginates cleanly, and detail joins linked incident/notes", async () => {
  const incId = new mongoose.Types.ObjectId();
  const rawDoc = {
    eventId: "evt-dash-1",
    category: SECURITY_CATEGORIES.AUTH,
    eventType: "AUTH_LOGIN_BRUTE_FORCE",
    severity: SECURITY_SEVERITIES.HIGH,
    incidentId: incId,
    actor: { portal: SECURITY_PORTALS.STUDENT, role: "student" },
    request: { ipHash: "hash_123", ipAddress: "203.0.113.99", path: "/api/v1/auth/login" },
    evidence: { ruleId: "RULE_AUTH_ACCOUNT_BRUTE_FORCE" },
    occurredAt: new Date("2026-12-28T00:00:00Z"),
  };

  const projected = projectSafeEventRecord(rawDoc);
  assert.equal("ipAddress" in projected.request, false, "Raw IP must be stripped from dashboard projections");
  assert.equal(projected.request.ipHash, "hash_123");

  const listRes = await listSecurityEventsService(
    { page: 2, limit: 10 },
    {
      repos: {
        findSecurityEvents: async () => ({ events: [projected], totalRecords: 25 }),
      },
    },
  );
  assert.equal(listRes.events.length, 1);
  assert.deepEqual(listRes.pagination, {
    currentPage: 2,
    limit: 10,
    totalRecords: 25,
    totalPages: 3,
  });

  const detailRes = await getSecurityEventDetailService("evt-dash-1", {
    repos: {
      findSecurityEventByIdentifier: async () => projected,
      findSecurityIncidentWithContext: async (id) => ({
        incident: { _id: id, status: INCIDENT_STATUSES.OPEN },
        notes: [{ noteId: "n-1", note: "Created" }],
      }),
    },
  });
  assert.equal(detailRes.event.eventId, "evt-dash-1");
  assert.equal(String(detailRes.incident._id), String(incId));
  assert.equal(detailRes.investigationNotes.length, 1);

  await assert.rejects(
    () =>
      getSecurityEventDetailService("missing-evt", {
        repos: { findSecurityEventByIdentifier: async () => null },
      }),
    (err) => err?.statusCode === 404,
  );
});

test("4. CSV & JSON exports neutralize spreadsheet formula injection and log passive audit export event", async () => {
  assert.equal(escapeCsvCell("=CMD('calc')"), `"'=CMD('calc')"`);
  assert.equal(escapeCsvCell("+2+5"), `"'+2+5"`);
  assert.equal(escapeCsvCell("@SUM(A1:A2)"), `"'@SUM(A1:A2)"`);
  assert.equal(escapeCsvCell(`hello "world"\nline2`), `"hello ""world"" line2"`);

  const exportedAuditEvents = [];
  const csvResult = await exportSecurityEventsService(
    { format: "csv", portal: SECURITY_PORTALS.STUDENT },
    {
      actor: { id: "65f1a2b3c4d5e6f708090111", role: ROLES.ADMIN },
      repos: {
        findSecurityEventsForExport: async () => [
          {
            eventId: "evt-exp-1",
            occurredAt: new Date("2026-12-28T01:00:00Z"),
            partitionKey: "2026-12",
            sequence: 1,
            actor: { portal: SECURITY_PORTALS.STUDENT, role: "student", accountRef: "=HYPERLINK(\"http://x\")" },
            category: SECURITY_CATEGORIES.INJECTION,
            eventType: "XSS_INDICATOR",
            severity: SECURITY_SEVERITIES.HIGH,
            riskScore: 45,
            evidence: { ruleId: "APP_XSS_INDICATOR" },
            request: { method: "POST", path: "/api/test", statusCode: 400, ipHash: "iph_1" },
          },
        ],
      },
      recordEventFn: async (evt) => {
        exportedAuditEvents.push(evt);
        return { durablyRecorded: true };
      },
    },
  );

  assert.equal(csvResult.format, "csv");
  assert.equal(csvResult.count, 1);
  assert.ok(csvResult.body.includes(`"'=HYPERLINK(""http://x"")"`));
  assert.equal(exportedAuditEvents.length, 1);
  assert.equal(exportedAuditEvents[0].category, SECURITY_CATEGORIES.DATA_EXPORT);
});

test("5. Incident status, assignment, legal hold, and note workflows preserve SecurityEvent immutability and append journal entries", async () => {
  const incId = new mongoose.Types.ObjectId();
  const analystId = new mongoose.Types.ObjectId();
  const studentId = new mongoose.Types.ObjectId();
  const actorId = new mongoose.Types.ObjectId();

  const incDoc = {
    _id: incId,
    status: INCIDENT_STATUSES.OPEN,
    assignedTo: null,
    legalHold: false,
    resolvedAt: null,
    resolvedBy: null,
  };
  const notes = [];

  const mockIncidentModel = {
    findById: async (id) => (String(id) === String(incId) ? { ...incDoc } : null),
    findOneAndUpdate: async (_q, update) => {
      Object.assign(incDoc, update.$set);
      return { ...incDoc };
    },
  };
  const mockNoteModel = {
    create: async (doc) => {
      const saved = { _id: new mongoose.Types.ObjectId(), ...doc };
      notes.push(saved);
      return saved;
    },
  };
  const mockUserModel = {
    findById: (id) => ({
      select: () => ({
        lean: async () => {
          if (String(id) === String(analystId)) return { _id: analystId, role: ROLES.SUB_ADMIN, isActive: true };
          if (String(id) === String(studentId)) return { _id: studentId, role: ROLES.STUDENT, isActive: true };
          return null;
        },
      }),
    }),
  };

  // Status transition -> RESOLVED sets resolvedAt/resolvedBy and appends STATUS_CHANGED note
  await updateIncidentStatusService(
    { id: incId, status: INCIDENT_STATUSES.RESOLVED, note: "Verified benign scanner", actor: { id: actorId, role: ROLES.ADMIN } },
    { SecurityIncidentModel: mockIncidentModel, SecurityInvestigationNoteModel: mockNoteModel },
  );
  assert.equal(incDoc.status, INCIDENT_STATUSES.RESOLVED);
  assert.ok(incDoc.resolvedAt instanceof Date);
  assert.equal(notes.at(-1).actionType, INVESTIGATION_NOTE_ACTIONS.STATUS_CHANGED);

  // Assigning to a student must fail 400
  await assert.rejects(
    () =>
      assignIncidentService(
        { id: incId, assignedTo: studentId, actor: { id: actorId, role: ROLES.ADMIN } },
        { SecurityIncidentModel: mockIncidentModel, SecurityInvestigationNoteModel: mockNoteModel, UserModel: mockUserModel },
      ),
    (err) => err?.statusCode === 400,
  );

  // Assigning to active SubAdmin succeeds and appends ASSIGNED note
  await assignIncidentService(
    { id: incId, assignedTo: analystId, actor: { id: actorId, role: ROLES.ADMIN } },
    { SecurityIncidentModel: mockIncidentModel, SecurityInvestigationNoteModel: mockNoteModel, UserModel: mockUserModel },
  );
  assert.equal(String(incDoc.assignedTo), String(analystId));
  assert.equal(notes.at(-1).actionType, INVESTIGATION_NOTE_ACTIONS.ASSIGNED);

  // Legal hold update appends LEGAL_HOLD_CHANGED note
  await updateIncidentLegalHoldService(
    { id: incId, legalHold: true, reason: "Pending compliance review", actor: { id: actorId, role: ROLES.ADMIN } },
    { SecurityIncidentModel: mockIncidentModel, SecurityInvestigationNoteModel: mockNoteModel },
  );
  assert.equal(incDoc.legalHold, true);
  assert.equal(notes.at(-1).actionType, INVESTIGATION_NOTE_ACTIONS.LEGAL_HOLD_CHANGED);

  // Adding investigator note appends NOTE_ADDED cleanly
  await addIncidentNoteService(
    { id: incId, note: "Follow-up confirmed clean", actor: { id: actorId, role: ROLES.ADMIN } },
    { SecurityIncidentModel: mockIncidentModel, SecurityInvestigationNoteModel: mockNoteModel },
  );
  assert.equal(notes.at(-1).actionType, INVESTIGATION_NOTE_ACTIONS.NOTE_ADDED);
  assert.equal(notes.length, 4);
});

test("6. Dashboard KPI stats, Flagged IPs enrichment, and chain verification aggregate safely", async () => {
  const stats = await getSecurityDashboardStatsService(
    { hours: 24 },
    {
      repos: {
        aggregateSecurityStats: async () => ({
          windowHours: 24,
          since: "2026-12-27T00:00:00Z",
          eventSeverityAgg: [
            { _id: SECURITY_SEVERITIES.HIGH, count: 4 },
            { _id: SECURITY_SEVERITIES.CRITICAL, count: 2 },
          ],
          portalAgg: [{ _id: SECURITY_PORTALS.STUDENT, count: 6 }],
          categoryAgg: [{ _id: SECURITY_CATEGORIES.AUTH, count: 6 }],
          incidentStatusAgg: [{ _id: INCIDENT_STATUSES.OPEN, count: 2 }],
          riskIncidentAgg: [{ _id: RISK_LEVELS.HIGH, count: 1, maxScore: 78 }],
          latestCheckpoint: null,
          chainHeads: [],
        }),
      },
      persistenceHealthFn: () => ({ healthy: true }),
    },
  );
  assert.equal(stats.events.total, 6);
  assert.equal(stats.events.bySeverity.HIGH, 4);
  assert.equal(stats.events.bySeverity.CRITICAL, 2);
  assert.equal(stats.events.byPortal.student, 6);
  assert.equal(stats.incidents.activeHighRiskCount, 1);

  const flagged = await listFlaggedIpsService(
    { page: 1, limit: 10 },
    {
      repos: {
        aggregateFlaggedIps: async () => ({
          items: [
            {
              _id: "iphash_flagged_1",
              eventCount: 15,
              highCount: 4,
              criticalCount: 1,
              maxRiskScore: 80,
              categories: [SECURITY_CATEGORIES.AUTH],
              portals: [SECURITY_PORTALS.RECRUITER],
              lastSeenAt: new Date(),
            },
          ],
          totalRecords: 1,
        }),
      },
      scopeSummaryFn: async () => ({
        score: 74,
        riskLevel: RISK_LEVELS.HIGH,
        authority: "redis",
      }),
    },
  );
  assert.equal(flagged.flaggedIps.length, 1);
  assert.equal(flagged.flaggedIps[0].ipHash, "iphash_flagged_1");
  assert.equal(flagged.flaggedIps[0].liveRiskScore, 74);
  assert.equal(flagged.flaggedIps[0].liveRiskLevel, RISK_LEVELS.HIGH);

  const verifyResult = await verifySecurityChainService(
    { partitionKey: "2026-12", fromSeq: 1 },
    {
      verifyFn: async ({ partitionKey, fromSeq }) => ({
        status: "VERIFIED",
        partitionKey,
        sequenceRange: { fromSeq, toSeq: 10 },
        verifiedCount: 10,
        anomalies: [],
      }),
    },
  );
  assert.equal(verifyResult.status, "VERIFIED");
  assert.equal(verifyResult.verifiedCount, 10);
});

test("7. Actor identity enrichment and search match name, portal ID, and email across events, incidents, and CSV exports", async () => {
  const actorUserId = new mongoose.Types.ObjectId();
  const incId = new mongoose.Types.ObjectId();
  const resolvedProfile = {
    userId: String(actorUserId),
    accountId: "HSS123456",
    name: "Ayush Sharma",
    email: "ayush@example.com",
    role: ROLES.CANDIDATE,
  };
  const profilesMap = new Map([[String(actorUserId), resolvedProfile]]);

  let capturedEventSearchFilter = null;
  const listEventsRes = await listSecurityEventsService(
    { page: 1, limit: 20, search: "Ayush" },
    {
      repos: {
        findMatchingActorUserIds: async (q) => (q === "Ayush" ? [actorUserId] : []),
        findSecurityEvents: async (args) => {
          capturedEventSearchFilter = args;
          return {
            events: [
              {
                eventId: "evt-actor-1",
                incidentId: incId,
                category: SECURITY_CATEGORIES.AUTH,
                eventType: "GEO_IMPOSSIBLE_TRAVEL",
                severity: SECURITY_SEVERITIES.MEDIUM,
                actor: { userId: actorUserId, portal: SECURITY_PORTALS.STUDENT, role: "candidate" },
                request: { ipHash: "iph_abc" },
                evidence: { ruleId: "RULE_GEO_IMPOSSIBLE_TRAVEL" },
                occurredAt: new Date("2026-12-28T02:00:00Z"),
              },
            ],
            totalRecords: 1,
          };
        },
        resolveActorProfilesByIds: async () => profilesMap,
      },
    },
  );
  assert.equal(capturedEventSearchFilter.matchedActorUserIds.length, 1);
  assert.equal(listEventsRes.events[0].actorProfile.name, "Ayush Sharma");
  assert.equal(listEventsRes.events[0].actorProfile.accountId, "HSS123456");

  const detailRes = await getSecurityEventDetailService("evt-actor-1", {
    repos: {
      findSecurityEventByIdentifier: async () => listEventsRes.events[0],
      findSecurityIncidentWithContext: async () => ({
        incident: { _id: incId, actorUserId, status: INCIDENT_STATUSES.OPEN },
        notes: [],
      }),
      resolveActorProfilesByIds: async () => profilesMap,
    },
  });
  assert.equal(detailRes.event.actorProfile.email, "ayush@example.com");
  assert.equal(detailRes.incident.actorProfile.accountId, "HSS123456");

  const csvOut = await exportSecurityEventsService(
    { format: "csv", search: "HSS123456" },
    {
      actor: { id: "65f1a2b3c4d5e6f708090111", role: ROLES.ADMIN },
      repos: {
        findMatchingActorUserIds: async () => [actorUserId],
        findSecurityEventsForExport: async () => [listEventsRes.events[0]],
        resolveActorProfilesByIds: async () => profilesMap,
      },
      recordEventFn: async () => ({ durablyRecorded: true }),
    },
  );
  assert.ok(csvOut.body.includes("actorName,actorAccountId,actorEmail"));
  assert.ok(csvOut.body.includes('"Ayush Sharma"'));
  assert.ok(csvOut.body.includes('"HSS123456"'));
});
