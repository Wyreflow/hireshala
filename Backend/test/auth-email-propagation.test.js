import assert from "node:assert/strict";
import test, { mock } from "node:test";

const calls = [];
const resetCalls = () => {
  calls.length = 0;
};

const makeUpdateManyMock = (modelName) => async (filter, update) => {
  calls.push({ modelName, filter, update });
  return { modifiedCount: 1 };
};

mock.module(new URL("../src/modules/auth/models/user.model.js", import.meta.url).href, {
  defaultExport: {
    findById: () => ({
      select: () => ({
        lean: async () => ({ _id: "user-1", email: "old@gmail.com" }),
      }),
    }),
    findByIdAndUpdate: () => ({
      select: async () => ({ _id: "user-1", email: "new@gmail.com" }),
    }),
  },
});

mock.module(new URL("../src/modules/candidate/models/candidate.model.js", import.meta.url).href, {
  defaultExport: {
    findOne: () => ({
      select: () => ({
        lean: async () => ({ _id: "cand-1" }),
      }),
    }),
  },
});

mock.module(new URL("../src/modules/career-guidance/models/career-guidance.model.js", import.meta.url).href, {
  defaultExport: { updateMany: makeUpdateManyMock("CareerGuidance") },
});

mock.module(new URL("../src/modules/payment/models/payment.model.js", import.meta.url).href, {
  defaultExport: { updateMany: makeUpdateManyMock("Payment") },
});

mock.module(new URL("../src/modules/offer/models/offer.model.js", import.meta.url).href, {
  defaultExport: { updateMany: makeUpdateManyMock("Offer") },
});

mock.module(new URL("../src/modules/admin/refer-earn/referEarn.model.js", import.meta.url).href, {
  namedExports: {
    ReferralAccount: { updateMany: makeUpdateManyMock("ReferralAccount") },
    ReferralRecord: { updateMany: makeUpdateManyMock("ReferralRecord") },
  },
});

mock.module(new URL("../src/modules/admin/subscription-management/models/subscription.model.js", import.meta.url).href, {
  defaultExport: { updateMany: makeUpdateManyMock("Subscription") },
});

mock.module(new URL("../src/modules/premium/models/internshipProgramQuery.model.js", import.meta.url).href, {
  defaultExport: { updateMany: makeUpdateManyMock("InternshipProgramQuery") },
});

mock.module(new URL("../src/modules/premium/models/launchpadHelpEnquiry.model.js", import.meta.url).href, {
  defaultExport: { updateMany: makeUpdateManyMock("LaunchpadHelpEnquiry") },
});

mock.module(new URL("../src/modules/premium/models/premiumEnquiry.model.js", import.meta.url).href, {
  defaultExport: { updateMany: makeUpdateManyMock("PremiumEnquiry") },
});

const { updateEmail } = await import("../src/modules/auth/repositories/auth.repository.js");

test("updateEmail propagates new email across all related student collections", async () => {
  resetCalls();
  const updated = await updateEmail("user-1", "new@gmail.com");
  assert.equal(updated.email, "new@gmail.com");

  const updatedModels = calls.map((c) => c.modelName).sort();
  assert.deepEqual(updatedModels, [
    "CareerGuidance",
    "InternshipProgramQuery",
    "LaunchpadHelpEnquiry",
    "Offer",
    "Payment",
    "PremiumEnquiry",
    "ReferralAccount",
    "ReferralRecord",
    "Subscription",
  ]);

  const byModel = Object.fromEntries(calls.map((c) => [c.modelName, c]));
  assert.deepEqual(byModel.Payment.update, { $set: { payerEmail: "new@gmail.com" } });
  assert.deepEqual(byModel.CareerGuidance.update, { $set: { emailAddress: "new@gmail.com" } });
  assert.deepEqual(byModel.Offer.update, { $set: { candidateEmail: "new@gmail.com" } });
  assert.deepEqual(byModel.ReferralAccount.update, { $set: { email: "new@gmail.com" } });
  assert.deepEqual(byModel.ReferralRecord.update, { $set: { referredEmail: "new@gmail.com" } });
  assert.deepEqual(byModel.Subscription.update, { $set: { userEmail: "new@gmail.com" } });
  assert.deepEqual(byModel.InternshipProgramQuery.update, { $set: { email: "new@gmail.com" } });
  assert.deepEqual(byModel.LaunchpadHelpEnquiry.update, { $set: { email: "new@gmail.com" } });
  assert.deepEqual(byModel.PremiumEnquiry.update, { $set: { email: "new@gmail.com" } });
});

