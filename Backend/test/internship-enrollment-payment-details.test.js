import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import InternshipEnrollment from "../src/modules/admin/enrollment-management/models/internship-enrollment.model.js";
import Candidate from "../src/modules/candidate/models/candidate.model.js";
import User from "../src/modules/auth/models/user.model.js";
import Payment, {
  PAYMENT_MODULES,
  PAYMENT_STATUSES,
} from "../src/modules/payment/models/payment.model.js";
import { getEnrollmentsService } from "../src/modules/admin/enrollment-management/services/enrollment-management.service.js";

test("getEnrollmentsService returns amountPaid, couponCode, and discountAmount from persisted Payment records", async () => {
  const originals = {
    enrollmentFind: InternshipEnrollment.find,
    enrollmentCount: InternshipEnrollment.countDocuments,
    candidateFind: Candidate.find,
    userFind: User.find,
    paymentFind: Payment.find,
  };

  try {
    const candWithCoupon = new mongoose.Types.ObjectId();
    const candWithoutCoupon = new mongoose.Types.ObjectId();
    const candUnpaid = new mongoose.Types.ObjectId();
    const now = new Date();

    const makeEnrollmentDoc = (candidateId, firstName) => ({
      _id: new mongoose.Types.ObjectId(),
      candidateId: {
        _id: candidateId,
        firstName,
        lastName: "Student",
        email: `${firstName.toLowerCase()}@example.com`,
        personal: { contactNumber: "9876543210" },
        userId: { _id: new mongoose.Types.ObjectId(), email: `${firstName.toLowerCase()}@example.com` },
      },
      status: "PENDING",
      enrolledDurationDays: 100,
      createdAt: now,
    });

    const docs = [
      makeEnrollmentDoc(candWithCoupon, "Coupon"),
      makeEnrollmentDoc(candWithoutCoupon, "FullFee"),
      makeEnrollmentDoc(candUnpaid, "Unpaid"),
    ];

    InternshipEnrollment.find = () => ({
      populate: () => ({
        populate: () => ({
          populate: () => ({
            populate: () => ({
              sort: () => ({
                skip: () => ({
                  limit: () => ({ lean: () => Promise.resolve(docs) }),
                }),
              }),
            }),
          }),
        }),
      }),
    });
    InternshipEnrollment.countDocuments = () => Promise.resolve(docs.length);

    Payment.find = () => ({
      lean: () =>
        Promise.resolve([
          {
            referenceId: candWithCoupon,
            moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
            paymentStatus: PAYMENT_STATUSES.SUCCESS,
            paymentDate: now,
            amount: 8000,
            originalAmount: 10000,
            couponCode: "COUPZO2",
            discountAmount: 2000,
          },
          {
            referenceId: candWithoutCoupon,
            moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
            paymentStatus: PAYMENT_STATUSES.SUCCESS,
            paymentDate: now,
            amount: 10000,
            couponCode: null,
            discountAmount: 0,
          },
        ]),
    });

    const result = await getEnrollmentsService({ page: 1, limit: 10 });
    const [withCoupon, withoutCoupon, unpaid] = result.students;

    assert.equal(withCoupon.amountPaid, 8000);
    assert.equal(withCoupon.couponCode, "COUPZO2");
    assert.equal(withCoupon.discountAmount, 2000);
    assert.equal(withCoupon.feePaid, "₹8,000");

    assert.equal(withoutCoupon.amountPaid, 10000);
    assert.equal(withoutCoupon.couponCode, null);
    assert.equal(withoutCoupon.discountAmount, 0);
    assert.equal(withoutCoupon.feePaid, "₹10,000");

    assert.equal(unpaid.amountPaid, null);
    assert.equal(unpaid.couponCode, null);
    assert.equal(unpaid.discountAmount, null);
    assert.equal(unpaid.feePaid, null);
  } finally {
    InternshipEnrollment.find = originals.enrollmentFind;
    InternshipEnrollment.countDocuments = originals.enrollmentCount;
    Candidate.find = originals.candidateFind;
    User.find = originals.userFind;
    Payment.find = originals.paymentFind;
  }
});
