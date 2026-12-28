import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

import corporateLaunchpadPaymentService, {
  cleanLaunchpadSelection,
} from "../src/modules/premium/services/corporateLaunchpadPayment.service.js";
import paymentRepository from "../src/modules/payment/repositories/payment.repository.js";
import paymentService from "../src/modules/payment/services/payment.service.js";
import Payment, {
  PAYMENT_MODULES,
  PAYMENT_STATUSES,
} from "../src/modules/payment/models/payment.model.js";
import Candidate from "../src/modules/candidate/models/candidate.model.js";
import PricingModel from "../src/modules/admin/content-management/models/pricing-model.model.js";
import CorporateLaunchpadApplication from "../src/modules/premium/models/corporateLaunchpadApplication.model.js";
import LaunchpadEnrollment from "../src/modules/admin/enrollment-management/models/launchpad-enrollment.model.js";
import LaunchpadEnrollmentCounter from "../src/modules/admin/enrollment-management/models/launchpadEnrollmentCounter.model.js";
import enrollmentRepository from "../src/modules/admin/enrollment-management/repositories/enrollment-management.repository.js";

const userId = new mongoose.Types.ObjectId();
const candidateId = new mongoose.Types.ObjectId();

// Swap methods for the length of one test, then put the originals back.
const withStubs = async (stubs, run) => {
  const saved = stubs.map(([target, key]) => [target, key, target[key]]);
  try {
    stubs.forEach(([target, key, value]) => {
      target[key] = value;
    });
    return await run();
  } finally {
    saved.forEach(([target, key, original]) => {
      target[key] = original;
    });
  }
};

const orderStubs = (updateOne) => [
  [Candidate, "findOne", async () => ({ _id: candidateId, userId })],
  [paymentRepository, "findSuccessfulPayment", async () => null],
  [
    PricingModel,
    "findOne",
    () => ({ lean: async () => ({ price: 120000, registrationCharge: 1000, currency: "INR" }) }),
  ],
  [paymentService, "createPaymentOrder", async () => ({ id: "order_1", amount: 12100000, currency: "INR" })],
  [Payment, "updateOne", updateOne],
];

test("cleanLaunchpadSelection keeps plain text and drops anything else", () => {
  assert.deepEqual(
    cleanLaunchpadSelection({
      profile: "  Data Science  ",
      candidateType: "College Student",
      qualification: "B.Tech / B.E.",
      careerDomain: "AI & Machine Learning",
      joiningAvailability: "Immediately",
    }),
    {
      selectedProfile: "Data Science",
      selectedCandidateType: "College Student",
      selectedQualification: "B.Tech / B.E.",
      selectedCareerDomain: "AI & Machine Learning",
      selectedJoiningAvailability: "Immediately",
    }
  );
  assert.deepEqual(
    cleanLaunchpadSelection({
      profile: { $ne: "" },
      candidateType: 5,
      qualification: null,
      careerDomain: [],
      joiningAvailability: "   ",
    }),
    {
      selectedProfile: null,
      selectedCandidateType: null,
      selectedQualification: null,
      selectedCareerDomain: null,
      selectedJoiningAvailability: null,
    }
  );
  assert.deepEqual(cleanLaunchpadSelection(undefined), {
    selectedProfile: null,
    selectedCandidateType: null,
    selectedQualification: null,
    selectedCareerDomain: null,
    selectedJoiningAvailability: null,
  });
  assert.equal(cleanLaunchpadSelection({ profile: "x".repeat(400) }).selectedProfile.length, 150);
});

test("creating the order remembers the registration selections, and still charges only the registration fee", async () => {
  const updates = [];

  const order = await withStubs(
    orderStubs(async (filter, update) => {
      updates.push({ filter, update });
    }),
    () =>
      corporateLaunchpadPaymentService.createOrder(userId, {
        candidateType: "College Student",
        qualification: "B.Tech / B.E.",
        careerDomain: "Software Development",
        joiningAvailability: "Within 15 Days",
      })
  );

  // The registration fee only (price 120000, registration charge 1000), as the server decides.
  assert.equal(order.amountInRupees, 1000);
  assert.equal(updates.length, 1);
  assert.deepEqual(updates[0].filter, { razorpayOrderId: "order_1", userId });
  assert.deepEqual(updates[0].update, {
    $set: {
      selectedCandidateType: "College Student",
      selectedQualification: "B.Tech / B.E.",
      selectedCareerDomain: "Software Development",
      selectedJoiningAvailability: "Within 15 Days",
    },
  });
});

test("an order with no choice sent saves nothing extra", async () => {
  let called = false;

  const order = await withStubs(
    orderStubs(async () => {
      called = true;
    }),
    () => corporateLaunchpadPaymentService.createOrder(userId)
  );

  assert.equal(order.id, "order_1");
  assert.equal(called, false);
});

test("failing to save the choice never blocks the payment", async () => {
  const originalError = console.error;
  console.error = () => {};

  try {
    const order = await withStubs(
      orderStubs(async () => {
        throw new Error("db down");
      }),
      () => corporateLaunchpadPaymentService.createOrder(userId, { profile: "Data Science" })
    );

    assert.equal(order.id, "order_1");
  } finally {
    console.error = originalError;
  }
});

test("after payment, the chosen profile is stored on the new application", async () => {
  const inserted = [];
  const appId = new mongoose.Types.ObjectId();

  await withStubs(
    [
      [
        paymentRepository,
        "findPaymentByOrderId",
        async () => ({
          userId,
          moduleType: PAYMENT_MODULES.CORPORATE_LAUNCHPAD,
          paymentStatus: PAYMENT_STATUSES.PENDING,
          razorpayOrderId: "order_1",
          selectedProfile: "Data Science",
          selectedCandidateType: "College Student",
          selectedQualification: "BCA",
          selectedCareerDomain: "Data Science & Analytics",
          selectedJoiningAvailability: "Within 1 Month",
        }),
      ],
      [
        paymentService,
        "verifyPayment",
        async () => ({
          paymentStatus: PAYMENT_STATUSES.SUCCESS,
          razorpayOrderId: "order_1",
          razorpayPaymentId: "pay_1",
          amount: 121000,
          currency: "INR",
        }),
      ],
      [Candidate, "findOne", async () => ({ _id: candidateId, userId })],
      [CorporateLaunchpadApplication, "findOne", async () => null],
      [
        CorporateLaunchpadApplication.collection,
        "insertOne",
        async (doc) => {
          inserted.push(doc);
          return { insertedId: appId };
        },
      ],
      [CorporateLaunchpadApplication, "findById", async () => ({ _id: appId })],
      [CorporateLaunchpadApplication, "updateOne", async () => ({ modifiedCount: 1 })],
      [LaunchpadEnrollment, "findOne", async () => null],
      [LaunchpadEnrollment, "create", async (doc) => doc],
      [LaunchpadEnrollmentCounter, "findOneAndUpdate", async () => ({ sequence: 1 })],
    ],
    () =>
      corporateLaunchpadPaymentService.verifyPayment(userId, {
        razorpay_order_id: "order_1",
        razorpay_payment_id: "pay_1",
        razorpay_signature: "sig",
      })
  );

  assert.equal(inserted.length, 1);
  assert.equal(inserted[0].selectedProfile, "Data Science");
  assert.equal(inserted[0].selectedCandidateType, "College Student");
  assert.equal(inserted[0].selectedQualification, "BCA");
  assert.equal(inserted[0].selectedCareerDomain, "Data Science & Analytics");
  assert.equal(inserted[0].selectedJoiningAvailability, "Within 1 Month");
});

test("an application the candidate already filled in also receives the chosen registration fields", async () => {
  const updates = [];
  const appId = new mongoose.Types.ObjectId();

  await withStubs(
    [
      [
        paymentRepository,
        "findPaymentByOrderId",
        async () => ({
          userId,
          moduleType: PAYMENT_MODULES.CORPORATE_LAUNCHPAD,
          paymentStatus: PAYMENT_STATUSES.PENDING,
          razorpayOrderId: "order_2",
          selectedProfile: "Cloud & DevOps",
          selectedCandidateType: null,
          selectedQualification: "MCA",
          selectedCareerDomain: "Cloud Computing / DevOps",
          selectedJoiningAvailability: "Immediately",
        }),
      ],
      [
        paymentService,
        "verifyPayment",
        async () => ({
          paymentStatus: PAYMENT_STATUSES.SUCCESS,
          razorpayOrderId: "order_2",
          razorpayPaymentId: "pay_2",
          amount: 121000,
          currency: "INR",
        }),
      ],
      [Candidate, "findOne", async () => ({ _id: candidateId, userId })],
      [CorporateLaunchpadApplication, "findOne", async () => ({ _id: appId, applicationStatus: "SUBMITTED" })],
      [
        CorporateLaunchpadApplication,
        "updateOne",
        async (filter, update) => {
          updates.push({ filter, update });
        },
      ],
      [LaunchpadEnrollment, "findOne", async () => ({ _id: new mongoose.Types.ObjectId() })],
    ],
    () =>
      corporateLaunchpadPaymentService.verifyPayment(userId, {
        razorpay_order_id: "order_2",
        razorpay_payment_id: "pay_2",
        razorpay_signature: "sig",
      })
  );

  assert.deepEqual(updates, [
    {
      filter: { _id: appId },
      update: {
        $set: {
          selectedProfile: "Cloud & DevOps",
          selectedQualification: "MCA",
          selectedCareerDomain: "Cloud Computing / DevOps",
          selectedJoiningAvailability: "Immediately",
        },
      },
    },
  ]);
});

test("the admin enrollments list returns the chosen registration fields, and loads the application only once", async () => {
  let pipeline = null;

  await withStubs(
    [
      [
        LaunchpadEnrollment,
        "aggregate",
        async (stages) => {
          pipeline = stages;
          return [{ data: [], total: [] }];
        },
      ],
    ],
    () =>
      enrollmentRepository.getLaunchpadEnrollments({
        page: 1,
        limit: 10,
        search: "",
        status: "",
        companyId: "",
        sortBy: "createdAt",
        sortOrder: "desc",
      })
  );

  const applicationLookups = pipeline.filter(
    (stage) => stage.$lookup && stage.$lookup.as === "application"
  );
  assert.equal(applicationLookups.length, 1, "the application must be joined exactly once");

  const project = pipeline.find((stage) => stage.$facet).$facet.data.find((stage) => stage.$project).$project;
  assert.equal(project.selectedProfile, "$application.selectedProfile");
  assert.equal(project.selectedCandidateType, "$application.selectedCandidateType");
  assert.equal(project.selectedQualification, "$application.selectedQualification");
  assert.equal(project.selectedCareerDomain, "$application.selectedCareerDomain");
  assert.equal(project.selectedJoiningAvailability, "$application.selectedJoiningAvailability");
  assert.deepEqual(project.jobRole, {
    $ifNull: [
      "$application.selectedProfile",
      {
        $ifNull: [
          "$application.selectedCareerDomain",
          "$application.careerPreferences.preferredJobRole",
        ],
      },
    ],
  });
  // Fields other screens already depend on stay in place.
  assert.ok(project.candidate && project.application, "candidate and application objects are still returned");
});
