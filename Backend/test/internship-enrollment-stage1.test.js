import test, { mock } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const sendEnrollmentConfirmationEmail = async () => {};
mock.module(new URL("../src/services/email.service.js", import.meta.url).href, {
  namedExports: { sendEnrollmentConfirmationEmail },
  defaultExport: { sendEnrollmentConfirmationEmail },
});

import Candidate from "../src/modules/candidate/models/candidate.model.js";
import InternshipEnrollment from "../src/modules/admin/enrollment-management/models/internship-enrollment.model.js";
import PricingModel, {
  PRICING_KEYS,
} from "../src/modules/admin/content-management/models/pricing-model.model.js";
import paymentRepository from "../src/modules/payment/repositories/payment.repository.js";
import paymentService from "../src/modules/payment/services/payment.service.js";
import {
  PAYMENT_MODULES,
  PAYMENT_STATUSES,
} from "../src/modules/payment/models/payment.model.js";
import premiumRepository from "../src/modules/premium/repositories/premium.repository.js";
import candidateRepository from "../src/modules/candidate/repositories/candidate.repository.js";
import ApiError from "../src/utils/apiError.util.js";

const {
  default: internshipProgramPaymentService,
  ensureEnrollmentAtomic,
} = await import("../src/modules/premium/services/internshipProgramPayment.service.js");
const { default: premiumService } = await import(
  "../src/modules/premium/services/premium.service.js"
);
const enrollmentEmailService = (
  await import("../src/services/enrollment-email.service.js")
).default;

/* -------------------------------------------------------------------------- */
/*                                TASK A TESTS                                */
/* -------------------------------------------------------------------------- */

test("Task A: InternshipEnrollment model schema checks", async () => {
  const allowedStatuses = ["PENDING", "SELECTED", "REFUND", "ONGOING", "RUNNING", "COMPLETED"];

  for (const st of allowedStatuses) {
    const doc = new InternshipEnrollment({
      candidateId: new mongoose.Types.ObjectId(),
      status: st,
    });
    const err = doc.validateSync();
    assert.equal(err, undefined, `Status "${st}" should be valid`);
  }

  const invalidDoc = new InternshipEnrollment({
    candidateId: new mongoose.Types.ObjectId(),
    status: "INVALID_STATUS",
  });
  const err = invalidDoc.validateSync();
  assert.ok(err?.errors?.status, "INVALID_STATUS must fail validation");

  const defaultDoc = new InternshipEnrollment({
    candidateId: new mongoose.Types.ObjectId(),
  });
  assert.equal(defaultDoc.status, "PENDING", "Default status must be PENDING");
  assert.equal(defaultDoc.applicationId, null, "Default applicationId must be null");

  const pathType = InternshipEnrollment.schema.path("applicationId");
  assert.ok(pathType, "applicationId path should exist on schema");
  assert.equal(pathType.options.ref, "PremiumApplication", "applicationId ref must be PremiumApplication");
});

/* -------------------------------------------------------------------------- */
/*                                TASK B TESTS                                */
/* -------------------------------------------------------------------------- */

test("Task B: ensureEnrollmentAtomic creates enrollment when none exists", async () => {
  const origFindOneAndUpdate = InternshipEnrollment.findOneAndUpdate;
  const candidateId = new mongoose.Types.ObjectId();
  const applicationId = new mongoose.Types.ObjectId();

  try {
    InternshipEnrollment.findOneAndUpdate = async (filter, update, options) => {
      assert.deepEqual(filter, { candidateId });
      assert.equal(options.upsert, true);
      assert.equal(options.new, true);
      assert.equal(options.returnDocument, "after");
      assert.equal(update.$setOnInsert.status, "PENDING");
      assert.equal(update.$setOnInsert.applicationId, applicationId);

      return {
        value: {
          _id: new mongoose.Types.ObjectId(),
          candidateId,
          applicationId,
          status: "PENDING",
        },
        lastErrorObject: { updatedExisting: false },
      };
    };

    const res = await ensureEnrollmentAtomic(candidateId, applicationId);
    assert.equal(res.linkStatus, "CREATED");
    assert.equal(res.enrollment.status, "PENDING");
    assert.equal(String(res.enrollment.applicationId), String(applicationId));
  } finally {
    InternshipEnrollment.findOneAndUpdate = origFindOneAndUpdate;
  }
});

test("Task B: ensureEnrollmentAtomic idempotently returns IDEMPOTENT when applicationId matches", async () => {
  const origFindOneAndUpdate = InternshipEnrollment.findOneAndUpdate;
  const candidateId = new mongoose.Types.ObjectId();
  const applicationId = new mongoose.Types.ObjectId();

  try {
    InternshipEnrollment.findOneAndUpdate = async () => {
      return {
        value: {
          _id: new mongoose.Types.ObjectId(),
          candidateId,
          applicationId,
          status: "RUNNING",
        },
        lastErrorObject: { updatedExisting: true },
      };
    };

    const res = await ensureEnrollmentAtomic(candidateId, applicationId);
    assert.equal(res.linkStatus, "IDEMPOTENT");
    assert.equal(res.enrollment.status, "RUNNING");
  } finally {
    InternshipEnrollment.findOneAndUpdate = origFindOneAndUpdate;
  }
});

test("Task B: ensureEnrollmentAtomic links applicationId when existing is null", async () => {
  const origFindOneAndUpdate = InternshipEnrollment.findOneAndUpdate;
  const candidateId = new mongoose.Types.ObjectId();
  const applicationId = new mongoose.Types.ObjectId();
  let updateCalls = 0;

  try {
    InternshipEnrollment.findOneAndUpdate = async (filter, update) => {
      updateCalls++;
      if (updateCalls === 1) {
        // Initial upsert finds existing doc with null applicationId
        return {
          value: {
            _id: new mongoose.Types.ObjectId(),
            candidateId,
            applicationId: null,
            status: "SELECTED",
          },
          lastErrorObject: { updatedExisting: true },
        };
      }
      // Second call: conditional update { candidateId, applicationId: null }
      assert.deepEqual(filter, { candidateId, applicationId: null });
      assert.deepEqual(update, { $set: { applicationId } });
      return {
        _id: new mongoose.Types.ObjectId(),
        candidateId,
        applicationId,
        status: "SELECTED",
      };
    };

    const res = await ensureEnrollmentAtomic(candidateId, applicationId);
    assert.equal(res.linkStatus, "LINKED");
    assert.equal(res.enrollment.status, "SELECTED");
    assert.equal(String(res.enrollment.applicationId), String(applicationId));
  } finally {
    InternshipEnrollment.findOneAndUpdate = origFindOneAndUpdate;
  }
});

test("Task B: ensureEnrollmentAtomic reports CONFLICT and does not overwrite existing applicationId", async () => {
  const origFindOneAndUpdate = InternshipEnrollment.findOneAndUpdate;
  const candidateId = new mongoose.Types.ObjectId();
  const existingAppId = new mongoose.Types.ObjectId();
  const newAppId = new mongoose.Types.ObjectId();

  try {
    InternshipEnrollment.findOneAndUpdate = async () => {
      return {
        value: {
          _id: new mongoose.Types.ObjectId(),
          candidateId,
          applicationId: existingAppId,
          status: "PENDING",
        },
        lastErrorObject: { updatedExisting: true },
      };
    };

    const res = await ensureEnrollmentAtomic(candidateId, newAppId);
    assert.equal(res.linkStatus, "CONFLICT");
    assert.equal(String(res.enrollment.applicationId), String(existingAppId));
  } finally {
    InternshipEnrollment.findOneAndUpdate = origFindOneAndUpdate;
  }
});

test("Task B: ensureEnrollmentAtomic handles E11000 duplicate key gracefully", async () => {
  const origFindOneAndUpdate = InternshipEnrollment.findOneAndUpdate;
  const origFindOne = InternshipEnrollment.findOne;
  const candidateId = new mongoose.Types.ObjectId();
  const applicationId = new mongoose.Types.ObjectId();

  try {
    InternshipEnrollment.findOneAndUpdate = async () => {
      const err = new Error("E11000 duplicate key error");
      err.code = 11000;
      throw err;
    };
    InternshipEnrollment.findOne = async () => {
      return {
        _id: new mongoose.Types.ObjectId(),
        candidateId,
        applicationId,
        status: "PENDING",
      };
    };

    const res = await ensureEnrollmentAtomic(candidateId, applicationId);
    assert.equal(res.linkStatus, "IDEMPOTENT");
    assert.equal(String(res.enrollment.candidateId), String(candidateId));
  } finally {
    InternshipEnrollment.findOneAndUpdate = origFindOneAndUpdate;
    InternshipEnrollment.findOne = origFindOne;
  }
});

test("Task B (Correction 2): ensureEnrollmentAtomic throws if findOne returns null after E11000", async () => {
  const origFindOneAndUpdate = InternshipEnrollment.findOneAndUpdate;
  const origFindOne = InternshipEnrollment.findOne;
  const candidateId = new mongoose.Types.ObjectId();

  try {
    InternshipEnrollment.findOneAndUpdate = async () => {
      const err = new Error("E11000 duplicate key error");
      err.code = 11000;
      throw err;
    };
    InternshipEnrollment.findOne = async () => null;

    await assert.rejects(
      async () => {
        await ensureEnrollmentAtomic(candidateId);
      },
      (err) => {
        assert.equal(err.statusCode, 500);
        assert.equal(err.code, "ENROLLMENT_RETRIEVAL_FAILED");
        return true;
      }
    );
  } finally {
    InternshipEnrollment.findOneAndUpdate = origFindOneAndUpdate;
    InternshipEnrollment.findOne = origFindOne;
  }
});

test("Task B (Correction 2): ensureEnrollmentAtomic throws if initial upsert returns null", async () => {
  const origFindOneAndUpdate = InternshipEnrollment.findOneAndUpdate;
  const candidateId = new mongoose.Types.ObjectId();

  try {
    InternshipEnrollment.findOneAndUpdate = async () => null;

    await assert.rejects(
      async () => {
        await ensureEnrollmentAtomic(candidateId);
      },
      (err) => {
        assert.equal(err.statusCode, 500);
        assert.equal(err.code, "ENROLLMENT_CREATION_FAILED");
        return true;
      }
    );
  } finally {
    InternshipEnrollment.findOneAndUpdate = origFindOneAndUpdate;
  }
});

test("Task B: verifyPayment triggers ensureEnrollmentAtomic on success and repeat", async () => {
  const origFindPayment = paymentRepository.findPaymentByOrderId;
  const origVerify = paymentService.verifyPayment;
  const origFindOneAndUpdate = InternshipEnrollment.findOneAndUpdate;
  const origCandFindOne = Candidate.findOne;
  const origSendEnrollmentEmail =
    enrollmentEmailService.sendEnrollmentConfirmationSafely;

  const candidateId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  let ensureCalls = 0;
  const sentEmails = [];

  try {
    enrollmentEmailService.sendEnrollmentConfirmationSafely = async (data) => {
      sentEmails.push(data);
    };
    Candidate.findOne = () => ({
      lean: () => Promise.resolve({ _id: candidateId, userId }),
    });
    InternshipEnrollment.findOneAndUpdate = async () => {
      ensureCalls++;
      return {
        value: {
          _id: new mongoose.Types.ObjectId(),
          candidateId,
          status: "PENDING",
        },
        lastErrorObject: { updatedExisting: ensureCalls > 1 },
      };
    };

    // Case 1: fresh payment verification
    paymentRepository.findPaymentByOrderId = async () => ({
      userId,
      referenceId: candidateId,
      moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
      paymentStatus: PAYMENT_STATUSES.PENDING,
      amount: 1000,
    });
    paymentService.verifyPayment = async () => ({
      success: true,
      paymentStatus: PAYMENT_STATUSES.SUCCESS,
      razorpayOrderId: "order_fresh",
    });

    const res1 = await internshipProgramPaymentService.verifyPayment(userId, {
      razorpay_order_id: "order_fresh",
      razorpay_payment_id: "pay_fresh",
      razorpay_signature: "sig_fresh",
    });

    assert.equal(res1.paymentStatus, PAYMENT_STATUSES.SUCCESS);
    assert.equal(ensureCalls, 1, "ensureEnrollmentAtomic should be called on fresh payment");
    assert.equal(sentEmails.length, 1);
    assert.equal(sentEmails[0].programName, "Internship Program");

    // Case 2: idempotent repeat verification
    paymentRepository.findPaymentByOrderId = async () => ({
      userId,
      referenceId: candidateId,
      moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
      paymentStatus: PAYMENT_STATUSES.SUCCESS,
      amount: 1000,
      razorpayPaymentId: "pay_fresh",
      razorpaySignature: "sig_fresh",
    });

    const res2 = await internshipProgramPaymentService.verifyPayment(userId, {
      razorpay_order_id: "order_fresh",
      razorpay_payment_id: "pay_fresh",
      razorpay_signature: "sig_fresh",
    });

    assert.equal(res2.paymentStatus, PAYMENT_STATUSES.SUCCESS);
    assert.equal(ensureCalls, 2, "ensureEnrollmentAtomic should be called on repeat verification");
    assert.equal(sentEmails.length, 1, "repeat verification must not resend the email");

    // Case 3: enrollment creation failure logs the error without failing a verified payment
    InternshipEnrollment.findOneAndUpdate = async () => {
      throw new Error("DB Connection failed");
    };
    paymentRepository.findPaymentByOrderId = async () => ({
      userId,
      referenceId: candidateId,
      moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
      paymentStatus: PAYMENT_STATUSES.PENDING,
      amount: 1000,
    });
    paymentService.verifyPayment = async () => ({
      success: true,
      paymentStatus: PAYMENT_STATUSES.SUCCESS,
      razorpayOrderId: "order_fresh_2",
    });

    const res3 = await internshipProgramPaymentService.verifyPayment(userId, {
      razorpay_order_id: "order_fresh_2",
      razorpay_payment_id: "pay_fresh_2",
      razorpay_signature: "sig_fresh_2",
    });
    assert.equal(res3.paymentStatus, PAYMENT_STATUSES.SUCCESS);
  } finally {
    paymentRepository.findPaymentByOrderId = origFindPayment;
    paymentService.verifyPayment = origVerify;
    InternshipEnrollment.findOneAndUpdate = origFindOneAndUpdate;
    Candidate.findOne = origCandFindOne;
    enrollmentEmailService.sendEnrollmentConfirmationSafely = origSendEnrollmentEmail;
  }
});

/* -------------------------------------------------------------------------- */
/*                                TASK C TESTS                                */
/* -------------------------------------------------------------------------- */

test("Task C: updatePremiumApplication SUBMIT links enrollment if payment completed", async () => {
  const userId = new mongoose.Types.ObjectId();
  const candidateId = new mongoose.Types.ObjectId();
  const applicationId = new mongoose.Types.ObjectId();

  const origGetProfile = candidateRepository.getProfile;
  const origFindByCandId = premiumRepository.findByCandidateId;
  const origUpdateApp = premiumRepository.updateApplication;
  const origFindPayment = paymentRepository.findSuccessfulPayment;
  const origFindOneAndUpdate = InternshipEnrollment.findOneAndUpdate;
  const origSendEnrollmentEmail =
    enrollmentEmailService.sendEnrollmentConfirmationSafely;

  let ensureCalled = false;
  const sentEmails = [];

  try {
    enrollmentEmailService.sendEnrollmentConfirmationSafely = async (data) => {
      sentEmails.push(data);
    };
    candidateRepository.getProfile = async () => ({ _id: candidateId, userId });
    premiumRepository.findByCandidateId = async () => ({ applicationStatus: "DRAFT" });
    premiumRepository.updateApplication = async () => ({
      _id: applicationId,
      candidateId,
      applicationStatus: "SUBMITTED",
    });
    paymentRepository.findSuccessfulPayment = async () => ({
      _id: new mongoose.Types.ObjectId(),
      paymentStatus: PAYMENT_STATUSES.SUCCESS,
    });

    InternshipEnrollment.findOneAndUpdate = async () => {
      ensureCalled = true;
      return {
        value: {
          _id: new mongoose.Types.ObjectId(),
          candidateId,
          applicationId,
          status: "PENDING",
        },
        lastErrorObject: { updatedExisting: false },
      };
    };

    const submitData = {
      internshipProgramSelection: {
        internshipProgram: "Full Stack",
        preferredDomain: "Web",
        preferredBatch: "Jan 2027",
        joiningAvailability: "Immediate",
        preferredWorkMode: "Remote",
      },
      roleReadiness: {
        skillProficiencies: [{ skill: "JS", level: "Expert" }],
      },
      declaration: {
        informationAccurate: true,
        agreeToTermsAndConditions: true,
        consentToPrivacyPolicy: true,
      },
    };

    const result = await premiumService.updatePremiumApplication(userId, "SUBMIT", submitData);
    assert.equal(result.applicationStatus, "SUBMITTED");
    assert.equal(ensureCalled, true, "ensureEnrollmentAtomic must be called on paid SUBMIT");
    assert.equal(sentEmails.length, 1);
    assert.equal(sentEmails[0].programName, "Internship Program");
  } finally {
    candidateRepository.getProfile = origGetProfile;
    premiumRepository.findByCandidateId = origFindByCandId;
    premiumRepository.updateApplication = origUpdateApp;
    paymentRepository.findSuccessfulPayment = origFindPayment;
    InternshipEnrollment.findOneAndUpdate = origFindOneAndUpdate;
    enrollmentEmailService.sendEnrollmentConfirmationSafely = origSendEnrollmentEmail;
  }
});

test("Task C: updatePremiumApplication SUBMIT does NOT link enrollment if unpaid", async () => {
  const userId = new mongoose.Types.ObjectId();
  const candidateId = new mongoose.Types.ObjectId();
  const applicationId = new mongoose.Types.ObjectId();

  const origGetProfile = candidateRepository.getProfile;
  const origFindByCandId = premiumRepository.findByCandidateId;
  const origUpdateApp = premiumRepository.updateApplication;
  const origFindPayment = paymentRepository.findSuccessfulPayment;
  const origFindOneAndUpdate = InternshipEnrollment.findOneAndUpdate;

  let ensureCalled = false;

  try {
    candidateRepository.getProfile = async () => ({ _id: candidateId, userId });
    premiumRepository.findByCandidateId = async () => ({ applicationStatus: "DRAFT" });
    premiumRepository.updateApplication = async () => ({
      _id: applicationId,
      candidateId,
      applicationStatus: "SUBMITTED",
    });
    paymentRepository.findSuccessfulPayment = async () => null; // Unpaid

    InternshipEnrollment.findOneAndUpdate = async () => {
      ensureCalled = true;
    };

    const submitData = {
      internshipProgramSelection: {
        internshipProgram: "Full Stack",
        preferredDomain: "Web",
        preferredBatch: "Jan 2027",
        joiningAvailability: "Immediate",
        preferredWorkMode: "Remote",
      },
      roleReadiness: {
        skillProficiencies: [{ skill: "JS", level: "Expert" }],
      },
      declaration: {
        informationAccurate: true,
        agreeToTermsAndConditions: true,
        consentToPrivacyPolicy: true,
      },
    };

    const result = await premiumService.updatePremiumApplication(userId, "SUBMIT", submitData);
    assert.equal(result.applicationStatus, "SUBMITTED");
    assert.equal(ensureCalled, false, "ensureEnrollmentAtomic must NOT be called for unpaid candidate");
  } finally {
    candidateRepository.getProfile = origGetProfile;
    premiumRepository.findByCandidateId = origFindByCandId;
    premiumRepository.updateApplication = origUpdateApp;
    paymentRepository.findSuccessfulPayment = origFindPayment;
    InternshipEnrollment.findOneAndUpdate = origFindOneAndUpdate;
  }
});

test("Task C: updatePremiumApplication SAVE_DRAFT calls updateApplication, returns saved doc, never queries payment, never links enrollment", async () => {
  const userId = new mongoose.Types.ObjectId();
  const candidateId = new mongoose.Types.ObjectId();
  const draftAppId = new mongoose.Types.ObjectId();

  const origGetProfile = candidateRepository.getProfile;
  const origFindByCandId = premiumRepository.findByCandidateId;
  const origUpdateApp = premiumRepository.updateApplication;
  const origFindPayment = paymentRepository.findSuccessfulPayment;
  const origFindOneAndUpdate = InternshipEnrollment.findOneAndUpdate;

  let updateAppCalledWith = null;
  let paymentQueried = false;
  let enrollmentCalled = false;

  const mockSavedDraft = {
    _id: draftAppId,
    candidateId,
    applicationStatus: "DRAFT",
    internshipProgramSelection: {
      internshipProgram: "Full Stack",
    },
  };

  try {
    candidateRepository.getProfile = async () => ({ _id: candidateId, userId });
    premiumRepository.findByCandidateId = async () => ({ applicationStatus: "DRAFT" });
    premiumRepository.updateApplication = async (cid, data) => {
      updateAppCalledWith = { candidateId: cid, data };
      return mockSavedDraft;
    };
    paymentRepository.findSuccessfulPayment = async () => {
      paymentQueried = true;
      return {
        _id: new mongoose.Types.ObjectId(),
        paymentStatus: PAYMENT_STATUSES.SUCCESS,
      };
    };
    InternshipEnrollment.findOneAndUpdate = async () => {
      enrollmentCalled = true;
    };

    const draftData = {
      internshipProgramSelection: {
        internshipProgram: "Full Stack",
      },
    };

    const result = await premiumService.updatePremiumApplication(userId, "SAVE_DRAFT", draftData);

    // 1. Verify updateApplication was called with correct candidateId and draft data
    assert.ok(updateAppCalledWith, "premiumRepository.updateApplication must be called for SAVE_DRAFT");
    assert.equal(String(updateAppCalledWith.candidateId), String(candidateId));
    assert.equal(updateAppCalledWith.data.applicationStatus, "DRAFT");
    assert.deepEqual(updateAppCalledWith.data.internshipProgramSelection, draftData.internshipProgramSelection);

    // 2. Verify returned object is the saved application document
    assert.equal(result, mockSavedDraft);
    assert.equal(result.applicationStatus, "DRAFT");
    assert.equal(String(result._id), String(draftAppId));

    // 3. Verify no payment query or enrollment creation occurred
    assert.equal(paymentQueried, false, "Payment lookup must NOT occur during SAVE_DRAFT");
    assert.equal(enrollmentCalled, false, "ensureEnrollmentAtomic must NOT be called during SAVE_DRAFT");
  } finally {
    candidateRepository.getProfile = origGetProfile;
    premiumRepository.findByCandidateId = origFindByCandId;
    premiumRepository.updateApplication = origUpdateApp;
    paymentRepository.findSuccessfulPayment = origFindPayment;
    InternshipEnrollment.findOneAndUpdate = origFindOneAndUpdate;
  }
});

/* -------------------------------------------------------------------------- */
/*             CORRECTION 4: CONCURRENCY-FOCUSED TESTS (MOCKED)               */
/* -------------------------------------------------------------------------- */

test("Correction 4 (Mocked Concurrency): Two concurrent enrollment creation requests produce exactly one enrollment", async () => {
  const origFindOneAndUpdate = InternshipEnrollment.findOneAndUpdate;
  const origFindOne = InternshipEnrollment.findOne;

  const candidateId = new mongoose.Types.ObjectId();
  const sharedEnrollment = {
    _id: new mongoose.Types.ObjectId(),
    candidateId,
    status: "PENDING",
    applicationId: null,
  };

  let executionOrder = 0;

  try {
    InternshipEnrollment.findOneAndUpdate = async () => {
      executionOrder++;
      if (executionOrder === 1) {
        // Winner succeeds with insert
        return {
          value: sharedEnrollment,
          lastErrorObject: { updatedExisting: false, upserted: sharedEnrollment._id },
        };
      } else {
        // Loser hits duplicate key error E11000 from unique candidateId index
        const err = new Error("E11000 duplicate key error collection: internshipenrollments index: candidateId_1 dup key");
        err.code = 11000;
        throw err;
      }
    };

    InternshipEnrollment.findOne = async (filter) => {
      assert.deepEqual(filter, { candidateId });
      return sharedEnrollment;
    };

    // Run both requests concurrently
    const [resA, resB] = await Promise.all([
      ensureEnrollmentAtomic(candidateId),
      ensureEnrollmentAtomic(candidateId),
    ]);

    // Winner gets CREATED
    assert.equal(resA.linkStatus, "CREATED");
    assert.equal(String(resA.enrollment._id), String(sharedEnrollment._id));

    // Loser handles E11000 and idempotently gets the same document
    assert.equal(resB.linkStatus, "IDEMPOTENT");
    assert.equal(String(resB.enrollment._id), String(sharedEnrollment._id));
  } finally {
    InternshipEnrollment.findOneAndUpdate = origFindOneAndUpdate;
    InternshipEnrollment.findOne = origFindOne;
  }
});

test("Correction 4 (Mocked Concurrency): Two concurrent application-link requests with different applicationIds", async () => {
  const origFindOneAndUpdate = InternshipEnrollment.findOneAndUpdate;
  const origFindOne = InternshipEnrollment.findOne;

  const candidateId = new mongoose.Types.ObjectId();
  const appWinnerId = new mongoose.Types.ObjectId();
  const appLoserId = new mongoose.Types.ObjectId();

  let currentLinkedAppId = null;

  try {
    InternshipEnrollment.findOneAndUpdate = async (filter, update) => {
      // First upsert call from ensureEnrollmentAtomic returns existing record without app ID
      if (filter.candidateId && filter.applicationId === undefined) {
        return {
          value: {
            _id: new mongoose.Types.ObjectId(),
            candidateId,
            status: "PENDING",
            applicationId: currentLinkedAppId,
          },
          lastErrorObject: { updatedExisting: true },
        };
      }

      // Second conditional compare-and-set call: { candidateId, applicationId: null }
      if (filter.applicationId === null) {
        if (currentLinkedAppId === null) {
          // Winner sets its applicationId
          currentLinkedAppId = update.$set.applicationId;
          return {
            _id: new mongoose.Types.ObjectId(),
            candidateId,
            status: "PENDING",
            applicationId: currentLinkedAppId,
          };
        }
        // Loser matches zero documents because applicationId is no longer null
        return null;
      }

      return null;
    };

    InternshipEnrollment.findOne = async () => {
      // Re-read by loser returns the document with the winner's applicationId
      return {
        _id: new mongoose.Types.ObjectId(),
        candidateId,
        status: "PENDING",
        applicationId: currentLinkedAppId,
      };
    };

    const [resWinner, resLoser] = await Promise.all([
      ensureEnrollmentAtomic(candidateId, appWinnerId),
      ensureEnrollmentAtomic(candidateId, appLoserId),
    ]);

    // Winner was linked
    assert.equal(resWinner.linkStatus, "LINKED");
    assert.equal(String(resWinner.enrollment.applicationId), String(appWinnerId));

    // Loser returned CONFLICT and could not overwrite winner
    assert.equal(resLoser.linkStatus, "CONFLICT");
    assert.equal(String(resLoser.enrollment.applicationId), String(appWinnerId));
    assert.equal(String(currentLinkedAppId), String(appWinnerId));
  } finally {
    InternshipEnrollment.findOneAndUpdate = origFindOneAndUpdate;
    InternshipEnrollment.findOne = origFindOne;
  }
});

test("Correction 4 (Mocked Concurrency): Existing enrollment status remains unchanged across enrollment calls and linking", async () => {
  const origFindOneAndUpdate = InternshipEnrollment.findOneAndUpdate;
  const candidateId = new mongoose.Types.ObjectId();
  const applicationId = new mongoose.Types.ObjectId();

  const customStatuses = ["SELECTED", "ONGOING", "RUNNING", "COMPLETED", "REFUND"];

  try {
    for (const preservedStatus of customStatuses) {
      InternshipEnrollment.findOneAndUpdate = async (filter, update) => {
        // Verify $setOnInsert has status PENDING which only applies on insert, never modifying existing
        if (update.$setOnInsert) {
          assert.equal(update.$setOnInsert.status, "PENDING");
          return {
            value: {
              _id: new mongoose.Types.ObjectId(),
              candidateId,
              status: preservedStatus,
              applicationId: null,
            },
            lastErrorObject: { updatedExisting: true },
          };
        }

        // Conditional update only sets applicationId, never touches status
        if (filter.applicationId === null) {
          assert.ok(update.$set.applicationId);
          assert.equal(update.$set.status, undefined, "Status must never be modified during application linking");
          return {
            _id: new mongoose.Types.ObjectId(),
            candidateId,
            status: preservedStatus,
            applicationId,
          };
        }
      };

      const res = await ensureEnrollmentAtomic(candidateId, applicationId);
      assert.equal(res.linkStatus, "LINKED");
      assert.equal(res.enrollment.status, preservedStatus, `Status ${preservedStatus} must be preserved`);
    }
  } finally {
    InternshipEnrollment.findOneAndUpdate = origFindOneAndUpdate;
  }
});

test("Time Cycle Snapshot: InternshipEnrollment validates enrolledDurationDays schema rules", () => {
  const defaultDoc = new InternshipEnrollment({
    candidateId: new mongoose.Types.ObjectId(),
  });
  assert.equal(defaultDoc.enrolledDurationDays, null, "Historical default must be null");
  assert.equal(defaultDoc.validateSync(), undefined);

  for (const validDays of [30, 65, 100, 150]) {
    const doc = new InternshipEnrollment({
      candidateId: new mongoose.Types.ObjectId(),
      enrolledDurationDays: validDays,
    });
    assert.equal(doc.validateSync(), undefined, `${validDays} days should be valid`);
  }

  for (const invalidDays of [0, -10, 12.5]) {
    const doc = new InternshipEnrollment({
      candidateId: new mongoose.Types.ObjectId(),
      enrolledDurationDays: invalidDays,
    });
    const err = doc.validateSync();
    assert.ok(err?.errors?.enrolledDurationDays, `Invalid value ${invalidDays} must fail validation`);
  }
});

test("Time Cycle Snapshot: enforces the 100-day minimum and preserves existing snapshots across pricing changes", async () => {
  const origPricingFindOne = PricingModel.findOne;
  const origFindOneAndUpdate = InternshipEnrollment.findOneAndUpdate;

  const studentA = new mongoose.Types.ObjectId();
  const studentB = new mongoose.Types.ObjectId();
  const appA = new mongoose.Types.ObjectId();
  let configuredTimeline = 65;
  const store = new Map();

  try {
    PricingModel.findOne = (filter) => ({
      lean: async () =>
        filter?.key === PRICING_KEYS.INTERNSHIP_PROGRAM
          ? { key: PRICING_KEYS.INTERNSHIP_PROGRAM, selectionTimeline: configuredTimeline }
          : null,
    });

    InternshipEnrollment.findOneAndUpdate = async (filter, update) => {
      const cid = String(filter.candidateId);
      if (filter.applicationId === null) {
        const existing = store.get(cid);
        if (existing && !existing.applicationId) {
          existing.applicationId = update.$set.applicationId;
          return { ...existing };
        }
        return null;
      }

      const existing = store.get(cid);
      if (existing) {
        // $setOnInsert must never mutate existing snapshot
        return { value: { ...existing }, lastErrorObject: { updatedExisting: true } };
      }

      const created = {
        _id: new mongoose.Types.ObjectId(),
        candidateId: filter.candidateId,
        ...update.$setOnInsert,
      };
      store.set(cid, created);
      return { value: { ...created }, lastErrorObject: { updatedExisting: false, upserted: created._id } };
    };

    // New enrollments use the minimum 100-day guarantee even if admin data is stale.
    const firstResult = await ensureEnrollmentAtomic(studentA);
    assert.equal(firstResult.linkStatus, "CREATED");
    assert.equal(firstResult.enrollment.enrolledDurationDays, 100);

    // Admin increases the configured timeline; existing enrollment snapshots are not shortened.
    configuredTimeline = 100;

    // Repeated ensure/link for Student A preserves its 100-day snapshot.
    const linkResult = await ensureEnrollmentAtomic(studentA, appA);
    assert.equal(linkResult.linkStatus, "LINKED");
    assert.equal(store.get(String(studentA)).enrolledDurationDays, 100);

    // 3. New Student B enrolls after change and receives 100-day snapshot
    const secondResult = await ensureEnrollmentAtomic(studentB);
    assert.equal(secondResult.linkStatus, "CREATED");
    assert.equal(secondResult.enrollment.enrolledDurationDays, 100);
    assert.equal(store.get(String(studentA)).enrolledDurationDays, 100);
  } finally {
    PricingModel.findOne = origPricingFindOne;
    InternshipEnrollment.findOneAndUpdate = origFindOneAndUpdate;
  }
});

test("Time Cycle Snapshot: missing, invalid, or failing Pricing Management timeline uses the 100-day guarantee", async () => {
  const origPricingFindOne = PricingModel.findOne;
  const origFindOneAndUpdate = InternshipEnrollment.findOneAndUpdate;

  try {
    for (const badTimeline of [null, undefined, "", 0, -15, 45.5, "invalid", true]) {
      PricingModel.findOne = () => ({
        lean: async () => ({ selectionTimeline: badTimeline }),
      });
      InternshipEnrollment.findOneAndUpdate = async (filter, update) => ({
        value: { _id: new mongoose.Types.ObjectId(), ...update.$setOnInsert },
        lastErrorObject: { updatedExisting: false },
      });

      const res = await ensureEnrollmentAtomic(new mongoose.Types.ObjectId());
      assert.equal(
        res.enrollment.enrolledDurationDays,
        100,
        `Invalid timeline (${String(badTimeline)}) must use the 100-day guarantee`
      );
    }

    // Also test DB query failure & capturePricingSnapshot: false
    PricingModel.findOne = () => ({
      lean: async () => {
        throw new Error("DB error");
      },
    });
    InternshipEnrollment.findOneAndUpdate = async (filter, update) => ({
      value: { _id: new mongoose.Types.ObjectId(), ...update.$setOnInsert },
      lastErrorObject: { updatedExisting: false },
    });
    const failedRes = await ensureEnrollmentAtomic(new mongoose.Types.ObjectId());
    assert.equal(failedRes.enrollment.enrolledDurationDays, 100);
  } finally {
    PricingModel.findOne = origPricingFindOne;
    InternshipEnrollment.findOneAndUpdate = origFindOneAndUpdate;
  }
});
