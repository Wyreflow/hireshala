import test, { mock } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret-security";

mock.module(new URL("../src/cron/listingExpiry.cron.js", import.meta.url).href, {
  defaultExport: {},
});

const { default: app } = await import("../src/app.js");
const { default: User } = await import("../src/modules/auth/models/user.model.js");
const { default: Session } = await import(
  "../src/modules/admin/settings/models/session.model.js"
);
const { ROLES } = await import("../src/constants/roles.constant.js");
const {
  findUnsafeNoSqlKey,
  rejectNoSqlOperators,
  sanitizeMergePayload,
} = await import("../src/middlewares/noSqlInjection.middleware.js");

const { default: Company, COMPANY_VERIFICATION_STATUS } = await import(
  "../src/modules/company/models/company.model.js"
);
const {
  updateCompanySchema,
  adminCreateCompanySchema,
} = await import("../src/modules/company/validations/company.validation.js");
const {
  updateCompanyService,
  createCompanyService,
} = await import("../src/modules/company/services/company.service.js");

const { default: Recruiter } = await import(
  "../src/modules/recruiter/models/recruiter.model.js"
);
const { default: RecruiterAccessAction } = await import(
  "../src/modules/admin/recruiter-management/models/recruiter-access-action.model.js"
);
const { default: Job, JOB_STATUS } = await import("../src/modules/job/models/job.model.js");
const { default: JobCounter } = await import("../src/modules/job/models/jobCounter.model.js");
const { createJobSchema, updateJobSchema } = await import(
  "../src/modules/job/validations/job.validation.js"
);
const { createJobService, updateJobService } = await import(
  "../src/modules/job/services/job.service.js"
);

const { default: Internship, INTERNSHIP_STATUS } = await import(
  "../src/modules/internship/models/internship.model.js"
);
const { default: InternshipCounter } = await import(
  "../src/modules/internship/models/internshipCounter.model.js"
);
const { createInternshipSchema, updateInternshipSchema } = await import(
  "../src/modules/internship/validations/internship.validation.js"
);
const { createInternshipService, updateInternshipService } = await import(
  "../src/modules/internship/services/internship.service.js"
);

const { default: Candidate } = await import(
  "../src/modules/candidate/models/candidate.model.js"
);
const { default: candidateRepository } = await import(
  "../src/modules/candidate/repositories/candidate.repository.js"
);

const { default: PricingModel, PRICING_KEYS } = await import(
  "../src/modules/admin/content-management/models/pricing-model.model.js"
);

const oid = () => new mongoose.Types.ObjectId();

const stubAuthUser = (role) => {
  const userId = oid();
  const originalFindById = User.findById;
  const originalSessionFindOne = Session.findOne;
  const originalRecFindOne = Recruiter.findOne;
  const originalAccessFindOne = RecruiterAccessAction.findOne;
  User.findById = (id) => ({
    select: async () =>
      String(id) === String(userId)
        ? {
            _id: userId,
            role,
            email: `${role}@security.hireshala.com`,
            isActive: true,
            isDeleted: false,
          }
        : null,
  });
  Session.findOne = async ({ _id, isActive }) =>
    _id === "session-sec" && isActive
      ? { _id: "session-sec", isActive: true, lastActivityAt: null, save: async () => {} }
      : null;
  if (role === ROLES.RECRUITER) {
    const recStub = { _id: oid(), userId, accountStatus: "ACTIVE" };
    Recruiter.findOne = () => ({
      select: () => ({
        lean: async () => recStub,
      }),
      then: (resolve) => resolve(recStub),
    });
    RecruiterAccessAction.findOne = () => ({
      sort: () => ({
        lean: async () => null,
      }),
    });
  }
  const token = jwt.sign(
    { id: String(userId), role, sessionId: "session-sec" },
    process.env.JWT_SECRET,
    { expiresIn: "1h" },
  );
  return {
    userId,
    token,
    restore: () => {
      User.findById = originalFindById;
      Session.findOne = originalSessionFindOne;
      Recruiter.findOne = originalRecFindOne;
      RecruiterAccessAction.findOne = originalAccessFindOne;
    },
  };
};

// ---------------------------------------------------------------------------
// 1. Company Self-Verification & Visibility Mass Assignment
// ---------------------------------------------------------------------------

test("Security: updateCompanySchema & updateCompanyService allow legitimate edits while blocking self-verification and visibility tampering", async () => {
  const validParsed = updateCompanySchema.parse({
    fullAddress: "MG Road, Bengaluru",
    companySize: "51-200",
    companyWebsite: "https://acme.example.com",
    linkedin: "https://linkedin.com/company/acme",
  });
  assert.equal(validParsed.fullAddress, "MG Road, Bengaluru");

  // Strict schema rejects protected/unknown fields at HTTP validation layer
  for (const fieldPayload of [
    { verificationStatus: "VERIFIED" },
    { showInDirectory: true },
    { showOnWebsite: true },
    { isWebsiteLogo: true },
    { isEmailVerified: true },
    { createdBy: String(oid()) },
    { recruiterId: String(oid()) },
  ]) {
    assert.equal(
      updateCompanySchema.safeParse({ fullAddress: "MG Road", ...fieldPayload }).success,
      false,
      `updateCompanySchema must reject ${Object.keys(fieldPayload)[0]}`,
    );
  }

  // Admin creation schema retains admin verification/visibility controls
  const adminParsed = adminCreateCompanySchema.parse({
    organizationName: "Admin Verified Corp",
    verificationStatus: "VERIFIED",
    showInDirectory: true,
    showOnWebsite: true,
  });
  assert.equal(adminParsed.verificationStatus, "VERIFIED");

  const companyId = oid();
  const recruiterId = oid();
  const otherRecruiterId = oid();
  const unlockedPendingCompany = {
    _id: companyId,
    organizationName: "Pending Startup",
    verificationStatus: COMPANY_VERIFICATION_STATUS.PENDING,
    createdBy: recruiterId,
    createdByModel: "Recruiter",
    recruiterId,
    fullAddress: "",
  };

  const origFindById = Company.findById;
  const origFindOne = Company.findOne;
  const origUpdate = Company.findByIdAndUpdate;
  const origRecFindOne = Recruiter.findOne;
  let capturedUpdate = null;

  const recruiterAuth = stubAuthUser(ROLES.RECRUITER);
  try {
    Company.findById = async () => unlockedPendingCompany;
    Company.findOne = async () => unlockedPendingCompany;
    Company.findByIdAndUpdate = async (_id, update) => {
      capturedUpdate = update;
      return { ...unlockedPendingCompany, ...update };
    };
    Recruiter.findOne = () => ({
      select: () => ({
        lean: async () => ({ _id: recruiterId, userId: recruiterAuth.userId, accountStatus: "ACTIVE" }),
      }),
      then: (resolve) => resolve({ _id: recruiterId, userId: recruiterAuth.userId, accountStatus: "ACTIVE" }),
    });

    // Service rejects direct attempts to alter verification/visibility
    await assert.rejects(
      () =>
        updateCompanyService(companyId, recruiterId, {
          fullAddress: "MG Road",
          verificationStatus: COMPANY_VERIFICATION_STATUS.VERIFIED,
        }),
      { statusCode: 403 },
    );
    await assert.rejects(
      () =>
        updateCompanyService(companyId, recruiterId, {
          showOnWebsite: true,
        }),
      { statusCode: 403 },
    );
    assert.equal(capturedUpdate, null);

    // Non-owner recruiter is rejected (403)
    await assert.rejects(
      () =>
        updateCompanyService(companyId, otherRecruiterId, {
          fullAddress: "MG Road",
        }),
      { statusCode: 403 },
    );

    // Legitimate recruiter edit succeeds via allowlist
    const updated = await updateCompanyService(companyId, recruiterId, {
      fullAddress: "HSR Layout, Bengaluru",
      companyWebsite: "https://pending-startup.example.com",
    });
    assert.equal(updated.fullAddress, "HSR Layout, Bengaluru");
    assert.equal(capturedUpdate.website, "https://pending-startup.example.com");
    assert.equal("verificationStatus" in capturedUpdate, false);

    // HTTP PATCH /api/v1/companies/:id and /api/v1/company-info block protected fields with 400
    for (const url of [`/api/v1/companies/${companyId}`, "/api/v1/company-info"]) {
      const res = await request(app)
        .patch(url)
        .set("Authorization", `Bearer ${recruiterAuth.token}`)
        .send({ fullAddress: "MG Road", verificationStatus: "VERIFIED", showOnWebsite: true });
      assert.equal(res.status, 400, `Expected 400 for ${url}`);
    }

    // createCompanyService strips showOnWebsite / isWebsiteLogo / verificationStatus on create
    Company.findOne = async () => null;
    const origCreate = Company.create;
    const origRecUpdate = Recruiter.findByIdAndUpdate;
    let createdDoc = null;
    Company.create = async (doc) => {
      createdDoc = doc;
      return { _id: oid(), ...doc };
    };
    Recruiter.findByIdAndUpdate = async () => ({ _id: recruiterId });
    try {
      await createCompanyService(
        {
          organizationName: "New Unlisted Co",
          officialEmail: "hr@newco.example.com",
          contactNumber: "9876543210",
          location: "Pune",
          showOnWebsite: true,
          isWebsiteLogo: true,
          verificationStatus: COMPANY_VERIFICATION_STATUS.VERIFIED,
        },
        recruiterAuth.userId,
      );
      assert.equal(createdDoc.verificationStatus, COMPANY_VERIFICATION_STATUS.PENDING);
      assert.equal("showOnWebsite" in createdDoc, false);
      assert.equal("isWebsiteLogo" in createdDoc, false);
    } finally {
      Company.create = origCreate;
      Recruiter.findByIdAndUpdate = origRecUpdate;
    }
  } finally {
    Company.findById = origFindById;
    Company.findOne = origFindOne;
    Company.findByIdAndUpdate = origUpdate;
    Recruiter.findOne = origRecFindOne;
    recruiterAuth.restore();
  }
});

// ---------------------------------------------------------------------------
// 2. Job & Internship Protected-Field Mass Assignment
// ---------------------------------------------------------------------------

test("Security: Job & Internship schemas and services strip/ignore client isPaid, views, and ownership fields while preserving legitimate flows", async () => {
  const futureDate = new Date(Date.now() + 14 * 86400000).toISOString();
  const baseJobPayload = {
    title: "Backend Engineer",
    employmentType: "FULL_TIME",
    numberOfOpenings: 2,
    experience: "1-3 years",
    category: "Engineering",
    department: "Software",
    location: { city: "Pune", state: "Maharashtra", country: "India" },
    package: { isNotDisclosed: false, minCTC: 600000, maxCTC: 1200000 },
    workMode: "REMOTE",
    aboutTheRole: "Build core APIs",
    roleResponsibilities: ["Own services"],
    eligibility: ["B.Tech"],
    requirements: ["Node.js"],
    skills: ["Node.js"],
    applicationEndDate: futureDate,
    postingPlan: "premium",
    plan: "PREMIUM",
    status: JOB_STATUS.PENDING_PAYMENT,
  };

  // Validation strips client-supplied isPaid/paymentId/views/recruiterId/companyId
  const parsedJob = createJobSchema.parse({
    ...baseJobPayload,
    isPaid: true,
    paymentId: String(oid()),
    views: 99999,
    recruiterId: String(oid()),
    companyId: String(oid()),
    isManaged: true,
  });
  for (const key of ["isPaid", "paymentId", "views", "recruiterId", "companyId", "isManaged"]) {
    assert.equal(key in parsedJob, false, `createJobSchema must strip ${key}`);
  }
  assert.equal(parsedJob.workMode, "REMOTE");

  // PATCH job with only protected fields rejects with validation failure
  assert.equal(
    updateJobSchema.safeParse({ isPaid: true, views: 99999, recruiterId: String(oid()) }).success,
    false,
  );
  const validJobPatch = updateJobSchema.parse({
    title: "Updated Backend Engineer",
    views: 99999,
    isPaid: true,
  });
  assert.equal(validJobPatch.title, "Updated Backend Engineer");
  assert.equal("views" in validJobPatch, false);
  assert.equal("isPaid" in validJobPatch, false);

  // Internship schemas strip isPaid & protected fields too
  const baseInternPayload = {
    title: "Product Intern",
    workMode: "REMOTE",
    numberOfOpenings: 2,
    internshipDuration: "3 months",
    department: "Design",
    category: "Product",
    location: "Pune",
    applicationDeadline: futureDate,
    aboutRole: "Design product UI",
    rolesAndResponsibilities: "Build wireframes",
    requirements: "Figma",
    eligibility: "Students",
    skills: ["Figma"],
    internshipType: "Paid",
    stipend: { min: 10000, max: 15000 },
    postingPlan: "premium",
    plan: "PREMIUM",
    status: INTERNSHIP_STATUS.PENDING_PAYMENT,
  };
  const parsedIntern = createInternshipSchema.parse({
    ...baseInternPayload,
    isPaid: true,
    paymentId: String(oid()),
    views: 88888,
    recruiterId: String(oid()),
  });
  for (const key of ["isPaid", "paymentId", "views", "recruiterId"]) {
    assert.equal(key in parsedIntern, false, `createInternshipSchema must strip ${key}`);
  }
  assert.equal(
    updateInternshipSchema.safeParse({ isPaid: true, views: 88888 }).success,
    false,
  );

  // Service layer enforcement: direct calls with isPaid: true still save isPaid: false, PENDING_PAYMENT, real owner
  const realUserId = oid();
  const realRecruiterId = oid();
  const realCompanyId = oid();
  const attackerOtherId = oid();

  const origRecFindOne = Recruiter.findOne;
  const origCompFindOne = Company.findOne;
  const origJobCreate = Job.create;
  const origJobFind = Job.find;
  const origJobFindById = Job.findById;
  const origJobUpdate = Job.findByIdAndUpdate;
  const origJobCounterUpdate = JobCounter.updateOne;
  const origJobCounterInc = JobCounter.findOneAndUpdate;
  const origIntCreate = Internship.create;
  const origIntFind = Internship.find;
  const origIntFindById = Internship.findById;
  const origIntCounterUpdate = InternshipCounter.updateOne;
  const origIntCounterInc = InternshipCounter.findOneAndUpdate;

  let savedJob = null;
  let updatedJobPayload = null;
  let savedIntern = null;

  try {
    const completeRecruiter = {
      _id: realRecruiterId,
      userId: realUserId,
      firstName: "Asha",
      lastName: "Rao",
      companyName: "Acme Inc",
      personalEmail: "asha@acme.com",
      companyEmail: "asha@acme.com",
      contactNumber: "9876543210",
      whatsappNumber: "9876543210",
      designation: "HR",
      workLocation: "Pune",
      deletedOpportunities: [],
    };
    const completeCompany = {
      _id: realCompanyId,
      organizationName: "Acme Inc",
      officialEmail: "hr@acme.com",
      contactNumber: "9876543210",
      industry: "Tech",
      companySize: "51-200",
      headquartersLocation: "Pune",
      fullAddress: "MG Road, Pune",
      recruiterId: realRecruiterId,
    };

    Recruiter.findOne = () => ({ select: async () => completeRecruiter });
    Company.findOne = async () => completeCompany;
    JobCounter.updateOne = async () => ({ acknowledged: true });
    JobCounter.findOneAndUpdate = async () => ({ sequence: 42 });
    Job.find = () => ({ select: () => ({ lean: async () => [] }) });
    Job.create = async (data) => {
      savedJob = data;
      return { _id: oid(), ...data };
    };
    Job.findById = async () => ({
      _id: oid(),
      recruiterId: realRecruiterId,
      companyId: realCompanyId,
      status: JOB_STATUS.DRAFT,
      isPaid: false,
      views: 12,
    });
    Job.findByIdAndUpdate = (_id, data) => {
      updatedJobPayload = data;
      const doc = { _id, ...data };
      return {
        populate: () => ({
          populate: async () => doc,
        }),
      };
    };

    await createJobService(
      {
        ...baseJobPayload,
        isPaid: true,
        paymentId: String(oid()),
        views: 99999,
        recruiterId: attackerOtherId,
        companyId: attackerOtherId,
      },
      { id: realUserId, role: "recruiter", email: "asha@acme.com" },
    );

    assert.equal(savedJob.isPaid, false);
    assert.equal(savedJob.paymentId, null);
    assert.equal(savedJob.status, JOB_STATUS.PENDING_PAYMENT);
    assert.equal(String(savedJob.recruiterId), String(realRecruiterId));
    assert.equal(String(savedJob.companyId), String(realCompanyId));
    assert.equal("views" in savedJob, false);

    await updateJobService(
      String(oid()),
      {
        title: "Legit Title",
        isPaid: true,
        views: 99999,
        recruiterId: attackerOtherId,
        companyId: attackerOtherId,
      },
      { id: realUserId, role: "recruiter", email: "asha@acme.com" },
    );
    assert.equal(updatedJobPayload.title, "Legit Title");
    assert.equal("isPaid" in updatedJobPayload, false);
    assert.equal("views" in updatedJobPayload, false);
    assert.equal("recruiterId" in updatedJobPayload, false);
    assert.equal("companyId" in updatedJobPayload, false);

    InternshipCounter.updateOne = async () => ({ acknowledged: true });
    InternshipCounter.findOneAndUpdate = async () => ({ sequence: 42 });
    Internship.find = () => ({ select: () => ({ lean: async () => [] }) });
    Internship.create = async (data) => {
      savedIntern = data;
      return { _id: oid(), ...data };
    };

    await createInternshipService(
      {
        ...baseInternPayload,
        isPaid: true,
        paymentId: String(oid()),
        views: 77777,
        recruiterId: attackerOtherId,
      },
      { id: realUserId, role: "recruiter", email: "asha@acme.com" },
      completeCompany,
    );
    assert.equal(savedIntern.isPaid, false);
    assert.equal(savedIntern.paymentId, null);
    assert.equal(savedIntern.views, 0);
    assert.equal(savedIntern.status, INTERNSHIP_STATUS.PENDING_PAYMENT);
    assert.equal(String(savedIntern.recruiterId), String(realRecruiterId));

    const internDoc = {
      _id: oid(),
      recruiterId: realRecruiterId,
      status: INTERNSHIP_STATUS.DRAFT,
      isPaid: false,
      views: 5,
      set(fields) {
        Object.assign(this, fields);
      },
      async save() {
        return this;
      },
    };
    Internship.findById = async () => internDoc;
    await updateInternshipService(
      String(internDoc._id),
      {
        title: "Updated Intern Title",
        isPaid: true,
        views: 99999,
        recruiterId: attackerOtherId,
      },
      realUserId,
    );
    assert.equal(internDoc.title, "Updated Intern Title");
    assert.equal(internDoc.isPaid, false);
    assert.equal(internDoc.views, 5);
    assert.equal(String(internDoc.recruiterId), String(realRecruiterId));
  } finally {
    Recruiter.findOne = origRecFindOne;
    Company.findOne = origCompFindOne;
    Job.create = origJobCreate;
    Job.find = origJobFind;
    Job.findById = origJobFindById;
    Job.findByIdAndUpdate = origJobUpdate;
    JobCounter.updateOne = origJobCounterUpdate;
    JobCounter.findOneAndUpdate = origJobCounterInc;
    Internship.create = origIntCreate;
    Internship.find = origIntFind;
    Internship.findById = origIntFindById;
    InternshipCounter.updateOne = origIntCounterUpdate;
    InternshipCounter.findOneAndUpdate = origIntCounterInc;
  }
});

// ---------------------------------------------------------------------------
// 3. Prototype Pollution Protection & Candidate Profile Preservation
// ---------------------------------------------------------------------------

test("Security: Prototype-pollution keys (__proto__, constructor, prototype) are rejected safely without breaking legitimate text or candidate updates", async () => {
  const topProto = JSON.parse('{"__proto__":{"pollutedFromTest":true}}');
  const nestedProto = { user: { constructor: { prototype: { pollutedFromTest: true } } } };
  const arrayProto = { items: [{ prototype: { evil: true } }] };

  assert.equal(findUnsafeNoSqlKey(topProto), "__proto__");
  assert.equal(findUnsafeNoSqlKey(nestedProto), "constructor");
  assert.equal(findUnsafeNoSqlKey(arrayProto), "prototype");
  assert.equal(
    findUnsafeNoSqlKey({ "user[__proto__]": "x" }, { checkBracketOperators: true }),
    "user[__proto__]",
  );

  // Ordinary text containing "__proto__", "constructor", or "prototype" as values is preserved
  assert.equal(
    findUnsafeNoSqlKey({
      message: "Avoid polluting __proto__, constructor, or prototype in JS",
    }),
    null,
  );

  // HTTP requests with prototype-pollution keys fail with 400 and leave Object.prototype untouched
  const rawProtoRes = await request(app)
    .post("/api/v1/auth/login")
    .set("Content-Type", "application/json")
    .send('{"__proto__":{"pollutedFromTest":true},"email":"a@b.com","password":"x"}');
  assert.equal(rawProtoRes.status, 400);
  assert.equal(rawProtoRes.body.code, "NOSQL_OPERATOR_REJECTED");

  const nestedConstructorRes = await request(app)
    .post("/api/v1/recruiter-enquiry")
    .send({
      fullName: "Test User",
      constructor: { prototype: { pollutedFromTest: true } },
    });
  assert.equal(nestedConstructorRes.status, 400);
  assert.equal(({}).pollutedFromTest, undefined);

  // Query string bracket prototype attempt is rejected
  const queryProtoRes = await request(app).get("/api/v1/companies/directory?filter[__proto__]=1");
  assert.equal(queryProtoRes.status, 400);

  // sanitizeMergePayload + candidateRepository.updateSection strip unsafe keys while saving legitimate fields
  const cleanMerge = sanitizeMergePayload(
    JSON.parse('{"__proto__":{"pollutedFromTest":true},"constructor":{"x":1},"gender":"Female"}'),
  );
  assert.equal(Object.prototype.hasOwnProperty.call(cleanMerge, "__proto__"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(cleanMerge, "constructor"), false);
  assert.equal(cleanMerge.gender, "Female");
  assert.equal(({}).pollutedFromTest, undefined);

  const origFindOne = Candidate.findOne;
  const mockCandidate = {
    firstName: "Asha",
    lastName: "Verma",
    personal: {},
    async save() {
      return this;
    },
  };
  Candidate.findOne = async () => mockCandidate;
  try {
    const rawUpdate = JSON.parse(
      '{"gender":"Female","__proto__":{"pollutedFromTest":true},"constructor":{"prototype":{"admin":true}}}',
    );
    const saved = await candidateRepository.updateSection(oid(), "personal", rawUpdate);
    assert.equal(saved.personal.gender, "Female");
    assert.equal(({}).pollutedFromTest, undefined);
    assert.equal(({}).admin, undefined);
  } finally {
    Candidate.findOne = origFindOne;
  }
});

// ---------------------------------------------------------------------------
// 4. Pricing Model Creation Validation
// ---------------------------------------------------------------------------

test("Security: Pricing model creation validates schema strictly, rejects unexpected/malformed fields, and allows valid admin creates", async () => {
  const origPricingCreate = PricingModel.create;
  let createdPricing = null;

  PricingModel.create = async (doc) => {
    createdPricing = doc;
    return { _id: oid(), ...doc };
  };

  try {
    // Recruiter cannot create pricing models (403)
    const recAuth = stubAuthUser(ROLES.RECRUITER);
    try {
      const nonAdminRes = await request(app)
        .post("/api/v1/admin/content-management/pricing-models")
        .set("Authorization", `Bearer ${recAuth.token}`)
        .send({
          key: PRICING_KEYS.FREE_JOB_POST,
          name: "Free Post",
          description: "Free job posts",
        });
      assert.equal(nonAdminRes.status, 403);
    } finally {
      recAuth.restore();
    }

    const adminAuth = stubAuthUser(ROLES.ADMIN);
    try {
      // Invalid payloads fail with 400 before PricingModel.create
      const invalidPayloads = [
        { name: "Missing key", description: "Desc" },
        { key: "INVALID_KEY", name: "Bad Key", description: "Desc" },
        { key: PRICING_KEYS.FREE_JOB_POST, name: "Neg Price", description: "Desc", price: -10 },
        { key: PRICING_KEYS.INTERNSHIP_PROGRAM, name: "Non Int", description: "Desc", programDuration: 1.5 },
        {
          key: PRICING_KEYS.FREE_JOB_POST,
          name: "Unexpected Field",
          description: "Desc",
          unexpectedAdminOverride: true,
        },
      ];
      for (const payload of invalidPayloads) {
        for (const endpoint of [
          "/api/v1/admin/content-management/pricing-models",
          "/api/v1/admin/content-management/pricing",
        ]) {
          const res = await request(app)
            .post(endpoint)
            .set("Authorization", `Bearer ${adminAuth.token}`)
            .send(payload);
          assert.equal(res.status, 400, `Expected 400 on ${endpoint} for ${JSON.stringify(payload)}`);
        }
      }
      assert.equal(createdPricing, null);

      // Valid admin pricing creation succeeds (201)
      const validRes = await request(app)
        .post("/api/v1/admin/content-management/pricing-models")
        .set("Authorization", `Bearer ${adminAuth.token}`)
        .send({
          key: PRICING_KEYS.JOB_POSTING,
          name: "Job Posting",
          description: "Standard job posting fee",
          price: 1999,
          currency: "INR",
          isActive: true,
          jobPostsPerMonth: 5,
        });
      assert.equal(validRes.status, 201);
      assert.equal(createdPricing.key, PRICING_KEYS.JOB_POSTING);
      assert.equal(createdPricing.price, 1999);
    } finally {
      adminAuth.restore();
    }
  } finally {
    PricingModel.create = origPricingCreate;
  }
});
