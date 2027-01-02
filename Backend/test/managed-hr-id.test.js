import test from "node:test";
import assert from "node:assert/strict";
import ManagedHrCounter, {
  formatManagedHrId,
  generateNextManagedHrId,
} from "../src/modules/recruiter/models/managedHrCounter.model.js";

test("formatManagedHrId formats sequential numbers as HR-0001 and continues past 4 digits", () => {
  assert.equal(formatManagedHrId(1), "HR-0001");
  assert.equal(formatManagedHrId(42), "HR-0042");
  assert.equal(formatManagedHrId(9999), "HR-9999");
  assert.equal(formatManagedHrId(10000), "HR-10000");
});

test("generateNextManagedHrId increments atomically and skips any existing HR ID", async (t) => {
  let seq = 0;
  t.mock.method(ManagedHrCounter, "findOneAndUpdate", async () => {
    seq += 1;
    return { sequence: seq };
  });

  const existing = new Set(["HR-0001"]);
  const mockRecruiterModel = {
    exists: async ({ managedHiringHrId }) => existing.has(managedHiringHrId),
  };

  const first = await generateNextManagedHrId(mockRecruiterModel);
  const second = await generateNextManagedHrId(mockRecruiterModel);

  assert.equal(first, "HR-0002");
  assert.equal(second, "HR-0003");
});
