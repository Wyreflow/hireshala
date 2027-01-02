import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const service = await import("../src/modules/admin/internship-profiles/internship-profiles.service.js");
const { default: PricingModel } = await import("../src/modules/admin/content-management/models/pricing-model.model.js");
const { getProgramPricingController } = await import("../src/modules/premium/controllers/programPricing.controller.js");
const { updatePricingModelController } = await import(
  "../src/modules/admin/content-management/controllers/content-management.controller.js"
);

const { validateUpdatePricing } = await import(
  "../src/modules/admin/content-management/validations/content-management.validation.js"
);

test("pricing API accepts only positive integer selection timelines", () => {
  for (const selectionTimeline of [1, 20, 30, 50, 99, 100]) {
    const req = { body: { selectionTimeline } };
    validateUpdatePricing(req, {}, assert.ifError);
    assert.equal(req.validatedBody.selectionTimeline, selectionTimeline);
  }
  for (const selectionTimeline of [0, -1, 1.5, "", "abc", "20", null, false]) {
    const req = { body: { selectionTimeline } };
    let error;
    validateUpdatePricing(req, {}, (err) => { error = err; });
    assert.equal(error?.statusCode, 400);
  }
  const launchpad = { body: { programDuration: 3 } };
  validateUpdatePricing(launchpad, {}, assert.ifError);
  assert.deepEqual(launchpad.validatedBody, launchpad.body);
});

// A fake Internship Program record that remembers what was saved.
const fakeRecord = (profiles) => {
  const state = { record: { createdAt: new Date("2026-11-01"), profiles }, saves: 0 };
  const originals = { findOne: PricingModel.findOne, updateOne: PricingModel.updateOne };
  PricingModel.findOne = () => ({ select: () => ({ lean: async () => (state.record ? { ...state.record, profiles: (state.record.profiles || []).map((p) => ({ ...p })) } : null) }) });
  PricingModel.updateOne = async (_filter, update) => {
    state.saves += 1;
    state.record.profiles = update.$set.profiles;
  };
  state.restore = () => Object.assign(PricingModel, originals);
  return state;
};

const old = (name) => ({ profileName: name, locationAndWorkmode: "Remote | Pan India", description: "d" });

test("old profiles get an id, created date and active flag once, and are listed newest first", async () => {
  const state = fakeRecord([old("Data Science"), old("Cyber Security")]);
  try {
    const list = await service.listInternshipProfiles();
    assert.equal(list.length, 2);
    assert.ok(list.every((p) => p.id && p.createdAt && p.isActive === true));
    assert.equal(state.saves, 1);

    await service.listInternshipProfiles();
    assert.equal(state.saves, 1, "nothing to fix the second time");
  } finally {
    state.restore();
  }
});

test("search matches name, location and description; status filters active and inactive", async () => {
  const state = fakeRecord([old("Data Science"), old("Cyber Security")]);
  try {
    const [first] = await service.listInternshipProfiles();
    await service.updateInternshipProfile(first.id, { isActive: false });

    assert.equal((await service.listInternshipProfiles({ search: "cyber" })).length, 1);
    assert.equal((await service.listInternshipProfiles({ search: "pan india" })).length, 2);
    assert.equal((await service.listInternshipProfiles({ status: "inactive" })).length, 1);
    assert.equal((await service.listInternshipProfiles({ status: "active" })).length, 1);
  } finally {
    state.restore();
  }
});

test("create adds an active profile, and rejects a duplicate name", async () => {
  const state = fakeRecord([old("Data Science")]);
  try {
    const created = await service.createInternshipProfile({ profileName: "UI Design", locationAndWorkmode: "Hybrid", description: "x" });
    assert.equal(created.isActive, true);
    assert.equal(state.record.profiles.length, 2);

    await assert.rejects(
      service.createInternshipProfile({ profileName: "  data science " }),
      (error) => error.statusCode === 409
    );
  } finally {
    state.restore();
  }
});

test("edit changes only what was sent, and a rename cannot clash with another profile", async () => {
  const state = fakeRecord([old("Data Science"), old("Cyber Security")]);
  try {
    const list = await service.listInternshipProfiles();
    const target = list.find((p) => p.profileName === "Data Science");

    const updated = await service.updateInternshipProfile(target.id, { description: "New text" });
    assert.equal(updated.description, "New text");
    assert.equal(updated.profileName, "Data Science");
    assert.equal(updated.locationAndWorkmode, "Remote | Pan India");

    await assert.rejects(
      service.updateInternshipProfile(target.id, { profileName: "cyber security" }),
      (error) => error.statusCode === 409
    );
    await assert.rejects(
      service.updateInternshipProfile(new mongoose.Types.ObjectId().toString(), { description: "x" }),
      (error) => error.statusCode === 404
    );
  } finally {
    state.restore();
  }
});

test("delete removes only that profile", async () => {
  const state = fakeRecord([old("Data Science"), old("Cyber Security")]);
  try {
    const [first] = await service.listInternshipProfiles();
    await service.deleteInternshipProfile(first.id);
    const left = await service.listInternshipProfiles();
    assert.equal(left.length, 1);
    assert.notEqual(left[0].id, first.id);
  } finally {
    state.restore();
  }
});

test("writing without an Internship Program record is a clear 404, and listing is just empty", async () => {
  const state = fakeRecord([]);
  state.record = null;
  try {
    assert.deepEqual(await service.listInternshipProfiles(), []);
    await assert.rejects(service.createInternshipProfile({ profileName: "X" }), (error) => error.statusCode === 404);
  } finally {
    state.restore();
  }
});

test("students only get active profiles", async () => {
  const original = PricingModel.find;
  PricingModel.find = () => ({
    select: () => ({
      lean: async () => [
        { key: "INTERNSHIP_PROGRAM", profiles: [{ profileName: "A", isActive: true }, { profileName: "B", isActive: false }, { profileName: "Old" }] },
        { key: "CAREER_LAUNCHPAD", profiles: [{ profileName: "L" }] },
      ],
    }),
  });
  let body;
  const res = { set() {}, status() { return this; }, json(value) { body = value; return this; } };
  try {
    await getProgramPricingController({}, res, () => {});
  } finally {
    PricingModel.find = original;
  }
  const internship = body.data.find((p) => p.key === "INTERNSHIP_PROGRAM");
  assert.deepEqual(internship.profiles.map((p) => p.profileName), ["A", "Old"]);
  assert.equal(body.data.find((p) => p.key === "CAREER_LAUNCHPAD").profiles.length, 1);
});

test("saving the Internship Program pricing never rewrites its profiles", async () => {
  const originals = { findById: PricingModel.findById, findByIdAndUpdate: PricingModel.findByIdAndUpdate };
  let applied;
  PricingModel.findById = () => ({ select: () => ({ lean: async () => ({ key: "INTERNSHIP_PROGRAM" }) }) });
  PricingModel.findByIdAndUpdate = async (_id, update) => {
    applied = update.$set;
    return { _id };
  };
  const res = { status() { return this; }, json() { return this; } };
  try {
    await updatePricingModelController(
      { validatedParams: { pricingId: "x" }, validatedBody: { price: 100, profiles: [{ profileName: "Wipe" }] } },
      res,
      () => {}
    );
  } finally {
    Object.assign(PricingModel, originals);
  }
  assert.equal(applied.price, 100);
  assert.equal("profiles" in applied, false);
});

test("Launchpad profiles use the Launchpad record, not the Internship one", async () => {
  const { listLaunchpadProfiles, createLaunchpadProfile } = await import(
    "../src/modules/admin/launchpad-profiles/launchpad-profiles.service.js"
  );
  const filters = [];
  const originals = { findOne: PricingModel.findOne, updateOne: PricingModel.updateOne };
  let saved = [];
  PricingModel.findOne = (filter) => {
    filters.push(filter);
    return { select: () => ({ lean: async () => ({ createdAt: new Date("2026-11-01"), profiles: saved.map((p) => ({ ...p })) }) }) };
  };
  PricingModel.updateOne = async (filter, update) => {
    filters.push(filter);
    saved = update.$set.profiles;
  };
  try {
    await createLaunchpadProfile({ profileName: "Full-Stack Engineer", locationAndWorkmode: "Hybrid | Pune", description: "" });
    const list = await listLaunchpadProfiles();
    assert.deepEqual(list.map((p) => p.profileName), ["Full-Stack Engineer"]);
  } finally {
    Object.assign(PricingModel, originals);
  }
  assert.ok(filters.length > 0 && filters.every((f) => f.key === "CAREER_LAUNCHPAD"));
});

test("saving the Launchpad pricing never rewrites its profiles either", async () => {
  const originals = { findById: PricingModel.findById, findByIdAndUpdate: PricingModel.findByIdAndUpdate };
  let applied;
  PricingModel.findById = () => ({ select: () => ({ lean: async () => ({ key: "CAREER_LAUNCHPAD" }) }) });
  PricingModel.findByIdAndUpdate = async (_id, update) => {
    applied = update.$set;
    return { _id };
  };
  const res = { status() { return this; }, json() { return this; } };
  try {
    await updatePricingModelController(
      { validatedParams: { pricingId: "x" }, validatedBody: { price: 100, profiles: [{ profileName: "Wipe" }] } },
      res,
      () => {}
    );
  } finally {
    Object.assign(PricingModel, originals);
  }
  assert.equal("profiles" in applied, false);
});

test("each profile says who it is for, defaulting to both", async () => {
  const { validateCreateInternshipProfile, validateUpdateInternshipProfile } = await import(
    "../src/modules/admin/internship-profiles/internship-profiles.validation.js"
  );
  const run = (validator, body) =>
    new Promise((resolve) => {
      const req = { body };
      validator(req, {}, (error) => resolve({ error, body: req.validatedBody }));
    });

  assert.equal((await run(validateCreateInternshipProfile, { profileName: "A" })).body.candidateType, "BOTH");
  assert.equal((await run(validateCreateInternshipProfile, { profileName: "A", candidateType: "FRESHER" })).body.candidateType, "FRESHER");
  assert.ok((await run(validateCreateInternshipProfile, { profileName: "A", candidateType: "KID" })).error);
  assert.equal((await run(validateUpdateInternshipProfile, { candidateType: "EXPERIENCED" })).body.candidateType, "EXPERIENCED");

  const state = fakeRecord([old("Data Science")]);
  try {
    const [legacy] = await service.listInternshipProfiles();
    assert.equal(legacy.candidateType, "BOTH", "older profiles are for everyone");
    const created = await service.createInternshipProfile({ profileName: "Junior Dev", candidateType: "FRESHER" });
    assert.equal(created.candidateType, "FRESHER");
    const edited = await service.updateInternshipProfile(created.id, { candidateType: "EXPERIENCED" });
    assert.equal(edited.candidateType, "EXPERIENCED");
  } finally {
    state.restore();
  }
});

test("profile description validation allows up to 1500 characters and rejects over 1500", async () => {
  const { validateCreateInternshipProfile, validateUpdateInternshipProfile } = await import(
    "../src/modules/admin/internship-profiles/internship-profiles.validation.js"
  );
  const run = (validator, body) =>
    new Promise((resolve) => {
      const req = { body };
      validator(req, {}, (error) => resolve({ error, body: req.validatedBody }));
    });

  const valid = "d".repeat(1500);
  const tooLong = "d".repeat(1501);

  const createValid = await run(validateCreateInternshipProfile, { profileName: "A", description: valid });
  assert.equal(createValid.error, undefined);
  assert.equal(createValid.body.description.length, 1500);

  const createInvalid = await run(validateCreateInternshipProfile, { profileName: "A", description: tooLong });
  assert.equal(createInvalid.error?.statusCode, 400);

  const updateValid = await run(validateUpdateInternshipProfile, { description: valid });
  assert.equal(updateValid.error, undefined);
  assert.equal(updateValid.body.description.length, 1500);

  const updateInvalid = await run(validateUpdateInternshipProfile, { description: tooLong });
  assert.equal(updateInvalid.error?.statusCode, 400);
});
