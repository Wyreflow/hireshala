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

const createVerifiedFilterStubs = ({ users, recruiters }) => {
  const filterByUserIds = (q = {}) => {
    const allowed = new Set((q.userId?.$in || []).map(String));
    return recruiters.filter((d) => allowed.has(String(d.userId)));
  };

  return [
    [
      User,
      "find",
      (q = {}) => ({
        select: () => ({
          lean: async () =>
            users.filter(
              (u) =>
                (q.role === undefined || u.role === q.role) &&
                (q.isEmailVerified === undefined || u.isEmailVerified === q.isEmailVerified)
            ),
        }),
      }),
    ],
    [
      Recruiter,
      "find",
      (q = {}) => {
        const matched = filterByUserIds(q);
        const chain = findChain(matched, { populate: [] });
        return {
          ...chain,
          select: () => ({ lean: async () => matched.map((d) => ({ userId: d.userId })) }),
        };
      },
    ],
    [Recruiter, "countDocuments", async (q = {}) => filterByUserIds(q).length],
    [
      Recruiter,
      "aggregate",
      async (pipeline) => {
        const matched = filterByUserIds(pipeline[0]?.$match);
        return matched.length ? [{ _id: "under_review", count: matched.length }] : [];
      },
    ],
    [RecruiterAccessAction, "aggregate", async () => []],
  ];
};

test("findRecruiters and getRecruiterStats exclude unverified recruiters when mixed verified and unverified users exist", async () => {
  const { findRecruiters, getRecruiterStats } = await import(
    "../src/modules/admin/recruiter-acc-status/repositories/recruiter.repository.js"
  );
  const { ROLES } = await import("../src/constants/roles.constant.js");

  const verifiedUserId = oid();
  const unverifiedUserId = oid();

  const users = [
    { _id: verifiedUserId, role: ROLES.RECRUITER, isEmailVerified: true, email: "v@acme.com", firstName: "Verified", lastName: "HR" },
    { _id: unverifiedUserId, role: ROLES.RECRUITER, isEmailVerified: false, email: "u@beta.com", firstName: "Pending", lastName: "OTP" },
  ];

  const recruiters = [
    { _id: oid(), userId: verifiedUserId, firstName: "Verified", lastName: "HR", companyName: "Acme", accountStatus: "under_review" },
    { _id: oid(), userId: unverifiedUserId, firstName: "Pending", lastName: "OTP", companyName: "Beta", accountStatus: "under_review" },
  ];

  await withStubs(createVerifiedFilterStubs({ users, recruiters }), async () => {
    const listResult = await findRecruiters({ page: 1, limit: 10 });
    const statsResult = await getRecruiterStats();

    assert.equal(listResult.recruiters.length, 1);
    assert.equal(listResult.recruiters[0].firstName, "Verified");
    assert.equal(listResult.totalRecords, 1);
    assert.equal(statsResult.total, 1);
    assert.equal(statsResult.underReview, 1);
  });
});

test("findRecruiters and getRecruiterStats return empty results and zero stats when all recruiters are unverified", async () => {
  const { findRecruiters, getRecruiterStats } = await import(
    "../src/modules/admin/recruiter-acc-status/repositories/recruiter.repository.js"
  );
  const { ROLES } = await import("../src/constants/roles.constant.js");

  const unverifiedUserId = oid();
  const users = [
    { _id: unverifiedUserId, role: ROLES.RECRUITER, isEmailVerified: false, email: "u@beta.com" },
  ];
  const recruiters = [
    { _id: oid(), userId: unverifiedUserId, firstName: "Pending", lastName: "OTP", companyName: "Beta", accountStatus: "under_review" },
  ];

  await withStubs(createVerifiedFilterStubs({ users, recruiters }), async () => {
    const listResult = await findRecruiters({ page: 1, limit: 10 });
    const statsResult = await getRecruiterStats();

    assert.deepEqual(listResult, { recruiters: [], totalRecords: 0 });
    assert.deepEqual(statsResult, {
      total: 0,
      underReview: 0,
      rejected: 0,
      approved: 0,
      onHold: 0,
    });
  });
});
