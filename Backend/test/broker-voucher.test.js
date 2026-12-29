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
const { default: Payment } = await import(
  "../src/modules/payment/models/payment.model.js"
);
const {
  createBrokerVoucherSchema,
  recordBrokerTransferSchema,
} = await import(
  "../src/modules/admin/coupon-management/brokerVoucher.validation.js"
);
const {
  createBrokerVoucher,
  deleteBrokerVoucher,
  formatBrokerVoucherRecord,
  listBrokerVouchers,
  recordBrokerTransfer,
} = await import(
  "../src/modules/admin/coupon-management/brokerVoucher.service.js"
);
const {
  computeBrokerCommissionAmount,
  redeemCouponForVerifiedPayment,
  syncBrokerCommissionForLaunchpadCandidate,
  validateCouponForProgram,
} = await import(
  "../src/modules/admin/coupon-management/coupon.service.js"
);

const validBrokerPayload = {
  name: "Aarav Mehta",
  email: "aarav.mehta@example.com",
  mobile: "9876543210",
  whatsapp: "9876543210",
  voucherName: "Aarav Partner Code",
  code: "aarav26",
  applicableProgram: "Both Programs",
  usageType: "Unlimited",
  expiryType: "Lifetime",
  commissionType: "Percentage",
  commissionValue: 10,
  studentDiscount: "Yes",
  studentDiscountType: "Percentage",
  studentDiscountValue: 5,
  accountHolder: "Aarav Mehta",
  bankName: "HDFC Bank",
  accountNumber: "1234567890",
  ifsc: "hdfc0001234",
  branch: "MP Nagar",
  status: "Active",
};

test("broker voucher validation schemas enforce commission, student discount, and transfer limits", () => {
  const parsed = createBrokerVoucherSchema.parse(validBrokerPayload);
  assert.equal(parsed.code, "AARAV26");
  assert.equal(parsed.ifsc, "HDFC0001234");
  assert.equal("brokerId" in parsed, false);

  assert.throws(() =>
    createBrokerVoucherSchema.parse({
      ...validBrokerPayload,
      commissionType: "Percentage",
      commissionValue: 120,
    })
  );

  assert.throws(() =>
    createBrokerVoucherSchema.parse({
      ...validBrokerPayload,
      studentDiscount: "Yes",
      studentDiscountValue: 0,
    })
  );

  const parsedTransfer = recordBrokerTransferSchema.parse({
    amount: 2000,
    date: "2026-12-29",
    bank: "HDFC Bank",
    holder: "Aarav Mehta",
    mode: "NEFT",
    txn: "HDFC26122901",
    remarks: "First payout",
  });
  assert.equal(parsedTransfer.amount, 2000);
});

test("formatBrokerVoucherRecord computes transferred/pending commission and omits brokerId", () => {
  const formatted = formatBrokerVoucherRecord({
    _id: "507f1f77bcf86cd799439055",
    ...validBrokerPayload,
    code: "AARAV26",
    ifsc: "HDFC0001234",
    usedCount: 3,
    totalCommission: 4500,
    transfers: [
      {
        _id: "507f1f77bcf86cd799439099",
        amount: 2000,
        date: "2026-12-15",
        bank: "HDFC Bank",
        holder: "Aarav Mehta",
        mode: "NEFT",
        txn: "HDFC001",
      },
    ],
  });

  assert.equal("brokerId" in formatted, false);
  assert.equal(formatted.transferredAmount, 2000);
  assert.equal(formatted.pendingCommission, 2500);
  assert.equal(formatted.effectiveStatus, "Active");
});

test("createBrokerVoucher rejects codes already used in Coupon collection and guards deletion with history", async () => {
  const origCouponFindOne = Coupon.findOne;
  const origBrokerFindOne = BrokerVoucher.findOne;
  const origBrokerFindById = BrokerVoucher.findById;
  const origBrokerDeleteOne = BrokerVoucher.deleteOne;

  try {
    Coupon.findOne = () => ({
      lean: async () => ({ _id: "507f1f77bcf86cd799439012", code: "AARAV26" }),
    });
    BrokerVoucher.findOne = () => ({ lean: async () => null });

    await assert.rejects(
      () => createBrokerVoucher(validBrokerPayload),
      (err) => err?.statusCode === 409
    );

    BrokerVoucher.findById = async () => ({
      _id: "507f1f77bcf86cd799439055",
      code: "AARAV26",
      usedCount: 1,
      transfers: [],
    });
    await assert.rejects(
      () => deleteBrokerVoucher("507f1f77bcf86cd799439055"),
      (err) => err?.statusCode === 400
    );

    let deletedId = null;
    BrokerVoucher.findById = async () => ({
      _id: "507f1f77bcf86cd799439056",
      code: "CLEANBR",
      usedCount: 0,
      transfers: [],
    });
    BrokerVoucher.deleteOne = async ({ _id }) => {
      deletedId = _id;
    };
    const del = await deleteBrokerVoucher("507f1f77bcf86cd799439056");
    assert.equal(deletedId, "507f1f77bcf86cd799439056");
    assert.equal(del.code, "CLEANBR");
  } finally {
    Coupon.findOne = origCouponFindOne;
    BrokerVoucher.findOne = origBrokerFindOne;
    BrokerVoucher.findById = origBrokerFindById;
    BrokerVoucher.deleteOne = origBrokerDeleteOne;
  }
});

test("candidate validation and verified redemption gate Launchpad broker commission until full payment completes", async () => {
  const origCouponFindOne = Coupon.findOne;
  const origCouponUpdate = Coupon.findOneAndUpdate;
  const origBrokerFindOne = BrokerVoucher.findOne;
  const origBrokerUpdate = BrokerVoucher.findOneAndUpdate;
  const origPayFindOne = Payment.findOne;
  const origPayFindOneAndUpdate = Payment.findOneAndUpdate;
  const origPayUpdateOne = Payment.updateOne;

  try {
    Coupon.findOne = () => ({ lean: async () => null });
    Coupon.findOneAndUpdate = async () => null;

    // 1. Referral-only broker code (studentDiscount: "No", 8% commission on Corporate Launchpad net fee)
    const referralBroker = {
      _id: "507f1f77bcf86cd799439061",
      name: "Rohan Verma",
      voucherName: "Rohan Campus",
      voucherType: "Broker Voucher",
      code: "ROHAN10",
      applicableProgram: "Corporate Launchpad",
      usageType: "Unlimited",
      usageLimit: 0,
      usedCount: 0,
      expiryType: "Lifetime",
      commissionType: "Percentage",
      commissionValue: 8,
      studentDiscount: "No",
      studentDiscountType: "",
      studentDiscountValue: 0,
      totalCommission: 0,
      status: "Active",
    };
    BrokerVoucher.findOne = () => ({ lean: async () => referralBroker });

    const validated = await validateCouponForProgram({
      code: "rohan10",
      program: "Corporate Launchpad",
      baseAmount: 29000,
      minFinalAmount: 0,
    });
    assert.equal(validated.isBrokerVoucher, true);
    assert.equal(validated.discountAmount, 0);
    assert.equal(validated.finalAmount, 29000);

    // Initial Launchpad registration payment leaves remaining ₹29,000 due:
    // usedCount increments, but commission is NOT granted yet.
    const launchpadPayment = {
      _id: "pay-br-1",
      referenceId: "cand-1",
      couponCode: "ROHAN10",
      couponRedeemed: false,
      brokerCommissionGranted: false,
      moduleType: "CorporateLaunchpad",
      amount: 1000,
      originalAmount: 29000,
      discountAmount: 0,
    };
    assert.equal(computeBrokerCommissionAmount(referralBroker, launchpadPayment), 2400);

    let brokerUpdateArgs = null;
    let paymentUpdateFields = null;
    Payment.findOneAndUpdate = async () => ({ ...launchpadPayment, couponRedeemed: true });
    Payment.updateOne = async (_filter, update) => {
      paymentUpdateFields = update?.$set;
    };
    BrokerVoucher.findOneAndUpdate = async (_filter, update) => {
      brokerUpdateArgs = update;
      return referralBroker;
    };

    const redeemed = await redeemCouponForVerifiedPayment(launchpadPayment, Payment);
    assert.equal(redeemed, true);
    assert.deepEqual(brokerUpdateArgs.$inc, { usedCount: 1 });
    assert.deepEqual(paymentUpdateFields, {
      brokerCommissionEarned: 0,
      brokerCommissionGranted: false,
    });

    // While remaining payment is still incomplete, sync must NOT grant commission
    Payment.findOne = () => ({ sort: () => ({ lean: async () => launchpadPayment }) });
    const partialSync = await syncBrokerCommissionForLaunchpadCandidate({
      candidateId: "cand-1",
      totalPaid: 10000,
      totalFee: 30000,
      enrollmentStatus: "ONGOING",
    });
    assert.equal(partialSync.updated, false);

    // Once full Launchpad payment completes (totalPaid >= totalFee), commission is granted
    let syncBrokerInc = null;
    Payment.findOneAndUpdate = async () => ({
      ...launchpadPayment,
      brokerCommissionGranted: true,
      brokerCommissionEarned: 2400,
    });
    BrokerVoucher.findOneAndUpdate = async (_filter, update) => {
      syncBrokerInc = update?.$inc;
      return { ...referralBroker, totalCommission: 2400 };
    };
    const fullSync = await syncBrokerCommissionForLaunchpadCandidate({
      candidateId: "cand-1",
      totalPaid: 30000,
      totalFee: 30000,
      enrollmentStatus: "COMPLETED",
    });
    assert.equal(fullSync.updated, true);
    assert.equal(fullSync.granted, true);
    assert.equal(fullSync.commissionEarned, 2400);
    assert.deepEqual(syncBrokerInc, { totalCommission: 2400 });

    // For Internship Program (full single payment), commission grants immediately
    const internshipPayment = {
      _id: "pay-br-2",
      couponCode: "ROHAN10",
      couponRedeemed: false,
      moduleType: "InternshipProgram",
      amount: 5000,
    };
    Payment.findOneAndUpdate = async () => ({ ...internshipPayment, couponRedeemed: true });
    BrokerVoucher.findOneAndUpdate = async (_filter, update) => {
      brokerUpdateArgs = update;
      return referralBroker;
    };
    await redeemCouponForVerifiedPayment(internshipPayment, Payment);
    assert.deepEqual(brokerUpdateArgs.$inc, { usedCount: 1, totalCommission: 400 });
    assert.equal(paymentUpdateFields.brokerCommissionGranted, true);
    assert.equal(paymentUpdateFields.brokerCommissionEarned, 400);
  } finally {
    Coupon.findOne = origCouponFindOne;
    Coupon.findOneAndUpdate = origCouponUpdate;
    BrokerVoucher.findOne = origBrokerFindOne;
    BrokerVoucher.findOneAndUpdate = origBrokerUpdate;
    Payment.findOne = origPayFindOne;
    Payment.findOneAndUpdate = origPayFindOneAndUpdate;
    Payment.updateOne = origPayUpdateOne;
  }
});

test("recordBrokerTransfer caps payouts at pending commission and rejects duplicate UTRs", async () => {
  const origBrokerFindById = BrokerVoucher.findById;
  const origBrokerFind = BrokerVoucher.find;

  try {
    const brokerDoc = {
      _id: "507f1f77bcf86cd799439070",
      name: "Priya Sharma",
      email: "priya@example.com",
      mobile: "9811122233",
      voucherName: "Priya Referral",
      code: "PRIYA15",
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
      accountHolder: "Priya Sharma",
      accountNumber: "1234569012",
      bankName: "ICICI Bank",
      ifsc: "ICIC0000456",
      branch: "Vijay Nagar",
      status: "Active",
      totalCommission: 3000,
      transfers: [
        {
          amount: 1000,
          date: "2026-12-20",
          bank: "ICICI Bank",
          holder: "Priya Sharma",
          mode: "IMPS",
          txn: "ICICI2026122009",
        },
      ],
      async save() {
        return this;
      },
      toObject() {
        return this;
      },
    };
    BrokerVoucher.findById = async () => brokerDoc;

    // Exceeding pending 2000 rejected
    await assert.rejects(
      () =>
        recordBrokerTransfer("507f1f77bcf86cd799439070", {
          amount: 2500,
          date: "2026-12-29",
          bank: "ICICI Bank",
          holder: "Priya Sharma",
          mode: "NEFT",
          txn: "NEWUTR1",
        }),
      (err) => err?.statusCode === 400
    );

    // Duplicate UTR rejected
    await assert.rejects(
      () =>
        recordBrokerTransfer("507f1f77bcf86cd799439070", {
          amount: 500,
          date: "2026-12-29",
          bank: "ICICI Bank",
          holder: "Priya Sharma",
          mode: "IMPS",
          txn: "icici2026122009",
        }),
      (err) => err?.statusCode === 409
    );

    const saved = await recordBrokerTransfer("507f1f77bcf86cd799439070", {
      amount: 1500,
      date: "2026-12-29",
      bank: "ICICI Bank",
      holder: "Priya Sharma",
      mode: "NEFT",
      txn: "ICICI2026122999",
    });
    assert.equal(saved.transferredAmount, 2500);
    assert.equal(saved.pendingCommission, 500);

    BrokerVoucher.find = () => ({
      sort: () => ({ lean: async () => [brokerDoc] }),
    });
    const listRes = await listBrokerVouchers();
    assert.equal(listRes.stats.totalCommission, 3000);
  } finally {
    BrokerVoucher.findById = origBrokerFindById;
    BrokerVoucher.find = origBrokerFind;
  }
});

test("listBrokerVouchers reconciles earned commission to confirmed payments only and excludes Pending Payment", async () => {
  const origBrokerFind = BrokerVoucher.find;
  const origPayFind = Payment.find;

  try {
    BrokerVoucher.find = () => ({
      sort: () => ({
        lean: async () => [
          {
            _id: "507f1f77bcf86cd799439081",
            name: "Kiran",
            email: "kiran@example.com",
            mobile: "9898989898",
            voucherName: "Kiran Launchpad",
            code: "KIRAN10",
            applicableProgram: "Corporate Launchpad",
            usageType: "Unlimited",
            usageLimit: 0,
            usedCount: 2,
            expiryType: "Lifetime",
            commissionType: "Percentage",
            commissionValue: 10,
            studentDiscount: "Yes",
            studentDiscountType: "Percentage",
            studentDiscountValue: 5,
            status: "Active",
            // Simulate legacy DB value that previously included unpaid Launchpad referral
            totalCommission: 10949.8,
            transfers: [],
          },
        ],
      }),
    });

    Payment.find = () => ({
      populate: () => ({
        sort: () => ({
          lean: async () => [
            {
              _id: "pay-unpaid-lp",
              userId: { _id: "507f1f77bcf86cd799439091", email: "s1@example.com", studentId: "HS1" },
              couponCode: "KIRAN10",
              paymentStatus: "SUCCESS",
              moduleType: "CorporateLaunchpad",
              amount: 1000,
              originalAmount: 103498,
              discountAmount: 0,
              brokerCommissionEarned: 10449.8,
              brokerCommissionGranted: false,
            },
            {
              _id: "pay-paid-ip",
              userId: { _id: "507f1f77bcf86cd799439092", email: "s2@example.com", studentId: "HS2" },
              couponCode: "KIRAN10",
              paymentStatus: "SUCCESS",
              moduleType: "InternshipProgram",
              amount: 5000,
              discountAmount: 0,
              brokerCommissionEarned: 500,
              brokerCommissionGranted: true,
            },
          ],
        }),
      }),
    });

    const res = await listBrokerVouchers();
    assert.equal(res.brokers.length, 1);
    assert.equal(res.brokers[0].totalCommission, 500);
    assert.equal(res.brokers[0].pendingPaymentCount, 1);
    assert.equal(res.stats.totalCommission, 500);
    const pendingStudent = res.brokers[0].appliedUsers.find((u) => u.id === "pay-unpaid-lp");
    assert.equal(pendingStudent.commissionStatus, "Pending Payment");
    assert.equal(pendingStudent.commissionEarned, 0);
  } finally {
    BrokerVoucher.find = origBrokerFind;
    Payment.find = origPayFind;
  }
});
