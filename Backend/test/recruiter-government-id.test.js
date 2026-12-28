import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { validate } = await import("../src/middlewares/validate.middleware.js");
const { updateRecruiterProfileSchema } = await import(
  "../src/modules/recruiter/validations/profile.validation.js"
);
const {
  createManagedHrAccountSchema,
  updateManagedHrAccountSchema,
} = await import(
  "../src/modules/admin/recruiter-management/validations/managed-hr-management.validation.js"
);
const {
  getRecruiterProfile,
  updateRecruiterProfile,
} = await import("../src/modules/recruiter/services/profile.service.js");
const { default: Recruiter } = await import(
  "../src/modules/recruiter/models/recruiter.model.js"
);
const { default: Company } = await import(
  "../src/modules/company/models/company.model.js"
);
const { mapRecruiterProfile } = await import(
  "../src/modules/admin/recruiter-management/utils/recruiter-overview.utils.js"
);
const {
  ALLOWED_GOVERNMENT_ID_TYPES,
  verifyVerhoeff,
  computeAadhaarHash,
} = await import("../src/modules/recruiter/helper/governmentId.helper.js");

const runValidate = (schema, body) => {
  let statusCode = null;
  let responseBody = null;
  let nextCalled = false;
  const req = { body };
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      responseBody = payload;
      return this;
    },
  };
  validate(schema)(req, res, () => {
    nextCalled = true;
  });
  return { statusCode, responseBody, nextCalled, parsedBody: req.body };
};

const baseRecruiter = {
  _id: "507f1f77bcf86cd799010203",
  firstName: "Asha",
  lastName: "Rao",
  companyName: "Acme Inc",
  personalEmail: "asha@acme.com",
  contactNumber: "9876543210",
  whatsappNumber: "9876543211",
  designation: "HR Manager",
  workLocation: "Bengaluru",
  companyId: null,
};

test("validate rejects invalid governmentIdType enum on recruiter and managed-HR schemas", () => {
  for (const schema of [
    updateRecruiterProfileSchema,
    updateManagedHrAccountSchema,
  ]) {
    const res = runValidate(schema, {
      governmentIdType: "Aadhaar",
      idNumber: "999941057058",
    });
    assert.equal(res.nextCalled, false);
    assert.equal(res.statusCode, 400);
    assert.ok(
      res.responseBody.errors.some((e) => e.field === "governmentIdType"),
    );
  }

  const createRes = runValidate(createManagedHrAccountSchema, {
    name: "Test HR",
    email: "hr@hireshala.com",
    mobile: "9876543210",
    governmentIdType: "Student ID",
    idNumber: "123456",
  });
  assert.equal(createRes.nextCalled, false);
  assert.equal(createRes.statusCode, 400);
  assert.ok(
    createRes.responseBody.errors.some((e) => e.field === "governmentIdType"),
  );
});

test("Verhoeff and format validation accept valid IDs and reject invalid IDs across all 5 types", () => {
  assert.equal(verifyVerhoeff("999941057058"), true);
  assert.equal(verifyVerhoeff("999941057059"), false);

  const validCases = [
    { governmentIdType: "Aadhaar Card", idNumber: " 999941057058 " },
    { governmentIdType: "PAN Card", idNumber: " abcde1234f " },
    { governmentIdType: "Passport", idNumber: " k1234567 " },
    { governmentIdType: "Voter ID", idNumber: " abc 1234567 " },
    { governmentIdType: "Driving License", idNumber: " mh-12 20201234567 " },
  ];

  for (const payload of validCases) {
    assert.ok(ALLOWED_GOVERNMENT_ID_TYPES.includes(payload.governmentIdType));
    for (const schema of [
      updateRecruiterProfileSchema,
      updateManagedHrAccountSchema,
    ]) {
      const res = runValidate(schema, payload);
      assert.equal(
        res.nextCalled,
        true,
        `Expected ${payload.governmentIdType} (${payload.idNumber}) to pass`,
      );
    }
  }

  const invalidCases = [
    { governmentIdType: "Aadhaar Card", idNumber: "199941057058", expected: "Enter valid Aadhaar number (12 digits)" }, // starts with 1
    { governmentIdType: "Aadhaar Card", idNumber: "999941057059", expected: "Enter valid Aadhaar number (12 digits)" }, // fails Verhoeff
    { governmentIdType: "Aadhaar Card", idNumber: "99994105705", expected: "Enter valid Aadhaar number (12 digits)" }, // 11 digits
    { governmentIdType: "Aadhaar Card", idNumber: "9999410570581", expected: "Enter valid Aadhaar number (12 digits)" }, // 13 digits
    { governmentIdType: "Aadhaar Card", idNumber: "99994105705812", expected: "Enter valid Aadhaar number (12 digits)" }, // 14 digits
    { governmentIdType: "Aadhaar Card", idNumber: "99994105705a", expected: "Enter valid Aadhaar number (12 digits)" }, // alphabetic
    { governmentIdType: "Aadhaar Card", idNumber: "9999-4105-7058", expected: "Enter valid Aadhaar number (12 digits)" }, // hyphen/special
    { governmentIdType: "Aadhaar Card", idNumber: "9999@4105705", expected: "Enter valid Aadhaar number (12 digits)" }, // special char
    { governmentIdType: "PAN Card", idNumber: "ABCD12345F", expected: "Enter valid PAN number (10 characters)" },
    { governmentIdType: "Passport", idNumber: "A0123456", expected: "Enter valid Passport number (8 characters)" }, // 2nd digit 0
    { governmentIdType: "Passport", idNumber: "A1234560", expected: "Enter valid Passport number (8 characters)" }, // last digit 0
    { governmentIdType: "Voter ID", idNumber: "AB1234567", expected: "Enter valid Voter ID number (10 characters)" },
    { governmentIdType: "Driving License", idNumber: "MH122020123456", expected: "Enter valid Driving License number (15 characters)" }, // too short
  ];

  for (const payload of invalidCases) {
    for (const schema of [
      updateRecruiterProfileSchema,
      updateManagedHrAccountSchema,
    ]) {
      const res = runValidate(schema, {
        governmentIdType: payload.governmentIdType,
        idNumber: payload.idNumber,
      });
      assert.equal(
        res.nextCalled,
        false,
        `Expected ${payload.governmentIdType} (${payload.idNumber}) to fail`,
      );
      assert.equal(res.statusCode, 400);
      assert.ok(
        res.responseBody.errors.some(
          (e) => e.field === "idNumber" && e.message === payload.expected,
        ),
      );
    }
  }
});

test("updateRecruiterProfile stores masked Aadhaar and HMAC hash, never plaintext", async () => {
  const originalFindOne = Recruiter.findOne;
  const originalUpdate = Recruiter.findOneAndUpdate;
  let capturedSet = null;

  Recruiter.findOne = async () => ({
    ...baseRecruiter,
    toObject: () => ({ ...baseRecruiter }),
  });
  Recruiter.findOneAndUpdate = async (_filter, update) => {
    capturedSet = update.$set;
    return { ...baseRecruiter, ...capturedSet };
  };

  try {
    const updated = await updateRecruiterProfile("user-id", {
      governmentIdType: "Aadhaar Card",
      idNumber: "999941057058",
    });

    assert.equal(capturedSet.governmentIdType, "Aadhaar Card");
    assert.equal(capturedSet.idProofType, "Aadhaar Card");
    assert.equal(capturedSet.idNumber, "XXXX XXXX 7058");
    assert.equal(capturedSet.idNumberHash, computeAadhaarHash("999941057058"));

    assert.equal(updated.idNumber, "XXXX XXXX 7058");
    assert.equal(updated.idNumberHash, undefined);
  } finally {
    Recruiter.findOne = originalFindOne;
    Recruiter.findOneAndUpdate = originalUpdate;
  }
});

test("updateRecruiterProfile normalizes PAN, Passport, Voter ID, Driving License and clears hash", async () => {
  const originalFindOne = Recruiter.findOne;
  const originalUpdate = Recruiter.findOneAndUpdate;
  let capturedSet = null;

  Recruiter.findOne = async () => ({
    ...baseRecruiter,
    toObject: () => ({ ...baseRecruiter }),
  });
  Recruiter.findOneAndUpdate = async (_filter, update) => {
    capturedSet = update.$set;
    return { ...baseRecruiter, ...capturedSet };
  };

  try {
    const dl = await updateRecruiterProfile("user-id", {
      governmentIdType: "Driving License",
      idNumber: " mh-12 20201234567 ",
    });
    assert.equal(capturedSet.idNumber, "MH1220201234567");
    assert.equal(capturedSet.idNumberHash, "");
    assert.equal(dl.idNumber, "MH1220201234567");

    const voter = await updateRecruiterProfile("user-id", {
      governmentIdType: "Voter ID",
      idNumber: " abc 1234567 ",
    });
    assert.equal(voter.idNumber, "ABC1234567");
  } finally {
    Recruiter.findOne = originalFindOne;
    Recruiter.findOneAndUpdate = originalUpdate;
  }
});

test("subsequent profile updates sending masked Aadhaar or omitting idNumber preserve verified ID, while unverified masked input fails", async () => {
  const originalFindOne = Recruiter.findOne;
  const originalUpdate = Recruiter.findOneAndUpdate;
  let capturedSet = null;

  const storedWithAadhaar = {
    ...baseRecruiter,
    governmentIdType: "Aadhaar Card",
    idProofType: "Aadhaar Card",
    idNumber: "XXXX XXXX 7058",
  };

  Recruiter.findOne = async () => ({
    ...storedWithAadhaar,
    toObject: () => ({ ...storedWithAadhaar }),
  });
  Recruiter.findOneAndUpdate = async (_filter, update) => {
    capturedSet = update.$set;
    return { ...storedWithAadhaar, ...capturedSet };
  };

  try {
    const res1 = await updateRecruiterProfile("user-id", {
      designation: "Senior HR",
      governmentIdType: "Aadhaar Card",
      idNumber: "XXXX XXXX 7058",
    });
    assert.equal(res1.idNumber, "XXXX XXXX 7058");
    assert.equal(capturedSet.idNumber, "XXXX XXXX 7058");

    const res2 = await updateRecruiterProfile("user-id", {
      designation: "Principal HR",
    });
    assert.equal(res2.idNumber, "XXXX XXXX 7058");
    assert.equal(capturedSet.idNumber, undefined);

    await assert.rejects(
      () =>
        updateRecruiterProfile("user-id", {
          governmentIdType: "Aadhaar Card",
          idNumber: "XXXX XXXX 9999",
        }),
      (err) =>
        err.statusCode === 400 &&
        err.errors.some((e) => e.field === "idNumber"),
    );

    Recruiter.findOne = async () => ({
      ...baseRecruiter,
      toObject: () => ({ ...baseRecruiter }),
    });
    await assert.rejects(
      () =>
        updateRecruiterProfile("user-id", {
          governmentIdType: "Aadhaar Card",
          idNumber: "XXXX XXXX 7058",
        }),
      (err) =>
        err.statusCode === 400 &&
        err.errors.some((e) => e.field === "idNumber"),
    );
  } finally {
    Recruiter.findOne = originalFindOne;
    Recruiter.findOneAndUpdate = originalUpdate;
  }
});

test("GET profile, Admin overview mapper, and Mongoose model transform always mask legacy 12-digit Aadhaar", async () => {
  const originalFindOne = Recruiter.findOne;
  const originalCompanyFindById = Company.findById;

  const legacyDoc = {
    ...baseRecruiter,
    governmentIdType: "Aadhaar Card",
    idProofType: "Aadhaar Card",
    idNumber: "999941057058",
    idNumberHash: "should-never-leak",
  };

  Recruiter.findOne = () => ({
    select: () => legacyDoc,
  });
  Company.findById = () => ({ lean: async () => null });

  try {
    const profile = await getRecruiterProfile("user-id");
    assert.equal(profile.idNumber, "XXXX XXXX 7058");
    assert.equal(profile.idNumberHash, undefined);

    const overviewProfile = mapRecruiterProfile(legacyDoc);
    assert.equal(overviewProfile.idNumber, "XXXX XXXX 7058");

    const modelDoc = new Recruiter({
      userId: "507f1f77bcf86cd799010201",
      firstName: "Asha",
      lastName: "Rao",
      companyName: "Acme Inc",
      governmentIdType: "Aadhaar Card",
      idNumber: "9999 4105 7058",
      idNumberHash: "secret-hash",
    });
    const json = modelDoc.toJSON();
    assert.equal(json.idNumber, "XXXX XXXX 7058");
    assert.equal(json.idNumberHash, undefined);
  } finally {
    Recruiter.findOne = originalFindOne;
    Company.findById = originalCompanyFindById;
  }
});

test("updateRecruiterProfile allows empty governmentIdType and idNumber (optional identity verification)", async () => {
  const originalFindOne = Recruiter.findOne;
  const originalUpdate = Recruiter.findOneAndUpdate;
  let capturedSet = null;

  Recruiter.findOne = async () => ({
    ...baseRecruiter,
    toObject: () => ({ ...baseRecruiter }),
  });
  Recruiter.findOneAndUpdate = async (_filter, update) => {
    capturedSet = update.$set;
    return { ...baseRecruiter, ...capturedSet };
  };

  try {
    const updated = await updateRecruiterProfile("user-id", {
      designation: "Talent Partner",
      governmentIdType: "",
      idNumber: "",
    });

    assert.equal(capturedSet.governmentIdType, "");
    assert.equal(capturedSet.idProofType, "");
    assert.equal(capturedSet.idNumber, "");
    assert.equal(capturedSet.idNumberHash, "");
    assert.equal(updated.designation, "Talent Partner");
    assert.equal(updated.idNumber, "");
  } finally {
    Recruiter.findOne = originalFindOne;
    Recruiter.findOneAndUpdate = originalUpdate;
  }
});

test("switching Government ID Type with empty idNumber clears stored ID and unrelated updates preserve legacy IDs", async () => {
  const originalFindOne = Recruiter.findOne;
  const originalUpdate = Recruiter.findOneAndUpdate;
  let capturedSet = null;

  const existingWithVoter = {
    ...baseRecruiter,
    governmentIdType: "Voter ID",
    idProofType: "Voter ID",
    idNumber: "ABC1234567",
  };

  Recruiter.findOne = async () => ({
    ...existingWithVoter,
    toObject: () => ({ ...existingWithVoter }),
  });
  Recruiter.findOneAndUpdate = async (_filter, update) => {
    capturedSet = update.$set;
    return { ...existingWithVoter, ...capturedSet };
  };

  try {
    // Switching type and sending cleared idNumber through Zod schema clears old ID cleanly
    const schemaCheck = runValidate(updateRecruiterProfileSchema, {
      governmentIdType: "PAN Card",
      idNumber: "",
    });
    assert.equal(schemaCheck.nextCalled, true);

    const switched = await updateRecruiterProfile("user-id", {
      governmentIdType: "PAN Card",
      idNumber: "",
    });
    assert.equal(capturedSet.governmentIdType, "PAN Card");
    assert.equal(capturedSet.idNumber, "");
    assert.equal(switched.idNumber, "");

    // Unrelated update preserves existing legacy ID untouched
    const legacyRecruiter = {
      ...baseRecruiter,
      governmentIdType: "Aadhaar Card",
      idProofType: "Aadhaar Card",
      idNumber: "LEGACY-1234",
    };
    Recruiter.findOne = async () => ({
      ...legacyRecruiter,
      toObject: () => ({ ...legacyRecruiter }),
    });
    capturedSet = null;

    await updateRecruiterProfile("user-id", { workLocation: "Mumbai" });
    assert.equal(capturedSet.governmentIdType, undefined);
    assert.equal(capturedSet.idNumber, undefined);
  } finally {
    Recruiter.findOne = originalFindOne;
    Recruiter.findOneAndUpdate = originalUpdate;
  }
});
