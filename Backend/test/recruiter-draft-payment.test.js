import test, { afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";
process.env.RAZORPAY_KEY_ID = "rzp_test_unit_key";
process.env.RAZORPAY_KEY_SECRET = "rzp_test_unit_secret";

const { default: Job, JOB_STATUS } = await import("../src/modules/job/models/job.model.js");
const { default: Internship, INTERNSHIP_STATUS } = await import(
  "../src/modules/internship/models/internship.model.js"
);
const { default: InternshipCounter } = await import(
  "../src/modules/internship/models/internshipCounter.model.js"
);
const { default: SavedInternship } = await import(
  "../src/modules/internship/models/saved-internship.model.js"
);
const { default: InternshipReport } = await import(
  "../src/modules/internship/models/internship-report.model.js"
);
const { default: InternshipEvent } = await import(
  "../src/modules/internship/models/internship-event.model.js"
);
const { default: Recruiter } = await import("../src/modules/recruiter/models/recruiter.model.js");
const { default: Application } = await import(
  "../src/modules/application/models/application.model.js"
);
const { default: PricingModel } = await import(
  "../src/modules/admin/content-management/models/pricing-model.model.js"
);
const { default: paymentService } = await import(
  "../src/modules/payment/services/payment.service.js"
);
const { default: paymentRepository } = await import(
  "../src/modules/payment/repositories/payment.repository.js"
);
const { default: recruiterPaymentService } = await import(
  "../src/modules/recruiter/services/recruiterPayment.service.js"
);
const { createJobSchema, updateJobSchema } = await import(
  "../src/modules/job/validations/job.validation.js"
);
const { findRecruiterPostedJobs } = await import(
  "../src/modules/job/repositories/job.repository.js"
);
const {
  createInternshipSchema,
  updateInternshipSchema,
} = await import("../src/modules/internship/validations/internship.validation.js");
const { getRecruiterInternships } = await import(
  "../src/modules/internship/repositories/internship.repository.js"
);
const { createInternshipService, deleteInternshipService } = await import(
  "../src/modules/internship/services/internship.service.js"
);

const oid = () => new mongoose.Types.ObjectId();

const chainQuery = (rows) => {
  const calls = { select: null, filter: null };
  const q = {
    sort: () => q,
    skip: () => q,
    limit: () => q,
    select: (val) => {
      calls.select = val;
      return q;
    },
    populate: () => q,
    lean: async () => rows,
  };
  return { q, calls };
};

afterEach(() => {
  mock.restoreAll();
});

test("Job draft validation persists all 7 required fields and allows clearing optional text on update", () => {
  const draftCreate = createJobSchema.safeParse({
    title: "Platform Engineer",
    status: "DRAFT",
    aboutTheRole: "<p>Build core platform APIs</p>",
    roleResponsibilities: ["<ul><li>Own services</li></ul>"],
    skills: ["Node.js", "MongoDB"],
    eligibility: ["B.Tech CS with 2+ years"],
    employeeBenefits: ["healthInsurance", "workFromHome"],
    additionalEmployeeBenefits: "Annual learning budget",
    additionalInfo: "2 interview rounds",
  });

  assert.equal(draftCreate.success, true);
  assert.equal(draftCreate.data.aboutTheRole, "<p>Build core platform APIs</p>");
  assert.deepEqual(draftCreate.data.roleResponsibilities, ["<ul><li>Own services</li></ul>"]);
  assert.deepEqual(draftCreate.data.skills, ["Node.js", "MongoDB"]);
  assert.deepEqual(draftCreate.data.eligibility, ["B.Tech CS with 2+ years"]);
  assert.deepEqual(draftCreate.data.employeeBenefits, ["healthInsurance", "workFromHome"]);
  assert.equal(draftCreate.data.additionalEmployeeBenefits, "Annual learning budget");
  assert.equal(draftCreate.data.additionalInfo, "2 interview rounds");

  const draftUpdateCleared = updateJobSchema.safeParse({
    status: "DRAFT",
    aboutTheRole: "",
    roleResponsibilities: [],
    eligibility: [],
    skills: [],
    additionalEmployeeBenefits: "",
    additionalInfo: "",
  });

  assert.equal(draftUpdateCleared.success, true);
  assert.equal(draftUpdateCleared.data.additionalEmployeeBenefits, "");
  assert.equal(draftUpdateCleared.data.additionalInfo, "");
  assert.deepEqual(draftUpdateCleared.data.skills, []);
});

test("findRecruiterPostedJobs selects all draft fields and includes PENDING_PAYMENT", async () => {
  const { q, calls } = chainQuery([]);
  const findMock = mock.method(Job, "find", (filter) => {
    calls.filter = filter;
    return q;
  });
  mock.method(Application, "aggregate", async () => []);

  await findRecruiterPostedJobs(oid());

  assert.equal(findMock.mock.callCount(), 1);
  assert.ok(calls.filter.status.$in.includes(JOB_STATUS.PENDING_PAYMENT));
  for (const field of [
    "aboutTheRole",
    "roleResponsibilities",
    "skills",
    "eligibility",
    "employeeBenefits",
    "additionalEmployeeBenefits",
    "additionalInfo",
    "employmentType",
    "department",
    "applicationEndDate",
    "postingPlan",
  ]) {
    assert.ok(calls.select.includes(field), `Expected select to include ${field}`);
  }
});

test("Internship draft validation persists all 7 required fields and allows clearing optional text on update", () => {
  const draftCreate = createInternshipSchema.safeParse({
    title: "Frontend Intern",
    status: "DRAFT",
    aboutRole: "<p>Work on React UI</p>",
    rolesAndResponsibilities: ["<p>Build UI</p>"].join("\n"),
    skills: ["React", "TypeScript"],
    eligibility: "Final year CS students",
    perks: ["Internship Certificate", "Mentorship"],
    additionalPerks: "Free lunch and travel pass",
    additionalInfo: "Flexible start date",
    applicationDeadline: null,
  });

  assert.equal(draftCreate.success, true);
  assert.equal(draftCreate.data.applicationDeadline, null);
  assert.equal(draftCreate.data.aboutRole, "<p>Work on React UI</p>");
  assert.equal(draftCreate.data.rolesAndResponsibilities, "<p>Build UI</p>");
  assert.deepEqual(draftCreate.data.skills, ["React", "TypeScript"]);
  assert.equal(draftCreate.data.eligibility, "Final year CS students");
  assert.deepEqual(draftCreate.data.perks, ["Internship Certificate", "Mentorship"]);
  assert.equal(draftCreate.data.additionalPerks, "Free lunch and travel pass");
  assert.equal(draftCreate.data.additionalInfo, "Flexible start date");

  const draftUpdateCleared = updateInternshipSchema.safeParse({
    status: "DRAFT",
    aboutRole: "",
    rolesAndResponsibilities: "",
    eligibility: "",
    skills: [],
    additionalPerks: "",
    additionalInfo: "",
  });

  assert.equal(draftUpdateCleared.success, true);
  assert.equal(draftUpdateCleared.data.additionalPerks, "");
  assert.equal(draftUpdateCleared.data.additionalInfo, "");
});

test("createInternshipService resolves starter plan cleanly without ReferenceError", async () => {
  const recruiterId = oid();
  const companyId = oid();
  let savedPayload = null;

  mock.method(Recruiter, "findOne", () => ({
    select: async () => ({
      _id: recruiterId,
      firstName: "Asha",
      lastName: "Rao",
      companyName: "Acme Corp",
      personalEmail: "asha@acme.com",
      contactNumber: "9876543210",
      whatsappNumber: "9876543210",
      designation: "HR Lead",
      workLocation: "Pune",
      isAdminManaged: false,
    }),
  }));
  mock.method(Internship, "find", () => ({
    select: () => ({ lean: async () => [] }),
  }));
  mock.method(InternshipCounter, "updateOne", async () => ({ acknowledged: true }));
  let seq = 0;
  mock.method(InternshipCounter, "findOneAndUpdate", async () => ({ sequence: ++seq }));
  mock.method(Internship, "create", async (doc) => {
    savedPayload = doc;
    return { _id: oid(), ...doc };
  });

  const company = {
    _id: companyId,
    organizationName: "Acme Corp",
    officialEmail: "hr@acme.com",
    contactNumber: "9876543210",
    industry: "Tech",
    companySize: "51-200",
    headquartersLocation: "Pune",
    fullAddress: "Pune, MH",
  };

  const draftCreated = await createInternshipService(
    {
      title: "Draft Intern",
      status: INTERNSHIP_STATUS.DRAFT,
      aboutRole: "Learn backend",
      additionalPerks: "Snacks",
      additionalInfo: "Remote friendly",
    },
    { id: String(oid()), role: "recruiter", email: "asha@acme.com" },
    company
  );

  assert.equal(draftCreated.status, INTERNSHIP_STATUS.DRAFT);
  assert.equal(savedPayload.plan, "FREE");
  assert.equal(savedPayload.additionalPerks, "Snacks");

  const premiumCreated = await createInternshipService(
    {
      title: "Premium Intern",
      status: INTERNSHIP_STATUS.PENDING_PAYMENT,
      postingPlan: "premium",
      plan: "PREMIUM",
      aboutRole: "Lead project",
    },
    { id: String(oid()), role: "recruiter", email: "asha@acme.com" },
    company
  );

  assert.equal(premiumCreated.status, INTERNSHIP_STATUS.PENDING_PAYMENT);
  assert.equal(savedPayload.plan, "PREMIUM");
  assert.equal(savedPayload.isPaid, false);
});

test("getRecruiterInternships selects detail fields and includes PENDING_PAYMENT", async () => {
  const { q, calls } = chainQuery([]);
  mock.method(Internship, "find", (filter) => {
    calls.filter = filter;
    return q;
  });
  mock.method(Application, "aggregate", async () => []);

  await getRecruiterInternships(oid());

  assert.ok(calls.filter.status.$in.includes(INTERNSHIP_STATUS.PENDING_PAYMENT));
  for (const field of [
    "aboutRole",
    "rolesAndResponsibilities",
    "eligibility",
    "skills",
    "perks",
    "additionalPerks",
    "additionalInfo",
    "postingPlan",
  ]) {
    assert.ok(calls.select.includes(field), `Expected select to include ${field}`);
  }
});

test("deleteInternshipService deletes an owned internship draft by its MongoDB _id", async () => {
  const recruiterId = oid();
  const userId = oid();
  const internshipId = String(oid());

  mock.method(Internship, "findById", async (id) => ({
    _id: id,
    recruiterId,
    status: INTERNSHIP_STATUS.DRAFT,
  }));
  mock.method(Recruiter, "findOne", () => ({
    select: async () => ({ _id: recruiterId, userId, deletedOpportunities: [] }),
  }));
  mock.method(Recruiter, "updateOne", async () => ({ modifiedCount: 1 }));
  mock.method(Application, "countDocuments", async () => 0);
  mock.method(SavedInternship, "deleteMany", async () => ({ deletedCount: 0 }));
  mock.method(InternshipReport, "deleteMany", async () => ({ deletedCount: 0 }));
  mock.method(InternshipEvent, "deleteMany", async () => ({ deletedCount: 0 }));
  let deletedId = null;
  mock.method(Internship, "findByIdAndUpdate", async (id, update) => {
    deletedId = id;
    return { _id: id, ...update.$set };
  });

  const deleted = await deleteInternshipService(internshipId, {
    id: String(userId),
    role: "recruiter",
  });

  assert.equal(deletedId, internshipId);
  assert.equal(deleted._id, internshipId);
  assert.equal(deleted.status, INTERNSHIP_STATUS.DELETED);
  assert.equal(deleted.isDeleted, true);
  assert.equal(deleted.deletedByRole, "RECRUITER");
});

test("recruiterPaymentService.createPaymentOrder supports ObjectId and custom jobId (HSPJ70) without CastError", async () => {
  const userId = oid();
  const recruiterId = oid();
  const jobObjectId = oid();

  const jobDoc = {
    _id: jobObjectId,
    jobId: "HSPJ70",
    recruiterId,
    title: "Senior Engineer",
    status: JOB_STATUS.PENDING_PAYMENT,
    isPaid: false,
  };

  mock.method(Recruiter, "findOne", () => ({
    select: async () => ({ _id: recruiterId, personalEmail: "hr@acme.com" }),
  }));
  mock.method(PricingModel, "findOne", () => ({
    lean: async () => ({ key: "PAID_JOB_POST", price: 2999, currency: "INR", isActive: true }),
  }));

  const findByIdMock = mock.method(Job, "findById", async (id) =>
    String(id) === String(jobObjectId) ? jobDoc : null
  );
  const findOneMock = mock.method(Job, "findOne", async (query) =>
    query?.jobId === "HSPJ70" ? jobDoc : null
  );

  const capturedRefs = [];
  mock.method(paymentService, "createPaymentOrder", async (args) => {
    capturedRefs.push(args.referenceId);
    return {
      id: "order_test_123",
      amount: args.amount * 100,
      currency: "INR",
    };
  });

  // 1. Lookup by ObjectId
  const orderByObjectId = await recruiterPaymentService.createPaymentOrder({
    userId,
    opportunityType: "job",
    opportunityId: String(jobObjectId),
  });
  assert.equal(orderByObjectId.id, "order_test_123");
  assert.equal(String(orderByObjectId.opportunityId), String(jobObjectId));

  // 2. Lookup by custom jobId ("HSPJ70") without throwing CastError
  const orderByCustomId = await recruiterPaymentService.createPaymentOrder({
    userId,
    opportunityType: "job",
    opportunityId: "HSPJ70",
  });
  assert.equal(orderByCustomId.id, "order_test_123");
  assert.equal(String(orderByCustomId.opportunityId), String(jobObjectId));

  assert.equal(findByIdMock.mock.callCount(), 1);
  assert.equal(findOneMock.mock.callCount(), 1);
  assert.deepEqual(capturedRefs.map(String), [String(jobObjectId), String(jobObjectId)]);

  // 3. Invalid non-ObjectId internship ID returns clean 404 ApiError without CastError
  await assert.rejects(
    () =>
      recruiterPaymentService.createPaymentOrder({
        userId,
        opportunityType: "internship",
        opportunityId: "INVALID_ID",
      }),
    (err) => err.statusCode === 404 && /Internship opportunity not found/i.test(err.message)
  );
});

test("recruiterPaymentService.verifyPayment only transitions unpaid posting after verified payment", async () => {
  const userId = oid();
  const recruiterId = oid();
  const jobObjectId = oid();
  const paymentDocId = oid();

  const makeJob = () => ({
    _id: jobObjectId,
    jobId: "HSPJ70",
    recruiterId,
    status: JOB_STATUS.PENDING_PAYMENT,
    isPaid: false,
    plan: "FREE",
    postingPlan: "free",
    isActive: false,
    saveCalled: false,
    async save() {
      this.saveCalled = true;
      return this;
    },
  });

  mock.method(Recruiter, "findOne", () => ({
    select: async () => ({ _id: recruiterId, personalEmail: "hr@acme.com" }),
  }));

  // Failed signature verification must NOT mark job as paid/published
  const unpaidJob = makeJob();
  mock.method(Job, "findById", async () => unpaidJob);
  mock.method(paymentRepository, "findPaymentByOrderId", async () => ({
    _id: paymentDocId,
    userId,
    moduleType: "RecruiterPosting",
    referenceId: jobObjectId,
    paymentStatus: "PENDING",
    razorpayOrderId: "order_live_1",
  }));
  const failUpdate = mock.method(paymentRepository, "updatePaymentStatus", async () => ({
    _id: paymentDocId,
    paymentStatus: "FAILED",
  }));

  await assert.rejects(
    () =>
      recruiterPaymentService.verifyPayment({
        userId,
        opportunityType: "job",
        opportunityId: String(jobObjectId),
        razorpay_order_id: "order_live_1",
        razorpay_payment_id: "pay_live_1",
        razorpay_signature: "bad_sig",
      }),
    /Invalid payment signature/
  );
  assert.equal(failUpdate.mock.callCount(), 1);
  assert.equal(unpaidJob.saveCalled, false);
  assert.equal(unpaidJob.isPaid, false);
  assert.equal(unpaidJob.status, JOB_STATUS.PENDING_PAYMENT);

  // Successful verification marks isPaid=true and submits for review
  mock.method(paymentService, "verifyPayment", async () => ({
    _id: paymentDocId,
    paymentStatus: "SUCCESS",
  }));

  const verifyResult = await recruiterPaymentService.verifyPayment({
    userId,
    opportunityType: "job",
    opportunityId: String(jobObjectId),
    razorpay_order_id: "order_live_1",
    razorpay_payment_id: "pay_live_1",
    razorpay_signature: "valid_sig",
  });

  assert.equal(verifyResult.success, true);
  assert.equal(verifyResult.isPaid, true);
  assert.equal(verifyResult.status, JOB_STATUS.UNDER_REVIEW);
  assert.equal(unpaidJob.saveCalled, true);
  assert.equal(String(unpaidJob.paymentId), String(paymentDocId));
});

test("recruiterPaymentService.verifyPayment blocks cross-opportunity, cross-user, cross-module, and replay abuse", async () => {
  const userId = oid();
  const otherUserId = oid();
  const recruiterId = oid();
  const paidJobId = oid();
  const secondUnpaidJobId = oid();
  const paymentDocId = oid();

  const makeJob = (id, isPaid = false, linkedPaymentId = null) => ({
    _id: id,
    recruiterId,
    status: isPaid ? JOB_STATUS.UNDER_REVIEW : JOB_STATUS.PENDING_PAYMENT,
    isPaid,
    plan: isPaid ? "PREMIUM" : "FREE",
    postingPlan: isPaid ? "PREMIUM" : "free",
    paymentId: linkedPaymentId,
    isActive: isPaid,
    saveCalled: false,
    async save() {
      this.saveCalled = true;
      return this;
    },
  });

  mock.method(Recruiter, "findOne", () => ({
    select: async () => ({ _id: recruiterId, personalEmail: "hr@acme.com" }),
  }));

  const verifyServiceSpy = mock.method(paymentService, "verifyPayment", async () => ({
    _id: paymentDocId,
    paymentStatus: "SUCCESS",
  }));

  // 1. Cross-opportunity replay: Job A's order must NOT mark Job B paid
  const secondJob = makeJob(secondUnpaidJobId, false);
  mock.method(Job, "findById", async () => secondJob);
  mock.method(paymentRepository, "findPaymentByOrderId", async () => ({
    _id: paymentDocId,
    userId,
    moduleType: "RecruiterPosting",
    referenceId: paidJobId,
    paymentStatus: "SUCCESS",
    razorpayOrderId: "order_paid_job_a",
    razorpayPaymentId: "pay_job_a",
  }));

  await assert.rejects(
    () =>
      recruiterPaymentService.verifyPayment({
        userId,
        opportunityType: "job",
        opportunityId: String(secondUnpaidJobId),
        razorpay_order_id: "order_paid_job_a",
        razorpay_payment_id: "pay_job_a",
        razorpay_signature: "sig_job_a",
      }),
    (err) => err.statusCode === 400 && err.code === "PAYMENT_REFERENCE_MISMATCH"
  );
  assert.equal(secondJob.isPaid, false);
  assert.equal(secondJob.saveCalled, false);
  assert.equal(verifyServiceSpy.mock.callCount(), 0);

  // 2. Cross-user replay -> 403 PAYMENT_OWNERSHIP_MISMATCH
  mock.method(paymentRepository, "findPaymentByOrderId", async () => ({
    _id: paymentDocId,
    userId: otherUserId,
    moduleType: "RecruiterPosting",
    referenceId: secondUnpaidJobId,
    paymentStatus: "PENDING",
    razorpayOrderId: "order_other_user",
  }));

  await assert.rejects(
    () =>
      recruiterPaymentService.verifyPayment({
        userId,
        opportunityType: "job",
        opportunityId: String(secondUnpaidJobId),
        razorpay_order_id: "order_other_user",
        razorpay_payment_id: "pay_other",
        razorpay_signature: "sig_other",
      }),
    (err) => err.statusCode === 403 && err.code === "PAYMENT_OWNERSHIP_MISMATCH"
  );

  // 3. Wrong moduleType replay -> 400 PAYMENT_MODULE_MISMATCH
  mock.method(paymentRepository, "findPaymentByOrderId", async () => ({
    _id: paymentDocId,
    userId,
    moduleType: "InternshipProgram",
    referenceId: secondUnpaidJobId,
    paymentStatus: "SUCCESS",
    razorpayOrderId: "order_wrong_mod",
  }));

  await assert.rejects(
    () =>
      recruiterPaymentService.verifyPayment({
        userId,
        opportunityType: "job",
        opportunityId: String(secondUnpaidJobId),
        razorpay_order_id: "order_wrong_mod",
        razorpay_payment_id: "pay_mod",
        razorpay_signature: "sig_mod",
      }),
    (err) => err.statusCode === 400 && err.code === "PAYMENT_MODULE_MISMATCH"
  );

  // 4. Safe idempotent retry on the SAME already-paid listing succeeds without re-saving
  const paidJobA = makeJob(paidJobId, true, paymentDocId);
  mock.method(Job, "findById", async () => paidJobA);
  mock.method(paymentRepository, "findPaymentByOrderId", async () => ({
    _id: paymentDocId,
    userId,
    moduleType: "RecruiterPosting",
    referenceId: paidJobId,
    paymentStatus: "SUCCESS",
    razorpayOrderId: "order_paid_job_a",
    razorpayPaymentId: "pay_job_a",
  }));

  const idempotentRes = await recruiterPaymentService.verifyPayment({
    userId,
    opportunityType: "job",
    opportunityId: String(paidJobId),
    razorpay_order_id: "order_paid_job_a",
    razorpay_payment_id: "pay_job_a",
    razorpay_signature: "sig_job_a",
  });
  assert.equal(idempotentRes.success, true);
  assert.equal(idempotentRes.alreadyVerified, true);
  assert.equal(paidJobA.saveCalled, false);
});
