import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { default: Coupon } = await import(
  "../src/modules/admin/coupon-management/coupon.model.js"
);
const { default: BrokerVoucher } = await import(
  "../src/modules/admin/coupon-management/brokerVoucher.model.js"
);
const { default: AffiliateVoucher } = await import(
  "../src/modules/admin/coupon-management/affiliateVoucher.model.js"
);
const { default: Payment } = await import(
  "../src/modules/payment/models/payment.model.js"
);
const {
  createAffiliateVoucherSchema,
  recordAffiliateTransferSchema,
} = await import(
  "../src/modules/admin/coupon-management/affiliateVoucher.validation.js"
);
const {
  createAffiliateVoucher,
  deleteAffiliateVoucher,
  formatAffiliateVoucherRecord,
  listAffiliateVouchers,
  recordAffiliateTransfer,
} = await import(
  "../src/modules/admin/coupon-management/affiliateVoucher.service.js"
);
const {
  computeBrokerCommissionAmount,
  redeemCouponForVerifiedPayment,
  syncBrokerCommissionForLaunchpadCandidate,
  validateCouponForProgram,
} = await import(
  "../src/modules/admin/coupon-management/coupon.service.js"
);

const validAffiliatePayload = {
  name: "Neha Kapoor",
  email: "neha.kapoor@example.com",
  mobile: "9876543211",
  whatsapp: "9876543211",
  instagram: "https://instagram.com/nehakapoor",
  linkedin: "https://linkedin.com/in/nehakapoor",
  voucherName: "Neha Creator Affiliate",
  code: "neha26",
  applicableProgram: "Both Programs",
  usageType: "Unlimited",
  expiryType: "Lifetime",
  commissionType: "Percentage",
  commissionValue: 12,
  studentDiscount: "Yes",
  studentDiscountType: "Percentage",
  studentDiscountValue: 5,
  accountHolder: "Neha Kapoor",
  bankName: "HDFC Bank",
  accountNumber: "9876543210",
  ifsc: "hdfc0001234",
  branch: "Indiranagar",
  status: "Active",
};

test("affiliate voucher validation schemas enforce commission, student discount, and transfer limits", () => {
  const parsed = createAffiliateVoucherSchema.parse(validAffiliatePayload);
  assert.equal(parsed.code, "NEHA26");
  assert.equal(parsed.ifsc, "HDFC0001234");
  assert.equal(parsed.voucherType, "Affiliate Voucher");

  assert.throws(() =>
    createAffiliateVoucherSchema.parse({
      ...validAffiliatePayload,
      commissionType: "Percentage",
      commissionValue: 120,
    })
  );

  assert.throws(() =>
    createAffiliateVoucherSchema.parse({
      ...validAffiliatePayload,
      studentDiscount: "Yes",
      studentDiscountValue: 0,
    })
  );

  const parsedTransfer = recordAffiliateTransferSchema.parse({
    amount: 2000,
    date: "2026-12-29",
    bank: "HDFC Bank",
    holder: "Neha Kapoor",
    mode: "NEFT",
    txn: "HDFC26122999",
    remarks: "First affiliate payout",
  });
  assert.equal(parsedTransfer.amount, 2000);
});

test("formatAffiliateVoucherRecord computes transferred/pending commission and defaults voucherType", () => {
  const formatted = formatAffiliateVoucherRecord({
    _id: "507f1f77bcf86cd799439055",
    ...validAffiliatePayload,
    code: "NEHA26",
    ifsc: "HDFC0001234",
    usedCount: 3,
    totalCommission: 4500,
    transfers: [
      {
        _id: "507f1f77bcf86cd799439099",
        amount: 2000,
        date: "2026-12-15",
        bank: "HDFC Bank",
        holder: "Neha Kapoor",
        mode: "NEFT",
        txn: "HDFC001",
      },
    ],
  });

  assert.equal(formatted.voucherType, "Affiliate Voucher");
  assert.equal(formatted.transferredAmount, 2000);
  assert.equal(formatted.pendingCommission, 2500);
  assert.equal(formatted.effectiveStatus, "Active");
});

test("createAffiliateVoucher rejects codes colliding with Coupon or BrokerVoucher and guards deletion with history", async () => {
  const origCouponFindOne = Coupon.findOne;
  const origBrokerFindOne = BrokerVoucher.findOne;
  const origAffiliateFindOne = AffiliateVoucher.findOne;
  const origAffiliateFindById = AffiliateVoucher.findById;
  const origAffiliateDeleteOne = AffiliateVoucher.deleteOne;

  try {
    Coupon.findOne = () => ({ lean: async () => null });
    BrokerVoucher.findOne = () => ({
      lean: async () => ({ _id: "507f1f77bcf86cd799439012", code: "NEHA26" }),
    });
    AffiliateVoucher.findOne = () => ({ lean: async () => null });

    await assert.rejects(
      () => createAffiliateVoucher(validAffiliatePayload),
      (err) => err?.statusCode === 409
    );

    AffiliateVoucher.findById = async () => ({
      _id: "507f1f77bcf86cd799439055",
      code: "NEHA26",
      usedCount: 1,
      transfers: [],
    });
    await assert.rejects(
      () => deleteAffiliateVoucher("507f1f77bcf86cd799439055"),
      (err) => err?.statusCode === 400
    );

    let deletedId = null;
    AffiliateVoucher.findById = async () => ({
      _id: "507f1f77bcf86cd799439056",
      code: "CLEANAF",
      usedCount: 0,
      transfers: [],
    });
    AffiliateVoucher.deleteOne = async ({ _id }) => {
      deletedId = _id;
    };
    const del = await deleteAffiliateVoucher("507f1f77bcf86cd799439056");
    assert.equal(deletedId, "507f1f77bcf86cd799439056");
    assert.equal(del.code, "CLEANAF");
  } finally {
    Coupon.findOne = origCouponFindOne;
    BrokerVoucher.findOne = origBrokerFindOne;
    AffiliateVoucher.findOne = origAffiliateFindOne;
    AffiliateVoucher.findById = origAffiliateFindById;
    AffiliateVoucher.deleteOne = origAffiliateDeleteOne;
  }
});

test("candidate validation and verified redemption gate Launchpad affiliate commission until full payment completes", async () => {
  const origCouponFindOne = Coupon.findOne;
  const origCouponUpdate = Coupon.findOneAndUpdate;
  const origBrokerFindOne = BrokerVoucher.findOne;
  const origAffiliateFindOne = AffiliateVoucher.findOne;
  const origAffiliateUpdate = AffiliateVoucher.findOneAndUpdate;
  const origPayFindOne = Payment.findOne;
  const origPayFindOneAndUpdate = Payment.findOneAndUpdate;
  const origPayUpdateOne = Payment.updateOne;

  try {
    Coupon.findOne = () => ({ lean: async () => null });
    Coupon.findOneAndUpdate = async () => null;
    BrokerVoucher.findOne = () => ({ lean: async () => null });

    const affiliateDoc = {
      _id: "507f1f77bcf86cd799439062",
      name: "Kabir Roy",
      voucherName: "Kabir YouTube",
      voucherType: "Affiliate Voucher",
      code: "KABIR10",
      applicableProgram: "Corporate Launchpad",
      usageType: "Unlimited",
      usageLimit: 0,
      usedCount: 0,
      expiryType: "Lifetime",
      commissionType: "Percentage",
      commissionValue: 10,
      studentDiscount: "No",
      studentDiscountType: "",
      studentDiscountValue: 0,
      totalCommission: 0,
      status: "Active",
    };
    AffiliateVoucher.findOne = () => ({ lean: async () => affiliateDoc });

    const validated = await validateCouponForProgram({
      code: "kabir10",
      program: "Corporate Launchpad",
      baseAmount: 29000,
      minFinalAmount: 0,
    });
    assert.equal(validated.isBrokerVoucher, false);
    assert.equal(validated.isAffiliateVoucher, true);
    assert.equal(validated.voucherType, "Affiliate Voucher");
    assert.equal(validated.affiliateName, "Kabir Roy");
    assert.equal(validated.discountAmount, 0);

    const launchpadPayment = {
      _id: "pay-af-1",
      referenceId: "cand-af-1",
      couponCode: "KABIR10",
      couponRedeemed: false,
      brokerCommissionGranted: false,
      moduleType: "CorporateLaunchpad",
      amount: 1000,
      originalAmount: 29000,
      discountAmount: 0,
    };
    assert.equal(computeBrokerCommissionAmount(affiliateDoc, launchpadPayment), 3000);

    let affiliateUpdateArgs = null;
    let paymentUpdateFields = null;
    Payment.findOneAndUpdate = async () => ({ ...launchpadPayment, couponRedeemed: true });
    Payment.updateOne = async (_filter, update) => {
      paymentUpdateFields = update?.$set;
    };
    AffiliateVoucher.findOneAndUpdate = async (_filter, update) => {
      affiliateUpdateArgs = update;
      return affiliateDoc;
    };

    const redeemed = await redeemCouponForVerifiedPayment(launchpadPayment, Payment);
    assert.equal(redeemed, true);
    assert.deepEqual(affiliateUpdateArgs.$inc, { usedCount: 1 });
    assert.deepEqual(paymentUpdateFields, {
      brokerCommissionEarned: 0,
      brokerCommissionGranted: false,
    });

    Payment.findOne = () => ({ sort: () => ({ lean: async () => launchpadPayment }) });
    let syncAffiliateInc = null;
    Payment.findOneAndUpdate = async () => ({
      ...launchpadPayment,
      brokerCommissionGranted: true,
      brokerCommissionEarned: 3000,
    });
    AffiliateVoucher.findOneAndUpdate = async (_filter, update) => {
      syncAffiliateInc = update?.$inc;
      return { ...affiliateDoc, totalCommission: 3000 };
    };
    const fullSync = await syncBrokerCommissionForLaunchpadCandidate({
      candidateId: "cand-af-1",
      totalPaid: 30000,
      totalFee: 30000,
      enrollmentStatus: "COMPLETED",
    });
    assert.equal(fullSync.updated, true);
    assert.equal(fullSync.granted, true);
    assert.equal(fullSync.commissionEarned, 3000);
    assert.deepEqual(syncAffiliateInc, { totalCommission: 3000 });

    const internshipPayment = {
      _id: "pay-af-2",
      couponCode: "KABIR10",
      couponRedeemed: false,
      moduleType: "InternshipProgram",
      amount: 5000,
    };
    Payment.findOneAndUpdate = async () => ({ ...internshipPayment, couponRedeemed: true });
    AffiliateVoucher.findOneAndUpdate = async (_filter, update) => {
      affiliateUpdateArgs = update;
      return affiliateDoc;
    };
    await redeemCouponForVerifiedPayment(internshipPayment, Payment);
    assert.deepEqual(affiliateUpdateArgs.$inc, { usedCount: 1, totalCommission: 500 });
    assert.equal(paymentUpdateFields.brokerCommissionGranted, true);
    assert.equal(paymentUpdateFields.brokerCommissionEarned, 500);
  } finally {
    Coupon.findOne = origCouponFindOne;
    Coupon.findOneAndUpdate = origCouponUpdate;
    BrokerVoucher.findOne = origBrokerFindOne;
    AffiliateVoucher.findOne = origAffiliateFindOne;
    AffiliateVoucher.findOneAndUpdate = origAffiliateUpdate;
    Payment.findOne = origPayFindOne;
    Payment.findOneAndUpdate = origPayFindOneAndUpdate;
    Payment.updateOne = origPayUpdateOne;
  }
});

test("recordAffiliateTransfer caps payouts at pending commission and listAffiliateVouchers returns affiliates list", async () => {
  const origFindById = AffiliateVoucher.findById;
  const origFind = AffiliateVoucher.find;

  try {
    const affiliateDoc = {
      _id: "507f1f77bcf86cd799439075",
      name: "Simran Gill",
      email: "simran@example.com",
      mobile: "9811122244",
      voucherName: "Simran Blog",
      code: "SIMRAN15",
      applicableProgram: "Internship Program",
      usageType: "Limited",
      usageLimit: 50,
      usedCount: 2,
      expiryType: "Lifetime",
      commissionType: "Fixed Amount",
      commissionValue: 500,
      studentDiscount: "Yes",
      studentDiscountType: "Fixed Amount",
      studentDiscountValue: 200,
      accountHolder: "Simran Gill",
      accountNumber: "1234569012",
      bankName: "ICICI Bank",
      ifsc: "ICIC0000456",
      branch: "Koramangala",
      status: "Active",
      totalCommission: 3000,
      transfers: [
        {
          amount: 1000,
          date: "2026-12-20",
          bank: "ICICI Bank",
          holder: "Simran Gill",
          mode: "IMPS",
          txn: "ICICI2026122011",
        },
      ],
      async save() {
        return this;
      },
      toObject() {
        return this;
      },
    };
    AffiliateVoucher.findById = async () => affiliateDoc;

    await assert.rejects(
      () =>
        recordAffiliateTransfer("507f1f77bcf86cd799439075", {
          amount: 2500,
          date: "2026-12-29",
          bank: "ICICI Bank",
          holder: "Simran Gill",
          mode: "NEFT",
          txn: "NEWUTR1",
        }),
      (err) => err?.statusCode === 400
    );

    await assert.rejects(
      () =>
        recordAffiliateTransfer("507f1f77bcf86cd799439075", {
          amount: 500,
          date: "2026-12-29",
          bank: "ICICI Bank",
          holder: "Simran Gill",
          mode: "IMPS",
          txn: "icici2026122011",
        }),
      (err) => err?.statusCode === 409
    );

    const saved = await recordAffiliateTransfer("507f1f77bcf86cd799439075", {
      amount: 1500,
      date: "2026-12-29",
      bank: "ICICI Bank",
      holder: "Simran Gill",
      mode: "NEFT",
      txn: "ICICI2026122999",
    });
    assert.equal(saved.transferredAmount, 2500);
    assert.equal(saved.pendingCommission, 500);

    AffiliateVoucher.find = () => ({
      sort: () => ({ lean: async () => [affiliateDoc] }),
    });
    const listRes = await listAffiliateVouchers();
    assert.equal(listRes.affiliates.length, 1);
    assert.equal(listRes.stats.totalAffiliates, 1);
    assert.equal(listRes.stats.activeAffiliates, 1);
    assert.equal(listRes.stats.totalCommission, 3000);
  } finally {
    AffiliateVoucher.findById = origFindById;
    AffiliateVoucher.find = origFind;
  }
});
