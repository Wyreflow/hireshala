import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

import { JOB_STATUS } from "../src/modules/job/models/job.model.js";
import { validateJobBody } from "../src/modules/admin/job-management/validations/job-management.validation.js";
import { updateJobStatusService } from "../src/modules/admin/job-management/services/job-management.service.js";
import Job from "../src/modules/job/models/job.model.js";
import ApiError from "../src/utils/apiError.util.js";

test("JOB_STATUS includes RECHECK", () => {
  assert.strictEqual(JOB_STATUS.RECHECK, "RECHECK");
});

test("validateJobBody accepts RECHECK and Need Improvement variants and rejects invalid status", () => {
  for (const input of ["RECHECK", "recheck", "Need Improvement", "Needs Improvement", "PUBLISHED", "REJECTED", "ON_HOLD"]) {
    const req = { body: { status: input } };
    let nextErr = null;
    validateJobBody(req, {}, (err) => {
      nextErr = err || null;
    });
    assert.strictEqual(nextErr, null, `Expected ${input} to pass validation`);
  }

  const invalidReq = { body: { status: "UNKNOWN_STATUS" } };
  let invalidErr = null;
  validateJobBody(invalidReq, {}, (err) => {
    invalidErr = err;
  });
  assert.ok(invalidErr instanceof ApiError);
  assert.strictEqual(invalidErr.statusCode, 400);
});

test("updateJobStatusService transitions UNDER_REVIEW to RECHECK and rejects invalid transition", async () => {
  const originalFindById = Job.findById;
  const originalFindByIdAndUpdate = Job.findByIdAndUpdate;

  try {
    Job.findById = async (id) => ({
      _id: id,
      status: JOB_STATUS.UNDER_REVIEW,
    });
    Job.findByIdAndUpdate = (id, payload) => {
      const result = {
        _id: id,
        status: payload.status,
      };
      const query = {
        populate() {
          return query;
        },
        then(resolve, reject) {
          return Promise.resolve(result).then(resolve, reject);
        },
      };
      return query;
    };

    const updated = await updateJobStatusService("675001122334455667788990", JOB_STATUS.RECHECK);
    assert.strictEqual(updated.status, JOB_STATUS.RECHECK);

    Job.findById = async (id) => ({
      _id: id,
      status: JOB_STATUS.DRAFT,
    });
    await assert.rejects(
      () => updateJobStatusService("675001122334455667788990", JOB_STATUS.RECHECK),
      (err) => err instanceof ApiError && err.statusCode === 400
    );
  } finally {
    Job.findById = originalFindById;
    Job.findByIdAndUpdate = originalFindByIdAndUpdate;
  }
});
