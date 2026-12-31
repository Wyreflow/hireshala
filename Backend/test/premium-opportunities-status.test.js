import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { default: Job, JOB_STATUS } = await import(
  "../src/modules/job/models/job.model.js"
);
const { default: Internship, INTERNSHIP_STATUS } = await import(
  "../src/modules/internship/models/internship.model.js"
);
const { default: Recruiter } = await import(
  "../src/modules/recruiter/models/recruiter.model.js"
);
const { default: router } = await import(
  "../src/modules/admin/premium-opportunities/premium-opportunities.routes.js"
);
const { updatePremiumOpportunityStatusService } = await import(
  "../src/modules/admin/premium-opportunities/premium-opportunities.service.js"
);
const { updateJobService } = await import(
  "../src/modules/job/services/job.service.js"
);
const { updateInternshipService } = await import(
  "../src/modules/internship/services/internship.service.js"
);

const futureDate = () => {
  const d = new Date();
  d.setDate(d.getDate() + 15);
  return d;
};

test("PATCH /admin/premium-opportunities/:type/:id/status route validates status values", () => {
  const patchLayer = router.stack.find(
    (entry) => entry.route?.path === "/:type/:id/status" && entry.route.methods?.patch
  );
  assert.ok(patchLayer, "expected PATCH /:type/:id/status route");

  const validationMiddleware = patchLayer.route.stack[0].handle;

  let invalidErr = null;
  validationMiddleware({ body: { status: "UNKNOWN" } }, {}, (err) => {
    invalidErr = err;
  });
  assert.equal(invalidErr?.statusCode, 400);

  const validReq = { body: { status: "inactive" } };
  let validErr = null;
  validationMiddleware(validReq, {}, (err) => {
    validErr = err;
  });
  assert.equal(validErr, undefined);
  assert.equal(validReq.validatedBody.status, "Inactive");
});

test("updatePremiumOpportunityStatusService toggles job and internship between Active and Inactive", async () => {
  const origJobFindById = Job.findById;
  const origJobFindByIdAndUpdate = Job.findByIdAndUpdate;
  const origInternFindOne = Internship.findOne;
  const origInternFindOneAndUpdate = Internship.findOneAndUpdate;
  const origRecruiterFindById = Recruiter.findById;

  try {
    const jobId = new mongoose.Types.ObjectId();
    const internId = new mongoose.Types.ObjectId();
    const recruiterId = new mongoose.Types.ObjectId();
    const deadline = futureDate();

    let jobStatus = JOB_STATUS.PUBLISHED;
    let internStatus = INTERNSHIP_STATUS.CLOSED;

    Recruiter.findById = async () => ({
      _id: recruiterId,
      accountStatus: "approved",
    });

    Job.findById = () => ({
      populate: () => ({
        lean: async () => ({
          _id: jobId,
          title: "Premium Job",
          status: jobStatus,
          applicationEndDate: deadline,
          recruiterId,
        }),
      }),
      then: (resolve, reject) =>
        Promise.resolve({
          _id: jobId,
          title: "Premium Job",
          status: jobStatus,
          applicationEndDate: deadline,
          recruiterId,
        }).then(resolve, reject),
    });

    Job.findByIdAndUpdate = (_id, update) => {
      jobStatus = update.status;
      const doc = {
        _id: jobId,
        title: "Premium Job",
        status: jobStatus,
        applicationEndDate: deadline,
        recruiterId,
        toObject() {
          return this;
        },
      };
      const chain = {
        populate: () => chain,
        then: (resolve, reject) => Promise.resolve(doc).then(resolve, reject),
      };
      return chain;
    };

    const inactivatedJob = await updatePremiumOpportunityStatusService({
      type: "Job",
      id: jobId.toString(),
      status: "Inactive",
      adminUserId: new mongoose.Types.ObjectId().toString(),
    });
    assert.equal(inactivatedJob.status, "Inactive");
    assert.equal(inactivatedJob.rawStatus, JOB_STATUS.CLOSED);

    const reactivatedJob = await updatePremiumOpportunityStatusService({
      type: "job",
      id: jobId.toString(),
      status: "Active",
      adminUserId: new mongoose.Types.ObjectId().toString(),
    });
    assert.equal(reactivatedJob.status, "Active");
    assert.equal(reactivatedJob.rawStatus, JOB_STATUS.PUBLISHED);

    const makeInternChain = (getDoc) => {
      const chain = {
        populate: () => chain,
        select: () => chain,
        lean: async () => getDoc(),
        then: (resolve, reject) => Promise.resolve(getDoc()).then(resolve, reject),
      };
      return chain;
    };

    Internship.findOne = () =>
      makeInternChain(() => ({
        _id: internId,
        title: "Premium Intern",
        status: internStatus,
        applicationDeadline: deadline,
        recruiterId,
      }));

    Internship.findOneAndUpdate = (_filter, update) => {
      internStatus = update.$set?.status || update.status;
      return makeInternChain(() => ({
        _id: internId,
        title: "Premium Intern",
        status: internStatus,
        applicationDeadline: deadline,
        recruiterId,
      }));
    };

    const activatedIntern = await updatePremiumOpportunityStatusService({
      type: "Internship",
      id: internId.toString(),
      status: "Active",
      adminUserId: new mongoose.Types.ObjectId().toString(),
    });
    assert.equal(activatedIntern.status, "Active");
    assert.equal(activatedIntern.rawStatus, INTERNSHIP_STATUS.PUBLISHED);

    const inactivatedIntern = await updatePremiumOpportunityStatusService({
      type: "internship",
      id: internId.toString(),
      status: "Inactive",
      adminUserId: new mongoose.Types.ObjectId().toString(),
    });
    assert.equal(inactivatedIntern.status, "Inactive");
    assert.equal(inactivatedIntern.rawStatus, INTERNSHIP_STATUS.CLOSED);
  } finally {
    Job.findById = origJobFindById;
    Job.findByIdAndUpdate = origJobFindByIdAndUpdate;
    Internship.findOne = origInternFindOne;
    Internship.findOneAndUpdate = origInternFindOneAndUpdate;
    Recruiter.findById = origRecruiterFindById;
  }
});

test("managed HR recruiter can reopen a CLOSED job and internship to PUBLISHED", async () => {
  const origRecruiterFindOne = Recruiter.findOne;
  const origJobFindById = Job.findById;
  const origJobFindByIdAndUpdate = Job.findByIdAndUpdate;
  const origInternFindById = Internship.findById;

  try {
    const recruiterId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();
    const jobId = new mongoose.Types.ObjectId();
    const internId = new mongoose.Types.ObjectId();
    const deadline = futureDate();

    Recruiter.findOne = () => ({
      select: async () => ({
        _id: recruiterId,
        userId,
        isAdminManaged: true,
        isManagedHiringHr: true,
        managedHiringHrId: "HSMR-10",
        personalEmail: "hr@hireshala.com",
      }),
      then: (resolve, reject) =>
        Promise.resolve({
          _id: recruiterId,
          userId,
          isAdminManaged: true,
          isManagedHiringHr: true,
          managedHiringHrId: "HSMR-10",
          personalEmail: "hr@hireshala.com",
        }).then(resolve, reject),
    });

    Job.findById = async () => ({
      _id: jobId,
      recruiterId,
      title: "Managed Job",
      status: JOB_STATUS.CLOSED,
      publishedAt: null,
      applicationEndDate: deadline,
    });

    let jobUpdatePayload = null;
    Job.findByIdAndUpdate = (_id, update) => {
      jobUpdatePayload = update;
      const doc = {
        _id: jobId,
        recruiterId,
        title: "Managed Job",
        ...update,
        toObject() {
          return this;
        },
      };
      const chain = {
        populate: () => chain,
        then: (resolve, reject) => Promise.resolve(doc).then(resolve, reject),
      };
      return chain;
    };

    const reopenedJob = await updateJobService(
      jobId.toString(),
      { status: JOB_STATUS.PUBLISHED },
      { id: userId.toString(), email: "hr@hireshala.com", role: "recruiter" }
    );
    assert.equal(reopenedJob.status, JOB_STATUS.PUBLISHED);
    assert.ok(jobUpdatePayload.publishedAt instanceof Date);

    const mockInternshipDoc = {
      _id: internId,
      recruiterId,
      title: "Managed Intern",
      status: INTERNSHIP_STATUS.CLOSED,
      isActive: false,
      publishedAt: null,
      applicationDeadline: deadline,
      set(fields) {
        Object.assign(this, fields);
      },
      async save() {
        return this;
      },
    };
    Internship.findById = async () => mockInternshipDoc;

    const reopenedIntern = await updateInternshipService(
      internId.toString(),
      { status: INTERNSHIP_STATUS.PUBLISHED },
      userId.toString()
    );
    assert.equal(reopenedIntern.status, INTERNSHIP_STATUS.PUBLISHED);
    assert.equal(reopenedIntern.isActive, true);
    assert.ok(reopenedIntern.publishedAt instanceof Date);
  } finally {
    Recruiter.findOne = origRecruiterFindOne;
    Job.findById = origJobFindById;
    Job.findByIdAndUpdate = origJobFindByIdAndUpdate;
    Internship.findById = origInternFindById;
  }
});
