import crypto from "node:crypto";
import mongoose from "mongoose";
import ApiError from "../../../utils/apiError.util.js";
import Candidate from "../../candidate/models/candidate.model.js";
import User from "../../auth/models/user.model.js";
import Payment, {
  PAYMENT_MODULES,
  PAYMENT_STATUSES,
} from "../../payment/models/payment.model.js";
import InternshipEnrollment from "../enrollment-management/models/internship-enrollment.model.js";
import LaunchpadEnrollment from "../enrollment-management/models/launchpad-enrollment.model.js";
import formatInternshipEnrollmentId from "../enrollment-management/utils/internshipEnrollmentId.util.js";
import {
  REFERRAL_ACCOUNT_STATUSES,
  REFERRAL_COMMISSION_TYPES,
  REFERRAL_PROGRAMS,
  REFERRAL_RECORD_STATUSES,
  ReferralAccount,
  ReferralRecord,
  ReferralSettings,
} from "./referEarn.model.js";

export const APPROVED_INTERNSHIP_STATUSES = Object.freeze([
  "SELECTED",
  "ONGOING",
  "RUNNING",
  "COMPLETED",
]);

export const APPROVED_LAUNCHPAD_STATUSES = Object.freeze([
  "COMPLETED",
  "ONBOARDED",
]);

const canQueryModel = (Model) =>
  mongoose.connection.readyState === 1 ||
  Model.findOne !== mongoose.Model.findOne;

const DEFAULT_SETTINGS_KEY = "default_referral_settings";

export const computeCommissionAmount = (account, baseAmount = 0) => {
  const value = Number(account?.commissionValue ?? account?.value ?? 0);
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (
    (account?.commissionType || account?.type) ===
    REFERRAL_COMMISSION_TYPES.PERCENTAGE
  ) {
    const numericBase = Number(baseAmount || 0);
    if (!Number.isFinite(numericBase) || numericBase <= 0) return 0;
    return Math.round((numericBase * value) / 100);
  }
  return Math.round(value);
};

const formatDateShort = (value) => {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const REFERRAL_CODE_LENGTH = 10;
const REFERRAL_CODE_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const REFERRAL_CODE_DIGITS = "0123456789";
const REFERRAL_CODE_ALPHANUMERIC = `${REFERRAL_CODE_LETTERS}${REFERRAL_CODE_DIGITS}`;

/**
 * Generates a cryptographically random 10-character uppercase alphanumeric
 * referral code guaranteed to include at least one letter and one digit.
 */
export const generateCandidateReferralCode = () => {
  const chars = [
    REFERRAL_CODE_LETTERS[crypto.randomInt(REFERRAL_CODE_LETTERS.length)],
    REFERRAL_CODE_DIGITS[crypto.randomInt(REFERRAL_CODE_DIGITS.length)],
  ];

  while (chars.length < REFERRAL_CODE_LENGTH) {
    chars.push(
      REFERRAL_CODE_ALPHANUMERIC[
        crypto.randomInt(REFERRAL_CODE_ALPHANUMERIC.length)
      ]
    );
  }

  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join("");
};

const formatReferralRecordItem = (rec) => ({
  id: String(rec._id),
  recordId: `R-${String(rec._id).slice(-5).toUpperCase()}`,
  name: rec.referredName || "Candidate",
  email: rec.referredEmail || "",
  program: rec.program,
  amount: Number(rec.enrollmentAmount || 0),
  commission: Number(rec.commissionAmount || 0),
  status: rec.status,
  createdAt: rec.createdAt ? new Date(rec.createdAt).toISOString().slice(0, 10) : "",
  creditedAt: rec.creditedAt ? new Date(rec.creditedAt).toISOString().slice(0, 10) : "",
});

const formatReferralAccountRecord = (acc, referrals = [], joinedInfo = null) => {
  const formattedReferrals = referrals.map(formatReferralRecordItem);
  const payouts = (acc.payouts || []).map((p) => ({
    id: String(p._id || ""),
    amount: Number(p.amount || 0),
    date: p.date || "",
    transaction: p.transaction || "",
    remark: p.remark || "",
  }));

  return {
    id: String(acc._id),
    _id: String(acc._id),
    userId: String(acc.userId),
    candidateId: String(acc.candidateId),
    name: acc.name,
    hireshalaId: acc.hireshalaId || `HSC-${String(acc.candidateId).slice(-6).toUpperCase()}`,
    email: acc.email || "",
    mobile: acc.mobile || "",
    program: acc.program,
    enrollmentId: acc.enrollmentId || "",
    enrollmentAmount: Number(acc.enrollmentAmount || 0),
    code: acc.code,
    joinedWithCode: joinedInfo?.code || "",
    joinedReferrerName: joinedInfo?.referrerName || "",
    type: acc.commissionType,
    value: Number(acc.commissionValue || 0),
    status: acc.status,
    createdAt: formatDateShort(acc.createdAt),
    referrals: formattedReferrals,
    payouts,
    bank: {
      holder: acc.bank?.holder || "",
      name: acc.bank?.name || "",
      account: acc.bank?.account || "",
      ifsc: acc.bank?.ifsc || "",
      branch: acc.bank?.branch || "",
      status: acc.bank?.status || "Not Submitted",
    },
  };
};

export const getDefaultReferralSettings = async () => {
  const doc = await ReferralSettings.findOne({ key: DEFAULT_SETTINGS_KEY }).lean();
  if (!doc) {
    return {
      type: REFERRAL_COMMISSION_TYPES.FIXED,
      value: 1000,
    };
  }
  return {
    type: doc.commissionType || REFERRAL_COMMISSION_TYPES.FIXED,
    value: Number(doc.commissionValue || 1000),
  };
};

export const updateDefaultReferralSettings = async ({ type, value, updatedBy = null }) => {
  const numericValue = Number(value);
  const doc = await ReferralSettings.findOneAndUpdate(
    { key: DEFAULT_SETTINGS_KEY },
    {
      $set: {
        commissionType: type,
        commissionValue: numericValue,
        ...(updatedBy ? { updatedBy } : {}),
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  ).lean();

  const updateRes = await ReferralAccount.updateMany(
    {},
    {
      $set: {
        commissionType: doc.commissionType,
        commissionValue: Number(doc.commissionValue),
      },
    }
  );

  return {
    type: doc.commissionType,
    value: Number(doc.commissionValue),
    updatedAccountsCount: Number(updateRes?.modifiedCount || 0),
  };
};

let accountIndexSyncPromise = null;

const ensureProgramScopedAccountIndexes = async () => {
  if (
    mongoose.connection.readyState !== 1 ||
    typeof ReferralAccount.collection?.indexes !== "function"
  ) {
    return;
  }
  if (!accountIndexSyncPromise) {
    accountIndexSyncPromise = (async () => {
      try {
        const existingIndexes = await ReferralAccount.collection.indexes();
        const legacyUniqueNames = ["userId_1", "candidateId_1"];
        let dropped = false;
        for (const idx of existingIndexes) {
          if (idx.unique && legacyUniqueNames.includes(idx.name)) {
            await ReferralAccount.collection.dropIndex(idx.name);
            dropped = true;
          }
        }
        if (dropped && typeof ReferralAccount.syncIndexes === "function") {
          await ReferralAccount.syncIndexes();
        }
      } catch {
        // Collection may not exist yet or indexes are already synced
      }
    })();
  }
  await accountIndexSyncPromise;
};

export const ensureReferralAccountForCandidate = async ({
  userId = null,
  candidateId,
  program,
  enrollmentId = "",
  enrollmentAmount = 0,
}) => {
  if (!candidateId) return null;

  await ensureProgramScopedAccountIndexes();

  const existing = await ReferralAccount.findOne({
    ...(program ? { program } : {}),
    $or: [
      { candidateId },
      ...(userId ? [{ userId }] : []),
    ],
  }).lean();

  if (existing) {
    return existing;
  }

  const candidate = await Candidate.findById(candidateId).lean();
  if (!candidate) return null;

  const resolvedUserId = userId || candidate.userId;
  if (!resolvedUserId) return null;

  const user = await User.findById(resolvedUserId)
    .select("email studentId")
    .lean();

  const fullName =
    [candidate.firstName, candidate.lastName]
      .filter((p) => typeof p === "string" && p.trim())
      .map((p) => p.trim())
      .join(" ") ||
    user?.email ||
    "Candidate";

  const hireshalaId =
    user?.studentId || `HSC-${String(candidate._id).slice(-6).toUpperCase()}`;

  const mobile =
    candidate.personal?.contactNumber ||
    candidate.phone ||
    candidate.mobile ||
    "";

  let resolvedAmount = Number(enrollmentAmount || 0);
  if (resolvedAmount <= 0) {
    const moduleType =
      program === REFERRAL_PROGRAMS.CORPORATE_LAUNCHPAD
        ? PAYMENT_MODULES.CORPORATE_LAUNCHPAD
        : PAYMENT_MODULES.INTERNSHIP_PROGRAM;
    const paid = await Payment.findOne({
      userId: resolvedUserId,
      moduleType,
      paymentStatus: PAYMENT_STATUSES.SUCCESS,
    })
      .sort({ paymentDate: -1, createdAt: -1 })
      .select("amount")
      .lean();
    resolvedAmount = Number(paid?.amount || 0);
  }

  const defaults = await getDefaultReferralSettings();

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const code = generateCandidateReferralCode();

    try {
      const created = await ReferralAccount.create({
        userId: resolvedUserId,
        candidateId: candidate._id,
        hireshalaId,
        name: fullName,
        email: user?.email || candidate.email || "",
        mobile,
        program,
        enrollmentId: enrollmentId || "",
        enrollmentAmount: resolvedAmount,
        code,
        commissionType: defaults.type,
        commissionValue: defaults.value,
        status: REFERRAL_ACCOUNT_STATUSES.ACTIVE,
      });
      return created.toObject();
    } catch (err) {
      if (err?.code === 11000) {
        const raceExisting = await ReferralAccount.findOne({
          candidateId: candidate._id,
          ...(program ? { program } : {}),
        }).lean();
        if (raceExisting) return raceExisting;
        continue;
      }
      throw err;
    }
  }

  return ReferralAccount.findOne({
    candidateId: candidate._id,
    ...(program ? { program } : {}),
  }).lean();
};

export const syncEligibleApprovedEnrollments = async () => {
  const [approvedInternships, approvedLaunchpads] = await Promise.all([
    InternshipEnrollment.find({
      status: { $in: APPROVED_INTERNSHIP_STATUSES },
    })
      .select("candidateId status")
      .lean(),
    LaunchpadEnrollment.find({
      status: { $in: APPROVED_LAUNCHPAD_STATUSES },
    })
      .select("candidateId enrollmentId status totalFee")
      .lean(),
  ]);

  const candidateIds = [
    ...new Set([
      ...approvedInternships.map((e) => String(e.candidateId)),
      ...approvedLaunchpads.map((e) => String(e.candidateId)),
    ]),
  ];

  if (candidateIds.length > 0) {
    const existingAccounts = await ReferralAccount.find({
      candidateId: { $in: candidateIds },
    })
      .select("candidateId program")
      .lean();
    const existingSet = new Set(
      existingAccounts.map((a) => `${String(a.candidateId)}::${a.program}`)
    );

    for (const item of approvedInternships) {
      const key = `${String(item.candidateId)}::${REFERRAL_PROGRAMS.INTERNSHIP_PROGRAM}`;
      if (!existingSet.has(key)) {
        await ensureReferralAccountForCandidate({
          candidateId: item.candidateId,
          program: REFERRAL_PROGRAMS.INTERNSHIP_PROGRAM,
          enrollmentId: formatInternshipEnrollmentId(item),
        });
        existingSet.add(key);
      }
    }

    for (const item of approvedLaunchpads) {
      const key = `${String(item.candidateId)}::${REFERRAL_PROGRAMS.CORPORATE_LAUNCHPAD}`;
      if (!existingSet.has(key)) {
        await ensureReferralAccountForCandidate({
          candidateId: item.candidateId,
          program: REFERRAL_PROGRAMS.CORPORATE_LAUNCHPAD,
          enrollmentId: item.enrollmentId || "",
          enrollmentAmount: Number(item.totalFee || 0),
        });
        existingSet.add(key);
      }
    }
  }

  // Also ensure any pending Launchpad referral records whose Launchpad enrollment
  // is now COMPLETED / ONBOARDED get promoted to Approved cleanly.
  const pendingLaunchpadRecords = await ReferralRecord.find({
    program: REFERRAL_PROGRAMS.CORPORATE_LAUNCHPAD,
    status: REFERRAL_RECORD_STATUSES.PENDING_FULL_PAYMENT,
  }).lean();

  if (pendingLaunchpadRecords.length > 0) {
    const refCandIds = pendingLaunchpadRecords.map((r) => r.referredCandidateId);
    const completedLaunchpads = await LaunchpadEnrollment.find({
      candidateId: { $in: refCandIds },
      status: { $in: ["COMPLETED", "ONBOARDED"] },
    })
      .select("candidateId totalFee")
      .lean();

    const completedMap = new Map(
      completedLaunchpads.map((l) => [String(l.candidateId), l])
    );

    for (const rec of pendingLaunchpadRecords) {
      const completedEnrollment = completedMap.get(String(rec.referredCandidateId));
      if (!completedEnrollment) continue;

      const referrerAccount = await ReferralAccount.findById(rec.referrerAccountId).lean();
      if (!referrerAccount) continue;

      const baseAmount =
        Number(completedEnrollment.totalFee || 0) || Number(rec.enrollmentAmount || 0);
      const commissionAmount = computeCommissionAmount(referrerAccount, baseAmount);

      await ReferralRecord.updateOne(
        { _id: rec._id, status: REFERRAL_RECORD_STATUSES.PENDING_FULL_PAYMENT },
        {
          $set: {
            status: REFERRAL_RECORD_STATUSES.APPROVED,
            enrollmentAmount: baseAmount,
            commissionAmount,
            creditedAt: new Date(),
          },
        }
      );
    }
  }

  // Reconcile any verified Payment carrying a referralCode that has no ReferralRecord yet
  if (mongoose.connection.readyState === 1 && typeof Payment.find === "function") {
    const referredPayments = await Payment.find({
      paymentStatus: PAYMENT_STATUSES.SUCCESS,
      moduleType: {
        $in: [
          PAYMENT_MODULES.INTERNSHIP_PROGRAM,
          PAYMENT_MODULES.CORPORATE_LAUNCHPAD,
        ],
      },
      referralCode: { $nin: [null, ""] },
    }).lean();

    for (const pay of referredPayments) {
      const program =
        pay.moduleType === PAYMENT_MODULES.CORPORATE_LAUNCHPAD
          ? REFERRAL_PROGRAMS.CORPORATE_LAUNCHPAD
          : REFERRAL_PROGRAMS.INTERNSHIP_PROGRAM;
      const existingRec = await ReferralRecord.findOne({
        referredUserId: pay.userId,
        program,
      }).lean();
      if (existingRec) continue;

      const cand = await Candidate.findOne({ userId: pay.userId }).lean();
      if (!cand) continue;

      let fullProgramAmount = Number(pay.amount || 0);
      let isFullPaymentComplete =
        program === REFERRAL_PROGRAMS.INTERNSHIP_PROGRAM;

      if (program === REFERRAL_PROGRAMS.CORPORATE_LAUNCHPAD) {
        const lpEnroll = await LaunchpadEnrollment.findOne({
          candidateId: cand._id,
        })
          .select("status totalFee")
          .lean();
        if (lpEnroll?.totalFee) {
          fullProgramAmount = Number(lpEnroll.totalFee);
        }
        isFullPaymentComplete = ["COMPLETED", "ONBOARDED"].includes(
          String(lpEnroll?.status || "").toUpperCase()
        );
      }

      await recordReferralForVerifiedPayment({
        payment: pay,
        candidate: cand,
        program,
        fullProgramAmount,
        isFullPaymentComplete,
      });
    }
  }
};

export const validateReferralCodeForCheckout = async ({
  code,
  currentUserId,
  program,
}) => {
  const normalizedCode = String(code || "").trim().toUpperCase();
  if (!normalizedCode) {
    throw new ApiError(400, "Enter a referral code.", "REFERRAL_REQUIRED");
  }

  const account = await ReferralAccount.findOne({ code: normalizedCode }).lean();
  if (!account) {
    throw new ApiError(404, "Invalid referral code.", "REFERRAL_NOT_FOUND");
  }

  if (account.status !== REFERRAL_ACCOUNT_STATUSES.ACTIVE) {
    throw new ApiError(
      400,
      "This referral code is currently inactive.",
      "REFERRAL_INACTIVE"
    );
  }

  if (program && account.program && account.program !== program) {
    throw new ApiError(
      400,
      `This referral code is only valid for ${account.program}.`,
      "REFERRAL_PROGRAM_MISMATCH"
    );
  }

  if (currentUserId && String(account.userId) === String(currentUserId)) {
    throw new ApiError(
      400,
      "You cannot use your own referral code.",
      "REFERRAL_SELF_BLOCKED"
    );
  }

  if (currentUserId && program) {
    const existingRecord = await ReferralRecord.findOne({
      referredUserId: currentUserId,
      program,
    }).lean();
    if (existingRecord) {
      throw new ApiError(
        400,
        `A referral code has already been recorded for your ${program} enrollment.`,
        "REFERRAL_ALREADY_USED"
      );
    }
  }

  return {
    valid: true,
    code: account.code,
    referrerName: account.name,
  };
};

export const recordReferralForVerifiedPayment = async ({
  payment,
  candidate,
  program,
  fullProgramAmount = null,
  isFullPaymentComplete = true,
}) => {
  const normalizedCode = String(payment?.referralCode || "")
    .trim()
    .toUpperCase();
  if (!normalizedCode || !candidate || !payment?.userId) return null;

  const existing = await ReferralRecord.findOne({
    referredUserId: payment.userId,
    program,
  }).lean();
  if (existing) return existing;

  const account = await ReferralAccount.findOne({ code: normalizedCode }).lean();
  if (!account || account.status !== REFERRAL_ACCOUNT_STATUSES.ACTIVE) {
    return null;
  }

  if (program && account.program && account.program !== program) {
    return null;
  }

  if (String(account.userId) === String(payment.userId)) {
    return null;
  }

  const user = await User.findById(payment.userId).select("email").lean();
  const referredName =
    [candidate.firstName, candidate.lastName]
      .filter((p) => typeof p === "string" && p.trim())
      .map((p) => p.trim())
      .join(" ") ||
    payment.payerName ||
    user?.email ||
    "Candidate";

  const baseAmount =
    Number(fullProgramAmount || 0) > 0
      ? Number(fullProgramAmount)
      : Number(payment.amount || 0);

  const shouldCreditNow = Boolean(isFullPaymentComplete);
  const commissionAmount = shouldCreditNow
    ? computeCommissionAmount(account, baseAmount)
    : 0;

  try {
    const created = await ReferralRecord.create({
      referrerAccountId: account._id,
      referrerUserId: account.userId,
      referredCandidateId: candidate._id,
      referredUserId: payment.userId,
      referredName,
      referredEmail: payment.payerEmail || user?.email || "",
      referralCode: account.code,
      program,
      paymentId: payment._id || null,
      enrollmentAmount: baseAmount,
      commissionAmount,
      status: shouldCreditNow
        ? REFERRAL_RECORD_STATUSES.APPROVED
        : REFERRAL_RECORD_STATUSES.PENDING_FULL_PAYMENT,
      creditedAt: shouldCreditNow ? new Date() : null,
    });
    return created.toObject();
  } catch (err) {
    if (err?.code === 11000) {
      return ReferralRecord.findOne({
        referredUserId: payment.userId,
        program,
      }).lean();
    }
    throw err;
  }
};

export const handleInternshipStatusChange = async ({
  candidateId,
  status,
  enrollmentId = "",
}) => {
  if (!candidateId || !canQueryModel(ReferralAccount)) return;
  const normalized = String(status || "").toUpperCase();

  if (APPROVED_INTERNSHIP_STATUSES.includes(normalized)) {
    await ensureReferralAccountForCandidate({
      candidateId,
      program: REFERRAL_PROGRAMS.INTERNSHIP_PROGRAM,
      enrollmentId,
    });
  } else if (normalized === "REJECTED" || normalized === "REFUND") {
    await ReferralRecord.updateMany(
      {
        referredCandidateId: candidateId,
        program: REFERRAL_PROGRAMS.INTERNSHIP_PROGRAM,
        status: { $ne: REFERRAL_RECORD_STATUSES.VOIDED },
      },
      {
        $set: {
          status: REFERRAL_RECORD_STATUSES.VOIDED,
          commissionAmount: 0,
          voidedAt: new Date(),
          voidReason: `Enrollment marked ${normalized}`,
        },
      }
    );
  }
};

export const handleLaunchpadStatusOrPaymentChange = async ({
  candidateId,
  status,
  enrollmentId = "",
  totalFee = 0,
}) => {
  if (!candidateId || !canQueryModel(ReferralAccount)) return;
  const normalized = String(status || "").toUpperCase();

  if (APPROVED_LAUNCHPAD_STATUSES.includes(normalized)) {
    await ensureReferralAccountForCandidate({
      candidateId,
      program: REFERRAL_PROGRAMS.CORPORATE_LAUNCHPAD,
      enrollmentId,
      enrollmentAmount: Number(totalFee || 0),
    });
  }

  if (normalized === "COMPLETED" || normalized === "ONBOARDED") {
    const pendingRecords = await ReferralRecord.find({
      referredCandidateId: candidateId,
      program: REFERRAL_PROGRAMS.CORPORATE_LAUNCHPAD,
      status: REFERRAL_RECORD_STATUSES.PENDING_FULL_PAYMENT,
    }).lean();

    for (const rec of pendingRecords) {
      const referrerAccount = await ReferralAccount.findById(
        rec.referrerAccountId
      ).lean();
      if (!referrerAccount) continue;
      const effectiveBase = Number(totalFee || 0) || Number(rec.enrollmentAmount || 0);
      const commissionAmount = computeCommissionAmount(
        referrerAccount,
        effectiveBase
      );
      await ReferralRecord.updateOne(
        { _id: rec._id, status: REFERRAL_RECORD_STATUSES.PENDING_FULL_PAYMENT },
        {
          $set: {
            status: REFERRAL_RECORD_STATUSES.APPROVED,
            enrollmentAmount: effectiveBase,
            commissionAmount,
            creditedAt: new Date(),
          },
        }
      );
    }
  } else if (normalized === "REJECTED") {
    await ReferralRecord.updateMany(
      {
        referredCandidateId: candidateId,
        program: REFERRAL_PROGRAMS.CORPORATE_LAUNCHPAD,
        status: REFERRAL_RECORD_STATUSES.PENDING_FULL_PAYMENT,
      },
      {
        $set: {
          status: REFERRAL_RECORD_STATUSES.VOIDED,
          commissionAmount: 0,
          voidedAt: new Date(),
          voidReason: "Corporate Launchpad enrollment rejected",
        },
      }
    );
  }
};

export const getAdminReferEarnOverview = async () => {
  await syncEligibleApprovedEnrollments();

  const [defaultSettings, accountDocs, recordDocs] = await Promise.all([
    getDefaultReferralSettings(),
    ReferralAccount.find({}).sort({ createdAt: -1 }).lean(),
    ReferralRecord.find({}).sort({ createdAt: -1 }).lean(),
  ]);

  const recordsByAccountId = new Map();
  const referrerByAccountId = new Map(
    accountDocs.map((acc) => [String(acc._id), acc])
  );
  const joinedRecordByUserAndProgram = new Map();

  for (const rec of recordDocs) {
    const key = String(rec.referrerAccountId);
    const list = recordsByAccountId.get(key) || [];
    list.push(rec);
    recordsByAccountId.set(key, list);

    if (
      rec.referredUserId &&
      rec.program &&
      rec.status !== REFERRAL_RECORD_STATUSES.VOIDED
    ) {
      const joinedKey = `${String(rec.referredUserId)}::${rec.program}`;
      if (!joinedRecordByUserAndProgram.has(joinedKey)) {
        const refAcc = referrerByAccountId.get(key);
        joinedRecordByUserAndProgram.set(joinedKey, {
          code: rec.referralCode || refAcc?.code || "",
          referrerName: refAcc?.name || "",
        });
      }
    }
  }

  const accounts = accountDocs.map((acc) =>
    formatReferralAccountRecord(
      acc,
      recordsByAccountId.get(String(acc._id)) || [],
      joinedRecordByUserAndProgram.get(`${String(acc.userId)}::${acc.program}`) || null
    )
  );

  return {
    defaultSettings,
    accounts,
  };
};

export const updateReferralAccountById = async (
  id,
  { type, value, status }
) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(404, "Referral account not found.");
  }

  const updated = await ReferralAccount.findByIdAndUpdate(
    id,
    {
      $set: {
        commissionType: type,
        commissionValue: Number(value),
        status,
      },
    },
    { new: true }
  ).lean();

  if (!updated) {
    throw new ApiError(404, "Referral account not found.");
  }

  const records = await ReferralRecord.find({ referrerAccountId: updated._id })
    .sort({ createdAt: -1 })
    .lean();

  return formatReferralAccountRecord(updated, records);
};

export const updateReferralAccountBankById = async (id, bankData) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(404, "Referral account not found.");
  }

  const updated = await ReferralAccount.findByIdAndUpdate(
    id,
    {
      $set: {
        bank: {
          holder: bankData.holder,
          name: bankData.name,
          account: bankData.account,
          ifsc: String(bankData.ifsc || "").toUpperCase(),
          branch: bankData.branch || "",
          status: bankData.status || "Not Verified",
        },
      },
    },
    { new: true }
  ).lean();

  if (!updated) {
    throw new ApiError(404, "Referral account not found.");
  }

  const records = await ReferralRecord.find({ referrerAccountId: updated._id })
    .sort({ createdAt: -1 })
    .lean();

  return formatReferralAccountRecord(updated, records);
};

export const recordReferralPayoutById = async (
  id,
  { amount, date, transaction, remark = "" },
  recordedBy = "Admin"
) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(404, "Referral account not found.");
  }

  const account = await ReferralAccount.findById(id);
  if (!account) {
    throw new ApiError(404, "Referral account not found.");
  }

  const approvedRecords = await ReferralRecord.find({
    referrerAccountId: account._id,
    status: REFERRAL_RECORD_STATUSES.APPROVED,
  }).lean();

  const totalEarned = approvedRecords.reduce(
    (sum, r) => sum + Number(r.commissionAmount || 0),
    0
  );
  const totalPaid = (account.payouts || []).reduce(
    (sum, p) => sum + Number(p.amount || 0),
    0
  );
  const remaining = Math.max(0, totalEarned - totalPaid);
  const numericAmount = Number(amount);

  if (numericAmount > remaining) {
    throw new ApiError(
      400,
      `Payout cannot exceed remaining commission of ₹${remaining.toLocaleString("en-IN")}.`
    );
  }

  account.payouts.push({
    amount: numericAmount,
    date,
    transaction,
    remark,
    recordedBy: recordedBy || "Admin",
  });
  await account.save();

  const allRecords = await ReferralRecord.find({ referrerAccountId: account._id })
    .sort({ createdAt: -1 })
    .lean();

  return formatReferralAccountRecord(account.toObject(), allRecords);
};

const normalizeRequestedProgram = (program) =>
  Object.values(REFERRAL_PROGRAMS).includes(program) ? program : null;

export const getCandidateReferralCodeIfEligible = async (
  userId,
  candidateId,
  program = null
) => {
  if (!userId && !candidateId) return null;
  const targetProgram = normalizeRequestedProgram(program);

  let existing = await ReferralAccount.findOne({
    ...(targetProgram ? { program: targetProgram } : {}),
    $or: [
      ...(candidateId ? [{ candidateId }] : []),
      ...(userId ? [{ userId }] : []),
    ],
  })
    .select("code status commissionType commissionValue program")
    .lean();

  if (existing) {
    return existing;
  }

  if (!candidateId) return null;

  const checkInternship =
    !targetProgram || targetProgram === REFERRAL_PROGRAMS.INTERNSHIP_PROGRAM;
  const checkLaunchpad =
    !targetProgram || targetProgram === REFERRAL_PROGRAMS.CORPORATE_LAUNCHPAD;

  const [approvedInternship, approvedLaunchpad] = await Promise.all([
    checkInternship
      ? InternshipEnrollment.findOne({
          candidateId,
          status: { $in: APPROVED_INTERNSHIP_STATUSES },
        })
          .select("candidateId status")
          .lean()
      : null,
    checkLaunchpad
      ? LaunchpadEnrollment.findOne({
          candidateId,
          status: { $in: APPROVED_LAUNCHPAD_STATUSES },
        })
          .select("candidateId enrollmentId totalFee status")
          .lean()
      : null,
  ]);

  if (approvedInternship) {
    return ensureReferralAccountForCandidate({
      userId,
      candidateId,
      program: REFERRAL_PROGRAMS.INTERNSHIP_PROGRAM,
      enrollmentId: formatInternshipEnrollmentId(approvedInternship),
    });
  }

  if (approvedLaunchpad) {
    return ensureReferralAccountForCandidate({
      userId,
      candidateId,
      program: REFERRAL_PROGRAMS.CORPORATE_LAUNCHPAD,
      enrollmentId: approvedLaunchpad.enrollmentId || "",
      enrollmentAmount: Number(approvedLaunchpad.totalFee || 0),
    });
  }

  return null;
};

const getJoinedReferralsByUser = async (userId) => {
  if (!userId) return {};

  const records = await ReferralRecord.find({
    referredUserId: userId,
    status: { $ne: REFERRAL_RECORD_STATUSES.VOIDED },
  })
    .sort({ createdAt: -1 })
    .lean();

  const referrerIds = [
    ...new Set(
      records
        .map((rec) => rec.referrerAccountId)
        .filter(Boolean)
        .map(String)
    ),
  ];

  const referrerAccounts =
    referrerIds.length > 0
      ? await ReferralAccount.find({ _id: { $in: referrerIds } })
          .select("name code")
          .lean()
      : [];

  const referrerById = new Map(
    referrerAccounts.map((acc) => [String(acc._id), acc])
  );

  const joinedReferrals = {};
  for (const rec of records) {
    if (!rec?.program || joinedReferrals[rec.program]) continue;
    const refAcc = referrerById.get(String(rec.referrerAccountId));
    joinedReferrals[rec.program] = {
      code: rec.referralCode || refAcc?.code || "",
      referrerName: refAcc?.name || "",
      status: rec.status || "",
    };
  }

  if (
    (mongoose.connection.readyState === 1 || Payment.find !== mongoose.Model.find) &&
    typeof Payment.find === "function"
  ) {
    const payments = await Payment.find({
      userId,
      paymentStatus: PAYMENT_STATUSES.SUCCESS,
      moduleType: {
        $in: [
          PAYMENT_MODULES.INTERNSHIP_PROGRAM,
          PAYMENT_MODULES.CORPORATE_LAUNCHPAD,
        ],
      },
      referralCode: { $nin: [null, ""] },
    })
      .sort({ createdAt: -1 })
      .lean();

    for (const pay of payments) {
      const program =
        pay.moduleType === PAYMENT_MODULES.CORPORATE_LAUNCHPAD
          ? REFERRAL_PROGRAMS.CORPORATE_LAUNCHPAD
          : REFERRAL_PROGRAMS.INTERNSHIP_PROGRAM;
      if (joinedReferrals[program] || !pay.referralCode) continue;
      joinedReferrals[program] = {
        code: String(pay.referralCode).trim().toUpperCase(),
        referrerName: "",
        status: "",
      };
    }
  }

  return joinedReferrals;
};

export const getCandidateReferEarnOverview = async (userId, program = null) => {
  const candidate = await Candidate.findOne({ userId }).lean();
  if (!candidate) {
    throw new ApiError(404, "Candidate profile not found.");
  }

  const targetProgram = normalizeRequestedProgram(program);
  const [accountDoc, joinedReferrals] = await Promise.all([
    getCandidateReferralCodeIfEligible(userId, candidate._id, targetProgram),
    getJoinedReferralsByUser(userId),
  ]);

  if (!accountDoc) {
    return {
      eligible: false,
      account: null,
      joinedReferrals,
    };
  }

  const fullAccount = await ReferralAccount.findById(accountDoc._id).lean();
  const records = await ReferralRecord.find({
    referrerAccountId: fullAccount._id,
  })
    .sort({ createdAt: -1 })
    .lean();

  const joinedInfo = joinedReferrals[fullAccount?.program] || null;

  return {
    eligible: true,
    account: formatReferralAccountRecord(fullAccount, records, joinedInfo),
    joinedReferrals,
  };
};

export const updateCandidateReferralBankDetails = async (
  userId,
  bankData,
  program = null
) => {
  const candidate = await Candidate.findOne({ userId }).lean();
  if (!candidate) {
    throw new ApiError(404, "Candidate profile not found.");
  }

  const accountDoc = await getCandidateReferralCodeIfEligible(
    userId,
    candidate._id,
    normalizeRequestedProgram(program)
  );
  if (!accountDoc) {
    throw new ApiError(
      403,
      "Refer & Earn is unlocked only after your program enrollment is approved."
    );
  }

  return updateReferralAccountBankById(accountDoc._id, {
    ...bankData,
    status: "Not Verified",
  });
};
