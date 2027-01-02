import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { default: Company, COMPANY_VERIFICATION_STATUS } = await import(
  "../src/modules/company/models/company.model.js"
);
const {
  updateCompanyDirectoryVisibilityService,
  promoteCompanyService,
  createAdminCompanyService,
} = await import("../src/modules/company/services/company.service.js");
const {
  findCompanyByRecruiterId,
  getDirectoryCompanies,
  getDirectoryCompaniesCount,
  getNotListedCompanies,
  getNotListedCompaniesCount,
} = await import("../src/modules/company/repositories/company.repository.js");
const { updateDirectoryVisibilityBodySchema } = await import(
  "../src/modules/company/validations/company.validation.js"
);
const { updateCompanyDirectoryVisibilityController } = await import(
  "../src/modules/company/controllers/company.controller.js"
);
const { default: companyRoutes } = await import(
  "../src/modules/company/routes/company.routes.js"
);
const { authMiddleware } = await import("../src/middlewares/auth.middleware.js");
const { adminMiddleware } = await import(
  "../src/modules/company/permissions/company.permissions.js"
);
const Recruiter = (await import("../src/modules/recruiter/models/recruiter.model.js")).default;

test("Company schema defaults showInDirectory to true", () => {
  const company = new Company({
    organizationName: "Directory Default Labs",
    officialEmail: "hr@directorydefault.com",
    contactNumber: "9876543210",
    industry: "Technology",
    location: "Bengaluru",
    createdBy: new mongoose.Types.ObjectId(),
    createdByModel: "Admin",
  });

  assert.strictEqual(company.showInDirectory, true);
});

test("updateDirectoryVisibilityBodySchema requires boolean showInDirectory", () => {
  assert.deepStrictEqual(
    updateDirectoryVisibilityBodySchema.parse({ showInDirectory: false }),
    { showInDirectory: false },
  );
  assert.deepStrictEqual(
    updateDirectoryVisibilityBodySchema.parse({ showInDirectory: true }),
    { showInDirectory: true },
  );

  assert.strictEqual(updateDirectoryVisibilityBodySchema.safeParse({}).success, false);
  assert.strictEqual(
    updateDirectoryVisibilityBodySchema.safeParse({ showInDirectory: "false" }).success,
    false,
  );
});

test("updateCompanyDirectoryVisibilityService hides VERIFIED company without deleting or throwing", async (t) => {
  const companyId = new mongoose.Types.ObjectId();
  const adminId = new mongoose.Types.ObjectId();
  let deleted = false;
  let updateCall = null;

  t.mock.method(Company, "findById", async () => ({
    _id: companyId,
    organizationName: "Verified Partner Pvt Ltd",
    verificationStatus: COMPANY_VERIFICATION_STATUS.VERIFIED,
    showInDirectory: true,
  }));

  t.mock.method(Company, "findByIdAndDelete", async () => {
    deleted = true;
    return null;
  });

  t.mock.method(Company, "findByIdAndUpdate", (id, update) => ({
    lean: async () => {
      updateCall = { id, update };
      return {
        _id: companyId,
        organizationName: "Verified Partner Pvt Ltd",
        verificationStatus: COMPANY_VERIFICATION_STATUS.VERIFIED,
        showInDirectory: update.$set.showInDirectory,
      };
    },
  }));

  const result = await updateCompanyDirectoryVisibilityService(
    companyId.toString(),
    false,
    adminId.toString(),
  );

  assert.strictEqual(deleted, false, "Must never hard-delete the Company record");
  assert.strictEqual(String(updateCall.id), String(companyId));
  assert.strictEqual(updateCall.update.$set.showInDirectory, false);
  assert.strictEqual(result.showInDirectory, false);
  assert.strictEqual(result.verificationStatus, COMPANY_VERIFICATION_STATUS.VERIFIED);
  assert.strictEqual(result.companyName, "Verified Partner Pvt Ltd");
});

test("updateCompanyDirectoryVisibilityService hides PENDING company with jobs/internships without protected-record error", async (t) => {
  const companyId = new mongoose.Types.ObjectId();
  let deleted = false;

  t.mock.method(Company, "findById", async () => ({
    _id: companyId,
    organizationName: "Not Listed With 6 Jobs",
    verificationStatus: COMPANY_VERIFICATION_STATUS.PENDING,
    showInDirectory: true,
  }));

  t.mock.method(Company, "findByIdAndDelete", async () => {
    deleted = true;
    return null;
  });

  t.mock.method(Company, "findByIdAndUpdate", (_id, update) => ({
    lean: async () => ({
      _id: companyId,
      organizationName: "Not Listed With 6 Jobs",
      verificationStatus: COMPANY_VERIFICATION_STATUS.PENDING,
      showInDirectory: update.$set.showInDirectory,
    }),
  }));

  const result = await updateCompanyDirectoryVisibilityService(
    companyId.toString(),
    false,
    new mongoose.Types.ObjectId().toString(),
  );

  assert.strictEqual(deleted, false, "Must keep company document intact for existing 6 jobs");
  assert.strictEqual(result.showInDirectory, false);
  assert.strictEqual(result.verificationStatus, COMPANY_VERIFICATION_STATUS.PENDING);
});

test("updateCompanyDirectoryVisibilityService validates companyId and existence", async (t) => {
  await assert.rejects(
    () => updateCompanyDirectoryVisibilityService("invalid-id", false),
    (err) => err.statusCode === 400 && /invalid company id/i.test(err.message),
  );

  t.mock.method(Company, "findById", async () => null);

  await assert.rejects(
    () => updateCompanyDirectoryVisibilityService(new mongoose.Types.ObjectId().toString(), false),
    (err) => err.statusCode === 404 && /company not found/i.test(err.message),
  );
});

test("directory and not-listed repository queries exclude companies with showInDirectory: false", async (t) => {
  const capturedPipelines = [];
  const capturedCounts = [];

  t.mock.method(Company, "aggregate", async (pipeline) => {
    capturedPipelines.push(pipeline);
    return [];
  });
  t.mock.method(Company, "countDocuments", async (matchStage) => {
    capturedCounts.push(matchStage);
    return 0;
  });

  await getDirectoryCompanies({ page: 1, limit: 10 });
  await getDirectoryCompaniesCount({});
  await getNotListedCompanies({ page: 1, limit: 10 });
  await getNotListedCompaniesCount({});

  assert.strictEqual(capturedPipelines.length, 2);
  assert.strictEqual(capturedCounts.length, 2);

  assert.deepStrictEqual(capturedPipelines[0][0].$match, {
    verificationStatus: COMPANY_VERIFICATION_STATUS.VERIFIED,
    showInDirectory: { $ne: false },
  });
  assert.deepStrictEqual(capturedCounts[0], {
    verificationStatus: COMPANY_VERIFICATION_STATUS.VERIFIED,
    showInDirectory: { $ne: false },
  });
  assert.deepStrictEqual(capturedPipelines[1][0].$match, {
    verificationStatus: COMPANY_VERIFICATION_STATUS.PENDING,
    showInDirectory: { $ne: false },
  });
  assert.deepStrictEqual(capturedCounts[1], {
    verificationStatus: COMPANY_VERIFICATION_STATUS.PENDING,
    showInDirectory: { $ne: false },
  });
});

test("promoteCompanyService and createAdminCompanyService re-enable directory visibility when verified/re-added", async (t) => {
  const companyId = new mongoose.Types.ObjectId();
  let promoteUpdate = null;

  t.mock.method(Company, "findById", async () => ({
    _id: companyId,
    organizationName: "Re-Added Technologies",
    verificationStatus: COMPANY_VERIFICATION_STATUS.PENDING,
    showInDirectory: false,
  }));
  t.mock.method(Company, "findOne", async (filter) => {
    if (filter.verificationStatus === COMPANY_VERIFICATION_STATUS.VERIFIED && filter._id?.$ne) {
      return null;
    }
    return {
      _id: companyId,
      organizationName: "Re-Added Technologies",
      verificationStatus: COMPANY_VERIFICATION_STATUS.VERIFIED,
      showInDirectory: false,
    };
  });
  t.mock.method(Company, "findByIdAndUpdate", async (_id, update) => {
    promoteUpdate = update.$set || update;
    return {
      _id: companyId,
      organizationName: "Re-Added Technologies",
      verificationStatus: COMPANY_VERIFICATION_STATUS.VERIFIED,
      showInDirectory: true,
      ...promoteUpdate,
    };
  });
  t.mock.method(Recruiter, "updateMany", async () => ({}));

  const promoted = await promoteCompanyService(
    companyId.toString(),
    { organizationName: "Re-Added Technologies" },
    "admin-1",
  );
  assert.strictEqual(promoteUpdate.showInDirectory, true);
  assert.strictEqual(promoted.showInDirectory, true);

  let adminCreateUpdate = null;
  Company.findByIdAndUpdate = async (_id, update) => {
    adminCreateUpdate = update;
    return {
      _id: companyId,
      organizationName: "Re-Added Technologies",
      verificationStatus: COMPANY_VERIFICATION_STATUS.VERIFIED,
      ...update,
    };
  };

  await createAdminCompanyService(
    {
      organizationName: "Re-Added Technologies",
      verificationStatus: COMPANY_VERIFICATION_STATUS.VERIFIED,
    },
    "admin-1",
  );
  assert.strictEqual(adminCreateUpdate.showInDirectory, true);
});

test("updateCompanyDirectoryVisibilityController responds with 200 and clear message", async (t) => {
  const companyId = new mongoose.Types.ObjectId();

  t.mock.method(Company, "findById", async () => ({
    _id: companyId,
    organizationName: "Hidden Partner Co",
    verificationStatus: COMPANY_VERIFICATION_STATUS.VERIFIED,
    showInDirectory: true,
  }));
  t.mock.method(Company, "findByIdAndUpdate", () => ({
    lean: async () => ({
      _id: companyId,
      organizationName: "Hidden Partner Co",
      verificationStatus: COMPANY_VERIFICATION_STATUS.VERIFIED,
      showInDirectory: false,
    }),
  }));

  const req = {
    validatedParams: { id: companyId.toString() },
    params: { id: companyId.toString() },
    validatedBody: { showInDirectory: false },
    user: { id: new mongoose.Types.ObjectId().toString() },
  };
  let statusCode = null;
  let body = null;
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      body = payload;
      return this;
    },
  };

  await new Promise((resolve, reject) => {
    updateCompanyDirectoryVisibilityController(req, res, (err) => (err ? reject(err) : resolve()));
    setImmediate(resolve);
  });

  assert.strictEqual(statusCode, 200);
  assert.strictEqual(body.success, true);
  assert.strictEqual(body.data.showInDirectory, false);
  assert.match(body.message, /removed from directory list/i);
});

test("companyRoutes mounts PATCH /:id/directory-visibility with auth and admin middlewares", () => {
  const layer = companyRoutes.stack.find(
    (entry) => entry.route?.path === "/:id/directory-visibility" && entry.route.methods.patch,
  );
  assert.ok(layer, "Expected PATCH /:id/directory-visibility route to be registered");
  const handlers = layer.route.stack.map((s) => s.handle);
  assert.ok(handlers.includes(authMiddleware));
  assert.ok(handlers.includes(adminMiddleware));
  assert.strictEqual(handlers.length, 5);

  const homepageLayer = companyRoutes.stack.find(
    (entry) => entry.route?.path === "/:id/homepage-visibility" && entry.route.methods.patch,
  );
  assert.ok(homepageLayer);
  assert.strictEqual(homepageLayer.route.stack.length, 8);
});

test("findCompanyByRecruiterId auto-creates managed hiring company with showInDirectory: false", async (t) => {
  const recruiterId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  let createdPayload = null;

  const mockRecruiter = {
    _id: recruiterId,
    userId,
    companyName: "HireShala Managed Hiring",
    personalEmail: "hr1@hireshala.com",
    contactNumber: "9876543210",
    isAdminManaged: true,
    isManagedHiringHr: true,
  };

  t.mock.method(Recruiter, "findOne", () => {
    const query = {
      select: async () => ({
        _id: recruiterId,
        personalEmail: "hr1@hireshala.com",
        companyId: null,
      }),
      then: (resolve) => resolve(mockRecruiter),
    };
    return query;
  });

  t.mock.method(Company, "findOne", async () => null);
  t.mock.method(Company, "create", async (payload) => {
    createdPayload = payload;
    return { _id: new mongoose.Types.ObjectId(), ...payload };
  });

  const company = await findCompanyByRecruiterId(userId.toString());

  assert.ok(createdPayload, "Expected auto-created Company payload");
  assert.strictEqual(createdPayload.organizationName, "HireShala Managed Hiring");
  assert.strictEqual(createdPayload.verificationStatus, COMPANY_VERIFICATION_STATUS.VERIFIED);
  assert.strictEqual(createdPayload.showInDirectory, false);
  assert.strictEqual(company.showInDirectory, false);
});


