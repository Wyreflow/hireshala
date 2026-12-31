import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {
  computeCommissionAmount,
  ensureReferralAccountForCandidate,
  generateCandidateReferralCode,
  getAdminReferEarnOverview,
  getCandidateReferEarnOverview,
  getDefaultReferralSettings,
  handleInternshipStatusChange,
  handleLaunchpadStatusOrPaymentChange,
  recordReferralForVerifiedPayment,
  recordReferralPayoutById,
  updateCandidateReferralBankDetails,
  updateDefaultReferralSettings,
  updateReferralAccountBankById,
  updateReferralAccountById,
  validateReferralCodeForCheckout,
} from "../src/modules/admin/refer-earn/referEarn.service.js";
import {
  REFERRAL_ACCOUNT_STATUSES,
  REFERRAL_COMMISSION_TYPES,
  REFERRAL_PROGRAMS,
  REFERRAL_RECORD_STATUSES,
  ReferralAccount,
  ReferralRecord,
  ReferralSettings,
} from "../src/modules/admin/refer-earn/referEarn.model.js";
import User from "../src/modules/auth/models/user.model.js";
import Candidate from "../src/modules/candidate/models/candidate.model.js";
import Payment, { PAYMENT_MODULES, PAYMENT_STATUSES } from "../src/modules/payment/models/payment.model.js";
import InternshipEnrollment from "../src/modules/admin/enrollment-management/models/internship-enrollment.model.js";
import LaunchpadEnrollment from "../src/modules/admin/enrollment-management/models/launchpad-enrollment.model.js";
import {
  validateCandidateReferralCodeSchema,
  recordReferralPayoutSchema,
} from "../src/modules/admin/refer-earn/referEarn.validation.js";

test("Refer & Earn validation schemas reject invalid codes and non-positive payouts", () => {
  const badCode = validateCandidateReferralCodeSchema.safeParse({
    code: "AB",
    program: REFERRAL_PROGRAMS.INTERNSHIP_PROGRAM,
  });
  assert.equal(badCode.success, false);

  const badPayout = recordReferralPayoutSchema.safeParse({
    amount: 0,
    date: "2026-12-30",
    transaction: "UTR100001",
  });
  assert.equal(badPayout.success, false);

  const okPayout = recordReferralPayoutSchema.safeParse({
    amount: 1000,
    date: "2026-12-30",
    transaction: "UTR100001",
    remark: "Settled",
  });
  assert.equal(okPayout.success, true);
});

test("generateCandidateReferralCode generates random 10-character alphanumeric codes", () => {
  const generated = new Set();
  for (let i = 0; i < 50; i += 1) {
    const code = generateCandidateReferralCode();
    assert.equal(code.length, 10);
    assert.match(code, /^[A-Z0-9]{10}$/);
    assert.match(code, /[A-Z]/);
    assert.match(code, /[0-9]/);
    generated.add(code);
  }
  assert.equal(generated.size, 50);
});

test("computeCommissionAmount handles Fixed and Percentage modes accurately", () => {
  assert.equal(
    computeCommissionAmount({ commissionType: "Fixed", commissionValue: 1000 }, 25000),
    1000
  );
  assert.equal(
    computeCommissionAmount({ commissionType: "Percentage", commissionValue: 10 }, 25000),
    2500
  );
  assert.equal(
    computeCommissionAmount({ commissionType: "Percentage", commissionValue: 10 }, 120000),
    12000
  );
});

test("End-to-end flow: settings, auto-account generation on approval, checkout validation, Internship instant credit, Launchpad credit on full payment, bank verification & payout", async (t) => {
  // Stub DB calls with clean in-memory stores so this unit test runs fast without live MongoDB
  const settingsStore = [];
  const accountStore = [];
  const recordStore = [];
  const userStore = new Map();
  const candidateStore = new Map();

  const rahulUserId = new mongoose.Types.ObjectId();
  const rahulCandId = new mongoose.Types.ObjectId();
  const amitUserId = new mongoose.Types.ObjectId();
  const amitCandId = new mongoose.Types.ObjectId();
  const nehaUserId = new mongoose.Types.ObjectId();
  const nehaCandId = new mongoose.Types.ObjectId();
  const priyaUserId = new mongoose.Types.ObjectId();
  const priyaCandId = new mongoose.Types.ObjectId();

  userStore.set(String(rahulUserId), {
    _id: rahulUserId,
    email: "rahul@example.com",
    studentId: "HSC1001",
  });
  candidateStore.set(String(rahulCandId), {
    _id: rahulCandId,
    userId: rahulUserId,
    firstName: "Rahul",
    lastName: "Sharma",
    personal: { contactNumber: "9876543210" },
  });

  userStore.set(String(amitUserId), {
    _id: amitUserId,
    email: "amit@example.com",
    studentId: "HSC1002",
  });
  candidateStore.set(String(amitCandId), {
    _id: amitCandId,
    userId: amitUserId,
    firstName: "Amit",
    lastName: "Verma",
    personal: { contactNumber: "9876543211" },
  });

  userStore.set(String(nehaUserId), {
    _id: nehaUserId,
    email: "neha@example.com",
    studentId: "HSC1003",
  });
  candidateStore.set(String(nehaCandId), {
    _id: nehaCandId,
    userId: nehaUserId,
    firstName: "Neha",
    lastName: "Patel",
    personal: { contactNumber: "9876543212" },
  });

  userStore.set(String(priyaUserId), {
    _id: priyaUserId,
    email: "priya@example.com",
    studentId: "HSC1004",
  });
  candidateStore.set(String(priyaCandId), {
    _id: priyaCandId,
    userId: priyaUserId,
    firstName: "Priya",
    lastName: "Nair",
    personal: { contactNumber: "9876543213" },
  });

  const makeQuery = (val) => ({
    select() { return this; },
    sort() { return this; },
    lean: async () => val,
  });

  t.mock.method(ReferralSettings, "findOne", ({ key }) =>
    makeQuery(settingsStore.find((s) => s.key === key) || null)
  );
  t.mock.method(ReferralSettings, "findOneAndUpdate", ({ key }, { $set }) => {
    let doc = settingsStore.find((s) => s.key === key);
    if (!doc) {
      doc = { key, ...$set };
      settingsStore.push(doc);
    } else {
      Object.assign(doc, $set);
    }
    return makeQuery(doc);
  });

  t.mock.method(User, "findById", (id) =>
    makeQuery(userStore.get(String(id)) || null)
  );
  t.mock.method(Candidate, "findById", (id) =>
    makeQuery(candidateStore.get(String(id)) || null)
  );
  t.mock.method(Candidate, "findOne", (filter) => {
    const found = [...candidateStore.values()].find(
      (c) => String(c.userId) === String(filter?.userId)
    );
    return makeQuery(found || null);
  });
  t.mock.method(Payment, "findOne", () => makeQuery({ amount: 25000 }));
  t.mock.method(InternshipEnrollment, "findOne", (q) => {
    const isRahul = String(q.candidateId) === String(rahulCandId);
    return makeQuery(
      isRahul
        ? { _id: new mongoose.Types.ObjectId(), candidateId: rahulCandId, status: "SELECTED" }
        : null
    );
  });
  t.mock.method(InternshipEnrollment, "find", () =>
    makeQuery([
      { _id: new mongoose.Types.ObjectId(), candidateId: rahulCandId, status: "SELECTED" },
    ])
  );
  t.mock.method(LaunchpadEnrollment, "findOne", (q) => {
    const isPriya = String(q?.candidateId) === String(priyaCandId);
    return makeQuery(
      isPriya
        ? {
            _id: new mongoose.Types.ObjectId(),
            candidateId: priyaCandId,
            enrollmentId: "LP-2026-PRIYA",
            totalFee: 120000,
            status: "COMPLETED",
          }
        : null
    );
  });
  t.mock.method(LaunchpadEnrollment, "find", () =>
    makeQuery([
      {
        _id: new mongoose.Types.ObjectId(),
        candidateId: priyaCandId,
        enrollmentId: "LP-2026-PRIYA",
        totalFee: 120000,
        status: "COMPLETED",
      },
    ])
  );

  const matchAccount = (filter = {}) => {
    const programMatches = (a) => !filter.program || a.program === filter.program;
    if (filter.$or) {
      return accountStore.find(
        (a) =>
          programMatches(a) &&
          filter.$or.some(
            (clause) =>
              (clause.candidateId && String(a.candidateId) === String(clause.candidateId)) ||
              (clause.userId && String(a.userId) === String(clause.userId))
          )
      );
    }
    if (filter.code) {
      return accountStore.find((a) => a.code === filter.code && programMatches(a));
    }
    if (filter.candidateId) {
      return accountStore.find(
        (a) => String(a.candidateId) === String(filter.candidateId) && programMatches(a)
      );
    }
    return null;
  };

  const wrapAccountDoc = (acc) => ({
    ...acc,
    toObject: () => ({ ...acc }),
    save: async () => acc,
  });

  t.mock.method(ReferralAccount, "findOne", (filter) =>
    makeQuery(matchAccount(filter) || null)
  );
  t.mock.method(ReferralAccount, "find", (filter = {}) => {
    if (filter.candidateId?.$in) {
      const set = new Set(filter.candidateId.$in.map(String));
      return makeQuery(accountStore.filter((a) => set.has(String(a.candidateId))));
    }
    return makeQuery([...accountStore]);
  });
  t.mock.method(ReferralAccount, "findById", (id) => {
    const found = accountStore.find((a) => String(a._id) === String(id)) || null;
    if (!found) {
      const empty = makeQuery(null);
      return Promise.assign ? empty : empty;
    }
    const wrapped = wrapAccountDoc(found);
    // Support both await ReferralAccount.findById(id) and .lean()
    const query = makeQuery(found);
    query.then = (resolve, reject) => Promise.resolve(wrapped).then(resolve, reject);
    return query;
  });
  t.mock.method(ReferralAccount, "create", async (payload) => {
    const doc = {
      _id: new mongoose.Types.ObjectId(),
      bank: { holder: "", name: "", account: "", ifsc: "", branch: "", status: "Not Submitted" },
      payouts: [],
      createdAt: new Date(),
      ...payload,
    };
    accountStore.push(doc);
    return wrapAccountDoc(doc);
  });
  t.mock.method(ReferralAccount, "findByIdAndUpdate", (id, { $set }) => {
    const found = accountStore.find((a) => String(a._id) === String(id));
    if (!found) return makeQuery(null);
    Object.assign(found, $set);
    return makeQuery(found);
  });
  t.mock.method(ReferralAccount, "updateMany", async (_filter, { $set }) => {
    accountStore.forEach((acc) => Object.assign(acc, $set));
    return { modifiedCount: accountStore.length };
  });

  const matchRecords = (filter = {}) =>
    recordStore.filter((r) => {
      if (filter.referrerAccountId && String(r.referrerAccountId) !== String(filter.referrerAccountId)) {
        return false;
      }
      if (filter.referredUserId && String(r.referredUserId) !== String(filter.referredUserId)) {
        return false;
      }
      if (
        filter.referredCandidateId &&
        String(r.referredCandidateId) !== String(filter.referredCandidateId)
      ) {
        return false;
      }
      if (filter.program && r.program !== filter.program) return false;
      if (filter.status && typeof filter.status === "string" && r.status !== filter.status) {
        return false;
      }
      if (filter.status?.$ne && r.status === filter.status.$ne) {
        return false;
      }
      return true;
    });

  t.mock.method(ReferralRecord, "findOne", (filter) =>
    makeQuery(matchRecords(filter)[0] || null)
  );
  t.mock.method(ReferralRecord, "find", (filter) =>
    makeQuery(matchRecords(filter))
  );
  t.mock.method(ReferralRecord, "create", async (payload) => {
    const doc = {
      _id: new mongoose.Types.ObjectId(),
      createdAt: new Date(),
      ...payload,
    };
    recordStore.push(doc);
    return { ...doc, toObject: () => ({ ...doc }) };
  });
  t.mock.method(ReferralRecord, "updateOne", async (filter, { $set }) => {
    const found = recordStore.find((r) => String(r._id) === String(filter._id));
    if (found) Object.assign(found, $set);
    return { modifiedCount: found ? 1 : 0 };
  });
  t.mock.method(ReferralRecord, "updateMany", async (filter, { $set }) => {
    const matches = matchRecords(filter);
    matches.forEach((m) => Object.assign(m, $set));
    return { modifiedCount: matches.length };
  });

  // 1. Default settings
  const initialSettings = await getDefaultReferralSettings();
  assert.deepEqual(initialSettings, { type: "Fixed", value: 1000 });
  await updateDefaultReferralSettings({ type: "Fixed", value: 1500 });

  // 2. Non-approved student (Amit) and partial-payment Launchpad student (Neha ONGOING) are not eligible yet
  const beforeApproval = await getCandidateReferEarnOverview(amitUserId);
  assert.equal(beforeApproval.eligible, false);

  await handleLaunchpadStatusOrPaymentChange({
    candidateId: nehaCandId,
    status: "ONGOING",
    enrollmentId: "LP-2026-NEHA",
    totalFee: 120000,
  });
  const launchpadBeforeFullPay = await getCandidateReferEarnOverview(nehaUserId);
  assert.equal(launchpadBeforeFullPay.eligible, false);

  // 3. Rahul gets approved in Internship Program -> account + referral code auto-generated
  await handleInternshipStatusChange({
    candidateId: rahulCandId,
    status: "SELECTED",
    enrollmentId: "INT-2026-RAHUL",
  });
  const rahulView = await getCandidateReferEarnOverview(rahulUserId);
  assert.equal(rahulView.eligible, true);
  assert.match(rahulView.account.code, /^[A-Z0-9]{10}$/);
  assert.match(rahulView.account.code, /[A-Z]/);
  assert.match(rahulView.account.code, /[0-9]/);
  assert.ok(!rahulView.account.code.includes("RAHUL"));
  assert.equal(rahulView.account.hireshalaId, "HSC1001");
  assert.equal(rahulView.account.value, 1500);

  // 4. Self-referral is blocked
  await assert.rejects(
    validateReferralCodeForCheckout({
      code: rahulView.account.code,
      currentUserId: rahulUserId,
      program: REFERRAL_PROGRAMS.INTERNSHIP_PROGRAM,
    }),
    (err) => err.code === "REFERRAL_SELF_BLOCKED"
  );

  // 5. Amit validates Rahul's referral code cleanly
  const checkRes = await validateReferralCodeForCheckout({
    code: rahulView.account.code,
    currentUserId: amitUserId,
    program: REFERRAL_PROGRAMS.INTERNSHIP_PROGRAM,
  });
  assert.equal(checkRes.valid, true);
  assert.equal(checkRes.code, rahulView.account.code);

  // 5b. Priya gets approved in Corporate Launchpad -> Launchpad code auto-generated
  await handleLaunchpadStatusOrPaymentChange({
    candidateId: priyaCandId,
    status: "COMPLETED",
    enrollmentId: "LP-2026-PRIYA",
    totalFee: 120000,
  });
  const priyaView = await getCandidateReferEarnOverview(
    priyaUserId,
    REFERRAL_PROGRAMS.CORPORATE_LAUNCHPAD
  );
  assert.equal(priyaView.eligible, true);
  assert.equal(priyaView.account.program, REFERRAL_PROGRAMS.CORPORATE_LAUNCHPAD);

  // 5c. Cross-program referral codes are rejected at checkout and ignored on payment recording
  await assert.rejects(
    validateReferralCodeForCheckout({
      code: rahulView.account.code,
      currentUserId: nehaUserId,
      program: REFERRAL_PROGRAMS.CORPORATE_LAUNCHPAD,
    }),
    (err) => err.code === "REFERRAL_PROGRAM_MISMATCH"
  );
  await assert.rejects(
    validateReferralCodeForCheckout({
      code: priyaView.account.code,
      currentUserId: amitUserId,
      program: REFERRAL_PROGRAMS.INTERNSHIP_PROGRAM,
    }),
    (err) => err.code === "REFERRAL_PROGRAM_MISMATCH"
  );
  const crossProgramRecord = await recordReferralForVerifiedPayment({
    payment: {
      _id: new mongoose.Types.ObjectId(),
      userId: nehaUserId,
      referralCode: rahulView.account.code,
      amount: 2500,
      payerEmail: "neha@example.com",
    },
    candidate: candidateStore.get(String(nehaCandId)),
    program: REFERRAL_PROGRAMS.CORPORATE_LAUNCHPAD,
    fullProgramAmount: 120000,
    isFullPaymentComplete: false,
  });
  assert.equal(crossProgramRecord, null);

  // 6. Amit pays for Internship Program -> Rahul credited immediately (Approved)
  await recordReferralForVerifiedPayment({
    payment: {
      _id: new mongoose.Types.ObjectId(),
      userId: amitUserId,
      referralCode: rahulView.account.code,
      amount: 25000,
      payerEmail: "amit@example.com",
    },
    candidate: candidateStore.get(String(amitCandId)),
    program: REFERRAL_PROGRAMS.INTERNSHIP_PROGRAM,
    fullProgramAmount: 25000,
    isFullPaymentComplete: true,
  });

  // 7. Neha validates & registers for Corporate Launchpad using Priya's Launchpad code
  const launchpadCheckRes = await validateReferralCodeForCheckout({
    code: priyaView.account.code,
    currentUserId: nehaUserId,
    program: REFERRAL_PROGRAMS.CORPORATE_LAUNCHPAD,
  });
  assert.equal(launchpadCheckRes.valid, true);
  assert.equal(launchpadCheckRes.code, priyaView.account.code);

  await recordReferralForVerifiedPayment({
    payment: {
      _id: new mongoose.Types.ObjectId(),
      userId: nehaUserId,
      referralCode: priyaView.account.code,
      amount: 2500,
      payerEmail: "neha@example.com",
    },
    candidate: candidateStore.get(String(nehaCandId)),
    program: REFERRAL_PROGRAMS.CORPORATE_LAUNCHPAD,
    fullProgramAmount: 120000,
    isFullPaymentComplete: false,
  });

  let adminOverview = await getAdminReferEarnOverview();
  let rahulAdmin = adminOverview.accounts.find((a) => a.hireshalaId === "HSC1001");
  let priyaAdmin = adminOverview.accounts.find((a) => a.hireshalaId === "HSC1004");
  assert.equal(rahulAdmin.referrals.length, 1);
  assert.equal(priyaAdmin.referrals.length, 1);
  const amitRec = rahulAdmin.referrals.find((r) => r.name === "Amit Verma");
  const nehaRecBefore = priyaAdmin.referrals.find((r) => r.name === "Neha Patel");
  assert.equal(amitRec.status, REFERRAL_RECORD_STATUSES.APPROVED);
  assert.equal(amitRec.commission, 1500);
  assert.equal(nehaRecBefore.status, REFERRAL_RECORD_STATUSES.PENDING_FULL_PAYMENT);
  assert.equal(nehaRecBefore.commission, 0);

  // 8. Neha completes Corporate Launchpad full payment -> flips to Approved and credits Priya
  await handleLaunchpadStatusOrPaymentChange({
    candidateId: nehaCandId,
    status: "COMPLETED",
    enrollmentId: "LP-2026-NEHA",
    totalFee: 120000,
  });

  adminOverview = await getAdminReferEarnOverview();
  rahulAdmin = adminOverview.accounts.find((a) => a.hireshalaId === "HSC1001");
  priyaAdmin = adminOverview.accounts.find((a) => a.hireshalaId === "HSC1004");
  const nehaRecAfter = priyaAdmin.referrals.find((r) => r.name === "Neha Patel");
  assert.equal(nehaRecAfter.status, REFERRAL_RECORD_STATUSES.APPROVED);
  assert.equal(nehaRecAfter.commission, 1500);

  // 8b. Joined referral code is exposed on student overview & admin profile for joined candidates
  const amitOverview = await getCandidateReferEarnOverview(amitUserId);
  assert.equal(
    amitOverview.joinedReferrals?.[REFERRAL_PROGRAMS.INTERNSHIP_PROGRAM]?.code,
    rahulView.account.code
  );
  assert.equal(
    amitOverview.joinedReferrals?.[REFERRAL_PROGRAMS.INTERNSHIP_PROGRAM]?.referrerName,
    "Rahul Sharma"
  );
  const nehaOverview = await getCandidateReferEarnOverview(nehaUserId);
  assert.equal(
    nehaOverview.joinedReferrals?.[REFERRAL_PROGRAMS.CORPORATE_LAUNCHPAD]?.code,
    priyaView.account.code
  );
  const nehaAdmin = adminOverview.accounts.find((a) => a.hireshalaId === "HSC1003");
  assert.match(nehaAdmin?.code || "", /^[A-Z0-9]{10}$/);
  assert.match(nehaAdmin?.code || "", /[A-Z]/);
  assert.match(nehaAdmin?.code || "", /[0-9]/);
  assert.notEqual(nehaAdmin?.code, rahulView.account.code);
  assert.notEqual(nehaAdmin?.code, priyaView.account.code);
  assert.equal(nehaAdmin?.joinedWithCode, priyaView.account.code);
  assert.equal(nehaAdmin?.joinedReferrerName, "Priya Nair");

  // 8c. A candidate enrolled in both programs gets separate program-scoped referral accounts
  await handleLaunchpadStatusOrPaymentChange({
    candidateId: rahulCandId,
    status: "COMPLETED",
    enrollmentId: "LP-2026-RAHUL",
    totalFee: 120000,
  });
  const rahulLaunchpadView = await getCandidateReferEarnOverview(
    rahulUserId,
    REFERRAL_PROGRAMS.CORPORATE_LAUNCHPAD
  );
  assert.equal(rahulLaunchpadView.eligible, true);
  assert.equal(rahulLaunchpadView.account.program, REFERRAL_PROGRAMS.CORPORATE_LAUNCHPAD);
  assert.notEqual(rahulLaunchpadView.account.code, rahulView.account.code);
  await assert.rejects(
    validateReferralCodeForCheckout({
      code: rahulLaunchpadView.account.code,
      currentUserId: amitUserId,
      program: REFERRAL_PROGRAMS.INTERNSHIP_PROGRAM,
    }),
    (err) => err.code === "REFERRAL_PROGRAM_MISMATCH"
  );

  // 9. Rahul submits bank details -> Admin verifies -> Admin records payout (total earned = 1500)
  await updateCandidateReferralBankDetails(
    rahulUserId,
    {
      holder: "Rahul Sharma",
      name: "HDFC Bank",
      account: "1234567890",
      ifsc: "HDFC0001234",
      branch: "Bhopal",
    },
    REFERRAL_PROGRAMS.INTERNSHIP_PROGRAM
  );
  let afterBank = await getCandidateReferEarnOverview(
    rahulUserId,
    REFERRAL_PROGRAMS.INTERNSHIP_PROGRAM
  );
  assert.equal(afterBank.account.bank.status, "Not Verified");

  await updateReferralAccountBankById(rahulAdmin.id, {
    ...afterBank.account.bank,
    status: "Verified",
  });

  await assert.rejects(
    recordReferralPayoutById(rahulAdmin.id, {
      amount: 5000,
      date: "2026-12-30",
      transaction: "UTR999",
    }),
    /cannot exceed remaining commission/i
  );

  const afterPayout = await recordReferralPayoutById(rahulAdmin.id, {
    amount: 1500,
    date: "2026-12-30",
    transaction: "UTR100001",
    remark: "Settled in full",
  });
  assert.equal(afterPayout.payouts.length, 1);
  assert.equal(afterPayout.payouts[0].transaction, "UTR100001");

  // 10. Admin can toggle account status to Inactive
  const updatedAcc = await updateReferralAccountById(rahulAdmin.id, {
    type: REFERRAL_COMMISSION_TYPES.PERCENTAGE,
    value: 10,
    status: REFERRAL_ACCOUNT_STATUSES.INACTIVE,
  });
  assert.equal(updatedAcc.status, REFERRAL_ACCOUNT_STATUSES.INACTIVE);
  assert.equal(updatedAcc.type, "Percentage");

  // 10b. Saving new default settings updates existing referral accounts as well
  const updatedDefaults = await updateDefaultReferralSettings({
    type: REFERRAL_COMMISSION_TYPES.FIXED,
    value: 1005,
  });
  assert.equal(updatedDefaults.type, "Fixed");
  assert.equal(updatedDefaults.value, 1005);
  assert.equal(updatedDefaults.updatedAccountsCount, accountStore.length);

  adminOverview = await getAdminReferEarnOverview();
  adminOverview.accounts.forEach((acc) => {
    assert.equal(acc.type, "Fixed");
    assert.equal(acc.value, 1005);
  });
  const rahulAfterDefaultUpdate = await getCandidateReferEarnOverview(rahulUserId);
  assert.equal(rahulAfterDefaultUpdate.account.value, 1005);
});
