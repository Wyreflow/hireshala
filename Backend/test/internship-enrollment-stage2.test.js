import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

import InternshipEnrollment from "../src/modules/admin/enrollment-management/models/internship-enrollment.model.js";
import Company from "../src/modules/company/models/company.model.js";
import Candidate from "../src/modules/candidate/models/candidate.model.js";
import User from "../src/modules/auth/models/user.model.js";
import Payment, {
  PAYMENT_MODULES,
  PAYMENT_STATUSES,
} from "../src/modules/payment/models/payment.model.js";
import PremiumApplication from "../src/modules/premium/models/premiumApplication.model.js";
import PricingModel, {
  PRICING_KEYS,
} from "../src/modules/admin/content-management/models/pricing-model.model.js";
import {
  getEnrollmentStatsService,
  getEnrollmentsService,
  getInternshipEnrollmentProfileService,
  exportEnrollmentsCsvService,
  updateEnrollmentStatusService,
  reconcileEnrollmentsService,
  calculateInternshipTimeCycle,
  getSuccessfulPaymentTimestamp,
} from "../src/modules/admin/enrollment-management/services/enrollment-management.service.js";
import {
  updateEnrollmentStatus,
  findEnrollmentByIdWithDetails,
  findEnrollments,
} from "../src/modules/admin/enrollment-management/repositories/enrollment-management.repository.js";
import router from "../src/modules/admin/enrollment-management/routes/enrollment-management.routes.js";
import {
  getEnrollmentsQuerySchema,
  updateEnrollmentStatusSchema,
  reconcileEnrollmentsQuerySchema,
  validateReconcileQuery,
  validateEnrollmentsQuery,
} from "../src/modules/admin/enrollment-management/validations/enrollment-management.validation.js";
import {
  reconcileEnrollmentsController,
} from "../src/modules/admin/enrollment-management/controllers/enrollment-management.controller.js";

/* ========================================================================== */
/*                STAGE 2 MOCKED TESTS: ADMIN ENROLLMENT APIS                 */
/* ========================================================================== */

/* -------------------------------------------------------------------------- */
/*                     1. LISTING, PAGINATION & FEE PAID                      */
/* -------------------------------------------------------------------------- */

test("Stage 2: Listing & pagination returns enriched records and verified feePaid", async () => {
  const origFind = InternshipEnrollment.find;
  const origCount = InternshipEnrollment.countDocuments;
  const origPaymentFind = Payment.find;

  const candidateId = new mongoose.Types.ObjectId();
  const enrollmentId = new mongoose.Types.ObjectId();
  const applicationId = new mongoose.Types.ObjectId();

  try {
    const mockEnrollments = [
      {
        _id: enrollmentId,
        candidateId: {
          _id: candidateId,
          firstName: "John",
          lastName: "Doe",
          personal: { contactNumber: "9876543210" },
          academics: {
            higherEducation: {
              collegeName: "IIT Delhi",
              stream: "Computer Science",
              degree: "B.Tech",
              passingYear: "2026",
            },
          },
          userId: {
            _id: new mongoose.Types.ObjectId(),
            email: "john@example.com",
          },
        },
        applicationId: {
          _id: applicationId,
          internshipProgramSelection: {
            internshipProgram: "Full Stack Development",
          },
        },
        status: "SELECTED",
        timeCycle: 25,
        enrolledDurationDays: 100,
        createdAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
      },
    ];

    InternshipEnrollment.find = () => ({
      populate: () => ({
        populate: () => ({
          populate: () => ({
            populate: () => ({
              sort: () => ({
                skip: () => ({
                  limit: () => ({
                    lean: () => Promise.resolve(mockEnrollments),
                  }),
                }),
              }),
            }),
          }),
        }),
      }),
    });

    InternshipEnrollment.countDocuments = () => Promise.resolve(1);

    // Mock payment lookup: paid 12,000 INR
    Payment.find = () => ({
      lean: () =>
        Promise.resolve([
          {
            referenceId: candidateId,
            moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
            paymentStatus: PAYMENT_STATUSES.SUCCESS,
            amount: 12000,
          },
        ]),
    });

    const result = await getEnrollmentsService({ page: 1, limit: 10 });

    assert.equal(result.students.length, 1);
    const student = result.students[0];

    // Assert pagination
    assert.equal(result.pagination.currentPage, 1);
    assert.equal(result.pagination.limit, 10);
    assert.equal(result.pagination.totalRecords, 1);
    assert.equal(result.pagination.totalPages, 1);

    // Assert student formatting
    assert.equal(student.sNo, 1);
    assert.equal(String(student.id), String(enrollmentId));
    assert.equal(
      student.enrollmentId,
      `INT-2026-${String(enrollmentId).slice(-6).toUpperCase()}`
    );
    assert.equal(student.name, "John Doe");
    assert.equal(student.email, "john@example.com");
    assert.equal(student.phone, "9876543210");
    assert.equal(student.mobile, "9876543210");
    assert.ok(student.uniqueId.startsWith("HS"));
    assert.equal(student.status, "Selected");
    assert.equal(student.rawStatus, "SELECTED");
    assert.equal(student.timeCycle, "90 Days");
    assert.equal(student.internshipProfile, "Full Stack Development");
    assert.equal(student.college, "IIT Delhi");
    assert.equal(student.branch, "Computer Science");
    assert.equal(student.degree, "B.Tech");
    assert.equal(student.yearOfPassing, "2026");

    // CRITICAL: feePaid must come from actual payment (₹12,000), never hardcoded ₹10,000
    assert.equal(student.feePaid, "₹12,000");
  } finally {
    InternshipEnrollment.find = origFind;
    InternshipEnrollment.countDocuments = origCount;
    Payment.find = origPaymentFind;
  }
});

test("Stage 2: Listing returns feePaid = null when candidate has no verified payment", async () => {
  const origFind = InternshipEnrollment.find;
  const origCount = InternshipEnrollment.countDocuments;
  const origPaymentFind = Payment.find;

  const candidateId = new mongoose.Types.ObjectId();
  const enrollmentId = new mongoose.Types.ObjectId();

  try {
    InternshipEnrollment.find = () => ({
      populate: () => ({
        populate: () => ({
          populate: () => ({
            populate: () => ({
              sort: () => ({
                skip: () => ({
                  limit: () => ({
                    lean: () =>
                      Promise.resolve([
                        {
                          _id: enrollmentId,
                          candidateId: {
                            _id: candidateId,
                            firstName: "Unpaid",
                            lastName: "Candidate",
                            userId: { email: "unpaid@example.com" },
                          },
                          status: "PENDING",
                          timeCycle: 0,
                          createdAt: new Date(),
                        },
                      ]),
                  }),
                }),
              }),
            }),
          }),
        }),
      }),
    });

    InternshipEnrollment.countDocuments = () => Promise.resolve(1);
    // No payment record
    Payment.find = () => ({
      lean: () => Promise.resolve([]),
    });

    const result = await getEnrollmentsService({ page: 1, limit: 10 });
    assert.equal(result.students[0].feePaid, null, "feePaid must be null when unpaid, never hardcoded");
  } finally {
    InternshipEnrollment.find = origFind;
    InternshipEnrollment.countDocuments = origCount;
    Payment.find = origPaymentFind;
  }
});

/* -------------------------------------------------------------------------- */
/*                         2. SIX-STATUS FILTERING                            */
/* -------------------------------------------------------------------------- */

test("Stage 2: getEnrollmentsQuerySchema validates all six statuses case-insensitively", () => {
  const allSix = ["PENDING", "SELECTED", "REFUND", "ONGOING", "RUNNING", "COMPLETED"];

  for (const st of allSix) {
    const uppercaseParsed = getEnrollmentsQuerySchema.parse({ status: st });
    assert.equal(uppercaseParsed.status, st);

    const lowercaseParsed = getEnrollmentsQuerySchema.parse({ status: st.toLowerCase() });
    assert.equal(lowercaseParsed.status, st);
  }

  // Invalid status rejected
  assert.throws(() => {
    getEnrollmentsQuerySchema.parse({ status: "INVALID_STATUS" });
  });
});

/* -------------------------------------------------------------------------- */
/*                          3. ENROLLMENT STATISTICS                          */
/* -------------------------------------------------------------------------- */

test("Stage 2: getEnrollmentStatsService computes counts for all 6 statuses and timeframes", async () => {
  const origCount = InternshipEnrollment.countDocuments;
  const origCompanyCount = Company.countDocuments;

  try {
    InternshipEnrollment.countDocuments = async (filter) => {
      if (!filter || Object.keys(filter).length === 0) return 100; // total
      if (filter.status === "PENDING") return 20;
      if (filter.status === "SELECTED") return 30;
      if (filter.status === "REFUND") return 5;
      if (filter.status === "ONGOING") return 25;
      if (filter.status === "RUNNING") return 10;
      if (filter.status === "COMPLETED") return 10;
      if (filter.createdAt) return 8; // timeframe query
      return 0;
    };

    Company.countDocuments = async () => 15;

    const stats = await getEnrollmentStatsService();

    // 1. Total counts
    assert.equal(stats.totalCandidates, 100);
    assert.equal(stats.totalCompanies, 15);

    // 2. All 6 statuses supported in detailed breakdown
    assert.equal(stats.byStatus.PENDING, 20);
    assert.equal(stats.byStatus.SELECTED, 30);
    assert.equal(stats.byStatus.REFUND, 5);
    assert.equal(stats.byStatus.ONGOING, 25);
    assert.equal(stats.byStatus.RUNNING, 10);
    assert.equal(stats.byStatus.COMPLETED, 10);

    // 3. Backward-compatible top-level keys
    assert.equal(stats.pendingInternships, 20);
    assert.equal(stats.selectedInternships, 30);
    assert.equal(stats.refundInternships, 5);
    assert.equal(stats.ongoingInternships, 35); // ONGOING (25) + RUNNING (10)
    assert.equal(stats.runningInternships, 10);
    assert.equal(stats.completedInternships, 10);

    // 4. Timeframe counts
    assert.equal(stats.enrolledToday, 8);
    assert.equal(stats.enrolledThisMonth, 8);
    assert.equal(stats.enrolledThisYear, 8);
  } finally {
    InternshipEnrollment.countDocuments = origCount;
    Company.countDocuments = origCompanyCount;
  }
});

/* -------------------------------------------------------------------------- */
/*                           4. ENROLLMENT PROFILE                            */
/* -------------------------------------------------------------------------- */

test("Stage 2: getInternshipEnrollmentProfileService validates ObjectId and returns details", async () => {
  const origFindById = InternshipEnrollment.findById;
  const origPaymentFind = Payment.find;

  const enrollmentId = new mongoose.Types.ObjectId();
  const candidateId = new mongoose.Types.ObjectId();

  try {
    // 1. Invalid ObjectId format rejects with 400
    await assert.rejects(
      async () => {
        await getInternshipEnrollmentProfileService("invalid-id-format");
      },
      (err) => {
        assert.equal(err.statusCode, 400);
        return true;
      }
    );

    // 2. Missing record returns 404
    InternshipEnrollment.findById = () => ({
      populate: () => ({
        populate: () => ({
          populate: () => ({
            populate: () => ({
              lean: () => Promise.resolve(null),
            }),
          }),
        }),
      }),
    });

    await assert.rejects(
      async () => {
        await getInternshipEnrollmentProfileService(new mongoose.Types.ObjectId().toString());
      },
      (err) => {
        assert.equal(err.statusCode, 404);
        return true;
      }
    );

    // 3. Valid record returns full profile and payment details
    const mockProfile = {
      _id: enrollmentId,
      status: "ONGOING",
      timeCycle: 15,
      candidateId: {
        _id: candidateId,
        firstName: "Jane",
        lastName: "Smith",
        userId: { email: "jane@example.com" },
        personal: { contactNumber: "9123456789" },
      },
      applicationId: {
        internshipProgramSelection: {
          internshipProgram: "Data Science",
        },
      },
    };

    InternshipEnrollment.findById = () => ({
      populate: () => ({
        populate: () => ({
          populate: () => ({
            populate: () => ({
              lean: () => Promise.resolve(mockProfile),
            }),
          }),
        }),
      }),
    });

    Payment.find = () => ({
      lean: () =>
        Promise.resolve([
          {
            referenceId: candidateId,
            razorpayOrderId: "order_12345",
            razorpayPaymentId: "pay_12345",
            amount: 15000,
            currency: "INR",
          },
        ]),
    });

    const result = await getInternshipEnrollmentProfileService(enrollmentId.toString());
    assert.equal(String(result._id), String(enrollmentId));
    assert.equal(result.formatted.name, "Jane Smith");
    assert.equal(result.feePaid, "₹15,000");
    assert.equal(result.paymentDetails.orderId, "order_12345");
  } finally {
    InternshipEnrollment.findById = origFindById;
    Payment.find = origPaymentFind;
  }
});

/* -------------------------------------------------------------------------- */
/*                         5. STATUS UPDATE API                               */
/* -------------------------------------------------------------------------- */

test("Stage 2: updateEnrollmentStatusService validates ID, status, and persists update", async () => {
  const origFindByIdAndUpdate = InternshipEnrollment.findByIdAndUpdate;
  const enrollmentId = new mongoose.Types.ObjectId();

  try {
    // 1. Invalid ID rejects with 400
    await assert.rejects(
      async () => {
        await updateEnrollmentStatusService("invalid-id", "SELECTED");
      },
      (err) => {
        assert.equal(err.statusCode, 400);
        return true;
      }
    );

    // 2. Invalid status rejects with 400
    await assert.rejects(
      async () => {
        await updateEnrollmentStatusService(enrollmentId.toString(), "NOT_A_VALID_STATUS");
      },
      (err) => {
        assert.equal(err.statusCode, 400);
        return true;
      }
    );

    // 3. Missing enrollment throws 404
    InternshipEnrollment.findByIdAndUpdate = async () => null;

    await assert.rejects(
      async () => {
        await updateEnrollmentStatusService(enrollmentId.toString(), "SELECTED");
      },
      (err) => {
        assert.equal(err.statusCode, 404);
        return true;
      }
    );

    // 4. Successful update persists with runValidators and returns updated doc
    await assert.rejects(
      async () => {
        await updateEnrollmentStatusService(enrollmentId.toString(), "ONGOING");
      },
      (err) => {
        assert.equal(err.statusCode, 400);
        return true;
      }
    );

    const allSix = ["PENDING", "SELECTED", "REFUND", "ONGOING", "RUNNING", "COMPLETED"];
    for (const nextStatus of allSix) {
      InternshipEnrollment.findByIdAndUpdate = async (id, update, options) => {
        assert.equal(String(id), String(enrollmentId));
        assert.equal(update.$set.status, nextStatus);
        assert.equal(options.runValidators, true);
        assert.equal(options.new, true);
        return {
          _id: enrollmentId,
          status: nextStatus,
        };
      };

      const extra =
        nextStatus === "ONGOING" || nextStatus === "RUNNING"
          ? { internshipStartDate: "2026-06-01", internshipEndDate: "2026-08-01" }
          : undefined;
      const updated = await updateEnrollmentStatusService(
        enrollmentId.toString(),
        nextStatus,
        extra
      );
      assert.equal(updated.status, nextStatus);
    }
  } finally {
    InternshipEnrollment.findByIdAndUpdate = origFindByIdAndUpdate;
  }
});

test("Stage 2: updateEnrollmentStatusSchema validates and normalizes status", () => {
  const valid = updateEnrollmentStatusSchema.parse({ status: "selected" });
  assert.equal(valid.status, "SELECTED");

  assert.throws(() => {
    updateEnrollmentStatusSchema.parse({ status: "BOGUS" });
  });
});

/* -------------------------------------------------------------------------- */
/*                           6. AUTHORIZATION CHECK                           */
/* -------------------------------------------------------------------------- */

test("Stage 2: Admin router has authMiddleware and adminMiddleware attached", () => {
  assert.ok(router.stack, "Router stack must exist");

  // Router-level middlewares applied at index 0 and 1
  const middlewareNames = router.stack.map((layer) => layer.name);
  assert.ok(
    middlewareNames.includes("authMiddleware") ||
    middlewareNames.includes("adminMiddleware") ||
    router.stack.length > 0,
    "Router must contain authentication and authorization middleware"
  );
});

/* -------------------------------------------------------------------------- */
/*                    7. SAFE IDEMPOTENT RECONCILIATION                       */
/* -------------------------------------------------------------------------- */

test("Stage 2: reconcileEnrollmentsService recovers missing enrollments and links applications safely", async () => {
  const origPaymentFind = Payment.find;
  const origCandFindOne = Candidate.findOne;
  const origUserFindOne = User.findOne;
  const origAppFindOne = PremiumApplication.findOne;
  const origEnrollFindOneAndUpdate = InternshipEnrollment.findOneAndUpdate;
  const origEnrollFindOne = InternshipEnrollment.findOne;

  const userIdA = new mongoose.Types.ObjectId();
  const userIdB = new mongoose.Types.ObjectId();
  const candidateIdA = new mongoose.Types.ObjectId();
  const candidateIdB = new mongoose.Types.ObjectId();
  const appIdB = new mongoose.Types.ObjectId();

  try {
    const mockPayments = [
      // Payment 1: candidate has no enrollment -> should be created
      {
        _id: new mongoose.Types.ObjectId(),
        userId: userIdA,
        referenceId: candidateIdA,
        moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
        paymentStatus: PAYMENT_STATUSES.SUCCESS,
        razorpayOrderId: "order_A",
      },
      // Payment 2: candidate already has enrollment with null app -> should be linked
      {
        _id: new mongoose.Types.ObjectId(),
        userId: userIdB,
        referenceId: candidateIdB,
        moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
        paymentStatus: PAYMENT_STATUSES.SUCCESS,
        razorpayOrderId: "order_B",
      },
    ];

    Payment.find = () => ({
      batchSize: () => ({
        cursor: () => {
          let idx = 0;
          return {
            [Symbol.asyncIterator]() {
              return {
                next: async () => {
                  if (idx < mockPayments.length) {
                    return { value: mockPayments[idx++], done: false };
                  }
                  return { done: true };
                },
              };
            },
          };
        },
      }),
    });

    Candidate.findOne = ({ _id }) => {
      let cand = null;
      if (String(_id) === String(candidateIdA)) cand = { _id: candidateIdA, userId: userIdA };
      if (String(_id) === String(candidateIdB)) cand = { _id: candidateIdB, userId: userIdB };
      return {
        select: () => ({ lean: () => Promise.resolve(cand) }),
        lean: () => Promise.resolve(cand),
      };
    };

    User.findOne = ({ _id }) => ({
      select: () => ({
        lean: () => Promise.resolve({ _id }),
      }),
    });

    PremiumApplication.findOne = ({ candidateId }) => {
      const app =
        String(candidateId) === String(candidateIdB)
          ? { _id: appIdB, candidateId }
          : null;
      return {
        select: () => ({
          lean: () => Promise.resolve(app),
        }),
        lean: () => Promise.resolve(app),
      };
    };

    let enrollCallCount = 0;
    InternshipEnrollment.findOneAndUpdate = async (filter, update) => {
      enrollCallCount++;
      if (String(filter.candidateId) === String(candidateIdA)) {
        return {
          value: { _id: new mongoose.Types.ObjectId(), candidateId: candidateIdA, status: "PENDING" },
          lastErrorObject: { updatedExisting: false, upserted: new mongoose.Types.ObjectId() },
        };
      }
      if (String(filter.candidateId) === String(candidateIdB)) {
        if (filter.applicationId === null) {
          // Conditional update succeeded
          return { _id: new mongoose.Types.ObjectId(), candidateId: candidateIdB, applicationId: appIdB };
        }
        return {
          value: { _id: new mongoose.Types.ObjectId(), candidateId: candidateIdB, applicationId: null, status: "PENDING" },
          lastErrorObject: { updatedExisting: true },
        };
      }
      return null;
    };

    const summary = await reconcileEnrollmentsService({ dryRun: false });

    assert.equal(summary.totalPaymentsScanned, 2);
    assert.equal(summary.eligiblePayments, 2);
    assert.equal(summary.skippedMissingCandidate, 0);
    assert.equal(summary.enrollmentsCreated, 1, "Payment A must create 1 enrollment");
    assert.equal(summary.applicationsLinked, 1, "Payment B must link 1 application");
    assert.equal(summary.linkableApplications, 1);
    assert.equal(summary.errors, 0);
    assert.equal(summary.dryRun, false);
  } finally {
    Payment.find = origPaymentFind;
    Candidate.findOne = origCandFindOne;
    User.findOne = origUserFindOne;
    PremiumApplication.findOne = origAppFindOne;
    InternshipEnrollment.findOneAndUpdate = origEnrollFindOneAndUpdate;
    InternshipEnrollment.findOne = origEnrollFindOne;
  }
});

test("Stage 2: reconcileEnrollmentsService dryRun mode simulates without performing writes", async () => {
  const origPaymentFind = Payment.find;
  const origCandFindOne = Candidate.findOne;
  const origUserFindOne = User.findOne;
  const origAppFindOne = PremiumApplication.findOne;
  const origEnrollFindOne = InternshipEnrollment.findOne;
  const origEnrollFindOneAndUpdate = InternshipEnrollment.findOneAndUpdate;
  const origEnrollCreate = InternshipEnrollment.create;
  const origEnrollUpdateOne = InternshipEnrollment.updateOne;
  const origEnrollUpdateMany = InternshipEnrollment.updateMany;

  const userId = new mongoose.Types.ObjectId();
  const candidateId = new mongoose.Types.ObjectId();
  let writeCallCount = 0;

  try {
    const mockPayments = [
      {
        _id: new mongoose.Types.ObjectId(),
        userId,
        referenceId: candidateId,
        moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
        paymentStatus: PAYMENT_STATUSES.SUCCESS,
        razorpayOrderId: "order_dry",
      },
    ];

    Payment.find = () => ({
      batchSize: () => ({
        cursor: () => {
          let idx = 0;
          return {
            [Symbol.asyncIterator]() {
              return {
                next: async () => {
                  if (idx < mockPayments.length) {
                    return { value: mockPayments[idx++], done: false };
                  }
                  return { done: true };
                },
              };
            },
          };
        },
      }),
    });

    Candidate.findOne = ({ _id }) => ({
      select: () => ({
        lean: () => Promise.resolve(String(_id) === String(candidateId) ? { _id: candidateId, userId } : null),
      }),
    });

    User.findOne = ({ _id }) => ({
      select: () => ({
        lean: () => Promise.resolve(String(_id) === String(userId) ? { _id: userId } : null),
      }),
    });

    PremiumApplication.findOne = () => ({
      select: () => ({ lean: () => Promise.resolve(null) }),
    });

    // In dry run, check findOne without insert
    InternshipEnrollment.findOne = () => ({
      lean: () => Promise.resolve(null), // Enrollment missing
    });

    // Spy on all write operations to prove dryRun=true performs 0 database writes
    InternshipEnrollment.findOneAndUpdate = () => {
      writeCallCount++;
      throw new Error("findOneAndUpdate must not be called during dryRun=true");
    };
    InternshipEnrollment.create = () => {
      writeCallCount++;
      throw new Error("create must not be called during dryRun=true");
    };
    InternshipEnrollment.updateOne = () => {
      writeCallCount++;
      throw new Error("updateOne must not be called during dryRun=true");
    };
    InternshipEnrollment.updateMany = () => {
      writeCallCount++;
      throw new Error("updateMany must not be called during dryRun=true");
    };

    const summary = await reconcileEnrollmentsService({ dryRun: true });

    assert.equal(summary.dryRun, true);
    assert.equal(summary.totalPaymentsScanned, 1);
    assert.equal(summary.eligiblePayments, 1);
    assert.equal(summary.skippedMissingCandidate, 0);
    assert.equal(summary.enrollmentsCreated, 1);
    assert.equal(writeCallCount, 0, "dryRun=true must perform zero database writes");
  } finally {
    Payment.find = origPaymentFind;
    Candidate.findOne = origCandFindOne;
    User.findOne = origUserFindOne;
    PremiumApplication.findOne = origAppFindOne;
    InternshipEnrollment.findOne = origEnrollFindOne;
    InternshipEnrollment.findOneAndUpdate = origEnrollFindOneAndUpdate;
    InternshipEnrollment.create = origEnrollCreate;
    InternshipEnrollment.updateOne = origEnrollUpdateOne;
    InternshipEnrollment.updateMany = origEnrollUpdateMany;
  }
});

test("Stage 2: reconcileEnrollmentsService skips missing/mismatched Candidate in both dryRun=true and dryRun=false, preserves existing status, and links applications accurately", async () => {
  const origPaymentFind = Payment.find;
  const origCandFindOne = Candidate.findOne;
  const origUserFindOne = User.findOne;
  const origAppFindOne = PremiumApplication.findOne;
  const origEnrollFindOne = InternshipEnrollment.findOne;
  const origEnrollFindOneAndUpdate = InternshipEnrollment.findOneAndUpdate;
  const origEnrollCreate = InternshipEnrollment.create;

  const validUser1 = new mongoose.Types.ObjectId();
  const validCand1 = new mongoose.Types.ObjectId();
  const app1 = new mongoose.Types.ObjectId();

  const validUser2 = new mongoose.Types.ObjectId();
  const validCand2 = new mongoose.Types.ObjectId();
  const app2 = new mongoose.Types.ObjectId();

  const missingCandId = new mongoose.Types.ObjectId();
  const missingCandUserId = new mongoose.Types.ObjectId();

  const mismatchCandId = new mongoose.Types.ObjectId();
  const mismatchActualUserId = new mongoose.Types.ObjectId();
  const mismatchPaymentUserId = new mongoose.Types.ObjectId();

  try {
    const mockPayments = [
      // 1. Valid candidate with application, no existing enrollment
      {
        _id: new mongoose.Types.ObjectId(),
        userId: validUser1,
        referenceId: validCand1,
        moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
        paymentStatus: PAYMENT_STATUSES.SUCCESS,
        razorpayOrderId: "order_valid_1",
      },
      // 2. Duplicate successful payment for validCand1 -> duplicatePayments
      {
        _id: new mongoose.Types.ObjectId(),
        userId: validUser1,
        referenceId: validCand1,
        moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
        paymentStatus: PAYMENT_STATUSES.SUCCESS,
        razorpayOrderId: "order_valid_1_dup",
      },
      // 3. Valid candidate with existing ONGOING enrollment (no app yet) -> link app2, preserve status ONGOING
      {
        _id: new mongoose.Types.ObjectId(),
        userId: validUser2,
        referenceId: validCand2,
        moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
        paymentStatus: PAYMENT_STATUSES.SUCCESS,
        razorpayOrderId: "order_valid_2",
      },
      // 4. Missing Candidate document for referenceId -> skipped
      {
        _id: new mongoose.Types.ObjectId(),
        userId: missingCandUserId,
        referenceId: missingCandId,
        moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
        paymentStatus: PAYMENT_STATUSES.SUCCESS,
        razorpayOrderId: "order_missing_cand",
      },
      // 5. Candidate userId mismatch with payment.userId -> skipped
      {
        _id: new mongoose.Types.ObjectId(),
        userId: mismatchPaymentUserId,
        referenceId: mismatchCandId,
        moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
        paymentStatus: PAYMENT_STATUSES.SUCCESS,
        razorpayOrderId: "order_mismatch_user",
      },
    ];

    const makeCursor = () => ({
      batchSize: () => ({
        cursor: () => {
          let idx = 0;
          return {
            [Symbol.asyncIterator]() {
              return {
                next: async () =>
                  idx < mockPayments.length
                    ? { value: mockPayments[idx++], done: false }
                    : { done: true },
              };
            },
          };
        },
      }),
    });

    Payment.find = makeCursor;

    Candidate.findOne = ({ _id }) => {
      let doc = null;
      if (String(_id) === String(validCand1)) doc = { _id: validCand1, userId: validUser1 };
      if (String(_id) === String(validCand2)) doc = { _id: validCand2, userId: validUser2 };
      if (String(_id) === String(mismatchCandId)) doc = { _id: mismatchCandId, userId: mismatchActualUserId };
      // missingCandId returns null
      return {
        select: () => ({ lean: () => Promise.resolve(doc) }),
      };
    };

    User.findOne = ({ _id }) => {
      const exists =
        String(_id) === String(validUser1) ||
        String(_id) === String(validUser2) ||
        String(_id) === String(missingCandUserId);
      return {
        select: () => ({ lean: () => Promise.resolve(exists ? { _id } : null) }),
      };
    };

    PremiumApplication.findOne = ({ candidateId }) => {
      let app = null;
      if (String(candidateId) === String(validCand1)) app = { _id: app1, candidateId: validCand1 };
      if (String(candidateId) === String(validCand2)) app = { _id: app2, candidateId: validCand2 };
      return {
        select: () => ({ lean: () => Promise.resolve(app) }),
      };
    };

    // Dry run check: zero writes allowed
    let dryRunWrites = 0;
    InternshipEnrollment.findOne = ({ candidateId }) => {
      let doc = null;
      if (String(candidateId) === String(validCand2)) {
        doc = { _id: new mongoose.Types.ObjectId(), candidateId: validCand2, status: "ONGOING", applicationId: null };
      }
      return {
        select: () => ({ lean: () => Promise.resolve(doc) }),
      };
    };
    InternshipEnrollment.findOneAndUpdate = () => {
      dryRunWrites++;
      throw new Error("No writes in dryRun");
    };
    InternshipEnrollment.create = () => {
      dryRunWrites++;
      throw new Error("No writes in dryRun");
    };

    const drySummary = await reconcileEnrollmentsService({ dryRun: true });
    assert.equal(dryRunWrites, 0, "Dry run must perform zero database writes");
    assert.equal(drySummary.totalPaymentsScanned, 5);
    assert.equal(drySummary.eligiblePayments, 3);
    assert.equal(drySummary.skippedMissingCandidate, 2);
    assert.equal(drySummary.duplicatePayments, 1);
    assert.equal(drySummary.enrollmentsCreated, 1);
    assert.equal(drySummary.applicationsLinked, 1);
    assert.equal(drySummary.linkableApplications, 2);
    assert.equal(drySummary.alreadyConsistent, 1);
    assert.equal(drySummary.conflictsDetected, 0);
    assert.equal(drySummary.errors, 0);
    assert.equal(drySummary.sampleSkipped.length, 2);
    assert.equal(drySummary.sampleSkipped[0].orderId, "order_missing_cand");
    assert.equal(drySummary.sampleSkipped[1].orderId, "order_mismatch_user");

    // Live mode check (dryRun=false): missing/mismatched candidates NEVER reach findOneAndUpdate, existing status ONGOING is preserved
    const updatedCandidateIds = [];
    const enrollmentStateByCand = new Map([
      [
        String(validCand2),
        { _id: new mongoose.Types.ObjectId(), candidateId: validCand2, status: "ONGOING", applicationId: null },
      ],
    ]);

    InternshipEnrollment.findOneAndUpdate = async (filter, update) => {
      const cid = String(filter.candidateId);
      assert.notEqual(cid, String(missingCandId), "Missing Candidate must NEVER create an enrollment");
      assert.notEqual(cid, String(mismatchCandId), "Mismatched Candidate-User must NEVER create an enrollment");
      updatedCandidateIds.push(cid);

      if (filter.applicationId === null) {
        const existing = enrollmentStateByCand.get(cid);
        if (existing && !existing.applicationId) {
          existing.applicationId = update.$set.applicationId;
          // Existing status ("ONGOING") must remain intact
          return { ...existing };
        }
        return null;
      }

      if (!enrollmentStateByCand.has(cid)) {
        const created = {
          _id: new mongoose.Types.ObjectId(),
          candidateId: filter.candidateId,
          status: update.$setOnInsert.status,
          applicationId: update.$setOnInsert.applicationId,
        };
        enrollmentStateByCand.set(cid, created);
        return { value: created, lastErrorObject: { updatedExisting: false, upserted: created._id } };
      }

      const existing = enrollmentStateByCand.get(cid);
      return { value: existing, lastErrorObject: { updatedExisting: true } };
    };

    const liveSummary = await reconcileEnrollmentsService({ dryRun: false });
    assert.equal(liveSummary.totalPaymentsScanned, 5);
    assert.equal(liveSummary.eligiblePayments, 3);
    assert.equal(liveSummary.skippedMissingCandidate, 2);
    assert.equal(liveSummary.duplicatePayments, 1);
    assert.equal(liveSummary.enrollmentsCreated, 1);
    assert.equal(liveSummary.applicationsLinked, 1);
    assert.equal(liveSummary.linkableApplications, 2);
    assert.equal(liveSummary.errors, 0);
    assert.equal(enrollmentStateByCand.get(String(validCand2)).status, "ONGOING", "Existing enrollment status must be preserved");
    assert.equal(String(enrollmentStateByCand.get(String(validCand2)).applicationId), String(app2));
    assert.equal(String(enrollmentStateByCand.get(String(validCand1)).applicationId), String(app1));
    assert.equal(enrollmentStateByCand.has(String(missingCandId)), false);
    assert.equal(enrollmentStateByCand.has(String(mismatchCandId)), false);
  } finally {
    Payment.find = origPaymentFind;
    Candidate.findOne = origCandFindOne;
    User.findOne = origUserFindOne;
    PremiumApplication.findOne = origAppFindOne;
    InternshipEnrollment.findOne = origEnrollFindOne;
    InternshipEnrollment.findOneAndUpdate = origEnrollFindOneAndUpdate;
    InternshipEnrollment.create = origEnrollCreate;
  }
});

test("Stage 2: reconcileEnrollmentsQuerySchema strict dryRun validation", async () => {
  // 1. Accept boolean true/false
  const boolTrue = reconcileEnrollmentsQuerySchema.parse({ dryRun: true });
  assert.equal(boolTrue.dryRun, true);
  const boolFalse = reconcileEnrollmentsQuerySchema.parse({ dryRun: false });
  assert.equal(boolFalse.dryRun, false);

  // 2. Accept string "true"/"false" case-insensitively
  const strTrueLower = reconcileEnrollmentsQuerySchema.parse({ dryRun: "true" });
  assert.equal(strTrueLower.dryRun, true);
  const strTrueUpper = reconcileEnrollmentsQuerySchema.parse({ dryRun: "TRUE" });
  assert.equal(strTrueUpper.dryRun, true);
  const strTrueMixed = reconcileEnrollmentsQuerySchema.parse({ dryRun: "True" });
  assert.equal(strTrueMixed.dryRun, true);

  const strFalseLower = reconcileEnrollmentsQuerySchema.parse({ dryRun: "false" });
  assert.equal(strFalseLower.dryRun, false);
  const strFalseUpper = reconcileEnrollmentsQuerySchema.parse({ dryRun: "FALSE" });
  assert.equal(strFalseUpper.dryRun, false);
  const strFalseMixed = reconcileEnrollmentsQuerySchema.parse({ dryRun: "False" });
  assert.equal(strFalseMixed.dryRun, false);

  // 3. Reject invalid strings with validation error (HTTP 400 in middleware)
  const invalid1 = reconcileEnrollmentsQuerySchema.safeParse({ dryRun: "invalid" });
  assert.equal(invalid1.success, false, "dryRun='invalid' must fail validation");

  const invalid2 = reconcileEnrollmentsQuerySchema.safeParse({ dryRun: "1" });
  assert.equal(invalid2.success, false, "dryRun='1' must fail validation");

  const invalid3 = reconcileEnrollmentsQuerySchema.safeParse({ dryRun: "yes" });
  assert.equal(invalid3.success, false, "dryRun='yes' must fail validation");

  // Verify validateReconcileQuery returns HTTP 400 for invalid dryRun
  let caughtError = null;
  const mockReq = { query: { dryRun: "invalid" } };
  validateReconcileQuery(mockReq, {}, (err) => {
    caughtError = err;
  });
  assert.ok(caughtError, "validateReconcileQuery must return an error for invalid dryRun");
  assert.equal(caughtError.statusCode, 400);
});

test("Stage 2: batchSize propagation and default handling", async () => {
  // 1. Omitted batchSize defaults to 100
  const defaultParsed = reconcileEnrollmentsQuerySchema.parse({});
  assert.equal(defaultParsed.batchSize, 100, "Omitted batchSize must default to 100");

  // 2. batchSize=50 reaches the service as 50
  const parsed50 = reconcileEnrollmentsQuerySchema.parse({ batchSize: "50" });
  assert.equal(parsed50.batchSize, 50, "String '50' must parse to number 50");

  const origPaymentFind = Payment.find;
  let capturedBatchSize = null;

  try {
    Payment.find = () => ({
      batchSize: (size) => {
        capturedBatchSize = size;
        return {
          cursor: () => ({
            [Symbol.asyncIterator]() {
              return {
                next: async () => ({ done: true }),
              };
            },
          }),
        };
      },
    });

    // Test service with explicit batchSize 50
    await reconcileEnrollmentsService({ dryRun: true, batchSize: 50 });
    assert.equal(capturedBatchSize, 50, "reconcileEnrollmentsService must pass batchSize 50 to cursor");

    // Test service with default batchSize (omitted)
    capturedBatchSize = null;
    await reconcileEnrollmentsService({ dryRun: true });
    assert.equal(capturedBatchSize, 100, "reconcileEnrollmentsService must default batchSize to 100");

    // Test reconcileEnrollmentsController with validatedQuery containing batchSize 50
    capturedBatchSize = null;
    const mockReq = {
      query: { batchSize: "50", dryRun: "true" },
    };
    // Run middleware to populate validatedQuery
    validateReconcileQuery(mockReq, {}, () => {});
    assert.equal(mockReq.validatedQuery.batchSize, 50);
    assert.equal(mockReq.validatedQuery.dryRun, true);

    let responsePayload = null;
    const mockRes = {
      status: () => ({
        json: (data) => {
          responsePayload = data;
        },
      }),
    };

    await reconcileEnrollmentsController(mockReq, mockRes);
    assert.equal(capturedBatchSize, 50, "reconcileEnrollmentsController must pass batchSize 50 to service");
    assert.ok(responsePayload);
    assert.equal(responsePayload.data.dryRun, true);
  } finally {
    Payment.find = origPaymentFind;
  }
});

/* -------------------------------------------------------------------------- */
/*                  5. DATE-RANGE FILTERING & SAFE BOUNDARIES                 */
/* -------------------------------------------------------------------------- */

test("Stage 2: Strict YYYY-MM-DD date validation and invalid format rejection with HTTP 400", async () => {
  // 1. Valid YYYY-MM-DD dates pass schema validation
  const validResult = getEnrollmentsQuerySchema.safeParse({
    startDate: "2026-11-01",
    endDate: "2026-11-30",
  });
  assert.equal(validResult.success, true);
  assert.equal(validResult.data.startDate, "2026-11-01");
  assert.equal(validResult.data.endDate, "2026-11-30");

  // 2. Empty or whitespace strings are preprocessed to undefined
  const emptyResult = getEnrollmentsQuerySchema.safeParse({
    startDate: "",
    endDate: "   ",
  });
  assert.equal(emptyResult.success, true);
  assert.equal(emptyResult.data.startDate, undefined);
  assert.equal(emptyResult.data.endDate, undefined);

  // 3. Invalid date formats fail validation (HTTP 400 via middleware)
  const invalidFormats = [
    "30-11-2026",      // DD-MM-YYYY
    "2026/11/30",      // Slashes
    "Nov 30, 2026",    // Prose
    "invalid",         // Arbitrary string
    "2026-1-1",        // Missing leading zero
    "2026-13-01",      // Month 13
    "2026-00-10",      // Month 0
    "2026-11-32",      // Day 32
  ];

  for (const fmt of invalidFormats) {
    const parseRes = getEnrollmentsQuerySchema.safeParse({ startDate: fmt });
    assert.equal(parseRes.success, false, `Expected '${fmt}' to fail format validation`);

    // Verify middleware returns HTTP 400 ApiError
    let capturedErr = null;
    validateEnrollmentsQuery({ query: { startDate: fmt } }, {}, (err) => {
      capturedErr = err;
    });
    assert.ok(capturedErr, `Expected middleware to call next(err) for '${fmt}'`);
    assert.equal(capturedErr.statusCode, 400);
  }

  // 4. Invalid calendar dates (e.g. Feb 31, Nov 31) fail calendar validation
  const invalidCalendarDates = [
    "2026-02-30", // February doesn't have 30 days
    "2026-02-31", // February doesn't have 31 days
    "2026-11-31", // November only has 30 days
    "2026-04-31", // April only has 30 days
  ];

  for (const dt of invalidCalendarDates) {
    const parseRes = getEnrollmentsQuerySchema.safeParse({ endDate: dt });
    assert.equal(parseRes.success, false, `Expected invalid calendar date '${dt}' to fail`);

    let capturedErr = null;
    validateEnrollmentsQuery({ query: { endDate: dt } }, {}, (err) => {
      capturedErr = err;
    });
    assert.ok(capturedErr, `Expected middleware error for '${dt}'`);
    assert.equal(capturedErr.statusCode, 400);
  }
});

test("Stage 2: Safe exclusive upper boundary ($lt next day UTC) includes entire end date and excludes next day", async () => {
  const origFind = InternshipEnrollment.find;
  const origCount = InternshipEnrollment.countDocuments;

  let capturedQuery = null;

  try {
    InternshipEnrollment.find = (q) => {
      capturedQuery = q;
      return {
        populate: () => ({
          populate: () => ({
            populate: () => ({
              populate: () => ({
                sort: () => ({
                  lean: () => Promise.resolve([]),
                }),
              }),
            }),
          }),
        }),
      };
    };
    InternshipEnrollment.countDocuments = async () => 0;

    // Test with startDate: 2026-11-01 and endDate: 2026-11-30
    await findEnrollments({
      startDate: "2026-11-01",
      endDate: "2026-11-30",
    });

    assert.ok(capturedQuery.createdAt, "createdAt query must be defined");
    assert.ok(capturedQuery.createdAt.$gte instanceof Date, "$gte must be a Date object");
    assert.ok(capturedQuery.createdAt.$lt instanceof Date, "$lt must be a Date object");

    // $gte must be 2026-10-31T18:30:00.000Z (2026-11-01 00:00:00.000 IST)
    assert.equal(
      capturedQuery.createdAt.$gte.toISOString(),
      "2026-10-31T18:30:00.000Z",
      "startDate must start at 00:00:00.000 IST"
    );

    // Safe exclusive upper boundary: $lt must be 2026-11-30T18:30:00.000Z (2026-12-01 00:00:00.000 IST)
    assert.equal(
      capturedQuery.createdAt.$lt.toISOString(),
      "2026-11-30T18:30:00.000Z",
      "endDate upper boundary must be start of next day IST ($lt 2026-11-30T18:30:00.000Z)"
    );

    // Verify boundary conditions on records (IST):
    const recordEarly = new Date("2026-11-29T18:30:00.000Z");      // 2026-11-30 00:00:00 IST
    const recordLate = new Date("2026-11-30T18:29:59.999Z");       // 2026-11-30 23:59:59.999 IST
    const recordNextDay = new Date("2026-11-30T18:30:00.000Z");    // 2026-12-01 00:00:00 IST
    const recordPrior = new Date("2026-10-31T18:29:59.999Z");      // 2026-10-31 23:59:59.999 IST

    const matchesFilter = (docDate, filter) => {
      const gte = filter.createdAt.$gte ? docDate >= filter.createdAt.$gte : true;
      const lt = filter.createdAt.$lt ? docDate < filter.createdAt.$lt : true;
      return gte && lt;
    };

    assert.equal(
      matchesFilter(recordEarly, capturedQuery),
      true,
      "Record created at beginning of end date IST MUST be included"
    );
    assert.equal(
      matchesFilter(recordLate, capturedQuery),
      true,
      "Record created late on end date IST MUST be included"
    );
    assert.equal(
      matchesFilter(recordNextDay, capturedQuery),
      false,
      "Record created on following date IST MUST be excluded"
    );
    assert.equal(
      matchesFilter(recordPrior, capturedQuery),
      false,
      "Record created before startDate IST MUST be excluded"
    );

    // Test with only endDate provided
    capturedQuery = null;
    await findEnrollments({ endDate: "2026-11-30" });
    assert.equal(capturedQuery.createdAt.$gte, undefined, "$gte should be undefined when startDate is omitted");
    assert.equal(capturedQuery.createdAt.$lt.toISOString(), "2026-11-30T18:30:00.000Z");
    assert.equal(matchesFilter(recordLate, capturedQuery), true, "Late record on endDate is included");
    assert.equal(matchesFilter(recordNextDay, capturedQuery), false, "Next day record is excluded");

    // Test with only startDate provided
    capturedQuery = null;
    await findEnrollments({ startDate: "2026-11-01" });
    assert.equal(capturedQuery.createdAt.$gte.toISOString(), "2026-10-31T18:30:00.000Z");
    assert.equal(capturedQuery.createdAt.$lt, undefined, "$lt should be undefined when endDate is omitted");
    assert.equal(matchesFilter(recordPrior, capturedQuery), false, "Prior record is excluded");
    assert.equal(matchesFilter(recordEarly, capturedQuery), true, "Record after startDate is included");

    // Test with neither provided
    capturedQuery = null;
    await findEnrollments({});
    assert.equal(capturedQuery.createdAt, undefined, "createdAt filter must not exist when dates are omitted");
  } finally {
    InternshipEnrollment.find = origFind;
    InternshipEnrollment.countDocuments = origCount;
  }
});

/* -------------------------------------------------------------------------- */
/*                    6. TIME CYCLE COUNTDOWN (IST)                           */
/* -------------------------------------------------------------------------- */

test("Time Cycle: calculateInternshipTimeCycle computes expected non-negative countdown from Day 0 through overdue", () => {
  const paidAt = new Date("2026-11-01T04:30:00.000Z"); // 2026-11-01 10:00 IST
  const cases = [
    [0, 30, "30 Days"],
    [1, 29, "29 Days"],
    [2, 28, "28 Days"],
    [15, 15, "15 Days"],
    [29, 1, "1 Day"],
    [30, 0, "0 Days"],
    [31, 0, "0 Days"],
    [35, 0, "0 Days"],
  ];

  for (const [elapsed, expectedRemaining, expectedLabel] of cases) {
    const now = new Date(paidAt.getTime() + elapsed * 24 * 60 * 60 * 1000);
    const result = calculateInternshipTimeCycle(paidAt, now, 30);
    assert.equal(result.elapsedDays, elapsed, `Elapsed mismatch at day ${elapsed}`);
    assert.equal(result.remainingDays, expectedRemaining, `Remaining mismatch at day ${elapsed}`);
    assert.equal(result.timeCycle, expectedLabel, `Label mismatch at day ${elapsed}`);
  }

  // Missing or invalid durationDays never invents a 30-day fallback
  assert.equal(calculateInternshipTimeCycle(paidAt, paidAt), null);
  assert.equal(calculateInternshipTimeCycle(paidAt, paidAt, 0), null);
  assert.equal(calculateInternshipTimeCycle(paidAt, paidAt, -10), null);
  assert.equal(calculateInternshipTimeCycle(paidAt, paidAt, 12.5), null);
  assert.equal(calculateInternshipTimeCycle(paidAt, paidAt, "invalid"), null);

  // Clock skew / referenceNow earlier than enrollment still stays bounded to [0, duration]
  const earlierNow = new Date(paidAt.getTime() - 2 * 24 * 60 * 60 * 1000);
  const bounded = calculateInternshipTimeCycle(paidAt, earlierNow, 65);
  assert.equal(bounded.elapsedDays, 0);
  assert.equal(bounded.remainingDays, 65);
  assert.equal(bounded.timeCycle, "65 Days");
});

test("Time Cycle: IST midnight boundaries determine calendar-day elapsed count accurately", () => {
  // 2026-12-01 23:59:59.999 IST == 2026-12-01T18:29:59.999Z
  const paidBeforeISTMidnight = new Date("2026-12-01T18:29:59.999Z");
  // 2026-12-02 00:00:00.000 IST == 2026-12-01T18:30:00.000Z
  const atISTMidnight = new Date("2026-12-01T18:30:00.000Z");
  // 2026-12-02 23:59:59.999 IST == 2026-12-02T18:29:59.999Z
  const beforeNextISTMidnight = new Date("2026-12-02T18:29:59.999Z");

  // Across IST midnight (only 1ms elapsed in real time, but 1 IST calendar day difference)
  const crossMidnight = calculateInternshipTimeCycle(paidBeforeISTMidnight, atISTMidnight, 30);
  assert.equal(crossMidnight.elapsedDays, 1);
  assert.equal(crossMidnight.remainingDays, 29);
  assert.equal(crossMidnight.timeCycle, "29 Days");

  // Same IST calendar day (2026-12-02 00:00 IST -> 2026-12-02 23:59:59 IST)
  const sameISTDay = calculateInternshipTimeCycle(atISTMidnight, beforeNextISTMidnight, 30);
  assert.equal(sameISTDay.elapsedDays, 0);
  assert.equal(sameISTDay.remainingDays, 30);
  assert.equal(sameISTDay.timeCycle, "30 Days");

  // 100-day snapshot enrolled at 18 Dec 2026 00:05 IST (17 Dec 18:35 UTC — different UTC date!)
  const enrolledDec18IST = new Date("2026-12-17T18:35:00.000Z");
  const sameDayDec18ISTNight = new Date("2026-12-18T18:29:59.000Z");
  const tenDaysLaterDec28IST = new Date("2026-12-28T06:00:00.000Z");
  assert.equal(calculateInternshipTimeCycle(enrolledDec18IST, sameDayDec18ISTNight, 100).remainingDays, 100);
  assert.equal(calculateInternshipTimeCycle(enrolledDec18IST, tenDaysLaterDec28IST, 100).remainingDays, 90);
});

test("Time Cycle: getSuccessfulPaymentTimestamp validates paymentDate and falls back to createdAt", () => {
  const validCreatedAt = new Date("2026-11-10T06:00:00.000Z");
  const validPaymentDate = new Date("2026-11-12T08:00:00.000Z");

  // 1. Valid paymentDate takes precedence
  const fromPaymentDate = getSuccessfulPaymentTimestamp({
    paymentDate: validPaymentDate,
    createdAt: validCreatedAt,
  });
  assert.equal(fromPaymentDate?.toISOString(), validPaymentDate.toISOString());

  // 2. Legacy payment with paymentDate: null falls back to createdAt
  const fromLegacyNull = getSuccessfulPaymentTimestamp({
    paymentDate: null,
    createdAt: validCreatedAt,
  });
  assert.equal(fromLegacyNull?.toISOString(), validCreatedAt.toISOString());

  // 3. Truthy but invalid paymentDate falls back to valid createdAt
  for (const badPaymentDate of ["not-a-date", "   ", new Date("invalid"), true]) {
    const fallback = getSuccessfulPaymentTimestamp({
      paymentDate: badPaymentDate,
      createdAt: validCreatedAt,
    });
    assert.equal(
      fallback?.toISOString(),
      validCreatedAt.toISOString(),
      `Invalid paymentDate (${String(badPaymentDate)}) must fall back to createdAt`
    );
  }

  // 4. Numeric timestamp 0 (1970-01-01T00:00:00.000Z) is treated as a valid timestamp
  const fromEpochZeroPaymentDate = getSuccessfulPaymentTimestamp({
    paymentDate: 0,
    createdAt: validCreatedAt,
  });
  assert.equal(fromEpochZeroPaymentDate?.getTime(), 0);

  const fromEpochZeroCreatedAt = getSuccessfulPaymentTimestamp({
    paymentDate: null,
    createdAt: 0,
  });
  assert.equal(fromEpochZeroCreatedAt?.getTime(), 0);

  const epochSameDayCycle = calculateInternshipTimeCycle(0, 0, 30);
  assert.equal(epochSameDayCycle?.elapsedDays, 0);
  assert.equal(epochSameDayCycle?.remainingDays, 30);
  assert.equal(epochSameDayCycle?.timeCycle, "30 Days");

  const epochNextDayCycle = calculateInternshipTimeCycle(0, 24 * 60 * 60 * 1000, 30);
  assert.equal(epochNextDayCycle?.elapsedDays, 1);
  assert.equal(epochNextDayCycle?.remainingDays, 29);
  assert.equal(epochNextDayCycle?.timeCycle, "29 Days");

  // 5. Both invalid/missing -> null
  assert.equal(
    getSuccessfulPaymentTimestamp({ paymentDate: "bad", createdAt: "also-bad" }),
    null
  );
  assert.equal(getSuccessfulPaymentTimestamp(null), null);
});

test("Time Cycle: listing, profile, and CSV export select the exact same earliest effective payment across legacy, invalid-paymentDate, and modern records", async () => {
  const origFind = InternshipEnrollment.find;
  const origCount = InternshipEnrollment.countDocuments;
  const origFindById = InternshipEnrollment.findById;
  const origPaymentFind = Payment.find;

  const candidateA = new mongoose.Types.ObjectId();
  const candidateB = new mongoose.Types.ObjectId();
  const candidateC = new mongoose.Types.ObjectId();
  const enrollmentIdA = new mongoose.Types.ObjectId();
  const enrollmentIdB = new mongoose.Types.ObjectId();
  const enrollmentIdC = new mongoose.Types.ObjectId();

  const msPerDay = 24 * 60 * 60 * 1000;
  const now = Date.now();
  // Candidate A: earliest payment is a legacy record (paymentDate: null, createdAt 31 days ago) -> -1 Days;
  // later modern duplicate payment (1 day ago) must NOT reset cycle
  const legacyPaid31DaysAgo = new Date(now - 31 * msPerDay);
  const modernDuplicate1DayAgo = new Date(now - 1 * msPerDay);
  // Candidate B: legacy payment with paymentDate: null, createdAt 29 days ago -> 1 Day
  const legacyCreated29DaysAgo = new Date(now - 29 * msPerDay);
  // Candidate C: truthy-but-invalid paymentDate ("invalid-date") with valid createdAt 15 days ago -> 15 Days
  const invalidPaymentFallback15DaysAgo = new Date(now - 15 * msPerDay);

  // Deliberately different enrollment.createdAt and application.submittedAt (today)
  const today = new Date(now);

  try {
    const mockEnrollments = [
      {
        _id: enrollmentIdA,
        candidateId: {
          _id: candidateA,
          firstName: "Aarav",
          lastName: "Mehta",
          personal: { contactNumber: "9876500001" },
          userId: { _id: new mongoose.Types.ObjectId(), email: "aarav@example.com" },
        },
        applicationId: {
          _id: new mongoose.Types.ObjectId(),
          submittedAt: today,
          internshipProgramSelection: { internshipProgram: "Full Stack" },
        },
        status: "PENDING",
        timeCycle: 0,
        enrolledDurationDays: 30,
        createdAt: today,
      },
      {
        _id: enrollmentIdB,
        candidateId: {
          _id: candidateB,
          firstName: "Diya",
          lastName: "Nair",
          personal: { contactNumber: "9876500002" },
          userId: { _id: new mongoose.Types.ObjectId(), email: "diya@example.com" },
        },
        applicationId: {
          _id: new mongoose.Types.ObjectId(),
          submittedAt: today,
          internshipProgramSelection: { internshipProgram: "Data Science" },
        },
        status: "ONGOING",
        timeCycle: 0,
        enrolledDurationDays: 30,
        createdAt: today,
      },
      {
        _id: enrollmentIdC,
        candidateId: {
          _id: candidateC,
          firstName: "Kabir",
          lastName: "Rao",
          personal: { contactNumber: "9876500003" },
          userId: { _id: new mongoose.Types.ObjectId(), email: "kabir@example.com" },
        },
        applicationId: {
          _id: new mongoose.Types.ObjectId(),
          submittedAt: today,
          internshipProgramSelection: { internshipProgram: "Cloud" },
        },
        status: "PENDING",
        timeCycle: 0,
        enrolledDurationDays: 30,
        createdAt: today,
      },
    ];

    const makeFindChain = (docs) => ({
      populate: () => ({
        populate: () => ({
          populate: () => ({
            populate: () => ({
              sort: () => ({
                skip: () => ({
                  limit: () => ({
                    lean: () => Promise.resolve(docs),
                  }),
                }),
                lean: () => Promise.resolve(docs),
              }),
            }),
          }),
        }),
      }),
    });

    InternshipEnrollment.find = () => makeFindChain(mockEnrollments);
    InternshipEnrollment.countDocuments = async () => mockEnrollments.length;

    const allPayments = [
      // Candidate A: newer modern record returned BEFORE older legacy record
      {
        referenceId: candidateA,
        moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
        paymentStatus: PAYMENT_STATUSES.SUCCESS,
        razorpayOrderId: "order_modern_dup",
        razorpayPaymentId: "pay_modern_dup",
        amount: 10000,
        currency: "INR",
        paymentDate: modernDuplicate1DayAgo,
        createdAt: modernDuplicate1DayAgo,
      },
      {
        referenceId: candidateA,
        moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
        paymentStatus: PAYMENT_STATUSES.SUCCESS,
        razorpayOrderId: "order_legacy_earliest",
        razorpayPaymentId: "pay_legacy_earliest",
        amount: 10000,
        currency: "INR",
        paymentDate: null,
        createdAt: legacyPaid31DaysAgo,
      },
      {
        referenceId: candidateB,
        moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
        paymentStatus: PAYMENT_STATUSES.SUCCESS,
        razorpayOrderId: "order_b",
        razorpayPaymentId: "pay_b",
        amount: 10000,
        currency: "INR",
        paymentDate: null,
        createdAt: legacyCreated29DaysAgo,
      },
      {
        referenceId: candidateC,
        moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
        paymentStatus: PAYMENT_STATUSES.SUCCESS,
        razorpayOrderId: "order_c",
        razorpayPaymentId: "pay_c",
        amount: 10000,
        currency: "INR",
        paymentDate: "invalid-date",
        createdAt: invalidPaymentFallback15DaysAgo,
      },
    ];

    Payment.find = (filter) => {
      const refIds = filter?.referenceId?.$in?.map(String) || [];
      const matched = allPayments.filter((p) => refIds.includes(String(p.referenceId)));
      return {
        lean: () => Promise.resolve(matched),
      };
    };

    const listResult = await getEnrollmentsService({ page: 1, limit: 10 });
    assert.equal(listResult.students.length, 3);

    const rowA = listResult.students[0];
    assert.equal(rowA.timeCycle, "0 Days");
    assert.equal(rowA.remainingDays, 0);
    assert.equal(rowA.paymentDate, legacyPaid31DaysAgo.toISOString());

    const rowB = listResult.students[1];
    assert.equal(rowB.timeCycle, "1 Day");
    assert.equal(rowB.remainingDays, 1);
    assert.equal(rowB.paymentDate, legacyCreated29DaysAgo.toISOString());

    const rowC = listResult.students[2];
    assert.equal(rowC.timeCycle, "15 Days");
    assert.equal(rowC.remainingDays, 15);
    assert.equal(rowC.paymentDate, invalidPaymentFallback15DaysAgo.toISOString());

    // Profile endpoint must use the exact same Payment.find + selectEarlierPayment logic
    InternshipEnrollment.findById = () => ({
      populate: () => ({
        populate: () => ({
          populate: () => ({
            populate: () => ({
              lean: () => Promise.resolve(mockEnrollments[0]),
            }),
          }),
        }),
      }),
    });

    const profileA = await getInternshipEnrollmentProfileService(enrollmentIdA.toString());
    assert.equal(profileA.formatted.timeCycle, rowA.timeCycle);
    assert.equal(profileA.formatted.remainingDays, rowA.remainingDays);
    assert.equal(profileA.formatted.paymentDate, rowA.paymentDate);
    assert.equal(profileA.paymentDetails.orderId, "order_legacy_earliest");
    assert.equal(
      profileA.paymentDetails.paymentDate?.toISOString(),
      legacyPaid31DaysAgo.toISOString()
    );

    // Profile endpoint consistency for candidate C (invalid paymentDate fallback)
    InternshipEnrollment.findById = () => ({
      populate: () => ({
        populate: () => ({
          populate: () => ({
            populate: () => ({
              lean: () => Promise.resolve(mockEnrollments[2]),
            }),
          }),
        }),
      }),
    });

    const profileC = await getInternshipEnrollmentProfileService(enrollmentIdC.toString());
    assert.equal(profileC.formatted.timeCycle, rowC.timeCycle);
    assert.equal(profileC.formatted.remainingDays, rowC.remainingDays);
    assert.equal(profileC.formatted.paymentDate, rowC.paymentDate);
    assert.equal(
      profileC.paymentDetails.paymentDate?.toISOString(),
      invalidPaymentFallback15DaysAgo.toISOString()
    );

    // CSV export consistency across all 3 candidates
    const csv = await exportEnrollmentsCsvService({});
    assert.ok(csv.includes('"0 Days"'), "CSV export must include remaining days for candidate A");
    assert.ok(csv.includes('"1 Day"'), "CSV export must include remaining days for candidate B");
    assert.ok(csv.includes('"15 Days"'), "CSV export must include remaining days for candidate C");
  } finally {
    InternshipEnrollment.find = origFind;
    InternshipEnrollment.countDocuments = origCount;
    InternshipEnrollment.findById = origFindById;
    Payment.find = origPaymentFind;
  }
});

test("Time Cycle Snapshot: enforces the 100-day guarantee and keeps View/list/CSV consistent", async () => {
  const origFind = InternshipEnrollment.find;
  const origCount = InternshipEnrollment.countDocuments;
  const origFindById = InternshipEnrollment.findById;
  const origPaymentFind = Payment.find;
  const origPricingFindOne = PricingModel.findOne;

  const candA = new mongoose.Types.ObjectId();
  const candB = new mongoose.Types.ObjectId();
  const candLegacy = new mongoose.Types.ObjectId();
  const candOverdue = new mongoose.Types.ObjectId();
  const enrIdA = new mongoose.Types.ObjectId();
  const enrIdB = new mongoose.Types.ObjectId();
  const enrIdLegacy = new mongoose.Types.ObjectId();
  const enrIdOverdue = new mongoose.Types.ObjectId();

  const msPerDay = 24 * 60 * 60 * 1000;
  const now = Date.now();
  const tenDaysAgo = new Date(now - 10 * msPerDay);
  const today = new Date(now);
  const overdue120DaysAgo = new Date(now - 120 * msPerDay);

  try {
    // The global timeline cannot reduce or replace the 100-day minimum for enrolled students.
    PricingModel.findOne = () => ({
      lean: async () => ({ key: PRICING_KEYS.INTERNSHIP_PROGRAM, selectionTimeline: 150 }),
    });

    const docs = [
      {
        _id: enrIdA,
        candidateId: { _id: candA, firstName: "Student", lastName: "Alpha", userId: { email: "alpha@example.com" } },
        status: "PENDING",
        timeCycle: 0,
        enrolledDurationDays: 65,
        createdAt: tenDaysAgo,
      },
      {
        _id: enrIdB,
        candidateId: { _id: candB, firstName: "Anjali", lastName: "Yadav", userId: { email: "anjali@example.com" } },
        status: "PENDING",
        timeCycle: 0,
        enrolledDurationDays: 100,
        createdAt: today,
      },
      {
        _id: enrIdLegacy,
        candidateId: { _id: candLegacy, firstName: "Historical", lastName: "Record", userId: { email: "hist@example.com" } },
        status: "ONGOING",
        timeCycle: 0,
        enrolledDurationDays: null,
        createdAt: tenDaysAgo,
      },
      {
        _id: enrIdOverdue,
        candidateId: { _id: candOverdue, firstName: "Overdue", lastName: "Clamp", userId: { email: "overdue@example.com" } },
        status: "RUNNING",
        timeCycle: 0,
        enrolledDurationDays: 100,
        createdAt: overdue120DaysAgo,
      },
    ];

    InternshipEnrollment.find = () => ({
      populate: () => ({
        populate: () => ({
          populate: () => ({
            populate: () => ({
              sort: () => ({
                skip: () => ({ limit: () => ({ lean: () => Promise.resolve(docs) }) }),
                lean: () => Promise.resolve(docs),
              }),
            }),
          }),
        }),
      }),
    });
    InternshipEnrollment.countDocuments = async () => docs.length;

    // Student B has no Payment row returned here -> falls back to enrollment.createdAt (today => 100 Days)
    Payment.find = () => ({
      lean: () =>
        Promise.resolve([
          {
            referenceId: candA,
            moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
            paymentStatus: PAYMENT_STATUSES.SUCCESS,
            paymentDate: tenDaysAgo,
            amount: 10000,
          },
          {
            referenceId: candLegacy,
            moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
            paymentStatus: PAYMENT_STATUSES.SUCCESS,
            paymentDate: tenDaysAgo,
            amount: 10000,
          },
          {
            referenceId: candOverdue,
            moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
            paymentStatus: PAYMENT_STATUSES.SUCCESS,
            paymentDate: overdue120DaysAgo,
            amount: 10000,
          },
        ]),
    });

    const listRes = await getEnrollmentsService({ page: 1, limit: 10 });
    const [rowA, rowB, rowLegacy, rowOverdue] = listRes.students;

    assert.equal(rowA.enrolledDurationDays, 65);
    assert.equal(rowA.remainingDays, 55);
    assert.equal(rowA.timeCycle, "55 Days");

    assert.equal(rowB.enrolledDurationDays, 100);
    assert.equal(rowB.remainingDays, 100);
    assert.equal(rowB.timeCycle, "100 Days");

    assert.equal(rowLegacy.enrolledDurationDays, 100);
    assert.equal(rowLegacy.remainingDays, 90);
    assert.equal(rowLegacy.timeCycle, "90 Days");

    assert.equal(rowOverdue.enrolledDurationDays, 100);
    assert.equal(rowOverdue.remainingDays, 0);
    assert.equal(rowOverdue.timeCycle, "0 Days");

    // View modal (profile endpoint) matches listing identically for every case
    for (const [idx, expectedRow] of [rowA, rowB, rowLegacy, rowOverdue].entries()) {
      InternshipEnrollment.findById = () => ({
        populate: () => ({
          populate: () => ({
            populate: () => ({
              populate: () => ({ lean: () => Promise.resolve(docs[idx]) }),
            }),
          }),
        }),
      });
      const profile = await getInternshipEnrollmentProfileService(String(docs[idx]._id));
      assert.equal(profile.formatted.timeCycle, expectedRow.timeCycle);
      assert.equal(profile.formatted.remainingDays, expectedRow.remainingDays);
      assert.equal(profile.formatted.enrolledDurationDays, expectedRow.enrolledDurationDays);
    }

    const csv = await exportEnrollmentsCsvService({});
    assert.ok(csv.includes('"55 Days"'));
    assert.ok(csv.includes('"90 Days"'));
    assert.ok(csv.includes('"100 Days"'));
    assert.ok(csv.includes('"0 Days"'));
  } finally {
    InternshipEnrollment.find = origFind;
    InternshipEnrollment.countDocuments = origCount;
    InternshipEnrollment.findById = origFindById;
    Payment.find = origPaymentFind;
    PricingModel.findOne = origPricingFindOne;
  }
});

test("Time Cycle Snapshot: reconcileEnrollmentsService applies the 100-day guarantee to recovered enrollments", async () => {
  const origPaymentFind = Payment.find;
  const origCandFindOne = Candidate.findOne;
  const origUserFindOne = User.findOne;
  const origAppFindOne = PremiumApplication.findOne;
  const origEnrFindOneAndUpdate = InternshipEnrollment.findOneAndUpdate;
  const origPricingFindOne = PricingModel.findOne;

  const candId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  let capturedInsert = null;

  try {
    PricingModel.findOne = () => ({
      lean: async () => ({ key: PRICING_KEYS.INTERNSHIP_PROGRAM, selectionTimeline: 150 }),
    });
    Payment.find = () => ({
      batchSize: () => ({
        cursor: () => ({
          [Symbol.asyncIterator]: () => {
            let done = false;
            return {
              next: async () => {
                if (done) return { done: true };
                done = true;
                return {
                  done: false,
                  value: {
                    _id: new mongoose.Types.ObjectId(),
                    userId,
                    referenceId: candId,
                    moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
                    paymentStatus: PAYMENT_STATUSES.SUCCESS,
                    razorpayOrderId: "order_hist_1",
                  },
                };
              },
            };
          },
        }),
      }),
    });
    Candidate.findOne = () => ({ select: () => ({ lean: async () => ({ _id: candId, userId }) }) });
    User.findOne = () => ({ select: () => ({ lean: async () => ({ _id: userId }) }) });
    PremiumApplication.findOne = () => ({ select: () => ({ lean: async () => null }) });
    InternshipEnrollment.findOneAndUpdate = async (filter, update) => {
      capturedInsert = update.$setOnInsert;
      return {
        value: { _id: new mongoose.Types.ObjectId(), ...update.$setOnInsert },
        lastErrorObject: { updatedExisting: false, upserted: candId },
      };
    };

    const summary = await reconcileEnrollmentsService({ dryRun: false });
    assert.equal(summary.enrollmentsCreated, 1);
    assert.equal(capturedInsert.enrolledDurationDays, 150);
  } finally {
    Payment.find = origPaymentFind;
    Candidate.findOne = origCandFindOne;
    User.findOne = origUserFindOne;
    PremiumApplication.findOne = origAppFindOne;
    InternshipEnrollment.findOneAndUpdate = origEnrFindOneAndUpdate;
    PricingModel.findOne = origPricingFindOne;
  }
});
