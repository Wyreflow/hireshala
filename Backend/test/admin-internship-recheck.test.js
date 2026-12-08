import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

import Internship, { INTERNSHIP_STATUS } from "../src/modules/internship/models/internship.model.js";
import { validateAdminInternshipStatusUpdate } from "../src/modules/admin/internship-list/validations/internship-list.validation.js";
import { updateAdminInternshipStatusService } from "../src/modules/admin/internship-list/services/internship-list.service.js";
import ApiError from "../src/utils/apiError.util.js";

test("INTERNSHIP_STATUS includes RECHECK", () => {
  assert.strictEqual(INTERNSHIP_STATUS.RECHECK, "RECHECK");
});

test("validateAdminInternshipStatusUpdate accepts RECHECK and Need Improvement variants and rejects invalid status", () => {
  for (const input of ["RECHECK", "recheck", "Need Improvement", "Needs Improvement", "PUBLISHED", "REJECTED", "ON_HOLD"]) {
    const req = { body: { status: input } };
    let nextErr = null;
    validateAdminInternshipStatusUpdate(req, {}, (err) => {
      nextErr = err || null;
    });
    assert.strictEqual(nextErr, null, `Expected ${input} to pass validation`);
  }

  const invalidReq = { body: { status: "UNKNOWN_STATUS" } };
  let invalidErr = null;
  validateAdminInternshipStatusUpdate(invalidReq, {}, (err) => {
    invalidErr = err;
  });
  assert.ok(invalidErr instanceof ApiError);
  assert.strictEqual(invalidErr.statusCode, 400);
});

test("updateAdminInternshipStatusService transitions UNDER_REVIEW to RECHECK and rejects invalid transition", async () => {
  const originalFindOne = Internship.findOne;
  const originalFindOneAndUpdate = Internship.findOneAndUpdate;

  const mockQuery = (doc) => {
    const query = {
      populate() { return query; },
      select() { return query; },
      lean() { return Promise.resolve(doc); },
      then(resolve, reject) { return Promise.resolve(doc).then(resolve, reject); },
    };
    return query;
  };

  try {
    Internship.findOne = (filter) =>
      mockQuery({ _id: filter?._id, status: INTERNSHIP_STATUS.UNDER_REVIEW });

    Internship.findOneAndUpdate = (filter, update) =>
      mockQuery({ _id: filter?._id, status: update?.$set?.status ?? update?.status });

    const updated = await updateAdminInternshipStatusService("675001122334455667788991", INTERNSHIP_STATUS.RECHECK);
    assert.strictEqual(updated.status, INTERNSHIP_STATUS.RECHECK);

    Internship.findOne = (filter) =>
      mockQuery({ _id: filter?._id, status: INTERNSHIP_STATUS.DRAFT });

    await assert.rejects(
      () => updateAdminInternshipStatusService("675001122334455667788991", INTERNSHIP_STATUS.RECHECK),
      (err) => err instanceof ApiError && err.statusCode === 400
    );
  } finally {
    Internship.findOne = originalFindOne;
    Internship.findOneAndUpdate = originalFindOneAndUpdate;
  }
});
