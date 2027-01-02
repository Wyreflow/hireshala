import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import User from "../src/modules/auth/models/user.model.js";
import Otp from "../src/modules/auth/models/otp.model.js";
import Company, {
  COMPANY_VERIFICATION_STATUS,
} from "../src/modules/company/models/company.model.js";
import Recruiter from "../src/modules/recruiter/models/recruiter.model.js";
import Internship from "../src/modules/internship/models/internship.model.js";
import Application from "../src/modules/application/models/application.model.js";
import Job from "../src/modules/job/models/job.model.js";
import {
  createCompanyService,
  getMyCompanyService,
  updateCompanyService,
} from "../src/modules/company/services/company.service.js";
import {
  getRecruiterProfile,
  updateRecruiterProfile,
} from "../src/modules/recruiter/services/profile.service.js";
import { registerRecruiter } from "../src/modules/recruiter/services/signup.service.js";
import {
  getAllJobsService,
  getJobByIdService,
} from "../src/modules/admin/job-management/services/job-management.service.js";
import {
  getAdminInternshipById,
  getAdminInternships,
} from "../src/modules/admin/internship-list/repositories/internship-list.repository.js";
import { mapRecruiterCompany } from "../src/modules/admin/recruiter-management/utils/recruiter-overview.utils.js";
import { backfillRecruiterCompanyEmails } from "../scripts/backfillRecruiterCompanyEmails.mjs";

const oid = () => new mongoose.Types.ObjectId();

test("createCompanyService and updateCompanyService enforce officialEmail from authenticated login email", async (t) => {
  const userId = oid();
  const recruiterId = oid();
  const companyId = oid();

  const savedRecruiter = {
    _id: recruiterId,
    userId,
    personalEmail: "personal.alice@gmail.com",
    companyEmail: "personal.alice@gmail.com",
    accountStatus: "under_review",
  };

  let createdPayload = null;
  let updatedPayload = null;

  t.mock.method(User, "findById", () => ({
    select: () => ({
      lean: async () => ({ _id: userId, email: "hr@acme.com" }),
    }),
  }));

  t.mock.method(Recruiter, "findOne", (query) => {
    if (query?.$or || query?.select) return null;
    return {
      select: () => ({
        lean: async () => savedRecruiter,
      }),
      ...savedRecruiter,
    };
  });

  t.mock.method(Recruiter, "findByIdAndUpdate", async () => savedRecruiter);

  t.mock.method(Company, "findById", async () => ({
    _id: companyId,
    organizationName: "Acme Corp",
    officialEmail: "spoofed@evil.com",
    verificationStatus: COMPANY_VERIFICATION_STATUS.PENDING,
    createdBy: recruiterId,
    createdByModel: "Recruiter",
  }));

  t.mock.method(Company, "findOne", () => ({
    sort: async () => null,
  }));

  t.mock.method(Company, "create", async (doc) => {
    createdPayload = doc;
    return {
      _id: companyId,
      ...doc,
      toObject() {
        return { _id: companyId, ...doc };
      },
    };
  });

  t.mock.method(Company, "findByIdAndUpdate", async (_id, update) => {
    updatedPayload = update;
    return {
      _id: companyId,
      organizationName: "Acme Corp",
      ...update,
      verificationStatus: COMPANY_VERIFICATION_STATUS.PENDING,
      createdBy: recruiterId,
      createdByModel: "Recruiter",
      toObject() {
        return {
          _id: companyId,
          organizationName: "Acme Corp",
          ...update,
          verificationStatus: COMPANY_VERIFICATION_STATUS.PENDING,
          createdBy: recruiterId,
          createdByModel: "Recruiter",
        };
      },
    };
  });

  const created = await createCompanyService(
    {
      organizationName: "Acme Corp",
      officialEmail: "tampered@gmail.com",
      contactEmail: "tampered2@gmail.com",
      workEmail: "tampered3@gmail.com",
      contactNumber: "9876543210",
    },
    userId,
    "hr@acme.com",
  );

  assert.equal(createdPayload.officialEmail, "hr@acme.com");
  assert.equal(created.officialEmail, "hr@acme.com");

  const updated = await updateCompanyService(
    companyId,
    userId,
    {
      organizationName: "Acme Corp Updated",
      officialEmail: "spoofed@gmail.com",
    },
    "hr@acme.com",
  );

  assert.equal(updatedPayload.officialEmail, "hr@acme.com");
  assert.equal(updated.officialEmail, "hr@acme.com");
});

test("getMyCompanyService populates officialEmail from authoritative login email when stored blank", async (t) => {
  const userId = oid();
  const recruiterId = oid();
  const companyId = oid();

  const companyDoc = {
    _id: companyId,
    organizationName: "Acme Corp",
    officialEmail: "",
    verificationStatus: COMPANY_VERIFICATION_STATUS.PENDING,
    createdBy: recruiterId,
    createdByModel: "Recruiter",
  };
  const recDoc = {
    _id: recruiterId,
    userId,
    companyId,
    personalEmail: "personal@gmail.com",
    accountStatus: "under_review",
  };

  t.mock.method(User, "findById", () => ({
    select: () => ({
      lean: async () => ({ _id: userId, email: "hr@acme.com" }),
    }),
  }));

  t.mock.method(Recruiter, "findOne", () => ({
    select: () => ({
      lean: async () => recDoc,
      then: (resolve, reject) => Promise.resolve(recDoc).then(resolve, reject),
    }),
  }));

  t.mock.method(Company, "findById", async () => companyDoc);
  t.mock.method(Company, "findOne", () => ({
    sort: async () => companyDoc,
  }));

  const company = await getMyCompanyService(userId, "hr@acme.com");
  assert.equal(company.officialEmail, "hr@acme.com");
  assert.deepEqual(company.lockedFields, []);
});

test("getRecruiterProfile returns separate login/company emails and backfills legacy personalEmail pollution", async (t) => {
  const userId = oid();
  const recruiterId = oid();
  const companyId = oid();
  const backfillCalls = [];

  t.mock.method(Recruiter, "findOne", () => ({
    select: async () => ({
      _id: recruiterId,
      userId,
      companyId,
      personalEmail: "alice.personal@gmail.com",
      companyEmail: "alice.personal@gmail.com",
      accountStatus: "under_review",
    }),
  }));

  t.mock.method(Recruiter, "updateOne", async (filter, update) => {
    backfillCalls.push({ filter, update });
    return { modifiedCount: 1 };
  });

  t.mock.method(Company, "findById", () => ({
    lean: async () => ({
      _id: companyId,
      organizationName: "Acme Corp",
      officialEmail: "alice@acme.com",
      verificationStatus: COMPANY_VERIFICATION_STATUS.PENDING,
      createdByModel: "Recruiter",
      createdBy: recruiterId,
    }),
  }));

  const profile = await getRecruiterProfile(userId, "alice@acme.com");

  assert.equal(profile.email, "alice@acme.com");
  assert.equal(profile.companyEmail, "alice@acme.com");
  assert.equal(profile.corporateEmail, "alice@acme.com");
  assert.equal(profile.personalEmail, "alice.personal@gmail.com");
  assert.equal(profile.company.officialEmail, "alice@acme.com");
  assert.equal(backfillCalls.length, 1);
  assert.deepEqual(backfillCalls[0].update, {
    $set: { companyEmail: "alice@acme.com" },
  });
});

test("updateRecruiterProfile keeps companyEmail bound to login email and never falls back to personalEmail", async (t) => {
  const userId = oid();
  const recruiterId = oid();
  const createdCompanyId = oid();
  let capturedRecruiterUpdate = null;
  let capturedAutoCompany = null;

  const existingRecruiter = {
    _id: recruiterId,
    userId,
    personalEmail: "alice.personal@gmail.com",
    companyEmail: "alice@acme.com",
    accountStatus: "under_review",
    toObject() {
      return {
        _id: recruiterId,
        userId,
        personalEmail: "alice.personal@gmail.com",
        companyEmail: "alice@acme.com",
      };
    },
  };

  t.mock.method(Recruiter, "findOne", async () => existingRecruiter);
  t.mock.method(Company, "findOne", async () => null);
  t.mock.method(Company, "create", async (doc) => {
    capturedAutoCompany = doc;
    return { _id: createdCompanyId, ...doc };
  });
  t.mock.method(Recruiter, "findOneAndUpdate", async (_filter, update) => {
    capturedRecruiterUpdate = update.$set;
    return {
      _id: recruiterId,
      userId,
      ...update.$set,
      toObject() {
        return { _id: recruiterId, userId, ...update.$set };
      },
    };
  });

  const updated = await updateRecruiterProfile(
    userId,
    {
      firstName: "Alice",
      lastName: "Smith",
      companyName: "Acme Corp",
      personalEmail: "alice.personal@gmail.com",
      companyEmail: "alice.personal@gmail.com",
      corporateEmail: "spoofed@gmail.com",
      officialEmail: "spoofed2@gmail.com",
      contactNumber: "9876543210",
    },
    "alice@acme.com",
  );

  assert.equal(capturedRecruiterUpdate.companyEmail, "alice@acme.com");
  assert.equal(capturedRecruiterUpdate.corporateEmail, undefined);
  assert.equal(capturedAutoCompany.officialEmail, "alice@acme.com");
  assert.equal(updated.email, "alice@acme.com");
  assert.equal(updated.companyEmail, "alice@acme.com");
  assert.equal(updated.corporateEmail, "alice@acme.com");
  assert.equal(updated.personalEmail, "alice.personal@gmail.com");
});

test("Admin jobs and internships expose company officialEmail and recruiter companyEmail/corporateEmail/email", async (t) => {
  const jobId = oid();
  const internshipId = oid();
  const recruiterId = oid();
  const companyId = oid();

  t.mock.method(Job, "find", () => ({
    populate() {
      return this;
    },
    sort: async () => [
      {
        _id: jobId,
        title: "Backend Engineer",
        workMode: "Remote",
        status: "PUBLISHED",
        createdAt: new Date("2026-12-01T00:00:00Z"),
        companyId: {
          _id: companyId,
          organizationName: "Acme Corp",
          officialEmail: "",
        },
        recruiterId: {
          _id: recruiterId,
          firstName: "Alice",
          lastName: "Smith",
          personalEmail: "alice.personal@gmail.com",
          companyEmail: "alice.personal@gmail.com",
          userId: { email: "alice@acme.com" },
        },
        toObject() {
          return { ...this };
        },
      },
    ],
  }));

  t.mock.method(Job, "findById", () => ({
    populate() {
      return this;
    },
    then(resolve) {
      return Promise.resolve({
        _id: jobId,
        title: "Backend Engineer",
        status: "PUBLISHED",
        companyId: {
          _id: companyId,
          organizationName: "Acme Corp",
          officialEmail: "",
        },
        recruiterId: {
          _id: recruiterId,
          personalEmail: "alice.personal@gmail.com",
          userId: { email: "alice@acme.com" },
        },
        toObject() {
          return { ...this };
        },
      }).then(resolve);
    },
  }));

  t.mock.method(Application, "aggregate", async () => []);

  t.mock.method(Internship, "find", () => ({
    sort() {
      return this;
    },
    skip() {
      return this;
    },
    limit() {
      return this;
    },
    populate() {
      return this;
    },
    select() {
      return this;
    },
    lean: async () => [
      {
        _id: internshipId,
        title: "Backend Intern",
        companyId: {
          _id: companyId,
          organizationName: "Acme Corp",
          officialEmail: "hr@acme.com",
        },
        recruiterId: {
          _id: recruiterId,
          firstName: "Alice",
          personalEmail: "alice.personal@gmail.com",
          companyEmail: "",
          userId: { email: "alice@acme.com" },
        },
      },
    ],
  }));

  t.mock.method(Internship, "findOne", () => ({
    populate() {
      return this;
    },
    select() {
      return this;
    },
    lean: async () => ({
      _id: internshipId,
      title: "Backend Intern",
      companyId: {
        _id: companyId,
        organizationName: "Acme Corp",
        officialEmail: "",
      },
      recruiterId: {
        _id: recruiterId,
        personalEmail: "alice.personal@gmail.com",
        userId: { email: "alice@acme.com" },
      },
    }),
  }));

  const jobs = await getAllJobsService({});
  assert.equal(jobs[0].companyId.officialEmail, "alice@acme.com");
  assert.equal(jobs[0].recruiterId.email, "alice@acme.com");
  assert.equal(jobs[0].recruiterId.companyEmail, "alice@acme.com");
  assert.equal(jobs[0].recruiterId.corporateEmail, "alice@acme.com");
  assert.equal(jobs[0].recruiterId.personalEmail, "alice.personal@gmail.com");

  const jobDetail = await getJobByIdService(jobId);
  assert.equal(jobDetail.companyId.officialEmail, "alice@acme.com");
  assert.equal(jobDetail.recruiterId.companyEmail, "alice@acme.com");

  const internships = await getAdminInternships({});
  assert.equal(internships[0].companyId.officialEmail, "hr@acme.com");
  assert.equal(internships[0].recruiterId.email, "alice@acme.com");
  assert.equal(internships[0].recruiterId.companyEmail, "alice@acme.com");
  assert.equal(internships[0].recruiterId.corporateEmail, "alice@acme.com");
  assert.equal(internships[0].recruiterId.personalEmail, "alice.personal@gmail.com");

  const internshipDetail = await getAdminInternshipById(internshipId);
  assert.equal(internshipDetail.companyId.officialEmail, "alice@acme.com");
  assert.equal(internshipDetail.recruiterId.companyEmail, "alice@acme.com");
});

test("backfillRecruiterCompanyEmails updates polluted and blank records from login/company emails", async () => {
  const rec1 = {
    _id: oid(),
    userId: { email: "alice@acme.com" },
    companyId: { officialEmail: "hr@acme.com" },
    personalEmail: "alice@gmail.com",
    companyEmail: "alice@gmail.com",
  };
  const rec2 = {
    _id: oid(),
    userId: null,
    companyId: { officialEmail: "ops@beta.io" },
    personalEmail: "bob@gmail.com",
    companyEmail: "",
  };
  const rec3 = {
    _id: oid(),
    userId: { email: "carol@gamma.io" },
    companyId: null,
    personalEmail: "carol@gmail.com",
    companyEmail: "carol@gamma.io",
  };

  const updates = [];
  const FakeModel = {
    find() {
      return {
        select() {
          return this;
        },
        populate() {
          return this;
        },
        lean() {
          return this;
        },
        cursor() {
          return {
            async *[Symbol.asyncIterator]() {
              yield rec1;
              yield rec2;
              yield rec3;
            },
          };
        },
      };
    },
    async updateOne(filter, update) {
      updates.push({ filter, update });
      return { modifiedCount: 1 };
    },
  };

  const dryRunCount = await backfillRecruiterCompanyEmails({
    dryRun: true,
    connect: async () => {},
    close: async () => {},
    log: () => {},
    RecruiterModel: FakeModel,
    CompanyModel: { updateOne: async () => ({ modifiedCount: 1 }) },
  });
  assert.equal(dryRunCount, 3);
  assert.equal(updates.length, 0);

  const companyUpdates = [];
  const appliedCount = await backfillRecruiterCompanyEmails({
    dryRun: false,
    connect: async () => {},
    close: async () => {},
    log: () => {},
    RecruiterModel: FakeModel,
    CompanyModel: {
      async updateOne(filter, update) {
        companyUpdates.push({ filter, update });
        return { modifiedCount: 1 };
      },
    },
  });
  assert.equal(appliedCount, 3);
  assert.deepEqual(updates, [
    { filter: { _id: rec1._id }, update: { $set: { companyEmail: "alice@acme.com" } } },
    { filter: { _id: rec2._id }, update: { $set: { companyEmail: "ops@beta.io" } } },
  ]);
  assert.equal(companyUpdates.length, 1);
  assert.deepEqual(companyUpdates[0].update, { $set: { officialEmail: "alice@acme.com" } });
});

test("getMyCompanyService always returns login officialEmail and never leaks another recruiter's company", async (t) => {
  const userId = oid();
  const recruiterId = oid();
  const otherRecruiterId = oid();
  const companyId = oid();

  const ownCompany = {
    _id: companyId,
    organizationName: "My Co",
    officialEmail: "stale-other@gmail.com",
    verificationStatus: COMPANY_VERIFICATION_STATUS.PENDING,
    createdBy: recruiterId,
    createdByModel: "Recruiter",
  };
  const ownRecruiter = {
    _id: recruiterId,
    userId,
    companyId,
    accountStatus: "approved",
  };

  t.mock.method(User, "findById", () => ({
    select: () => ({
      lean: async () => ({ _id: userId, email: "24b01a4585@svecw.edu.in" }),
    }),
  }));
  t.mock.method(Recruiter, "findOne", () => ({
    select: () => ({
      lean: async () => ownRecruiter,
      then: (resolve, reject) => Promise.resolve(ownRecruiter).then(resolve, reject),
    }),
  }));
  let currentCompany = ownCompany;
  t.mock.method(Company, "findById", async () => currentCompany);
  t.mock.method(Company, "findOne", () => ({ sort: async () => currentCompany }));

  const mine = await getMyCompanyService(userId, "24b01a4585@svecw.edu.in");
  assert.equal(mine.officialEmail, "24b01a4585@svecw.edu.in");

  // Even for an approved recruiter, a Company owned by another recruiter must never leak.
  currentCompany = {
    _id: companyId,
    organizationName: "raaju.com",
    officialEmail: "harleenk@gmail.com",
    contactNumber: "9479488300",
    verificationStatus: COMPANY_VERIFICATION_STATUS.VERIFIED,
    createdBy: otherRecruiterId,
    createdByModel: "Recruiter",
  };

  const leaked = await getMyCompanyService(userId, "24b01a4585@svecw.edu.in");
  assert.equal(leaked, null);
});

test("registerRecruiter creates a per-recruiter PENDING company without linking to another recruiter by organizationName", async (t) => {
  const newUserId = oid();
  const newRecruiterId = oid();
  const newCompanyId = oid();
  let companyFindOneCalled = false;
  let createdRecruiterPayload = null;
  let createdCompanyDoc = null;
  let linkedUpdate = null;

  t.mock.method(Otp, "findOne", () => ({
    sort: async () => ({ isVerified: true }),
  }));
  t.mock.method(User, "findOne", async () => null);
  t.mock.method(User, "create", async (doc) => ({
    _id: newUserId,
    ...doc,
    isActive: true,
    isEmailVerified: false,
  }));
  t.mock.method(Recruiter, "createWithRecruiterUniqueId", async (doc) => {
    createdRecruiterPayload = doc;
    return {
      _id: newRecruiterId,
      ...doc,
    };
  });
  t.mock.method(Recruiter, "findByIdAndUpdate", async (_id, update) => {
    linkedUpdate = update.$set;
    return { _id: newRecruiterId, ...update.$set };
  });
  t.mock.method(Company, "findOne", async () => {
    companyFindOneCalled = true;
    return null;
  });
  t.mock.method(Company, "create", async (doc) => {
    createdCompanyDoc = doc;
    return { _id: newCompanyId, ...doc };
  });

  try {
    await registerRecruiter({
      firstName: "Revathi",
      lastName: "M",
      companyName: "raaju.com",
      email: "24b01a4585@svecw.edu.in",
      password: "Password123!",
      confirmPassword: "Password123!",
    });
  } catch (err) {
    if (err?.statusCode !== 503) throw err;
  }

  assert.equal(companyFindOneCalled, false);
  assert.equal(createdRecruiterPayload.companyEmail, "24b01a4585@svecw.edu.in");
  assert.equal(createdCompanyDoc.organizationName, "raaju.com");
  assert.equal(createdCompanyDoc.officialEmail, "24b01a4585@svecw.edu.in");
  assert.equal(createdCompanyDoc.createdBy, newRecruiterId);
  assert.equal(createdCompanyDoc.createdByModel, "Recruiter");
  assert.equal(linkedUpdate.companyId, newCompanyId);
});

test("mapRecruiterCompany and backfill isolate cross-recruiter Company records and sync Jobs/Internships", async () => {
  const recruiterId = oid();
  const otherRecruiterId = oid();
  const sharedCompanyId = oid();
  const isolatedCompanyId = oid();

  const overviewCompany = mapRecruiterCompany(
    {
      _id: sharedCompanyId,
      organizationName: "raaju.com",
      officialEmail: "harleenk@gmail.com",
      contactNumber: "9479488300",
      createdBy: otherRecruiterId,
      createdByModel: "Recruiter",
      verificationStatus: "VERIFIED",
    },
    {
      _id: recruiterId,
      companyName: "SVECW Hiring",
      companyEmail: "harleenk@gmail.com",
      contactNumber: "9111111111",
      userId: { email: "24b01a4585@svecw.edu.in" },
    },
  );

  assert.equal(overviewCompany.officialEmail, "24b01a4585@svecw.edu.in");
  assert.equal(overviewCompany.name, "SVECW Hiring");
  assert.equal(overviewCompany.contactNumber, "9111111111");

  const pollutedRecruiter = {
    _id: recruiterId,
    userId: { email: "24b01a4585@svecw.edu.in" },
    companyId: {
      _id: sharedCompanyId,
      organizationName: "raaju.com",
      officialEmail: "harleenk@gmail.com",
      createdBy: otherRecruiterId,
      createdByModel: "Recruiter",
    },
    companyName: "SVECW Hiring",
    companyEmail: "harleenk@gmail.com",
    contactNumber: "9111111111",
    accountStatus: "approved",
  };

  const createdCompanies = [];
  const recruiterUpdates = [];
  const jobUpdates = [];
  const internshipUpdates = [];

  await backfillRecruiterCompanyEmails({
    dryRun: false,
    connect: async () => {},
    close: async () => {},
    log: () => {},
    RecruiterModel: {
      find() {
        return {
          select() { return this; },
          populate() { return this; },
          lean() { return this; },
          cursor() {
            return {
              async *[Symbol.asyncIterator]() {
                yield pollutedRecruiter;
              },
            };
          },
        };
      },
      async updateOne(filter, update) {
        recruiterUpdates.push({ filter, update });
        return { modifiedCount: 1 };
      },
    },
    CompanyModel: {
      async create(doc) {
        createdCompanies.push(doc);
        return { _id: isolatedCompanyId, ...doc };
      },
      async updateOne() {
        return { modifiedCount: 0 };
      },
    },
    JobModel: {
      async updateMany(filter, update) {
        jobUpdates.push({ filter, update });
      },
    },
    InternshipModel: {
      async updateMany(filter, update) {
        internshipUpdates.push({ filter, update });
      },
    },
  });

  assert.equal(createdCompanies.length, 1);
  assert.equal(createdCompanies[0].officialEmail, "24b01a4585@svecw.edu.in");
  assert.equal(createdCompanies[0].contactNumber, "9111111111");
  assert.equal(createdCompanies[0].createdBy, recruiterId);
  assert.equal(recruiterUpdates[0].update.$set.companyEmail, "24b01a4585@svecw.edu.in");
  assert.equal(recruiterUpdates[0].update.$set.companyId, isolatedCompanyId);
  assert.equal(jobUpdates[0].update.$set.companyId, isolatedCompanyId);
  assert.equal(internshipUpdates[0].update.$set.companyId, isolatedCompanyId);
});
