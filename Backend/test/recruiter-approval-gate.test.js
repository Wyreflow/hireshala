import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  getPostingEligibility,
  assertCanPostOpportunity,
} from "../src/modules/recruiter/helper/profileCompletion.helper.js";

const completeRecruiterBase = {
  firstName: "Asha",
  lastName: "Verma",
  companyName: "Acme Corp",
  personalEmail: "asha@gmail.com",
  contactNumber: "9876543210",
  whatsappNumber: "9876543210",
  designation: "HR Manager",
  workLocation: "Pune",
};

const completeCompanyBase = {
  organizationName: "Acme Corp",
  officialEmail: "hr@acme.com",
  contactNumber: "9876543210",
  industry: "Technology",
  companySize: "51-200",
  headquartersLocation: "Pune",
  fullAddress: "123 Tech Park, Pune",
};

describe("Recruiter posting eligibility approval gate", () => {
  it("blocks rejected recruiter from posting even when profile and company are 100% complete", () => {
    const recruiter = { ...completeRecruiterBase, accountStatus: "rejected" };
    const result = getPostingEligibility(recruiter, completeCompanyBase);
    assert.equal(result.canPost, false);
    assert.equal(result.reasons[0].type, "RECRUITER_ACCOUNT_REJECTED");

    assert.throws(
      () => assertCanPostOpportunity(recruiter, completeCompanyBase),
      (err) => err.statusCode === 403 && err.code === "RECRUITER_ACCOUNT_REJECTED",
    );
  });

  it("allows under_review (first-time / mark pending) recruiter to post when profile and company are complete", () => {
    const recruiter = { ...completeRecruiterBase, accountStatus: "under_review" };
    const result = getPostingEligibility(recruiter, completeCompanyBase);
    assert.equal(result.canPost, true);
    assert.equal(result.reasons.length, 0);
  });

  it("allows on_hold recruiter to post when profile and company are complete", () => {
    const recruiter = { ...completeRecruiterBase, accountStatus: "on_hold" };
    const result = getPostingEligibility(recruiter, completeCompanyBase);
    assert.equal(result.canPost, true);
    assert.equal(result.reasons.length, 0);
  });

  it("allows approved recruiter with complete profile and company to post", () => {
    const recruiter = { ...completeRecruiterBase, accountStatus: "approved" };
    const result = getPostingEligibility(recruiter, completeCompanyBase);
    assert.equal(result.canPost, true);
    assert.equal(result.reasons.length, 0);
  });
});
