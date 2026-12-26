import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

import LoginEvent from "../src/modules/analytics/models/loginEvent.model.js";
import PublicVisit from "../src/modules/analytics/models/publicVisit.model.js";
import {
  recordPortalLoginEvent,
  resolvePortalForRole,
} from "../src/modules/analytics/services/loginTracking.service.js";
import { recordPublicVisitService } from "../src/modules/analytics/services/publicVisit.service.js";
import { recordPublicVisit } from "../src/modules/analytics/controllers/analytics.controller.js";
import { buildMasterDashboardPayload } from "../src/modules/admin/dashboard/utils/master-dashboard.utils.js";

const oid = () => new mongoose.Types.ObjectId();

test("resolvePortalForRole maps student, candidate, and recruiter and skips internal roles", () => {
  assert.equal(resolvePortalForRole("student"), "student");
  assert.equal(resolvePortalForRole("candidate"), "student");
  assert.equal(resolvePortalForRole("recruiter"), "recruiter");
  assert.equal(resolvePortalForRole("admin"), null);
  assert.equal(resolvePortalForRole("subadmin"), null);
  assert.equal(resolvePortalForRole("manager"), null);
});

test("recordPortalLoginEvent persists only student and recruiter logins", async (t) => {
  const created = [];
  t.mock.method(LoginEvent, "create", async (doc) => {
    created.push(doc);
    return doc;
  });

  const ts = new Date("2026-12-27T05:00:00.000Z");
  const studentId = oid();
  const recruiterId = oid();

  assert.equal(
    await recordPortalLoginEvent({ userId: studentId, role: "candidate", loggedInAt: ts }),
    true
  );
  assert.equal(
    await recordPortalLoginEvent({ userId: recruiterId, role: "recruiter", loggedInAt: ts }),
    true
  );
  assert.equal(
    await recordPortalLoginEvent({ userId: oid(), role: "admin", loggedInAt: ts }),
    false
  );

  assert.equal(created.length, 2);
  assert.equal(created[0].portal, "student");
  assert.equal(created[1].portal, "recruiter");
});

test("recordPublicVisitService and controller skip authenticated users and bots while recording pre-login visits", async (t) => {
  const created = [];
  t.mock.method(PublicVisit, "create", async (doc) => {
    created.push(doc);
    return doc;
  });

  const skippedAuth = await recordPublicVisitService({
    visitorKey: "v:abc",
    path: "/",
    userId: "user-1",
  });
  assert.deepEqual(skippedAuth, { recorded: false });

  const skippedBot = await recordPublicVisitService({
    visitorKey: "v:bot",
    path: "/",
    userAgent: "Googlebot/2.1",
  });
  assert.deepEqual(skippedBot, { recorded: false });

  const req = {
    cookies: { vid: "cookie-123" },
    body: { path: "/jobs?search=dev#top" },
    headers: { "user-agent": "Mozilla/5.0" },
    get: (name) => (name.toLowerCase() === "user-agent" ? "Mozilla/5.0" : undefined),
  };
  let statusCode = null;
  const res = {
    sendStatus: (code) => {
      statusCode = code;
      return res;
    },
  };

  await recordPublicVisit(req, res, () => {});
  assert.equal(statusCode, 204);
  assert.equal(created.length, 1);
  assert.equal(created[0].visitorKey, "v:cookie-123");
  assert.equal(created[0].path, "/jobs");
});

test("buildMasterDashboardPayload computes unique & total logins and pre-login visits for today, thisMonth, and thisYear without allTime", () => {
  const now = new Date("2026-12-27T10:00:00.000Z"); // 2026-12-27 15:30 IST
  const studentA = oid();
  const studentB = oid();
  const studentEarlierYear = oid();
  const recruiterA = oid();
  const prevYear = new Date("2025-12-31T10:00:00.000Z");
  const earlierThisMonth = new Date("2026-12-10T08:00:00.000Z");
  const earlierThisYear = new Date("2026-04-15T08:00:00.000Z");
  const todayOne = new Date("2026-12-27T04:00:00.000Z");
  const todayTwo = new Date("2026-12-27T08:00:00.000Z");

  const payload = buildMasterDashboardPayload(
    {
      users: [
        { _id: studentA, role: "student", isActive: true, lastLogin: todayTwo },
        // Historical user with lastLogin earlier this year before LoginEvent existed
        { _id: studentEarlierYear, role: "candidate", isActive: true, lastLogin: earlierThisYear },
        { _id: recruiterA, role: "recruiter", isActive: true, lastLogin: todayOne },
      ],
      loginEvents: [
        // Same student logged in twice today -> unique 1, total 2
        { userId: studentA, portal: "student", loggedInAt: todayOne },
        { userId: studentA, portal: "student", loggedInAt: todayTwo },
        // Another student earlier this month
        { userId: studentB, portal: "student", loggedInAt: earlierThisMonth },
        // Previous year event excluded from thisYear
        { userId: studentB, portal: "student", loggedInAt: prevYear },
        // Recruiter once today and once earlier this month
        { userId: recruiterA, portal: "recruiter", loggedInAt: todayOne },
        { userId: recruiterA, portal: "recruiter", loggedInAt: earlierThisMonth },
      ],
      publicVisits: [
        { visitorKey: "v:1", visitedAt: todayOne },
        { visitorKey: "v:1", visitedAt: todayTwo },
        { visitorKey: "v:2", visitedAt: todayTwo },
        { visitorKey: "v:1", visitedAt: earlierThisMonth },
        { visitorKey: "v:3", visitedAt: earlierThisYear },
        { visitorKey: "v:old", visitedAt: prevYear },
      ],
    },
    { now }
  );

  const { logins, preLoginVisits } = payload.portalTraffic;

  assert.deepEqual(logins.today.student, { unique: 1, total: 2 });
  assert.deepEqual(logins.today.recruiter, { unique: 1, total: 1 });
  assert.deepEqual(logins.today.combined, { unique: 2, total: 3 });

  assert.deepEqual(logins.thisMonth.student, { unique: 2, total: 3 });
  assert.deepEqual(logins.thisMonth.recruiter, { unique: 1, total: 2 });

  // Includes studentEarlierYear from User.lastLogin union (unique: 3, total: 3 events + 1 legacy = 4)
  assert.deepEqual(logins.thisYear.student, { unique: 3, total: 4 });
  assert.deepEqual(logins.thisYear.recruiter, { unique: 1, total: 2 });

  assert.deepEqual(preLoginVisits.today, { uniqueVisitors: 2, overallViews: 3 });
  assert.deepEqual(preLoginVisits.thisMonth, { uniqueVisitors: 2, overallViews: 4 });
  assert.deepEqual(preLoginVisits.thisYear, { uniqueVisitors: 3, overallViews: 5 });
  assert.equal("allTime" in preLoginVisits, false);

  assert.deepEqual(
    payload.portalTraffic.trends.today.map((b) => b.label),
    ["Morning", "Afternoon", "Evening", "Night"]
  );
  assert.equal(payload.portalTraffic.trends.today[0].loginsTotal, 2); // 09:30 IST -> Morning
  assert.equal(payload.portalTraffic.trends.today[1].loginsTotal, 1); // 13:30 IST -> Afternoon
  assert.equal(payload.portalTraffic.trends.thisYear.length, 12);

  const customPayload = buildMasterDashboardPayload(
    {
      loginEvents: [
        { userId: studentA, portal: "student", loggedInAt: earlierThisMonth },
        { userId: recruiterA, portal: "recruiter", loggedInAt: todayOne },
      ],
      publicVisits: [
        { visitorKey: "v:1", visitedAt: earlierThisMonth },
        { visitorKey: "v:2", visitedAt: todayTwo },
      ],
    },
    {
      now,
      trafficStartDate: "2026-12-10",
      trafficEndDate: "2026-12-27",
    }
  );
  assert.equal(customPayload.portalTraffic.custom.startDate, "2026-12-10");
  assert.equal(customPayload.portalTraffic.custom.endDate, "2026-12-27");
  assert.deepEqual(customPayload.portalTraffic.custom.logins.combined, {
    unique: 2,
    total: 2,
  });
  assert.deepEqual(customPayload.portalTraffic.custom.preLoginVisits, {
    uniqueVisitors: 2,
    overallViews: 2,
  });
  assert.equal(customPayload.portalTraffic.custom.trend.length, 18);
});
