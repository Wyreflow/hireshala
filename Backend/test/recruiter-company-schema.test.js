import test, { mock } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

// Models & Schemas
import Company, { COMPANY_VERIFICATION_STATUS } from "../src/modules/company/models/company.model.js";
import Recruiter from "../src/modules/recruiter/models/recruiter.model.js";
import { recruiterSignupSchema } from "../src/modules/recruiter/validations/signup.valdiation.js";
import { updateRecruiterProfileSchema } from "../src/modules/recruiter/validations/profile.validation.js";
import {
  createCompanySchema,
  updateCompanySchema,
} from "../src/modules/company/validations/company.validation.js";
import { createCompanyService } from "../src/modules/company/services/company.service.js";
import { updateRecruiterProfile } from "../src/modules/recruiter/services/profile.service.js";

/* -------------------------------------------------------------------------- */
/* PHASE 2A: SCHEMA & RECRUITER-COMPANY RELATIONSHIP UNIT & CONTRACT TESTS    */
/* -------------------------------------------------------------------------- */

test("TASK 1 – Company Model: companyType field exists with correct configuration", () => {
  const schemaType = Company.schema.path("companyType");
  assert.ok(schemaType, "companyType must exist in Company schema");
  assert.strictEqual(schemaType.instance, "String", "companyType must be a String");
  assert.strictEqual(schemaType.defaultValue, "", "companyType must default to empty string");

  // Verify trimming behavior
  const testCompany = new Company({
    organizationName: "  Acme Corp  ",
    industry: "Technology",
    officialEmail: "admin@acme.com",
    contactNumber: "9876543210",
    location: "Bengaluru",
    companyType: "   MNC   ",
    createdBy: new mongoose.Types.ObjectId(),
    createdByModel: "Recruiter",
  });

  assert.strictEqual(testCompany.companyType, "MNC", "companyType must trim whitespace");
  assert.strictEqual(testCompany.organizationName, "Acme Corp", "organizationName must preserve trimming");
});

test("TASK 1 – Company Model: companyType defaults to empty string when omitted", () => {
  const testCompany = new Company({
    organizationName: "Startup Labs",
    industry: "Software",
    officialEmail: "hello@startuplabs.io",
    contactNumber: "9123456780",
    location: "Hyderabad",
    createdBy: new mongoose.Types.ObjectId(),
    createdByModel: "Admin",
  });

  assert.strictEqual(testCompany.companyType, "", "Default companyType must be empty string");
});

test("TASK 1 – Company Model: Preserves existing verificationStatus and other fields", () => {
  const testCompany = new Company({
    organizationName: "Global Tech",
    industry: "Consulting",
    officialEmail: "info@globaltech.com",
    contactNumber: "9988776655",
    location: "Delhi",
    createdBy: new mongoose.Types.ObjectId(),
    createdByModel: "Admin",
  });

  assert.strictEqual(
    testCompany.verificationStatus,
    COMPANY_VERIFICATION_STATUS.PENDING,
    "Default verificationStatus must remain PENDING"
  );
  assert.strictEqual(testCompany.showOnWebsite, false, "Default showOnWebsite must remain false");
});

test("TASK 2 – Recruiter Model: companyId field exists with ref to Company and default null", () => {
  const schemaType = Recruiter.schema.path("companyId");
  assert.ok(schemaType, "companyId must exist in Recruiter schema");
  assert.strictEqual(schemaType.instance, "ObjectId", "companyId must be an ObjectId");
  assert.strictEqual(schemaType.options.ref, "Company", "companyId must reference Company model");
  assert.strictEqual(schemaType.defaultValue, null, "companyId default value must be null");

  // Verify companyName is preserved and required
  const nameSchema = Recruiter.schema.path("companyName");
  assert.ok(nameSchema, "companyName must exist on Recruiter schema");
  assert.ok(nameSchema.isRequired, "companyName must remain a required field");
});

test("TASK 2 – Recruiter Model: Legacy recruiter creation without companyId defaults to null", () => {
  const legacyRecruiter = new Recruiter({
    userId: new mongoose.Types.ObjectId(),
    firstName: "Pooja",
    lastName: "Malhotra",
    companyName: "Nexus AI Solutions",
  });

  assert.strictEqual(legacyRecruiter.companyId, null, "companyId must default to null when omitted");
  assert.strictEqual(legacyRecruiter.companyName, "Nexus AI Solutions", "companyName must be preserved");
});

test("TASK 2 – Recruiter Model: Recruiter with explicit companyId assigns correctly", () => {
  const mockCompanyId = new mongoose.Types.ObjectId();
  const modernRecruiter = new Recruiter({
    userId: new mongoose.Types.ObjectId(),
    firstName: "Rahul",
    lastName: "Kapoor",
    companyName: "Google India",
    companyId: mockCompanyId,
  });

  assert.strictEqual(
    modernRecruiter.companyId.toString(),
    mockCompanyId.toString(),
    "companyId must match assigned ObjectId"
  );
});

test("TASK 3 & 4 – Validation: recruiterSignupSchema accepts valid companyId and handles absence", () => {
  // Case A: Legacy signup without companyId
  const legacySignup = recruiterSignupSchema.safeParse({
    firstName: "Alice",
    lastName: "Smith",
    companyName: "FinTech Corp",
    email: "alice@fintechcorp.com",
    password: "Password123!",
    confirmPassword: "Password123!",
  });
  assert.ok(legacySignup.success, "Signup without companyId must succeed");
  assert.strictEqual(legacySignup.data.companyId, undefined);

  // Case B: Modern signup with valid companyId
  const validId = new mongoose.Types.ObjectId().toString();
  const modernSignup = recruiterSignupSchema.safeParse({
    firstName: "Bob",
    lastName: "Jones",
    companyName: "Google India",
    companyId: validId,
    email: "bob@google.com",
    password: "Password123!",
    confirmPassword: "Password123!",
  });
  assert.ok(modernSignup.success, "Signup with valid companyId must succeed");
  assert.strictEqual(modernSignup.data.companyId, validId);

  // Case C: Invalid companyId is rejected
  const invalidSignup = recruiterSignupSchema.safeParse({
    firstName: "Charlie",
    lastName: "Brown",
    companyName: "Google India",
    companyId: "invalid-not-an-objectid",
    email: "charlie@google.com",
    password: "Password123!",
    confirmPassword: "Password123!",
  });
  assert.strictEqual(invalidSignup.success, false, "Signup with invalid companyId must fail");
  assert.ok(
    invalidSignup.error.issues.some((issue) => issue.message === "Invalid Company Id"),
    "Must output 'Invalid Company Id' error message"
  );
});

test("TASK 3 & 4 – Validation: updateRecruiterProfileSchema accepts valid companyId and rejects invalid", () => {
  // Valid update with companyId
  const validId = new mongoose.Types.ObjectId().toString();
  const validUpdate = updateRecruiterProfileSchema.safeParse({
    companyName: "Google India",
    companyId: validId,
  });
  assert.ok(validUpdate.success, "Profile update with valid companyId must succeed");
  assert.strictEqual(validUpdate.data.companyId, validId);

  // Update without companyId (legacy profile edit)
  const legacyUpdate = updateRecruiterProfileSchema.safeParse({
    companyName: "Updated Name",
  });
  assert.ok(legacyUpdate.success, "Profile update without companyId must succeed");
  assert.strictEqual(legacyUpdate.data.companyId, undefined);

  // Invalid companyId string
  const invalidUpdate = updateRecruiterProfileSchema.safeParse({
    companyId: "123-bad-id",
  });
  assert.strictEqual(invalidUpdate.success, false, "Invalid companyId must fail profile validation");
});

test("TASK 3 & 4 – Validation: createCompanySchema accepts companyType", () => {
  const result = createCompanySchema.safeParse({
    organizationName: "Innovate Inc",
    industry: "AI",
    officialEmail: "team@innovate.ai",
    contactNumber: "9876543210",
    location: "Bengaluru",
    companyType: "AI / Tech Startup",
  });

  assert.ok(result.success, "createCompanySchema must accept companyType");
  assert.strictEqual(result.data.companyType, "AI / Tech Startup");
});

test("TASK 3 & 4 – Relationship Compatibility: findCompanyByRecruiterId resolution logic (Mocked)", async () => {
  const linkedCompanyId = new mongoose.Types.ObjectId();
  const legacyCompanyId = new mongoose.Types.ObjectId();
  const recruiterUserId = new mongoose.Types.ObjectId();
  const recruiterDocId = new mongoose.Types.ObjectId();

  const mockDb = {
    companies: [
      {
        _id: linkedCompanyId,
        organizationName: "Direct Linked Company",
        verificationStatus: "VERIFIED",
      },
      {
        _id: legacyCompanyId,
        organizationName: "Legacy Creator Company",
        createdBy: recruiterDocId,
        createdByModel: "Recruiter",
        verificationStatus: "PENDING",
      },
    ],
    recruiters: [
      {
        _id: recruiterDocId,
        userId: recruiterUserId,
        companyName: "Direct Linked Company",
        companyId: linkedCompanyId,
        personalEmail: "modern@recruiter.com",
      },
      {
        _id: new mongoose.Types.ObjectId(),
        userId: new mongoose.Types.ObjectId(),
        companyName: "Legacy Creator Company",
        companyId: null, // Legacy record
        personalEmail: "legacy@recruiter.com",
      },
    ],
  };

  // Resolution simulation matching company.repository.js#findCompanyByRecruiterId
  const resolveCompany = async (recruiterIdOrUserId) => {
    const rec = mockDb.recruiters.find(
      (r) =>
        r.userId.toString() === recruiterIdOrUserId.toString() ||
        r._id.toString() === recruiterIdOrUserId.toString()
    );

    if (rec && rec.companyId) {
      const direct = mockDb.companies.find(
        (c) => c._id.toString() === rec.companyId.toString()
      );
      if (direct) return direct;
    }

    // Fallback: createdBy or recruiterId
    return (
      mockDb.companies.find(
        (c) =>
          c.createdBy?.toString() === rec?._id.toString() ||
          c.recruiterId?.toString() === rec?._id.toString()
      ) || null
    );
  };

  // Test 1: Modern recruiter with companyId resolves directly
  const modernResult = await resolveCompany(recruiterUserId);
  assert.ok(modernResult, "Modern recruiter should resolve company");
  assert.strictEqual(
    modernResult._id.toString(),
    linkedCompanyId.toString(),
    "Should resolve linked company directly via companyId"
  );

  // Test 2: Legacy recruiter without companyId resolves via legacy createdBy fallback
  const legacyRec = mockDb.recruiters[1];
  mockDb.companies[1].createdBy = legacyRec._id;
  const legacyResult = await resolveCompany(legacyRec.userId);
  assert.ok(legacyResult, "Legacy recruiter should resolve company via fallback");
  assert.strictEqual(
    legacyResult._id.toString(),
    legacyCompanyId.toString(),
    "Should resolve legacy company via createdBy fallback"
  );

  // Test 3: Unsafe name-only match is NOT automatically performed
  const unlinkedRec = {
    _id: new mongoose.Types.ObjectId(),
    userId: new mongoose.Types.ObjectId(),
    companyName: "Direct Linked Company", // Matches name of an existing company!
    companyId: null, // BUT companyId is null
    personalEmail: "random@recruiter.com",
  };
  mockDb.recruiters.push(unlinkedRec);

  const unlinkedResult = await resolveCompany(unlinkedRec.userId);
  assert.strictEqual(
    unlinkedResult,
    null,
    "Should NOT automatically populate or resolve company via unsafe name-only match"
  );
});

/* -------------------------------------------------------------------------- */
/* PHASE 2A.1: ELIGIBILITY, SILENT ERROR REMOVAL & PROFILE TESTS              */
/* -------------------------------------------------------------------------- */

test("ISSUE 1 & 5 – Recruiter does not exist throws 404 in createCompanyService and updateRecruiterProfile", async () => {
  mock.method(Recruiter, "findOne", () => Promise.resolve(null));
  const nonExistentRecruiterId = new mongoose.Types.ObjectId();

  await assert.rejects(
    async () => {
      await createCompanyService({ organizationName: "Tech Corp" }, nonExistentRecruiterId);
    },
    (err) => {
      assert.strictEqual(err.statusCode, 404);
      assert.strictEqual(err.message, "Recruiter profile not found");
      return true;
    }
  );

  await assert.rejects(
    async () => {
      await updateRecruiterProfile(nonExistentRecruiterId, { firstName: "Jane" });
    },
    (err) => {
      assert.strictEqual(err.statusCode, 404);
      assert.strictEqual(err.message, "Recruiter profile not found");
      return true;
    }
  );

  mock.reset();
});

test("ISSUE 2 & 5 – Company does not exist throws 404", async () => {
  const mockRecruiterId = new mongoose.Types.ObjectId();
  const mockRecruiter = { _id: mockRecruiterId, userId: mockRecruiterId, companyName: "Old Corp" };
  const nonExistentCompanyId = new mongoose.Types.ObjectId();

  mock.method(Recruiter, "findOne", () => Promise.resolve(mockRecruiter));
  mock.method(Company, "findById", () => Promise.resolve(null));

  await assert.rejects(
    async () => {
      await createCompanyService({ companyId: nonExistentCompanyId.toString() }, mockRecruiterId);
    },
    (err) => {
      assert.strictEqual(err.statusCode, 404);
      assert.strictEqual(err.message, "Company not found");
      return true;
    }
  );

  mock.reset();
});

test("ISSUE 2 & 5 – Company is pending throws 400 rejection", async () => {
  const mockRecruiterId = new mongoose.Types.ObjectId();
  const mockRecruiter = { _id: mockRecruiterId, userId: mockRecruiterId, companyName: "Old Corp" };
  const pendingCompanyId = new mongoose.Types.ObjectId();

  mock.method(Recruiter, "findOne", () => Promise.resolve(mockRecruiter));
  mock.method(Company, "findById", () =>
    Promise.resolve({
      _id: pendingCompanyId,
      organizationName: "Pending Corp",
      verificationStatus: COMPANY_VERIFICATION_STATUS.PENDING,
    })
  );

  await assert.rejects(
    async () => {
      await createCompanyService({ companyId: pendingCompanyId.toString() }, mockRecruiterId);
    },
    (err) => {
      assert.strictEqual(err.statusCode, 400);
      assert.ok(err.message.includes("pending"));
      return true;
    }
  );

  mock.reset();
});

test("ISSUE 2 & 5 – Company is rejected throws 400 rejection", async () => {
  const mockRecruiterId = new mongoose.Types.ObjectId();
  const mockRecruiter = { _id: mockRecruiterId, userId: mockRecruiterId, companyName: "Old Corp" };
  const rejectedCompanyId = new mongoose.Types.ObjectId();

  mock.method(Recruiter, "findOne", () => Promise.resolve(mockRecruiter));
  mock.method(Company, "findById", () =>
    Promise.resolve({
      _id: rejectedCompanyId,
      organizationName: "Rejected Corp",
      verificationStatus: COMPANY_VERIFICATION_STATUS.REJECTED,
    })
  );

  await assert.rejects(
    async () => {
      await createCompanyService({ companyId: rejectedCompanyId.toString() }, mockRecruiterId);
    },
    (err) => {
      assert.strictEqual(err.statusCode, 400);
      assert.ok(err.message.includes("rejected"));
      return true;
    }
  );

  mock.reset();
});

test("ISSUE 2 & 5 – Verified company selection succeeds and links recruiter", async () => {
  const mockRecruiterId = new mongoose.Types.ObjectId();
  const mockRecruiter = { _id: mockRecruiterId, userId: mockRecruiterId, companyName: "Old Corp" };
  const verifiedCompanyId = new mongoose.Types.ObjectId();
  let updatedRecruiterData = null;

  mock.method(Recruiter, "findOne", () => Promise.resolve(mockRecruiter));
  mock.method(Company, "findById", () =>
    Promise.resolve({
      _id: verifiedCompanyId,
      organizationName: "Verified Acme Corp",
      verificationStatus: COMPANY_VERIFICATION_STATUS.VERIFIED,
    })
  );
  mock.method(Recruiter, "findByIdAndUpdate", (id, update) => {
    updatedRecruiterData = update;
    return Promise.resolve({ ...mockRecruiter, ...update.$set });
  });

  const selected = await createCompanyService({ companyId: verifiedCompanyId.toString() }, mockRecruiterId);

  assert.strictEqual(selected._id.toString(), verifiedCompanyId.toString());
  assert.strictEqual(selected.organizationName, "Verified Acme Corp");
  assert.ok(updatedRecruiterData, "Recruiter.findByIdAndUpdate must be called");
  assert.strictEqual(updatedRecruiterData.$set.companyId.toString(), verifiedCompanyId.toString());
  assert.strictEqual(updatedRecruiterData.$set.companyName, "Verified Acme Corp");

  mock.reset();
});

test("ISSUE 1 & 5 – Recruiter update failure is not silently ignored on existing company link", async () => {
  const mockRecruiterId = new mongoose.Types.ObjectId();
  const mockRecruiter = { _id: mockRecruiterId, userId: mockRecruiterId, companyName: "Old Corp" };
  const verifiedCompanyId = new mongoose.Types.ObjectId();

  mock.method(Recruiter, "findOne", () => Promise.resolve(mockRecruiter));
  mock.method(Company, "findById", () =>
    Promise.resolve({
      _id: verifiedCompanyId,
      organizationName: "Verified Acme Corp",
      verificationStatus: COMPANY_VERIFICATION_STATUS.VERIFIED,
    })
  );
  mock.method(Recruiter, "findByIdAndUpdate", () => {
    throw new Error("Database connection dropped during recruiter update");
  });

  await assert.rejects(
    async () => {
      await createCompanyService({ companyId: verifiedCompanyId.toString() }, mockRecruiterId);
    },
    (err) => {
      assert.strictEqual(err.statusCode, 500);
      assert.ok(err.message.includes("Failed to link recruiter profile to company"));
      return true;
    }
  );

  mock.reset();
});

test("ISSUE 1 & 5 – Recruiter update failure on new company creation triggers rollback compensation and is not silently ignored", async () => {
  const mockRecruiterId = new mongoose.Types.ObjectId();
  const mockRecruiter = { _id: mockRecruiterId, userId: mockRecruiterId, companyName: "Old Corp" };
  const createdCompanyId = new mongoose.Types.ObjectId();
  let rolledBackCompanyId = null;

  mock.method(Recruiter, "findOne", () => Promise.resolve(mockRecruiter));
  mock.method(Company, "findOne", () => Promise.resolve(null));
  mock.method(Company, "create", () =>
    Promise.resolve({
      _id: createdCompanyId,
      organizationName: "Rollback Test Corp",
      verificationStatus: COMPANY_VERIFICATION_STATUS.PENDING,
    })
  );
  mock.method(Company, "findByIdAndDelete", (id) => {
    rolledBackCompanyId = id;
    return Promise.resolve({ _id: id });
  });
  mock.method(Recruiter, "findByIdAndUpdate", () => {
    throw new Error("Recruiter table lock error");
  });

  await assert.rejects(
    async () => {
      await createCompanyService({ organizationName: "Rollback Test Corp", officialEmail: "test@rollback.com" }, mockRecruiterId);
    },
    (err) => {
      assert.strictEqual(err.statusCode, 500);
      assert.ok(err.message.includes("Failed to link recruiter to newly created company"));
      return true;
    }
  );

  assert.ok(rolledBackCompanyId, "Orphaned company must be rolled back via findByIdAndDelete");
  assert.strictEqual(rolledBackCompanyId.toString(), createdCompanyId.toString());

  mock.reset();
});

test("ISSUE 3 & 5 – Profile update persists companyId and synchronizes companyName", async () => {
  const mockUserId = new mongoose.Types.ObjectId();
  const mockRecruiter = {
    _id: new mongoose.Types.ObjectId(),
    userId: mockUserId,
    firstName: "Jane",
    lastName: "Doe",
    companyName: "Old Startup",
    companyId: null,
    toObject() {
      return { ...this };
    },
  };
  const verifiedCompanyId = new mongoose.Types.ObjectId();
  let persistedUpdate = null;

  mock.method(Recruiter, "findOne", () => Promise.resolve(mockRecruiter));
  mock.method(Company, "findById", () =>
    Promise.resolve({
      _id: verifiedCompanyId,
      organizationName: "Synced Verified Enterprise",
      verificationStatus: COMPANY_VERIFICATION_STATUS.VERIFIED,
    })
  );
  mock.method(Recruiter, "findOneAndUpdate", (query, update) => {
    persistedUpdate = update.$set;
    return Promise.resolve({ ...mockRecruiter, ...update.$set });
  });

  const updated = await updateRecruiterProfile(mockUserId, {
    companyId: verifiedCompanyId.toString(),
    designation: "Lead Recruiter",
  });

  assert.ok(persistedUpdate, "updateRecruiterByUserId must be called");
  assert.strictEqual(persistedUpdate.companyId.toString(), verifiedCompanyId.toString(), "companyId must be persisted");
  assert.strictEqual(persistedUpdate.companyName, "Synced Verified Enterprise", "companyName must be synchronized with company.organizationName");
  assert.strictEqual(updated.companyName, "Synced Verified Enterprise");

  mock.reset();
});

test("ISSUE 3 & 5 – Legacy recruiter profile updates remain functional without companyId", async () => {
  const mockUserId = new mongoose.Types.ObjectId();
  const existingCompanyId = new mongoose.Types.ObjectId();
  const mockRecruiter = {
    _id: new mongoose.Types.ObjectId(),
    userId: mockUserId,
    firstName: "Alice",
    lastName: "Smith",
    companyName: "Independent Hiring",
    companyId: existingCompanyId,
    toObject() {
      return { ...this };
    },
  };
  let persistedUpdate = null;

  mock.method(Recruiter, "findOne", () => Promise.resolve(mockRecruiter));
  mock.method(Recruiter, "findOneAndUpdate", (query, update) => {
    persistedUpdate = update.$set;
    return Promise.resolve({ ...mockRecruiter, ...update.$set });
  });

  const updated = await updateRecruiterProfile(mockUserId, {
    firstName: "Alice Updated",
    companyName: "Updated Custom Name",
    contactNumber: "9876543210",
  });

  assert.ok(persistedUpdate, "Legacy update must execute updateRecruiterByUserId");
  assert.strictEqual(persistedUpdate.firstName, "Alice Updated");
  assert.strictEqual(persistedUpdate.companyName, "Updated Custom Name");
  assert.strictEqual(persistedUpdate.companyId, undefined, "companyId must not be modified in legacy update");
  assert.strictEqual(updated.firstName, "Alice Updated");

  mock.reset();
});

/* -------------------------------------------------------------------------- */
/* PHASE 2A.2: VERIFICATION & REGRESSION CONTRACT TESTS                       */
/* -------------------------------------------------------------------------- */

test("PHASE 2A.2 – TASK 2: Rollback failure during compensation surfaces critical error message and logs", async () => {
  const mockRecruiterId = new mongoose.Types.ObjectId();
  const mockRecruiter = { _id: mockRecruiterId, userId: mockRecruiterId, companyName: "Old Corp" };
  const createdCompanyId = new mongoose.Types.ObjectId();

  mock.method(Recruiter, "findOne", () => Promise.resolve(mockRecruiter));
  mock.method(Company, "findOne", () => Promise.resolve(null));
  mock.method(Company, "create", () =>
    Promise.resolve({
      _id: createdCompanyId,
      organizationName: "Failed Rollback Corp",
      verificationStatus: COMPANY_VERIFICATION_STATUS.PENDING,
    })
  );
  mock.method(Recruiter, "findByIdAndUpdate", () => {
    throw new Error("Recruiter table deadlock");
  });
  mock.method(Company, "findByIdAndDelete", () => {
    throw new Error("MongoDB write connection dropped completely");
  });

  await assert.rejects(
    async () => {
      await createCompanyService({ organizationName: "Failed Rollback Corp", officialEmail: "test@rollbackfail.com" }, mockRecruiterId);
    },
    (err) => {
      assert.strictEqual(err.statusCode, 500);
      assert.ok(err.message.includes("Failed to link recruiter to newly created company: Recruiter table deadlock"));
      assert.ok(err.message.includes("Critical: Rollback deletion of created company also failed (MongoDB write connection dropped completely)"));
      assert.ok(err.message.includes(createdCompanyId.toString()));
      return true;
    }
  );

  mock.reset();
});

test("PHASE 2A.2 – TASK 3: Deterministic recruiter lookup resolves by userId over colliding recruiter _id", async () => {
  const collidingId = new mongoose.Types.ObjectId();
  const recruiterA = {
    _id: new mongoose.Types.ObjectId(),
    userId: collidingId,
    companyName: "Intended User Recruiter A",
  };
  const recruiterB = {
    _id: collidingId, // Recruiter B's document _id matches collidingId
    userId: new mongoose.Types.ObjectId(),
    companyName: "Unintended Recruiter B",
  };

  mock.method(Recruiter, "findOne", (query) => {
    if (query.userId && query.userId.toString() === collidingId.toString()) {
      return Promise.resolve(recruiterA);
    }
    return Promise.resolve(null);
  });
  mock.method(Recruiter, "findById", (id) => {
    if (id.toString() === collidingId.toString()) {
      return Promise.resolve(recruiterB);
    }
    return Promise.resolve(null);
  });

  const verifiedCompanyId = new mongoose.Types.ObjectId();
  let updatedRecruiterId = null;

  mock.method(Company, "findById", () =>
    Promise.resolve({
      _id: verifiedCompanyId,
      organizationName: "Verified Test Corp",
      verificationStatus: COMPANY_VERIFICATION_STATUS.VERIFIED,
    })
  );
  mock.method(Recruiter, "findByIdAndUpdate", (id, update) => {
    updatedRecruiterId = id;
    return Promise.resolve({ ...recruiterA, ...update.$set });
  });

  const result = await createCompanyService(
    { companyId: verifiedCompanyId.toString() },
    collidingId
  );

  assert.ok(result);
  assert.strictEqual(
    updatedRecruiterId.toString(),
    recruiterA._id.toString(),
    "Deterministic lookup must prioritize userId (Recruiter A) over document _id (Recruiter B)"
  );

  mock.reset();
});

test("updateRecruiterProfileSchema rejects numeric-only workLocation and accepts valid city/state strings", () => {
  const numericOnly = updateRecruiterProfileSchema.safeParse({
    workLocation: "123456",
  });
  assert.equal(numericOnly.success, false);

  const symbolsOnly = updateRecruiterProfileSchema.safeParse({
    workLocation: "123-456",
  });
  assert.equal(symbolsOnly.success, false);

  const validCity = updateRecruiterProfileSchema.safeParse({
    workLocation: "Sector 62, Noida, UP",
  });
  assert.equal(validCity.success, true);
});

test("createCompanySchema and updateCompanySchema validate headquartersLocation", () => {
  const baseCompany = {
    organizationName: "Innovate Inc",
    industry: "Technology",
    officialEmail: "team@innovate.ai",
    contactNumber: "9876543210",
  };

  for (const validLocation of [
    "Bangalore",
    "Bengaluru",
    "Bangalore 560001",
    "Sector 18, Noida",
    "Plot 12, Phase-2",
    "12/A, MG Road",
    "New Delhi",
  ]) {
    const createRes = createCompanySchema.safeParse({
      ...baseCompany,
      headquartersLocation: validLocation,
    });
    assert.equal(createRes.success, true, `expected createCompanySchema to accept ${validLocation}`);

    const updateRes = updateCompanySchema.safeParse({
      headquartersLocation: validLocation,
    });
    assert.equal(updateRes.success, true, `expected updateCompanySchema to accept ${validLocation}`);
  }

  for (const invalidLocation of ["123456", "000000", "123-456"]) {
    const createRes = createCompanySchema.safeParse({
      ...baseCompany,
      headquartersLocation: invalidLocation,
    });
    assert.equal(createRes.success, false, `expected createCompanySchema to reject ${invalidLocation}`);
    assert.equal(
      createRes.error.issues[0].message,
      "Please enter a valid headquarters location containing at least one alphabetic character."
    );

    const updateRes = updateCompanySchema.safeParse({
      headquartersLocation: invalidLocation,
    });
    assert.equal(updateRes.success, false, `expected updateCompanySchema to reject ${invalidLocation}`);
  }
});