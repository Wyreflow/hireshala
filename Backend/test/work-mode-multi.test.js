import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const {
  createJobSchema,
  updateJobSchema,
} = await import("../src/modules/job/validations/job.validation.js");
const {
  createInternshipSchema,
  updateInternshipSchema,
} = await import("../src/modules/internship/validations/internship.validation.js");
const { default: Job } = await import("../src/modules/job/models/job.model.js");
const { default: Internship } = await import("../src/modules/internship/models/internship.model.js");
const {
  extractWorkModeTokens,
  syncWorkModeFields,
  applyWorkModeFilter,
  formatWorkModeDisplay,
} = await import("../src/helpers/workMode.helper.js");
const { buildMasterDashboardPayload } = await import(
  "../src/modules/admin/dashboard/utils/master-dashboard.utils.js"
);
const { getWorkModeLabel } = await import(
  "../src/modules/admin/selected-students/selected-students.utils.js"
);

const futureDate = () => {
  const d = new Date();
  d.setDate(d.getDate() + 10);
  return d.toISOString();
};

test("job validation accepts 1, 2, or all 3 work modes via workModes array or workMode string", () => {
  const twoModes = createJobSchema.safeParse({
    status: "DRAFT",
    workModes: ["Remote", "hybrid"],
  });
  assert.equal(twoModes.success, true);
  assert.deepEqual(twoModes.data.workModes, ["REMOTE", "HYBRID"]);
  assert.equal(twoModes.data.workMode, "REMOTE, HYBRID");

  const allThree = updateJobSchema.safeParse({
    workMode: "REMOTE, WORK_FROM_OFFICE, HYBRID",
  });
  assert.equal(allThree.success, true);
  assert.deepEqual(allThree.data.workModes, [
    "REMOTE",
    "WORK_FROM_OFFICE",
    "HYBRID",
  ]);
  assert.equal(allThree.data.workMode, "REMOTE, WORK_FROM_OFFICE, HYBRID");

  const invalid = createJobSchema.safeParse({
    status: "DRAFT",
    workModes: ["REMOTE", "INVALID_MODE"],
  });
  assert.equal(invalid.success, false);
});

test("internship validation accepts 1, 2, or all 3 work modes via workModes or workMode", () => {
  const twoModes = createInternshipSchema.safeParse({
    title: "Frontend Intern",
    status: "DRAFT",
    applicationDeadline: futureDate(),
    workModes: ["ONSITE", "REMOTE"],
  });
  assert.equal(twoModes.success, true);
  assert.deepEqual(twoModes.data.workModes, ["ONSITE", "REMOTE"]);
  assert.equal(twoModes.data.workMode, "ONSITE, REMOTE");

  const allThree = updateInternshipSchema.safeParse({
    workModes: ["ONSITE", "HYBRID", "REMOTE"],
  });
  assert.equal(allThree.success, true);
  assert.deepEqual(allThree.data.workModes, ["ONSITE", "HYBRID", "REMOTE"]);
  assert.equal(allThree.data.workMode, "ONSITE, HYBRID, REMOTE");
});

test("Mongoose Job and Internship models validate multi-mode workMode and workModes", () => {
  const validJob = new Job({
    companyId: "507f1f77bcf86cd799439011",
    recruiterId: "507f1f77bcf86cd799439012",
    title: "Backend Engineer",
    status: "DRAFT",
    workMode: "REMOTE, HYBRID",
    workModes: ["REMOTE", "HYBRID"],
  });
  assert.equal(validJob.validateSync(), undefined);

  const invalidJob = new Job({
    companyId: "507f1f77bcf86cd799439011",
    recruiterId: "507f1f77bcf86cd799439012",
    title: "Backend Engineer",
    status: "DRAFT",
    workMode: "REMOTE, INVALID",
    workModes: ["REMOTE"],
  });
  assert.ok(invalidJob.validateSync()?.errors?.workMode);

  const validInternship = new Internship({
    companyId: "507f1f77bcf86cd799439011",
    recruiterId: "507f1f77bcf86cd799439012",
    title: "Frontend Intern",
    status: "DRAFT",
    workMode: "ONSITE, REMOTE, HYBRID",
    workModes: ["ONSITE", "REMOTE", "HYBRID"],
  });
  assert.equal(validInternship.validateSync(), undefined);
});

test("workMode helper syncs, filters, and formats single and multi-mode records cleanly", () => {
  assert.deepEqual(extractWorkModeTokens(" remote, hybrid , REMOTE "), ["REMOTE", "HYBRID"]);
  const synced = syncWorkModeFields(
    { workModes: ["REMOTE", "HYBRID", "BOGUS"] },
    ["REMOTE", "HYBRID", "ONSITE"],
  );
  assert.deepEqual(synced.workModes, ["REMOTE", "HYBRID"]);
  assert.equal(synced.workMode, "REMOTE, HYBRID");

  assert.equal(formatWorkModeDisplay("REMOTE, WORK_FROM_OFFICE"), "Remote, On-site");
  assert.equal(getWorkModeLabel("ONSITE, HYBRID, REMOTE"), "On-site, Hybrid, Remote");

  const query = { $or: [{ title: /dev/i }] };
  applyWorkModeFilter(query, "REMOTE");
  assert.equal(query.$or, undefined);
  assert.equal(query.$and.length, 2);
  assert.equal(query.$and[1].$or[1].workMode.test("ONSITE, REMOTE, HYBRID"), true);
  assert.equal(query.$and[1].$or[1].workMode.test("ONSITE"), false);
});

test("master dashboard live vacancies handles multi-mode posts without NaN", () => {
  const now = new Date("2026-12-05T09:00:00.000Z");
  const payload = buildMasterDashboardPayload(
    {
      jobs: [
        {
          status: "PUBLISHED",
          isDeleted: false,
          workMode: "REMOTE, HYBRID",
          workModes: ["REMOTE", "HYBRID"],
          numberOfOpenings: 4,
          applicationEndDate: new Date("2026-12-20T00:00:00.000Z"),
        },
      ],
      internships: [
        {
          status: "PUBLISHED",
          isActive: true,
          isDeleted: false,
          workMode: "ONSITE, REMOTE",
          workModes: ["ONSITE", "REMOTE"],
          numberOfOpenings: 3,
          applicationDeadline: new Date("2026-12-20T00:00:00.000Z"),
        },
      ],
    },
    { now },
  );

  const items = new Map(
    payload.liveVacancies.workModeItems.map((item) => [item.mode, item]),
  );
  assert.equal(items.get("Remote").count, 7);
  assert.equal(items.get("Hybrid").count, 4);
  assert.equal(items.get("On-site").count, 3);
  assert.ok(!items.get("Remote").countText.includes("NaN"));
});
