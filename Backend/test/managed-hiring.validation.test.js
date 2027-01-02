import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

import {
  MANAGED_HIRING_MODELS,
  default as ManagedHiringRequest,
} from "../src/modules/managedHiring/models/managed-hiring.model.js";
const { submitManagedHiringRequestService } = await import(
  "../src/modules/managedHiring/services/managed-hiring.service.js"
);
const {
  validateCreateManagedHiring,
  validateManagedHiringQuery,
  validateManagedHiringParams,
  validateManagedHiringStatus,
} = await import("../src/modules/managedHiring/validations/managed-hiring.validation.js");

const validPayload = {
  companyName: "Tech Solutions Pvt Ltd",
  contactPersonName: "Rahul Sharma",
  designation: "HR Manager",
  workEmail: "RAHUL@techsolutions.com",
  phoneNumber: "9876543210",
  companyWebsite: "https://www.techsolutions.com",
  companyAddress: "Sector 62, Noida, Uttar Pradesh",
  country: "India",
  jobRole: "MERN Stack Developer",
  hiringType: ["FULL_TIME", "INTERNSHIP"],
  hiringModel: "PERMANENT_RECRUITMENT",
  candidateType: ["EXPERIENCED", "BOTH"],
  numberOfOpenings: "5",
  jobLocation: ["HYBRID", "REMOTE"],
  experienceRequired: "1-2_YEARS",
  salaryRange: "6-10 LPA",
  expectedHiringTimeline: "WITHIN_30_DAYS",
  hiringRequirement: "We are looking for MERN Stack Developers with strong React and Node.js experience.",
};

const run = (mw, req) => new Promise((resolve) => {
  mw(req, {}, (err) => resolve(err));
});

test("create managed hiring validation accepts payload and normalizes fields", async () => {
  const req = { body: validPayload };
  const err = await run(validateCreateManagedHiring, req);
  assert.equal(err, undefined);
  assert.equal(req.validatedBody.status, "NEW");
  assert.equal(req.validatedBody.workEmail, "rahul@techsolutions.com");
  assert.equal(req.validatedBody.numberOfOpenings, 5);
  assert.equal(req.validatedBody.designation, "HR Manager");
  assert.equal("personDesignation" in req.validatedBody, false);
});

test("create managed hiring validation accepts personDesignation alias", async () => {
  const { designation, ...rest } = validPayload;
  const req = { body: { ...rest, personDesignation: "Talent Lead" } };
  const err = await run(validateCreateManagedHiring, req);
  assert.equal(err, undefined);
  assert.equal(req.validatedBody.designation, "Talent Lead");
  assert.equal("personDesignation" in req.validatedBody, false);
});

test("create managed hiring validation rejects unknown fields (strict)", async () => {
  const req = { body: { ...validPayload, unknownField: "x" } };
  const err = await run(validateCreateManagedHiring, req);
  assert.ok(err);
  assert.equal(err.statusCode, 400);
  assert.equal(err.message, "Validation failed");
});

test("create managed hiring validation rejects missing required fields", async () => {
  const req = { body: { companyName: "A" } };
  const err = await run(validateCreateManagedHiring, req);
  assert.ok(err);
  assert.equal(err.statusCode, 400);
});

test("managed hiring query validation applies defaults and normalizes status", async () => {
  const req = { query: { status: "in_progress", page: "2", limit: "5", search: " tech " } };
  const err = await run(validateManagedHiringQuery, req);
  assert.equal(err, undefined);
  assert.deepEqual(req.validatedQuery, { page: 2, limit: 5, search: "tech", status: "IN_PROGRESS" });
});

test("managed hiring query validation rejects invalid status and limit", async () => {
  const req = { query: { status: "INVALID", limit: "101" } };
  const err = await run(validateManagedHiringQuery, req);
  assert.ok(err);
  assert.equal(err.statusCode, 400);
});

test("managed hiring params validation rejects invalid ObjectId", async () => {
  const req = { params: { id: "123" } };
  const err = await run(validateManagedHiringParams, req);
  assert.ok(err);
  assert.equal(err.statusCode, 400);
});

test("managed hiring params validation accepts valid ObjectId", async () => {
  const req = { params: { id: "507f1f77bcf86cd799439011" } };
  const err = await run(validateManagedHiringParams, req);
  assert.equal(err, undefined);
  assert.equal(req.validatedParams.id, "507f1f77bcf86cd799439011");
});

test("managed hiring status validation accepts and normalizes status", async () => {
  const req = { body: { status: "completed" } };
  const err = await run(validateManagedHiringStatus, req);
  assert.equal(err, undefined);
  assert.equal(req.validatedBody.status, "COMPLETED");
});

test("managed hiring status validation rejects invalid status", async () => {
  const req = { body: { status: "DONE" } };
  const err = await run(validateManagedHiringStatus, req);
  assert.ok(err);
  assert.equal(err.statusCode, 400);
});

test("create managed hiring accepts free-text experienceRequired and optional empty value", async () => {
  const samples = [
    "Fresher",
    "0",
    "1",
    "2",
    "3",
    "5+",
    "0–1 years",
    "2–5 years",
    "3 years in React.js",
    "5 years of experience",
    "",
  ];

  for (const exp of samples) {
    const req = { body: { ...validPayload, experienceRequired: exp } };
    const err = await run(validateCreateManagedHiring, req);
    assert.equal(err, undefined, `Expected experience "${exp}" to be valid`);
    assert.equal(req.validatedBody.experienceRequired, exp);
  }

  const { experienceRequired: _omitted, ...withoutExp } = validPayload;
  const omittedReq = { body: withoutExp };
  const omittedErr = await run(validateCreateManagedHiring, omittedReq);
  assert.equal(omittedErr, undefined);
  assert.equal(omittedReq.validatedBody.experienceRequired, "");
});

test("create managed hiring validates required hiringModel enum values", async () => {
  for (const model of Object.values(MANAGED_HIRING_MODELS)) {
    const req = { body: { ...validPayload, hiringModel: model } };
    const err = await run(validateCreateManagedHiring, req);
    assert.equal(err, undefined, `Expected hiringModel "${model}" to pass`);
    assert.equal(req.validatedBody.hiringModel, model);
  }

  const { hiringModel: _missing, ...withoutModel } = validPayload;
  for (const badBody of [
    withoutModel,
    { ...validPayload, hiringModel: "" },
    { ...validPayload, hiringModel: "INVALID_MODEL" },
  ]) {
    const req = { body: badBody };
    const err = await run(validateCreateManagedHiring, req);
    assert.ok(err);
    assert.equal(err.statusCode, 400);
  }
});

test("create managed hiring accepts custom jobLocation strings, trims whitespace, rejects empty/whitespace values, and supports legacy enums", async () => {
  for (const location of ["Pune/hybrid", "Bangalore/Hybrid", "Pune", "Remote", "ONSITE"]) {
    const req = { body: { ...validPayload, jobLocation: [location] } };
    const err = await run(validateCreateManagedHiring, req);
    assert.equal(err, undefined, `Expected jobLocation "${location}" to pass`);
    assert.deepEqual(req.validatedBody.jobLocation, [location]);
  }

  const trimmedReq = { body: { ...validPayload, jobLocation: ["  Pune/hybrid  "] } };
  const trimmedErr = await run(validateCreateManagedHiring, trimmedReq);
  assert.equal(trimmedErr, undefined);
  assert.deepEqual(trimmedReq.validatedBody.jobLocation, ["Pune/hybrid"]);

  const { jobLocation: _missing, ...withoutLocation } = validPayload;
  for (const badBody of [
    withoutLocation,
    { ...validPayload, jobLocation: [] },
    { ...validPayload, jobLocation: [""] },
    { ...validPayload, jobLocation: ["   "] },
  ]) {
    const req = { body: badBody };
    const err = await run(validateCreateManagedHiring, req);
    assert.ok(err);
    assert.equal(err.statusCode, 400);
  }
});

test("ManagedHiringRequest model and service persist free-text experienceRequired, custom jobLocation, separate hiringModel, and stay compatible with legacy records", async () => {
  const origCreate = ManagedHiringRequest.create;
  let capturedDoc = null;
  ManagedHiringRequest.create = async (doc) => {
    capturedDoc = doc;
    return { _id: "507f1f77bcf86cd799439011", ...doc };
  };

  try {
    await submitManagedHiringRequestService({
      ...validPayload,
      jobLocation: ["Pune/hybrid"],
      experienceRequired: "3 years in React.js",
      hiringModel: "BULK_HIRING",
    });

    assert.deepEqual(capturedDoc.hiring.jobLocation, ["Pune/hybrid"]);
    assert.equal(capturedDoc.hiring.experienceRequired, "3 years in React.js");
    assert.equal(capturedDoc.hiring.hiringModel, "BULK_HIRING");
    assert.deepEqual(capturedDoc.hiring.hiringType, ["FULL_TIME", "INTERNSHIP"]);

    const newModelDoc = new ManagedHiringRequest(capturedDoc);
    assert.equal(newModelDoc.validateSync(), undefined);

    const blankLocationDoc = new ManagedHiringRequest({
      ...capturedDoc,
      hiring: {
        ...capturedDoc.hiring,
        jobLocation: ["   "],
      },
    });
    assert.ok(blankLocationDoc.validateSync());

    const legacyDoc = new ManagedHiringRequest({
      company: capturedDoc.company,
      hiring: {
        jobRole: "Backend Engineer",
        hiringType: ["FULL_TIME"],
        candidateType: ["EXPERIENCED"],
        jobLocation: ["REMOTE"],
        numberOfOpenings: 2,
        experienceRequired: "2-5_YEARS",
        salaryRange: "10-12 LPA",
        expectedTimeline: "WITHIN_30_DAYS",
        jobDetails: "Existing legacy record without hiringModel",
      },
      status: "NEW",
    });
    assert.equal(legacyDoc.validateSync(), undefined);
  } finally {
    ManagedHiringRequest.create = origCreate;
  }
});
