import test from "node:test";
import assert from "node:assert/strict";

import { buildJobQuery } from "../src/modules/admin/job-management/utils/job-management.utils.js";

test("admin job query always excludes managed (premium) jobs", () => {
  assert.deepEqual(buildJobQuery({}).postedByType, { $ne: "MANAGED_BY_HIRESHALA" });
});

test("admin job query keeps the other filters", () => {
  const query = buildJobQuery({ status: "PUBLISHED", workMode: "REMOTE", jobType: "FULL_TIME", search: "dev" });

  assert.equal(query.status, "PUBLISHED");
  assert.equal(query.jobType, "FULL_TIME");
  assert.equal(query.$and.length, 2);
  assert.equal(query.$and[0].$or[0].workModes, "REMOTE");
  assert.equal(query.$and[0].$or[1].workMode.test("REMOTE, HYBRID"), true);
  assert.equal(query.$and[1].$or.length, 2);
  assert.deepEqual(query.postedByType, { $ne: "MANAGED_BY_HIRESHALA" });
});
