import test, { mock } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const {
  createJobSchema,
  updateJobSchema,
} = await import("../src/modules/job/validations/job.validation.js");

const {
  createInternshipSchema,
  updateInternshipSchema,
} = await import(
  "../src/modules/internship/validations/internship.validation.js"
);

const { default: Job, JOB_STATUS } = await import(
  "../src/modules/job/models/job.model.js"
);
const { default: JobCounter } = await import(
  "../src/modules/job/models/jobCounter.model.js"
);
const { default: Internship, INTERNSHIP_STATUS } = await import(
  "../src/modules/internship/models/internship.model.js"
);
const { default: InternshipCounter } = await import(
  "../src/modules/internship/models/internshipCounter.model.js"
);
const { default: Recruiter } = await import(
  "../src/modules/recruiter/models/recruiter.model.js"
);
const { default: Company } = await import(
  "../src/modules/company/models/company.model.js"
);

const {
  createJobService,
  updateJobService,
} = await import("../src/modules/job/services/job.service.js");

const {
  createInternshipService,
  updateInternshipService,
} = await import("../src/modules/internship/services/internship.service.js");

const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

const validJobPayload = {
  title: "Senior Backend Engineer",
  department: "Engineering",
  category: "Software",
  workMode: "REMOTE",
  experience: "2-4 years",
  location: { city: "Bengaluru", state: "Karnataka", country: "India" },
  package: { minCTC: 1200000, maxCTC: 1800000 },
  aboutTheRole: "Build scalable backend APIs",
  roleResponsibilities: ["Design APIs"],
  eligibility: ["B.Tech"],
  requirements: ["Node.js"],
  skills: ["Node.js", "MongoDB"],
  employmentType: "FULL_TIME",
  applicationEndDate: futureDate,
};

const validInternshipPayload = {
  title: "Backend Engineering Intern",
  workMode: "REMOTE",
  numberOfOpenings: 2,
  internshipDuration: "3 Months",
  department: "Engineering",
  category: "Software",
  location: "Bengaluru",
  applicationDeadline: futureDate,
  aboutRole: "Work with backend team",
  rolesAndResponsibilities: "Build REST endpoints",
  requirements: "Node.js basics",
  eligibility: "Final year student",
  skills: ["Node.js"],
  internshipType: "FULL_TIME",
  stipend: { min: 10000, max: 20000 },
};

test("F-27: job Zod schemas strip isPaid, paymentId, and unknown protected fields", () => {
  for (const status of [
    JOB_STATUS.DRAFT,
    JOB_STATUS.PENDING_PAYMENT,
    JOB_STATUS.UNDER_REVIEW,
    JOB_STATUS.PUBLISHED,
  ]) {
    const parsed = createJobSchema.parse({
      ...validJobPayload,
      status,
      plan: "PREMIUM",
      isPaid: true,
      paymentId: "pay_spoofed",
      isManaged: true,
      recruiterId: new mongoose.Types.ObjectId().toString(),
      views: 9999,
    });

    assert.equal("isPaid" in parsed, false);
    assert.equal("paymentId" in parsed, false);
    assert.equal("isManaged" in parsed, false);
    assert.equal("recruiterId" in parsed, false);
    assert.equal("views" in parsed, false);
  }

  const parsedUpdate = updateJobSchema.parse({
    title: "Updated Title",
    status: JOB_STATUS.UNDER_REVIEW,
    isPaid: true,
    paymentId: "pay_spoofed",
    badge: "Managed by Hireshala",
    companyId: new mongoose.Types.ObjectId().toString(),
  });

  assert.equal("isPaid" in parsedUpdate, false);
  assert.equal("paymentId" in parsedUpdate, false);
  assert.equal("badge" in parsedUpdate, false);
  assert.equal("companyId" in parsedUpdate, false);
});

test("F-27: internship Zod schemas strip isPaid, paymentId, and unknown protected fields", () => {
  for (const status of [
    INTERNSHIP_STATUS.DRAFT,
    INTERNSHIP_STATUS.PENDING_PAYMENT,
    INTERNSHIP_STATUS.UNDER_REVIEW,
    INTERNSHIP_STATUS.PUBLISHED,
  ]) {
    const parsed = createInternshipSchema.parse({
      ...validInternshipPayload,
      status,
      plan: "PREMIUM",
      isPaid: true,
      paymentId: "pay_spoofed",
      isManaged: true,
      recruiterId: new mongoose.Types.ObjectId().toString(),
      views: 9999,
    });

    assert.equal("isPaid" in parsed, false);
    assert.equal("paymentId" in parsed, false);
    assert.equal("isManaged" in parsed, false);
    assert.equal("recruiterId" in parsed, false);
    assert.equal("views" in parsed, false);
  }

  const parsedUpdate = updateInternshipSchema.parse({
    title: "Updated Internship",
    status: INTERNSHIP_STATUS.UNDER_REVIEW,
    isPaid: true,
    paymentId: "pay_spoofed",
    badge: "Managed by Hireshala",
    companyId: new mongoose.Types.ObjectId().toString(),
  });

  assert.equal("isPaid" in parsedUpdate, false);
  assert.equal("paymentId" in parsedUpdate, false);
  assert.equal("badge" in parsedUpdate, false);
  assert.equal("companyId" in parsedUpdate, false);
});

test("F-27: createJobService forces unpaid PREMIUM job to PENDING_PAYMENT and strips protected fields", async (t) => {
  const userId = new mongoose.Types.ObjectId();
  const recruiterId = new mongoose.Types.ObjectId();
  const companyId = new mongoose.Types.ObjectId();
  let capturedCreatePayload = null;

  const fullCompany = {
    _id: companyId,
    organizationName: "Acme Corp",
    companyName: "Acme Corp",
    officialEmail: "contact@acme.com",
    contactNumber: "9999999999",
    industry: "Software",
    companySize: "51-200",
    headquartersLocation: "Bengaluru",
    fullAddress: "123 Tech Park, Bengaluru",
  };
  const fullRecruiter = {
    _id: recruiterId,
    userId,
    firstName: "A",
    lastName: "B",
    companyName: "Acme Corp",
    contactNumber: "9999999999",
    whatsappNumber: "9999999999",
    designation: "HR Manager",
    personalEmail: "hr@acme.com",
    companyEmail: "hr@acme.com",
    workLocation: "Bengaluru",
    accountStatus: "ACTIVE",
    isAdminManaged: false,
    isManagedHiringHr: false,
  };

  t.mock.method(Company, "findOne", () => {
    const query = Promise.resolve(fullCompany);
    query.select = () => query;
    query.lean = async () => fullCompany;
    return query;
  });
  t.mock.method(Recruiter, "findOne", () => ({
    select: async () => fullRecruiter,
  }));
  t.mock.method(Job, "countDocuments", async () => 0);
  t.mock.method(Job, "find", () => ({
    sort: () => ({ select: () => ({ lean: async () => [] }) }),
    select: () => ({ lean: async () => [] }),
  }));
  t.mock.method(Job, "findOne", () => ({
    sort: () => ({ select: () => ({ lean: async () => null }) }),
  }));
  t.mock.method(JobCounter, "findOneAndUpdate", async () => ({ seq: 1 }));
  t.mock.method(JobCounter, "updateOne", async () => ({ acknowledged: true }));
  t.mock.method(Job, "create", async (data) => {
    capturedCreatePayload = data;
    return { _id: new mongoose.Types.ObjectId(), ...data };
  });

  const created = await createJobService(
    {
      ...validJobPayload,
      plan: "PREMIUM",
      postingPlan: "PREMIUM",
      status: JOB_STATUS.UNDER_REVIEW,
      isPaid: true,
      paymentId: "pay_fake_123",
      views: 500,
    },
    { id: userId.toString(), role: "recruiter", email: "hr@acme.com" },
  );

  assert.equal(created.status, JOB_STATUS.PENDING_PAYMENT);
  assert.equal(created.isPaid, false);
  assert.equal(capturedCreatePayload.paymentId, null);
  assert.equal("views" in capturedCreatePayload, false);
});

test("F-27: updateJobService blocks PENDING_PAYMENT -> UNDER_REVIEW and strips protected fields", async (t) => {
  const userId = new mongoose.Types.ObjectId();
  const recruiterId = new mongoose.Types.ObjectId();
  const jobId = new mongoose.Types.ObjectId();
  let capturedUpdatePayload = null;

  t.mock.method(Recruiter, "findOne", () => ({
    select: async () => ({
      _id: recruiterId,
      userId,
      personalEmail: "hr@acme.com",
      companyEmail: "hr@acme.com",
      isAdminManaged: false,
      isManagedHiringHr: false,
    }),
  }));
  t.mock.method(Job, "findById", async () => ({
    _id: jobId,
    recruiterId,
    status: JOB_STATUS.PENDING_PAYMENT,
    isPaid: false,
    plan: "PREMIUM",
    postingPlan: "PREMIUM",
  }));
  t.mock.method(Job, "findByIdAndUpdate", (_id, data) => {
    capturedUpdatePayload = data;
    return {
      populate: () => ({
        populate: async () => ({ _id: jobId, ...data }),
      }),
    };
  });

  await assert.rejects(
    () =>
      updateJobService(
        jobId.toString(),
        { status: JOB_STATUS.UNDER_REVIEW, isPaid: true },
        { id: userId.toString(), role: "recruiter", email: "hr@acme.com" },
      ),
    (err) => err.statusCode === 403,
  );

  await updateJobService(
    jobId.toString(),
    {
      title: "Safe Edit",
      isPaid: true,
      paymentId: "pay_fake",
      views: 777,
    },
    { id: userId.toString(), role: "recruiter", email: "hr@acme.com" },
  );

  assert.equal(capturedUpdatePayload.title, "Safe Edit");
  assert.equal("isPaid" in capturedUpdatePayload, false);
  assert.equal("paymentId" in capturedUpdatePayload, false);
  assert.equal("views" in capturedUpdatePayload, false);
});

test("F-27: createInternshipService and updateInternshipService block payment & status bypasses", async (t) => {
  const userId = new mongoose.Types.ObjectId();
  const recruiterId = new mongoose.Types.ObjectId();
  const companyId = new mongoose.Types.ObjectId();
  const internshipId = new mongoose.Types.ObjectId();
  let capturedCreatePayload = null;

  const fullInternshipRecruiter = {
    _id: recruiterId,
    userId,
    firstName: "A",
    lastName: "B",
    companyName: "Acme Corp",
    contactNumber: "9999999999",
    whatsappNumber: "9999999999",
    designation: "HR Manager",
    personalEmail: "hr@acme.com",
    companyEmail: "hr@acme.com",
    workLocation: "Bengaluru",
    accountStatus: "ACTIVE",
    isAdminManaged: false,
    isManagedHiringHr: false,
  };
  const fullInternshipCompany = {
    _id: companyId,
    organizationName: "Acme Corp",
    companyName: "Acme Corp",
    officialEmail: "contact@acme.com",
    contactNumber: "9999999999",
    industry: "Software",
    companySize: "51-200",
    headquartersLocation: "Bengaluru",
    fullAddress: "123 Tech Park, Bengaluru",
  };

  t.mock.method(Recruiter, "findOne", () => {
    const query = Promise.resolve(fullInternshipRecruiter);
    query.select = () => query;
    query.lean = async () => fullInternshipRecruiter;
    return query;
  });
  t.mock.method(Internship, "find", () => ({
    sort: () => ({ select: () => ({ lean: async () => [] }) }),
    select: () => ({ lean: async () => [] }),
  }));
  t.mock.method(Internship, "findOne", () => ({
    sort: () => ({ select: () => ({ lean: async () => null }) }),
  }));
  t.mock.method(InternshipCounter, "findOneAndUpdate", async () => ({ seq: 1 }));
  t.mock.method(InternshipCounter, "updateOne", async () => ({
    acknowledged: true,
  }));
  t.mock.method(Internship, "create", async (data) => {
    capturedCreatePayload = data;
    return { _id: internshipId, ...data };
  });

  const created = await createInternshipService(
    {
      ...validInternshipPayload,
      plan: "PREMIUM",
      postingPlan: "PREMIUM",
      status: INTERNSHIP_STATUS.UNDER_REVIEW,
      isPaid: true,
      paymentId: "pay_fake_456",
      badge: "Managed by Hireshala",
    },
    { id: userId.toString(), role: "recruiter", email: "hr@acme.com" },
    fullInternshipCompany,
  );

  assert.equal(created.status, INTERNSHIP_STATUS.PENDING_PAYMENT);
  assert.equal(created.isPaid, false);
  assert.equal(capturedCreatePayload.paymentId, null);
  assert.equal(capturedCreatePayload.badge, "Posted Directly by Company");

  let setPayload = null;
  t.mock.method(Internship, "findById", async () => ({
    _id: internshipId,
    recruiterId,
    status: INTERNSHIP_STATUS.PENDING_PAYMENT,
    isPaid: false,
    plan: "PREMIUM",
    postingPlan: "PREMIUM",
    set(fields) {
      setPayload = fields;
    },
    async save() {
      return this;
    },
  }));

  await assert.rejects(
    () =>
      updateInternshipService(
        internshipId.toString(),
        { status: INTERNSHIP_STATUS.UNDER_REVIEW, isPaid: true },
        userId.toString(),
      ),
    (err) => err.statusCode === 403,
  );

  await updateInternshipService(
    internshipId.toString(),
    {
      title: "Updated Intern Title",
      isPaid: true,
      paymentId: "pay_fake_456",
      views: 888,
    },
    userId.toString(),
  );

  assert.equal(setPayload.title, "Updated Intern Title");
  assert.equal("isPaid" in setPayload, false);
  assert.equal("paymentId" in setPayload, false);
  assert.equal("views" in setPayload, false);
});
