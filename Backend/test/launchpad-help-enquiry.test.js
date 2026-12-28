import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

import { createHelpEnquirySchema } from "../src/modules/premium/validations/launchpadHelpEnquiry.validation.js";
import { submitHelpEnquiry } from "../src/modules/premium/services/launchpadHelpEnquiry.service.js";
import LaunchpadHelpEnquiry from "../src/modules/premium/models/launchpadHelpEnquiry.model.js";

const validPayload = {
  fullName: "Asha Rao",
  mobileNumber: "9876543210",
  email: "Asha@Example.com",
  city: "Bengaluru",
  college: "RV College",
  qualification: "B.Tech / B.E.",
  academicStatus: "Final Year Student",
  passingYear: "2026",
  careerDomain: "Software Development",
  workMode: "Hybrid",
  preferredLocation: "",
  experienceLevel: "Fresher - No Work Experience",
  skills: "React, Node.js",
  joiningAvailability: "Immediately",
  programCommitment: "Yes, I am available",
  topic: "PARTNER_COMPANIES",
  question: "",
  contactMethod: "WhatsApp",
  callbackTime: "",
  consentAccepted: true,
};

test("createHelpEnquirySchema accepts all new fields and allows optional question", () => {
  const result = createHelpEnquirySchema.safeParse(validPayload);
  assert.equal(result.success, true);
  assert.equal(result.data.email, "asha@example.com");
  assert.equal(result.data.question, "");
});

test("createHelpEnquirySchema rejects missing required enquiry fields or unchecked consent", () => {
  const result = createHelpEnquirySchema.safeParse({
    ...validPayload,
    city: "",
    consentAccepted: false,
  });
  assert.equal(result.success, false);
  const fields = result.error.issues.map((issue) => issue.path.join("."));
  assert.ok(fields.includes("city"));
  assert.ok(fields.includes("consentAccepted"));
});

test("submitHelpEnquiry returns existing active ticket instead of creating a duplicate", async () => {
  const origFindOne = LaunchpadHelpEnquiry.findOne;
  const origCreate = LaunchpadHelpEnquiry.create;
  let createCalled = false;

  LaunchpadHelpEnquiry.findOne = () => ({
    sort: () => ({
      lean: async () => ({
        _id: "6735a1b2c3d4e5f67890abcd",
        fullName: "Asha Rao",
        email: "asha@example.com",
        mobileNumber: "9876543210",
        topic: "PARTNER_COMPANIES",
        status: "NEW",
        createdAt: new Date("2026-12-23T10:00:00.000Z"),
      }),
    }),
  });
  LaunchpadHelpEnquiry.create = async () => {
    createCalled = true;
    return {};
  };

  try {
    const res = await submitHelpEnquiry(validPayload, "user-1");
    assert.equal(res.alreadyExists, true);
    assert.equal(res.enquiry.ticketNumber, "CLP-90ABCD");
    assert.equal(res.enquiry.status, "PENDING");
    assert.equal(createCalled, false);
  } finally {
    LaunchpadHelpEnquiry.findOne = origFindOne;
    LaunchpadHelpEnquiry.create = origCreate;
  }
});

test("submitHelpEnquiry creates a new ticket with all fields when no active enquiry exists", async () => {
  const origFindOne = LaunchpadHelpEnquiry.findOne;
  const origCreate = LaunchpadHelpEnquiry.create;
  let createdDoc = null;

  LaunchpadHelpEnquiry.findOne = () => ({
    sort: () => ({ lean: async () => null }),
  });
  LaunchpadHelpEnquiry.create = async (doc) => {
    createdDoc = doc;
    return {
      _id: "6735a1b2c3d4e5f67890ef01",
      ...doc,
      status: "NEW",
      createdAt: new Date("2026-12-24T10:00:00.000Z"),
    };
  };

  try {
    const res = await submitHelpEnquiry(validPayload, "user-1");
    assert.equal(res.alreadyExists, false);
    assert.equal(res.enquiry.ticketNumber, "CLP-90EF01");
    assert.equal(res.enquiry.city, "Bengaluru");
    assert.equal(res.enquiry.college, "RV College");
    assert.equal(res.enquiry.skills, "React, Node.js");
    assert.equal(createdDoc.consentAccepted, true);
  } finally {
    LaunchpadHelpEnquiry.findOne = origFindOne;
    LaunchpadHelpEnquiry.create = origCreate;
  }
});
