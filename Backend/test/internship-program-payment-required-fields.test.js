import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

import internshipProgramPaymentService, {
  cleanInternshipSelection,
} from "../src/modules/premium/services/internshipProgramPayment.service.js";
import Candidate from "../src/modules/candidate/models/candidate.model.js";
import PricingModel from "../src/modules/admin/content-management/models/pricing-model.model.js";
import paymentRepository from "../src/modules/payment/repositories/payment.repository.js";
import paymentService from "../src/modules/payment/services/payment.service.js";

const validDetails = {
  fullName: "Aarav Kumar",
  email: "Aarav@Example.com",
  mobile: "9876543210",
  profile: "Cloud Engineering",
  candidateType: "Student",
  agreed: true,
};

test("cleanInternshipSelection requires valid candidate and payment contact details", () => {
  assert.throws(
    () => cleanInternshipSelection({ ...validDetails, agreed: false }, ["Cloud Engineering"]),
    /Accept the Internship Program terms/i
  );
  assert.throws(
    () => cleanInternshipSelection({ ...validDetails, candidateType: "" }, ["Cloud Engineering"]),
    /Candidate type is required/i
  );
  assert.throws(
    () => cleanInternshipSelection({ ...validDetails, mobile: "1234567890" }, ["Cloud Engineering"]),
    /valid 10-digit Indian mobile number/i
  );
  assert.throws(
    () => cleanInternshipSelection({ ...validDetails, profile: "Inactive Profile" }, ["Cloud Engineering"]),
    /active internship profile/i
  );
});

test("createOrder stores validated enrollment details in the initial payment record", async () => {
  const originalCandidateFindOne = Candidate.findOne;
  const originalPricingFindOne = PricingModel.findOne;
  const originalFindSuccessfulPayment = paymentRepository.findSuccessfulPayment;
  const originalCreatePaymentOrder = paymentService.createPaymentOrder;

  try {
    Candidate.findOne = async () => ({ _id: "candidate-1" });
    PricingModel.findOne = () => ({
      lean: async () => ({
        price: 1000,
        currency: "INR",
        profiles: [{ profileName: "Cloud Engineering", isActive: true }],
      }),
    });
    paymentRepository.findSuccessfulPayment = async () => null;

    let recordedOrder;
    paymentService.createPaymentOrder = async (payload) => {
      recordedOrder = payload;
      return { id: "order-1", amount: 100000, currency: "INR" };
    };

    await assert.rejects(
      internshipProgramPaymentService.createOrder("user-1", {
        ...validDetails,
        candidateType: "",
      }),
      /Candidate type is required/i
    );
    assert.equal(recordedOrder, undefined);

    const order = await internshipProgramPaymentService.createOrder("user-1", validDetails);

    assert.equal(order.id, "order-1");
    assert.equal(recordedOrder.payerName, "Aarav Kumar");
    assert.equal(recordedOrder.payerEmail, "aarav@example.com");
    assert.equal(recordedOrder.payerMobile, "9876543210");
    assert.equal(recordedOrder.selectedProfile, "Cloud Engineering");
    assert.equal(recordedOrder.selectedCandidateType, "Student");
  } finally {
    Candidate.findOne = originalCandidateFindOne;
    PricingModel.findOne = originalPricingFindOne;
    paymentRepository.findSuccessfulPayment = originalFindSuccessfulPayment;
    paymentService.createPaymentOrder = originalCreatePaymentOrder;
  }
});
