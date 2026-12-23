import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { default: Job } = await import("../src/modules/job/models/job.model.js");
const { default: Internship } = await import(
  "../src/modules/internship/models/internship.model.js"
);
const { default: Application } = await import(
  "../src/modules/application/models/application.model.js"
);
const { default: Interview } = await import(
  "../src/modules/interview/models/interview.model.js"
);
const {
  getPremiumOpportunitiesService,
  deletePremiumOpportunityService,
} = await import(
  "../src/modules/admin/premium-opportunities/premium-opportunities.service.js"
);
const { default: Recruiter } = await import(
  "../src/modules/recruiter/models/recruiter.model.js"
);
const { default: User } = await import(
  "../src/modules/auth/models/user.model.js"
);
const { default: Company } = await import(
  "../src/modules/company/models/company.model.js"
);
const { deleteManagedHrAccount } = await import(
  "../src/modules/admin/recruiter-management/repositories/managed-hr-management.repository.js"
);
const { default: router } = await import(
  "../src/modules/admin/premium-opportunities/premium-opportunities.routes.js"
);

const mockFindChain = (docs) => ({
  select() {
    return this;
  },
  populate() {
    return this;
  },
  lean: async () => docs,
});

test("getPremiumOpportunitiesService excludes soft-deleted jobs and internships", async () => {
  const origJobFind = Job.find;
  const origInternFind = Internship.find;
  const origAppAgg = Application.aggregate;
  const origIntAgg = Interview.aggregate;

  try {
    const activeJobId = new mongoose.Types.ObjectId();
    const deletedJobId = new mongoose.Types.ObjectId();
    const deletedInternId = new mongoose.Types.ObjectId();

    Job.find = () =>
      mockFindChain([
        {
          _id: activeJobId,
          title: "Active Premium Job",
          status: "PUBLISHED",
          isDeleted: false,
          isManaged: true,
          recruiterId: { firstName: "Asha", lastName: "HR", isManagedHiringHr: true },
          createdAt: new Date("2026-12-01"),
        },
        {
          _id: deletedJobId,
          title: "Deleted Premium Job",
          status: "DELETED",
          isDeleted: true,
          isManaged: true,
          recruiterId: { firstName: "Asha", lastName: "HR", isManagedHiringHr: true },
          createdAt: new Date("2026-12-02"),
        },
      ]);

    Internship.find = () =>
      mockFindChain([
        {
          _id: deletedInternId,
          title: "Deleted Premium Intern",
          status: "DELETED",
          isDeleted: true,
          isManaged: true,
          recruiterId: { firstName: "Asha", lastName: "HR", isManagedHiringHr: true },
          createdAt: new Date("2026-12-03"),
        },
      ]);

    Application.aggregate = async () => [];
    Interview.aggregate = async () => [];

    const result = await getPremiumOpportunitiesService({});
    assert.equal(result.opportunities.length, 1);
    assert.equal(result.opportunities[0].profile, "Active Premium Job");
    assert.equal(result.stats.totalOpportunities, 1);
  } finally {
    Job.find = origJobFind;
    Internship.find = origInternFind;
    Application.aggregate = origAppAgg;
    Interview.aggregate = origIntAgg;
  }
});

test("deletePremiumOpportunityService validates id and type", async () => {
  await assert.rejects(
    () =>
      deletePremiumOpportunityService({
        type: "Job",
        id: "not-an-object-id",
        reason: "Invalid details",
      }),
    (err) => err?.statusCode === 400
  );

  await assert.rejects(
    () =>
      deletePremiumOpportunityService({
        type: "Course",
        id: new mongoose.Types.ObjectId().toString(),
        reason: "Invalid type",
      }),
    (err) => err?.statusCode === 400
  );
});

test("DELETE /admin/premium-opportunities/:type/:id route validates reason length", () => {
  const deleteLayer = router.stack.find(
    (entry) => entry.route?.path === "/:type/:id" && entry.route.methods?.delete
  );
  assert.ok(deleteLayer, "expected DELETE /:type/:id route");

  const validationMiddleware = deleteLayer.route.stack[0].handle;
  let capturedErr = null;
  validationMiddleware(
    { body: { reason: "abc" } },
    {},
    (err) => {
      capturedErr = err;
    }
  );
  assert.equal(capturedErr?.statusCode, 400);
});

test("deleteManagedHrAccount soft-deletes all jobs and internships posted by the deleted HR", async () => {
  const origRecruiterFindById = Recruiter.findById;
  const origRecruiterFindByIdAndDelete = Recruiter.findByIdAndDelete;
  const origUserFindByIdAndDelete = User.findByIdAndDelete;
  const origUserFindOneAndDelete = User.findOneAndDelete;
  const origCompanyDeleteMany = Company.deleteMany;
  const origJobFind = Job.find;
  const origJobUpdateMany = Job.updateMany;
  const origInternFind = Internship.find;
  const origInternUpdateMany = Internship.updateMany;

  try {
    const recruiterId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();
    const jobId = new mongoose.Types.ObjectId();
    const internId = new mongoose.Types.ObjectId();

    Recruiter.findById = async () => ({
      _id: recruiterId,
      userId,
      personalEmail: "hr-del@company.com",
    });
    Recruiter.findByIdAndDelete = async () => ({ _id: recruiterId });
    User.findByIdAndDelete = async () => ({ _id: userId });
    User.findOneAndDelete = async () => null;
    Company.deleteMany = async () => ({ deletedCount: 1 });

    Job.find = () => ({
      select: () => ({ lean: async () => [{ _id: jobId }] }),
    });
    Internship.find = () => ({
      select: () => ({ lean: async () => [{ _id: internId }] }),
    });

    let jobUpdateCall = null;
    let internUpdateCall = null;
    Job.updateMany = async (filter, update) => {
      jobUpdateCall = { filter, update };
      return { modifiedCount: 1 };
    };
    Internship.updateMany = async (filter, update) => {
      internUpdateCall = { filter, update };
      return { modifiedCount: 1 };
    };

    const result = await deleteManagedHrAccount(recruiterId.toString());
    assert.equal(result.success, true);
    assert.deepEqual(jobUpdateCall.filter, { _id: { $in: [jobId] } });
    assert.equal(jobUpdateCall.update.$set.status, "DELETED");
    assert.equal(jobUpdateCall.update.$set.isDeleted, true);
    assert.equal(jobUpdateCall.update.$set.publishedAt, null);
    assert.equal(jobUpdateCall.update.$set.deletedByRole, "ADMIN");

    assert.deepEqual(internUpdateCall.filter, { _id: { $in: [internId] } });
    assert.equal(internUpdateCall.update.$set.status, "DELETED");
    assert.equal(internUpdateCall.update.$set.isDeleted, true);
    assert.equal(internUpdateCall.update.$set.isActive, false);
    assert.equal(internUpdateCall.update.$set.publishedAt, null);
  } finally {
    Recruiter.findById = origRecruiterFindById;
    Recruiter.findByIdAndDelete = origRecruiterFindByIdAndDelete;
    User.findByIdAndDelete = origUserFindByIdAndDelete;
    User.findOneAndDelete = origUserFindOneAndDelete;
    Company.deleteMany = origCompanyDeleteMany;
    Job.find = origJobFind;
    Job.updateMany = origJobUpdateMany;
    Internship.find = origInternFind;
    Internship.updateMany = origInternUpdateMany;
  }
});
