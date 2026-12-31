import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { getRecruiterProfile, updateRecruiterProfile } = await import(
  "../src/modules/recruiter/services/profile.service.js"
);
const { default: Recruiter } = await import(
  "../src/modules/recruiter/models/recruiter.model.js"
);
const { default: Company } = await import(
  "../src/modules/company/models/company.model.js"
);
const { getProfile } = await import(
  "../src/modules/recruiter/controllers/recruiter.controller.js"
);

const recruiterData = {
  firstName: "Asha",
  lastName: "Rao",
  companyName: "Acme Inc",
  personalEmail: "asha@acme.com",
  contactNumber: "9876543210",
  whatsappNumber: "9876543211",
  designation: "HR Manager",
  workLocation: "Bengaluru",
};

const companyData = {
  organizationName: "Acme Inc",
  officialEmail: "hr@acme.com",
  contactNumber: "9876543210",
  industry: "Technology",
  companySize: "51-200",
  headquartersLocation: "Bengaluru",
  fullAddress: "MG Road, Bengaluru",
};

test("getRecruiterProfile exposes completion metadata", async () => {
  const originalFindOne = Recruiter.findOne;
  const originalCompanyFindById = Company.findById;
  let selectedField;
  Recruiter.findOne = () => ({
    select(field) {
      selectedField = field;
      return {
        ...recruiterData,
        _id: "507f1f77bcf86cd799010203",
        recruiterUniqueId: "HSRSTORED",
        companyId: "company-id",
      };
    },
  });
  Company.findById = () => ({ lean: async () => companyData });

  try {
    const profile = await getRecruiterProfile("user-id");
    assert.equal(selectedField, "+recruiterUniqueId");
    assert.equal(profile.uniqueId, "HSRSTORED");
    assert.equal(profile.recruiterId, "HSRSTORED");
    assert.equal(profile.recruiterUniqueId, undefined);
    assert.equal(profile.profileCompletion.completed, true);
    assert.equal(profile.companyCompletion.completed, true);
    assert.equal(profile.canPostOpportunities, true);
  } finally {
    Recruiter.findOne = originalFindOne;
    Company.findById = originalCompanyFindById;
  }
});

test("getRecruiterProfile returns the admin-assigned ID for managed recruiters", async () => {
  const originalFindOne = Recruiter.findOne;
  Recruiter.findOne = () => ({
    select() {
      return {
        ...recruiterData,
        _id: "507f1f77bcf86cd799010203",
        recruiterUniqueId: "HSRSTORED",
        managedHiringHrId: "HSMR-1042",
        companyId: null,
      };
    },
  });

  try {
    const profile = await getRecruiterProfile("user-id");
    assert.equal(profile.recruiterId, "HSMR-1042");
    assert.equal(profile.uniqueId, "HSRSTORED");
  } finally {
    Recruiter.findOne = originalFindOne;
  }
});

test("getRecruiterProfile handles a recruiter without a company", async () => {
  const originalFindOne = Recruiter.findOne;
  Recruiter.findOne = () => ({
    select() {
      return {
        ...recruiterData,
        _id: "507f1f77bcf86cd799010203",
        companyId: null,
      };
    },
  });

  try {
    const profile = await getRecruiterProfile("user-id");
    assert.equal(profile.uniqueId, "HSR010203");
    assert.equal(profile.recruiterUniqueId, undefined);
    assert.equal(profile.profileCompletion.completed, true);
    assert.equal(profile.companyCompletion.completed, false);
    assert.equal(profile.canPostOpportunities, false);
  } finally {
    Recruiter.findOne = originalFindOne;
  }
});

test("GET recruiter profile exposes assigned IDs without exposing recruiterUniqueId", async () => {
  const originalFindOne = Recruiter.findOne;
  Recruiter.findOne = () => ({
    select() {
      return {
        ...recruiterData,
        _id: "507f1f77bcf86cd799010203",
        recruiterUniqueId: "HSRSTORED",
        managedHiringHrId: "HSMR-1042",
        companyId: null,
      };
    },
  });

  const res = {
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
  let controllerError;

  try {
    await getProfile(
      { user: { id: "user-id", email: "asha@acme.com" } },
      res,
      (error) => {
        controllerError = error;
      }
    );
    assert.equal(controllerError, undefined);
    assert.equal(res.body.data.uniqueId, "HSRSTORED");
    assert.equal(res.body.data.recruiterId, "HSMR-1042");
    assert.equal(res.body.data.recruiterUniqueId, undefined);
  } finally {
    Recruiter.findOne = originalFindOne;
  }
});

test("updateRecruiterProfile recalculates profileCompleted from all fields", async () => {
  const originalFindOne = Recruiter.findOne;
  const originalUpdate = Recruiter.findOneAndUpdate;
  let captured = null;
  Recruiter.findOne = async () => ({
    ...recruiterData,
    companyId: null,
    toObject: () => ({ ...recruiterData, companyId: null }),
  });
  Recruiter.findOneAndUpdate = async (_filter, update) => {
    captured = update.$set;
    return { ...recruiterData, ...captured };
  };

  try {
    const complete = await updateRecruiterProfile("user-id", {
      ...recruiterData,
      companyId: null,
      contactNo: recruiterData.contactNumber,
      whatsappNo: recruiterData.whatsappNumber,
    });
    assert.equal(complete.profileCompleted, true);

    await updateRecruiterProfile("user-id", {
      ...recruiterData,
      companyId: null,
      designation: "",
      contactNo: recruiterData.contactNumber,
      whatsappNo: recruiterData.whatsappNumber,
    });
    assert.equal(captured.profileCompleted, false);
  } finally {
    Recruiter.findOne = originalFindOne;
    Recruiter.findOneAndUpdate = originalUpdate;
  }
});

test("updateRecruiterProfile resets rejected recruiter back to under_review and clears rejectionReason", async () => {
  const originalFindOne = Recruiter.findOne;
  const originalUpdate = Recruiter.findOneAndUpdate;
  let captured = null;

  const rejectedDoc = {
    ...recruiterData,
    accountStatus: "rejected",
    rejectionReason: "Fix designation",
    companyId: null,
  };

  Recruiter.findOne = async () => ({
    ...rejectedDoc,
    toObject: () => ({ ...rejectedDoc }),
  });
  Recruiter.findOneAndUpdate = async (_filter, update) => {
    captured = update.$set;
    return { ...rejectedDoc, ...captured };
  };

  try {
    const updated = await updateRecruiterProfile("user-id", {
      designation: "Senior HR Manager",
    });
    assert.equal(captured.accountStatus, "under_review");
    assert.equal(captured.rejectionReason, "");
    assert.equal(updated.accountStatus, "under_review");
    assert.equal(updated.rejectionReason, "");
  } finally {
    Recruiter.findOne = originalFindOne;
    Recruiter.findOneAndUpdate = originalUpdate;
  }
});

test("updateRecruiterProfile rejects approved non-managed recruiters with 403 PROFILE_LOCKED and getRecruiterProfile exposes isProfileLocked", async () => {
  const originalFindOne = Recruiter.findOne;
  const originalUpdate = Recruiter.findOneAndUpdate;
  const originalCompanyFindById = Company.findById;
  let updateCalled = false;

  const approvedDoc = {
    ...recruiterData,
    _id: "507f1f77bcf86cd799010299",
    accountStatus: "approved",
    companyId: "company-id",
  };

  Recruiter.findOne = () => {
    const query = Promise.resolve(approvedDoc);
    query.select = async () => approvedDoc;
    return query;
  };
  Recruiter.findOneAndUpdate = async () => {
    updateCalled = true;
    return approvedDoc;
  };
  Company.findById = () => ({ lean: async () => companyData });

  try {
    const profile = await getRecruiterProfile("user-id");
    assert.equal(profile.isProfileLocked, true);
    assert.equal(profile.isCompanyLocked, true);

    await assert.rejects(
      () => updateRecruiterProfile("user-id", { designation: "Director" }),
      (error) => error.statusCode === 403 && error.code === "PROFILE_LOCKED"
    );
    assert.equal(updateCalled, false);
  } finally {
    Recruiter.findOne = originalFindOne;
    Recruiter.findOneAndUpdate = originalUpdate;
    Company.findById = originalCompanyFindById;
  }
});
