import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { default: Banner, PORTALS, BANNER_TYPES, BANNER_STATUS } = await import("../src/modules/admin/content-management/models/banner.model.js");
const { default: PlatformCommunication, COMMUNICATION_TYPES, AUDIENCE_TYPES, COMMUNICATION_STATUS } = await import("../src/modules/admin/content-management/models/platform-communication.model.js");
const { default: PricingModel, PRICING_KEYS } = await import("../src/modules/admin/content-management/models/pricing-model.model.js");

// Schema imports
const {
  validateBannerQuery,
  validateBannerParams,
  validateCreateBanner,
  validateUpdateBanner,
  validateCommQuery,
  validateCommParams,
  validateCreateComm,
  validateUpdateComm,
  validatePricingParams,
  validateUpdatePricing,
} = await import("../src/modules/admin/content-management/validations/content-management.validation.js");
const {
  getAllPricingModelsController,
  getPricingModelByIdController,
  updatePricingModelController,
} = await import("../src/modules/admin/content-management/controllers/content-management.controller.js");

/* =========================================================================
   MODEL TESTS
   ========================================================================= */

test("Banner model schema contains required properties", () => {
  assert.equal(Banner.modelName, "Banner");
  assert.ok(Banner.schema.path("title"));
  assert.equal(Banner.schema.path("title").instance, "String");
  assert.ok(Banner.schema.path("portal"));
  assert.deepEqual(Banner.schema.path("portal").enumValues, Object.values(PORTALS));
  assert.ok(Banner.schema.path("type"));
  assert.deepEqual(Banner.schema.path("type").enumValues, Object.values(BANNER_TYPES));
  assert.ok(Banner.schema.path("status"));
  assert.deepEqual(Banner.schema.path("status").enumValues, Object.values(BANNER_STATUS));
  assert.ok(Banner.schema.path("heading"));
  assert.ok(Banner.schema.path("subHeading"));
  assert.ok(Banner.schema.path("ctaText"));
  assert.ok(Banner.schema.path("ctaUrl"));
});

test("PlatformCommunication model schema contains required properties", () => {
  assert.equal(PlatformCommunication.modelName, "PlatformCommunication");
  assert.ok(PlatformCommunication.schema.path("title"));
  assert.ok(PlatformCommunication.schema.path("message"));
  assert.ok(PlatformCommunication.schema.path("type"));
  assert.deepEqual(PlatformCommunication.schema.path("type").enumValues, Object.values(COMMUNICATION_TYPES));
  assert.ok(PlatformCommunication.schema.path("audience"));
  assert.deepEqual(PlatformCommunication.schema.path("audience").enumValues, Object.values(AUDIENCE_TYPES));
  assert.ok(PlatformCommunication.schema.path("status"));
  assert.deepEqual(PlatformCommunication.schema.path("status").enumValues, Object.values(COMMUNICATION_STATUS));
});

test("PricingModel model schema contains required properties", () => {
  assert.equal(PricingModel.modelName, "PricingModel");
  assert.ok(PricingModel.schema.path("key"));
  assert.deepEqual(PricingModel.schema.path("key").enumValues, Object.values(PRICING_KEYS));
  assert.ok(PricingModel.schema.path("price"));
  assert.equal(PricingModel.schema.path("price").instance, "Number");
  assert.ok(PricingModel.schema.path("isActive"));
});

/* =========================================================================
   VALIDATION TESTS
   ========================================================================= */

test("Banner query validation applies default page and limit", () => {
  const req = { query: {} };
  let nextCalled = false;
  validateBannerQuery(req, {}, () => {
    nextCalled = true;
  });
  assert.ok(nextCalled);
  assert.equal(req.validatedQuery.page, 1);
  assert.equal(req.validatedQuery.limit, 10);
});

test("Banner query validation rejects invalid portal and parses page correctly", () => {
  const req = { query: { page: "abc" } };
  let nextError = null;
  validateBannerQuery(req, {}, (err) => {
    nextError = err;
  });
  assert.ok(nextError);
  assert.equal(nextError.statusCode, 400);
});

test("Create Banner validation rejects missing required title/portal", () => {
  const req = { body: { title: "", portal: "INVALID_PORTAL" } };
  let nextError = null;
  validateCreateBanner(req, {}, (err) => {
    nextError = err;
  });
  assert.ok(nextError);
  assert.equal(nextError.statusCode, 400);
});

test("Create Banner validation accepts valid fields and uses defaults", () => {
  const req = { body: { title: "Hero Banner", portal: "PUBLIC_WEBSITE" } };
  let nextCalled = false;
  validateCreateBanner(req, {}, () => {
    nextCalled = true;
  });
  assert.ok(nextCalled);
  assert.equal(req.validatedBody.title, "Hero Banner");
  assert.equal(req.validatedBody.portal, "PUBLIC_WEBSITE");
  assert.equal(req.validatedBody.type, "SINGLE_BANNER");
  assert.equal(req.validatedBody.status, "ACTIVE");
});

test("Create Banner validation accepts heading, subHeading, ctaText, and ctaUrl", () => {
  const req = {
    body: {
      title: "Career Guidance",
      portal: "STUDENT_PORTAL",
      heading: "Book 1-on-1 Resume Teardown with Staff Engineers",
      subHeading: "Get personalized feedback and ATS resume optimization.",
      ctaText: "Book Session",
      ctaUrl: "https://hireshala.com/student/guidance"
    }
  };
  let nextCalled = false;
  validateCreateBanner(req, {}, () => {
    nextCalled = true;
  });
  assert.ok(nextCalled);
  assert.equal(req.validatedBody.heading, "Book 1-on-1 Resume Teardown with Staff Engineers");
  assert.equal(req.validatedBody.subHeading, "Get personalized feedback and ATS resume optimization.");
  assert.equal(req.validatedBody.ctaText, "Book Session");
  assert.equal(req.validatedBody.ctaUrl, "https://hireshala.com/student/guidance");
});

test("Create Platform Communication validation rejects invalid type/audience", () => {
  const req = { body: { title: "Alert", message: "Hello", type: "NEWS", audience: "GUESTS" } };
  let nextError = null;
  validateCreateComm(req, {}, (err) => {
    nextError = err;
  });
  assert.ok(nextError);
  assert.equal(nextError.statusCode, 400);
});

test("Update Pricing validation accepts valid fields", () => {
  const req = { body: { price: 500, isActive: false } };
  let nextCalled = false;
  validateUpdatePricing(req, {}, () => {
    nextCalled = true;
  });
  assert.ok(nextCalled);
  assert.equal(req.validatedBody.price, 500);
  assert.equal(req.validatedBody.isActive, false);
});

/* =========================================================================
   CONTROLLER TESTS (.lean() PricingModel endpoints)
   ========================================================================= */

test("getAllPricingModelsController queries sorted lean pricing models and returns 200 ApiResponse", async (t) => {
  const origFind = PricingModel.find;
  t.after(() => {
    PricingModel.find = origFind;
  });

  const rows = [
    { _id: "p1", key: "FREE_JOB_POST", price: 0, isActive: true },
    { _id: "p2", key: "PAID_JOB_POST", price: 999, isActive: true },
  ];
  let sortArg = null;
  let leanCalled = false;

  PricingModel.find = () => ({
    sort: (arg) => {
      sortArg = arg;
      return {
        lean: async () => {
          leanCalled = true;
          return rows;
        },
      };
    },
  });

  const res = {
    statusCode: 0,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };

  await new Promise((resolve, reject) => {
    getAllPricingModelsController({}, res, (err) => (err ? reject(err) : resolve()));
    setImmediate(resolve);
  });

  assert.deepEqual(sortArg, { createdAt: 1 });
  assert.equal(leanCalled, true);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.deepEqual(res.body.data, rows);
});

test("getPricingModelByIdController queries lean document by id and forwards 404 when missing", async (t) => {
  const origFindById = PricingModel.findById;
  t.after(() => {
    PricingModel.findById = origFindById;
  });

  const doc = { _id: "p2", key: "PAID_JOB_POST", price: 999, isActive: true };
  let capturedId = null;
  let leanCalled = false;

  PricingModel.findById = (id) => {
    capturedId = id;
    return {
      lean: async () => {
        leanCalled = true;
        return id === "p2" ? doc : null;
      },
    };
  };

  const res = {
    statusCode: 0,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };

  await new Promise((resolve, reject) => {
    getPricingModelByIdController(
      { validatedParams: { pricingId: "p2" } },
      res,
      (err) => (err ? reject(err) : resolve()),
    );
    setImmediate(resolve);
  });

  assert.equal(capturedId, "p2");
  assert.equal(leanCalled, true);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.deepEqual(res.body.data, doc);

  const missingErr = await new Promise((resolve) => {
    getPricingModelByIdController(
      { validatedParams: { pricingId: "missing-id" } },
      res,
      (err) => resolve(err),
    );
  });
  assert.ok(missingErr);
  assert.equal(missingErr.statusCode, 404);
});

test("validateUpdatePricing and PricingModel accept any positive whole-number deploymentCommitment and reject zero, negative, or decimal values", () => {
  for (const validDays of [1, 30, 60, 120, 365, 1000]) {
    const req = { body: { deploymentCommitment: validDays } };
    let nextErr = null;
    validateUpdatePricing(req, {}, (err) => {
      nextErr = err || null;
    });
    assert.equal(nextErr, null, `expected ${validDays} days to be valid`);
    assert.equal(req.validatedBody.deploymentCommitment, validDays);

    const modelDoc = new PricingModel({
      key: PRICING_KEYS.CAREER_LAUNCHPAD,
      name: "Career Launchpad",
      description: "Program details",
      deploymentCommitment: validDays,
    });
    const schemaErr = modelDoc.validateSync();
    assert.equal(schemaErr, undefined, `expected schema to allow ${validDays} days`);
  }

  for (const invalidDays of [0, -1, -30, 12.5]) {
    const req = { body: { deploymentCommitment: invalidDays } };
    let nextErr = null;
    validateUpdatePricing(req, {}, (err) => {
      nextErr = err || null;
    });
    assert.ok(nextErr, `expected ${invalidDays} to fail request validation`);
    assert.equal(nextErr.statusCode, 400);

    const modelDoc = new PricingModel({
      key: PRICING_KEYS.CAREER_LAUNCHPAD,
      name: "Career Launchpad",
      description: "Program details",
      deploymentCommitment: invalidDays,
    });
    const schemaErr = modelDoc.validateSync();
    assert.ok(schemaErr?.errors?.deploymentCommitment, `expected schema to reject ${invalidDays}`);
  }
});

test("validateUpdatePricing validates discountedPrice and discountDurationDays rules", () => {
  const runValidation = (body) => {
    const req = { body };
    let nextErr = null;
    validateUpdatePricing(req, {}, (err) => {
      nextErr = err || null;
    });
    return { req, nextErr };
  };

  const valid = runValidation({ price: 5000, discountedPrice: 3000, discountDurationDays: 7 });
  assert.equal(valid.nextErr, null);
  assert.equal(valid.req.validatedBody.discountedPrice, 3000);
  assert.equal(valid.req.validatedBody.discountDurationDays, 7);

  for (const invalidBody of [
    { price: 3000, discountedPrice: 3000 },
    { price: 3000, discountedPrice: 3500 },
    { price: 3000, discountedPrice: 0 },
    { price: 3000, discountedPrice: 2000, discountDurationDays: 0 },
    { price: 3000, discountedPrice: 2000, discountDurationDays: 2.5 },
    { price: 3000, discountedPrice: null, discountDurationDays: 5 },
  ]) {
    const { nextErr } = runValidation(invalidBody);
    assert.ok(nextErr, `expected ${JSON.stringify(invalidBody)} to fail validation`);
    assert.equal(nextErr.statusCode, 400);
  }
});

test("updatePricingModelController computes discountExpiresAt and preserves or clears it properly", async (t) => {
  const origFindById = PricingModel.findById;
  const origFindByIdAndUpdate = PricingModel.findByIdAndUpdate;
  t.after(() => {
    PricingModel.findById = origFindById;
    PricingModel.findByIdAndUpdate = origFindByIdAndUpdate;
  });

  let capturedSet = null;
  let existingDoc = {
    _id: "int-1",
    key: PRICING_KEYS.INTERNSHIP_PROGRAM,
    price: 5000,
    discountedPrice: null,
    discountDurationDays: null,
    discountExpiresAt: null,
  };

  PricingModel.findById = () => ({
    select: () => ({
      lean: async () => existingDoc,
    }),
  });
  PricingModel.findByIdAndUpdate = (_id, update) => {
    capturedSet = update.$set;
    return { ...existingDoc, ...update.$set };
  };

  const makeRes = () => ({
    statusCode: 0,
    body: null,
    status(c) {
      this.statusCode = c;
      return this;
    },
    json(b) {
      this.body = b;
      return this;
    },
  });

  await new Promise((resolve, reject) => {
    updatePricingModelController(
      {
        validatedParams: { pricingId: "int-1" },
        validatedBody: { price: 5000, discountedPrice: 3000, discountDurationDays: 7 },
      },
      makeRes(),
      (err) => (err ? reject(err) : resolve())
    );
    setImmediate(resolve);
  });

  assert.equal(capturedSet.discountedPrice, 3000);
  assert.equal(capturedSet.discountDurationDays, 7);
  assert.ok(capturedSet.discountExpiresAt instanceof Date);
  const diffDays = (capturedSet.discountExpiresAt.getTime() - Date.now()) / 86_400_000;
  assert.ok(diffDays > 6.9 && diffDays <= 7.01);

  // Editing unrelated field preserves existing discountExpiresAt
  const savedExpiry = capturedSet.discountExpiresAt;
  existingDoc = {
    ...existingDoc,
    discountedPrice: 3000,
    discountDurationDays: 7,
    discountExpiresAt: savedExpiry,
  };
  capturedSet = null;

  await new Promise((resolve, reject) => {
    updatePricingModelController(
      {
        validatedParams: { pricingId: "int-1" },
        validatedBody: { price: 5000, discountedPrice: 3000, discountDurationDays: 7, name: "Updated" },
      },
      makeRes(),
      (err) => (err ? reject(err) : resolve())
    );
    setImmediate(resolve);
  });

  assert.equal(capturedSet.discountExpiresAt, undefined);

  // Clearing discount clears duration and expiry
  capturedSet = null;
  await new Promise((resolve, reject) => {
    updatePricingModelController(
      {
        validatedParams: { pricingId: "int-1" },
        validatedBody: { price: 5000, discountedPrice: null, discountDurationDays: null },
      },
      makeRes(),
      (err) => (err ? reject(err) : resolve())
    );
    setImmediate(resolve);
  });

  assert.equal(capturedSet.discountedPrice, null);
  assert.equal(capturedSet.discountDurationDays, null);
  assert.equal(capturedSet.discountExpiresAt, null);
});
