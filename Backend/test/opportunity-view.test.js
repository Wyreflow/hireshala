import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const {
  shouldSkipViewCount,
  buildViewerKey,
  recordUniqueOpportunityView,
} = await import("../src/helpers/opportunityView.helper.js");
const { default: OpportunityView } = await import(
  "../src/modules/analytics/models/opportunity-view.model.js"
);
const { default: Job } = await import("../src/modules/job/models/job.model.js");
const { default: Internship } = await import(
  "../src/modules/internship/models/internship.model.js"
);
const { ROLES } = await import("../src/constants/roles.constant.js");

test("shouldSkipViewCount excludes non-candidate roles and auto-load skipView flags", () => {
  assert.equal(shouldSkipViewCount({ query: { skipView: "1" } }), true);
  assert.equal(
    shouldSkipViewCount({ headers: { "x-skip-view-count": "1" } }),
    true
  );

  for (const role of [ROLES.RECRUITER, ROLES.ADMIN, ROLES.SUB_ADMIN, ROLES.MANAGER]) {
    assert.equal(shouldSkipViewCount({ user: { role } }), true);
  }

  for (const role of [ROLES.STUDENT, ROLES.CANDIDATE]) {
    assert.equal(shouldSkipViewCount({ user: { role } }), false);
  }
  assert.equal(shouldSkipViewCount({ ip: "127.0.0.1", headers: {} }), false);
});

test("buildViewerKey uses userId for authenticated users and hashed IP+UA for guests", () => {
  assert.equal(buildViewerKey({ user: { id: "cand-123" } }), "u:cand-123");

  const guestA = buildViewerKey({
    ip: "203.0.113.10",
    headers: { "user-agent": "Mozilla/5.0" },
  });
  const guestASame = buildViewerKey({
    ip: "203.0.113.10",
    headers: { "user-agent": "Mozilla/5.0" },
  });
  const guestB = buildViewerKey({
    ip: "203.0.113.11",
    headers: { "user-agent": "Mozilla/5.0" },
  });

  assert.match(guestA, /^g:[0-9a-f]{24}$/);
  assert.equal(guestA, guestASame);
  assert.notEqual(guestA, guestB);
});

test("recordUniqueOpportunityView increments total views every candidate view and uniqueViews once per viewer", async () => {
  const origUpdateOne = OpportunityView.updateOne;
  const seen = new Set();
  let totalViews = 0;
  let uniqueViews = 0;

  OpportunityView.updateOne = async (_filter, doc) => {
    const k = `${doc.$setOnInsert.targetType}:${doc.$setOnInsert.targetId}:${doc.$setOnInsert.viewerKey}`;
    if (seen.has(k)) {
      return { upsertedCount: 0 };
    }
    seen.add(k);
    return { upsertedCount: 1 };
  };

  try {
    const targetId = new mongoose.Types.ObjectId();
    const incrementFn = async (_id, { isUnique } = {}) => {
      totalViews += 1;
      if (isUnique) uniqueViews += 1;
    };

    const first = await recordUniqueOpportunityView({
      targetType: "JOB",
      targetId,
      req: { user: { id: "student-1", role: ROLES.STUDENT } },
      incrementFn,
    });
    const secondSameStudent = await recordUniqueOpportunityView({
      targetType: "JOB",
      targetId,
      req: { user: { id: "student-1", role: ROLES.STUDENT } },
      incrementFn,
    });
    const skippedRecruiter = await recordUniqueOpportunityView({
      targetType: "JOB",
      targetId,
      req: { user: { id: "rec-1", role: ROLES.RECRUITER } },
      incrementFn,
    });
    const skippedAutoLoad = await recordUniqueOpportunityView({
      targetType: "JOB",
      targetId,
      req: { user: { id: "student-2", role: ROLES.STUDENT }, query: { skipView: "1" } },
      incrementFn,
    });
    const secondStudent = await recordUniqueOpportunityView({
      targetType: "JOB",
      targetId,
      req: { user: { id: "student-2", role: ROLES.STUDENT } },
      incrementFn,
    });

    assert.deepEqual(first, { counted: true, isUnique: true });
    assert.deepEqual(secondSameStudent, { counted: true, isUnique: false });
    assert.equal(skippedRecruiter, false);
    assert.equal(skippedAutoLoad, false);
    assert.deepEqual(secondStudent, { counted: true, isUnique: true });
    assert.equal(totalViews, 3);
    assert.equal(uniqueViews, 2);
  } finally {
    OpportunityView.updateOne = origUpdateOne;
  }
});

test("Job and Internship schemas define numeric views and uniqueViews with default 0", () => {
  assert.ok(Job.schema.path("views"), "Job schema must define views");
  assert.equal(Job.schema.path("views").options.default, 0);
  assert.ok(Job.schema.path("uniqueViews"), "Job schema must define uniqueViews");
  assert.equal(Job.schema.path("uniqueViews").options.default, 0);
  assert.ok(Internship.schema.path("views"), "Internship schema must define views");
  assert.equal(Internship.schema.path("views").options.default, 0);
  assert.ok(Internship.schema.path("uniqueViews"), "Internship schema must define uniqueViews");
  assert.equal(Internship.schema.path("uniqueViews").options.default, 0);
});
