import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { default: Recruiter } = await import("../src/modules/recruiter/models/recruiter.model.js");
const { default: User } = await import("../src/modules/auth/models/user.model.js");
const { default: RecruiterAccessAction } = await import("../src/modules/admin/recruiter-management/models/recruiter-access-action.model.js");
const { getRecruiters, toListProfile } = await import(
  "../src/modules/admin/recruiter-acc-status/services/recruiter.service.js"
);

const oid = () => new mongoose.Types.ObjectId();

const withStubs = async (stubs, fn) => {
  const originals = stubs.map(([target, key]) => target[key]);
  stubs.forEach(([target, key, impl]) => {
    target[key] = impl;
  });
  try {
    return await fn();
  } finally {
    stubs.forEach(([target, key], i) => {
      target[key] = originals[i];
    });
  }
};

test("the list profile uses the recruiter's own details first", () => {
  const profile = toListProfile({
    designation: " HR Manager ",
    workLocation: "Pune",
    companySize: "11-50",
    website: "https://own.example",
    industry: "EdTech",
    companyId: {
      location: "Mumbai",
      companySize: "201-500",
      website: "https://company.example",
      headquartersLocation: "Bengaluru",
      industry: "Retail",
    },
  });

  assert.deepEqual(profile, {
    designation: "HR Manager",
    location: "Pune",
    companySize: "11-50",
    website: "https://own.example",
    headquarters: "Bengaluru",
    industry: "EdTech",
  });
});

test("the linked company fills the gaps the recruiter left", () => {
  const profile = toListProfile({
    companyId: {
      location: "Mumbai",
      companySize: "201-500",
      website: "https://company.example",
      industry: "Retail",
    },
  });

  assert.equal(profile.designation, null);
  assert.equal(profile.location, "Mumbai");
  assert.equal(profile.companySize, "201-500");
  assert.equal(profile.website, "https://company.example");
  assert.equal(profile.headquarters, "Mumbai");
  assert.equal(profile.industry, "Retail");
});

test("the headquarters falls back to the recruiter location, and empty details stay null", () => {
  assert.equal(toListProfile({ location: "Delhi" }).headquarters, "Delhi");
  assert.equal(toListProfile({ location: "Delhi" }).location, "Delhi");

  assert.deepEqual(toListProfile({}), {
    designation: null,
    location: null,
    companySize: null,
    website: null,
    headquarters: null,
    industry: null,
  });
});

test("an unlinked company id (not loaded) is ignored", () => {
  const profile = toListProfile({ companyId: oid(), designation: "Lead" });

  assert.equal(profile.designation, "Lead");
  assert.equal(profile.companySize, null);
});

const findChain = (rows, calls) => {
  const q = {
    populate: (arg) => {
      calls.populate.push(arg.path);
      return q;
    },
    sort: () => q,
    skip: () => q,
    limit: () => q,
    lean: async () => rows,
  };
  return q;
};

const emptyUserQuery = () => ({
  select: () => ({ lean: async () => [] }),
});

test("the recruiter list sends the profile columns and loads the linked company", async () => {
  const calls = { populate: [] };
  const rows = [
    {
      _id: oid(),
      firstName: "Asha",
      lastName: "Rao",
      companyName: "Acme",
      joiningDate: null,
      createdAt: new Date("2026-11-20T10:00:00Z"),
      designation: "HR Manager",
      personalEmail: "asha@example.com",
      contactNumber: "9999999999",
      accountStatus: "approved",
      userId: { email: "hr@acme.com", lastLogin: null },
      companyId: { companySize: "51-200", website: "https://acme.com", headquartersLocation: "Pune" },
    },
  ];

  await withStubs(
    [
      [Recruiter, "find", () => findChain(rows, calls)],
      [Recruiter, "countDocuments", async () => 1],
      [User, "find", emptyUserQuery],
      [RecruiterAccessAction, "aggregate", async () => []],
    ],
    async () => {
      const result = await getRecruiters({ page: 1, limit: 10 });
      const [row] = result.recruiters;

      assert.deepEqual(calls.populate, ["userId", "companyId"]);
      assert.equal(row.recruiterName, "Asha Rao");
      assert.equal(row.designation, "HR Manager");
      assert.equal(row.companySize, "51-200");
      assert.equal(row.website, "https://acme.com");
      assert.equal(row.headquarters, "Pune");
      assert.equal(row.joiningDate, null);
      assert.deepEqual(row.accountCreated, rows[0].createdAt);
      assert.equal(row.companyEmail, "hr@acme.com");
      assert.equal(result.pagination.totalRecords, 1);
    }
  );
});

test("a recruiter with no creation date is listed without one", async () => {
  const rows = [{ _id: oid(), firstName: "Sam", lastName: "Lee", companyName: "Solo" }];

  await withStubs(
    [
      [Recruiter, "find", () => findChain(rows, { populate: [] })],
      [Recruiter, "countDocuments", async () => 1],
      [User, "find", emptyUserQuery],
      [RecruiterAccessAction, "aggregate", async () => []],
    ],
    async () => {
      const { recruiters } = await getRecruiters({ page: 1, limit: 10 });

      assert.equal(recruiters[0].accountCreated, null);
      assert.equal(recruiters[0].designation, null);
      assert.equal(recruiters[0].accountStatus, "under_review");
      assert.equal(recruiters[0].accessStatus, "active");
    }
  );
});
