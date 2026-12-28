import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { validateUpdatePricing } = await import(
  "../src/modules/admin/content-management/validations/content-management.validation.js"
);
const { default: PricingModel } = await import(
  "../src/modules/admin/content-management/models/pricing-model.model.js"
);
const { seedPricingModels, DEFAULT_LAUNCHPAD_PROFILES } = await import(
  "../src/modules/admin/content-management/helpers/seed-pricing.helper.js"
);
const { default: InternshipEnrollment } = await import(
  "../src/modules/admin/enrollment-management/models/internship-enrollment.model.js"
);

const validate = (body) =>
  new Promise((resolve) => {
    const req = { body };
    validateUpdatePricing(req, {}, (error) => resolve({ error, req }));
  });

test("the admin can save a candidate type and a list of launchpad profiles", async () => {
  const { error, req } = await validate({
    candidateType: "Student / Fresher",
    profiles: [
      { profileName: "  Data Science  ", locationAndWorkmode: "Remote | Pan India", description: "  Work with data.  " },
      { profileName: "Cloud & DevOps" },
    ],
  });

  assert.equal(error, undefined);
  assert.deepEqual(req.validatedBody.profiles, [
    { profileName: "Data Science", locationAndWorkmode: "Remote | Pan India", description: "Work with data." },
    { profileName: "Cloud & DevOps", locationAndWorkmode: "", description: "" },
  ]);
  assert.equal(req.validatedBody.candidateType, "Student / Fresher");
});

test("a profile with no name is refused", async () => {
  const { error } = await validate({ profiles: [{ profileName: "   " }] });

  assert.ok(error, "an empty profile name must not be accepted");
});

test("a profile description up to 1500 characters is accepted and over 1500 is refused", async () => {
  const { error: okError, req } = await validate({
    profiles: [{ profileName: "Data", description: "x".repeat(1500) }],
  });
  assert.equal(okError, undefined);
  assert.equal(req.validatedBody.profiles[0].description.length, 1500);

  const { error } = await validate({
    profiles: [{ profileName: "Data", description: "x".repeat(1501) }],
  });

  assert.ok(error);
});

test("an empty profile list is allowed, so the admin can remove every profile", async () => {
  const { error, req } = await validate({ profiles: [] });

  assert.equal(error, undefined);
  assert.deepEqual(req.validatedBody.profiles, []);
});

test("startup fills profiles only on a Launchpad record that never had any", async () => {
  const calls = [];
  const originals = {
    countDocuments: PricingModel.countDocuments,
    find: PricingModel.find,
    insertMany: PricingModel.insertMany,
    updateOne: PricingModel.updateOne,
  };
  const origEnrollmentUpdateMany = InternshipEnrollment.updateMany;

  PricingModel.countDocuments = async () => 1;
  PricingModel.find = () => ({
    select: () => ({
      lean: async () => [
        "INTERNSHIP_PROGRAM", "CAREER_LAUNCHPAD", "CAREER_GUIDANCE", "JOB_POSTING",
        "FREE_JOB_POST", "PAID_JOB_POST", "PREMIUM_OPPORTUNITY",
      ].map((key) => ({ key })),
    }),
  });
  PricingModel.insertMany = async () => {};
  PricingModel.updateOne = async (filter, update) => {
    calls.push({ filter, update });
  };
  InternshipEnrollment.updateMany = async () => ({ modifiedCount: 0 });

  try {
    await seedPricingModels();
  } finally {
    Object.assign(PricingModel, originals);
    InternshipEnrollment.updateMany = origEnrollmentUpdateMany;
  }

  const profileFill = calls.find((call) => call.update.$set.profiles);
  assert.ok(profileFill, "profiles should be filled in");
  assert.deepEqual(profileFill.filter.profiles, { $exists: false });
  assert.equal(profileFill.filter.key, "CAREER_LAUNCHPAD");
  assert.deepEqual(profileFill.update.$set.profiles, DEFAULT_LAUNCHPAD_PROFILES);
});

test("startup adds a description to a default profile that has none, and never overwrites one", async () => {
  const calls = [];
  const originals = {
    countDocuments: PricingModel.countDocuments,
    find: PricingModel.find,
    insertMany: PricingModel.insertMany,
    updateOne: PricingModel.updateOne,
  };
  const origEnrollmentUpdateMany = InternshipEnrollment.updateMany;

  PricingModel.countDocuments = async () => 1;
  PricingModel.find = () => ({ select: () => ({ lean: async () => [] }) });
  PricingModel.insertMany = async () => {};
  PricingModel.updateOne = async (filter, update, options) => {
    calls.push({ filter, update, options });
  };
  InternshipEnrollment.updateMany = async () => ({ modifiedCount: 0 });

  try {
    await seedPricingModels();
  } finally {
    Object.assign(PricingModel, originals);
    InternshipEnrollment.updateMany = origEnrollmentUpdateMany;
  }

  const fills = calls.filter((call) => call.update.$set["profiles.$[p].description"]);
  assert.equal(fills.length, DEFAULT_LAUNCHPAD_PROFILES.length);
  for (const fill of fills) {
    assert.deepEqual(fill.options.arrayFilters[0]["p.description"], { $exists: false });
  }
});
