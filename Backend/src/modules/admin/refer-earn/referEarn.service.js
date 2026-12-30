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

const normalizeNamePrefix = (firstName = "") => {
  const cleaned = String(firstName || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 6);
  return cleaned || "USER";
};

const generateCandidateReferralCode = ({ firstName, studentId, suffix }) => {
  const prefix = normalizeNamePrefix(firstName);
  const idPart = String(studentId || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(-3);
  const randomPart =
    suffix || crypto.randomBytes(2).toString("hex").toUpperCase().slice(0, 3);
  return `HS${prefix}${idPart || randomPart}${suffix ? suffix : ""}`.slice(0, 20);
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
  const doc = await ReferralSettings.findOneAndUpdate(
    { key: DEFAULT_SETTINGS_KEY },
    {
      $set: {
        commissionType: type,
        commissionValue: Number(value),
        ...(updatedBy ? { updatedBy } : {}),
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  ).lean();

  return {
    type: doc.commissionType,
    value: Number(doc.commissionValue),
  };
};

export const ensureReferralAccountForCandidate = async ({
  userId = null,
  candidateId,
  program,
  enrollmentId = "",
  enrollmentAmount = 0,
}) => {
  if (!candidateId) return null;

  const existing = await ReferralAccount.findOne({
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
    const code = generateCandidateReferralCode({
      firstName: candidate.firstName || fullName,
      studentId: attempt === 0 ? user?.studentId : "",
      suffix:
        attempt === 0
          ? ""
          : crypto.randomBytes(2).toString("hex").toUpperCase().slice(0, 3),
    });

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
        }).lean();
        if (raceExisting) return raceExisting;
        continue;
      }
      throw err;
    }
  }

  return ReferralAccount.findOne({ candidateId: candidate._id }).lean();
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

  const isLiveDb = mongoose.connection?.readyState === 1;

  if (candidateIds.length > 0) {
    const existingAccounts = await ReferralAccount.find({
      candidateId: { $in: candidateIds },
    })
      .select("candidateId")
      .lean();
    const existingSet = new Set(existingAccounts.map((a) => String(a.candidateId)));

    const missingEntries = [];
    for (const item of approvedInternships) {
      const cid = String(item.candidateId);
      if (!existingSet.has(cid)) {
        existingSet.add(cid);
        missingEntries.push({
          candidateId: item.candidateId,
          program: REFERRAL_PROGRAMS.INTERNSHIP_PROGRAM,
          enrollmentId: formatInternshipEnrollmentId(item),
          enrollmentAmount: 0,
        });
      }
    }
    for (const item of approvedLaunchpads) {
      const cid = String(item.candidateId);
      if (!existingSet.has(cid)) {
        existingSet.add(cid);
        missingEntries.push({
          candidateId: item.candidateId,
          program: REFERRAL_PROGRAMS.CORPORATE_LAUNCHPAD,
          enrollmentId: item.enrollmentId || "",
          enrollmentAmount: Number(item.totalFee || 0),
        });
      }
    }

    if (missingEntries.length > 0) {
      if (isLiveDb) {
        const missingCandIds = missingEntries.map((e) => e.candidateId);
        const [defaults, candidates] = await Promise.all([
          getDefaultReferralSettings(),
          Candidate.find({ _id: { $in: missingCandIds } })
            .select("_id userId firstName lastName personal phone mobile email")
            .lean(),
        ]);

        const candidateMap = new Map(candidates.map((c) => [String(c._id), c]));
        const missingUserIds = [
          ...new Set(candidates.map((c) => c.userId).filter(Boolean).map(String)),
        ];

        const [users, existingByUser] = missingUserIds.length
          ? await Promise.all([
              User.find({ _id: { $in: missingUserIds } })
                .select("email studentId")
                .lean(),
              ReferralAccount.find({ userId: { $in: missingUserIds } })
                .select("candidateId userId")
                .lean(),
            ])
          : [[], []];

        const userMap = new Map(users.map((u) => [String(u._id), u]));
        const existingUserIdSet = new Set(existingByUser.map((a) => String(a.userId)));

        const needPaymentUserIds = [];
        for (const entry of missingEntries) {
          const cand = candidateMap.get(String(entry.candidateId));
          if (cand?.userId && entry.enrollmentAmount <= 0 && !existingUserIdSet.has(String(cand.userId))) {
            needPaymentUserIds.push(cand.userId);
          }
        }

        const latestPaymentMap = new Map();
        if (needPaymentUserIds.length > 0) {
          const latestPayments = await Payment.aggregate([
            {
              $match: {
                userId: { $in: needPaymentUserIds },
                moduleType: {
                  $in: [
                    PAYMENT_MODULES.INTERNSHIP_PROGRAM,
                    PAYMENT_MODULES.CORPORATE_LAUNCHPAD,
                  ],
                },
                paymentStatus: PAYMENT_STATUSES.SUCCESS,
              },
            },
            { $sort: { paymentDate: -1, createdAt: -1 } },
            {
              $group: {
                _id: { userId: "$userId", moduleType: "$moduleType" },
                amount: { $first: "$amount" },
              },
            },
          ]);
          for (const row of latestPayments) {
            latestPaymentMap.set(
              `${String(row._id.userId)}::${row._id.moduleType}`,
              Number(row.amount || 0)
            );
          }
        }

        const docsToInsert = [];
        const usedCodes = new Set();
        for (const entry of missingEntries) {
          const cand = candidateMap.get(String(entry.candidateId));
          if (!cand?.userId || existingUserIdSet.has(String(cand.userId))) continue;
          existingUserIdSet.add(String(cand.userId));

          const user = userMap.get(String(cand.userId));
          const fullName =
            [cand.firstName, cand.lastName]
              .filter((p) => typeof p === "string" && p.trim())
              .map((p) => p.trim())
              .join(" ") ||
            user?.email ||
            "Candidate";
          const hireshalaId =
            user?.studentId || `HSC-${String(cand._id).slice(-6).toUpperCase()}`;
          const mobile =
            cand.personal?.contactNumber || cand.phone || cand.mobile || "";

          let resolvedAmount = Number(entry.enrollmentAmount || 0);
          if (resolvedAmount <= 0) {
            const moduleType =
              entry.program === REFERRAL_PROGRAMS.CORPORATE_LAUNCHPAD
                ? PAYMENT_MODULES.CORPORATE_LAUNCHPAD
                : PAYMENT_MODULES.INTERNSHIP_PROGRAM;
            resolvedAmount =
              latestPaymentMap.get(`${String(cand.userId)}::${moduleType}`) || 0;
          }

          let code = generateCandidateReferralCode({
            firstName: cand.firstName || fullName,
            studentId: user?.studentId,
          });
          while (usedCodes.has(code)) {
            code = generateCandidateReferralCode({
              firstName: cand.firstName || fullName,
              suffix: crypto.randomBytes(2).toString("hex").toUpperCase().slice(0, 3),
            });
          }
          usedCodes.add(code);

          docsToInsert.push({
            userId: cand.userId,
            candidateId: cand._id,
            hireshalaId,
            name: fullName,
            email: user?.email || cand.email || "",
            mobile,
            program: entry.program,
            enrollmentId: entry.enrollmentId || "",
            enrollmentAmount: resolvedAmount,
            code,
            commissionType: defaults.type,
            commissionValue: defaults.value,
            status: REFERRAL_ACCOUNT_STATUSES.ACTIVE,
          });
        }

        if (docsToInsert.length > 0) {
          try {
            await ReferralAccount.insertMany(docsToInsert, { ordered: false });
          } catch (err) {
            // Fall back sequentially only for any individual doc that hit a code duplicate key
            const failedIndices = new Set(
              (err?.writeErrors || []).map((we) => we.index)
            );
            for (const entry of missingEntries) {
              const cand = candidateMap.get(String(entry.candidateId));
              if (!cand) continue;
              if (failedIndices.size === 0 || [...failedIndices].some((idx) => String(docsToInsert[idx]?.candidateId) === String(entry.candidateId))) {
                await ensureReferralAccountForCandidate(entry);
              }
            }
          }
        }
      } else {
        for (const entry of missingEntries) {
          await ensureReferralAccountForCandidate(entry);
        }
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
    const referrerAccIds = [
      ...new Set(
        pendingLaunchpadRecords.map((r) => r.referrerAccountId).filter(Boolean).map(String)
      ),
    ];

    const [completedLaunchpads, referrerAccounts] = await Promise.all([
      LaunchpadEnrollment.find({
        candidateId: { $in: refCandIds },
        status: { $in: ["COMPLETED", "ONBOARDED"] },
      })
        .select("candidateId totalFee")
        .lean(),
      isLiveDb && referrerAccIds.length > 0
        ? ReferralAccount.find({ _id: { $in: referrerAccIds } })
            .select("_id commissionType commissionValue")
            .lean()
        : Promise.resolve(null),
    ]);

    const completedMap = new Map(
      completedLaunchpads.map((l) => [String(l.candidateId), l])
    );

    if (isLiveDb && Array.isArray(referrerAccounts)) {
      const accountMap = new Map(
        referrerAccounts.map((a) => [String(a._id), a])
      );
      const bulkOps = [];
      const creditedAt = new Date();
      for (const rec of pendingLaunchpadRecords) {
        const completedEnrollment = completedMap.get(String(rec.referredCandidateId));
        if (!completedEnrollment) continue;
        const referrerAccount = accountMap.get(String(rec.referrerAccountId));
        if (!referrerAccount) continue;
        const baseAmount =
          Number(completedEnrollment.totalFee || 0) || Number(rec.enrollmentAmount || 0);
        const commissionAmount = computeCommissionAmount(referrerAccount, baseAmount);
        bulkOps.push({
          updateOne: {
            filter: { _id: rec._id, status: REFERRAL_RECORD_STATUSES.PENDING_FULL_PAYMENT },
            update: {
              $set: {
                status: REFERRAL_RECORD_STATUSES.APPROVED,
                enrollmentAmount: baseAmount,
                commissionAmount,
                creditedAt,
              },
            },
          },
        });
      }
      if (bulkOps.length > 0) {
        await ReferralRecord.bulkWrite(bulkOps, { ordered: false });
      }
    } else {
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
  }

  // Reconcile any verified Payment carrying a referralCode that has no ReferralRecord yet
  if (isLiveDb && typeof Payment.find === "function") {
    const referredPayments = await Payment.find({
      paymentStatus: PAYMENT_STATUSES.SUCCESS,
      moduleType: {
        $in: [
          PAYMENT_MODULES.INTERNSHIP_PROGRAM,
          PAYMENT_MODULES.CORPORATE_LAUNCHPAD,
        ],
      },
      referralCode: { $nin: [null, ""] },
    })
      .select("_id userId moduleType amount referralCode payerName payerEmail")
      .lean();

    if (referredPayments.length === 0) return;

    const paymentUserIds = [
      ...new Set(referredPayments.map((p) => p.userId).filter(Boolean).map(String)),
    ];
    if (paymentUserIds.length === 0) return;

    const existingRecords = await ReferralRecord.find({
      referredUserId: { $in: paymentUserIds },
    })
      .select("referredUserId program")
      .lean();
    const existingRecordKeys = new Set(
      existingRecords.map((r) => `${String(r.referredUserId)}::${r.program}`)
    );

    const pendingPayments = referredPayments.filter((pay) => {
      const program =
        pay.moduleType === PAYMENT_MODULES.CORPORATE_LAUNCHPAD
          ? REFERRAL_PROGRAMS.CORPORATE_LAUNCHPAD
          : REFERRAL_PROGRAMS.INTERNSHIP_PROGRAM;
      return pay.userId && !existingRecordKeys.has(`${String(pay.userId)}::${program}`);
    });

    if (pendingPayments.length === 0) return;

    const pendingUserIds = [
      ...new Set(pendingPayments.map((p) => p.userId).map(String)),
    ];
    const [candidates, users, referrerAccounts] = await Promise.all([
      Candidate.find({ userId: { $in: pendingUserIds } })
        .select("_id userId firstName lastName")
        .lean(),
      User.find({ _id: { $in: pendingUserIds } }).select("_id email").lean(),
      ReferralAccount.find({
        code: {
          $in: [
            ...new Set(
              pendingPayments
                .map((p) => String(p.referralCode || "").trim().toUpperCase())
                .filter(Boolean)
            ),
          ],
        },
        status: REFERRAL_ACCOUNT_STATUSES.ACTIVE,
      })
        .select("_id userId code status commissionType commissionValue")
        .lean(),
    ]);

    const candByUserId = new Map(candidates.map((c) => [String(c.userId), c]));
    const userById = new Map(users.map((u) => [String(u._id), u]));
    const accountByCode = new Map(referrerAccounts.map((a) => [a.code, a]));

    const launchpadCandIds = pendingPayments
      .filter((p) => p.moduleType === PAYMENT_MODULES.CORPORATE_LAUNCHPAD)
      .map((p) => candByUserId.get(String(p.userId))?._id)
      .filter(Boolean);
    const launchpadEnrolls = launchpadCandIds.length
      ? await LaunchpadEnrollment.find({ candidateId: { $in: launchpadCandIds } })
          .select("candidateId status totalFee")
          .lean()
      : [];
    const launchpadByCandId = new Map(
      launchpadEnrolls.map((l) => [String(l.candidateId), l])
    );

    const recordsToInsert = [];
    for (const pay of pendingPayments) {
      const program =
        pay.moduleType === PAYMENT_MODULES.CORPORATE_LAUNCHPAD
          ? REFERRAL_PROGRAMS.CORPORATE_LAUNCHPAD
          : REFERRAL_PROGRAMS.INTERNSHIP_PROGRAM;
      const key = `${String(pay.userId)}::${program}`;
      if (existingRecordKeys.has(key)) continue;

      const cand = candByUserId.get(String(pay.userId));
      if (!cand) continue;

      const normalizedCode = String(pay.referralCode || "").trim().toUpperCase();
      const account = accountByCode.get(normalizedCode);
      if (!account || String(account.userId) === String(pay.userId)) continue;

      let baseAmount = Number(pay.amount || 0);
      let shouldCreditNow = program === REFERRAL_PROGRAMS.INTERNSHIP_PROGRAM;
      if (program === REFERRAL_PROGRAMS.CORPORATE_LAUNCHPAD) {
        const lpEnroll = launchpadByCandId.get(String(cand._id));
        if (lpEnroll?.totalFee) baseAmount = Number(lpEnroll.totalFee);
        shouldCreditNow = ["COMPLETED", "ONBOARDED"].includes(
          String(lpEnroll?.status || "").toUpperCase()
        );
      }

      const user = userById.get(String(pay.userId));
      const referredName =
        [cand.firstName, cand.lastName]
          .filter((p) => typeof p === "string" && p.trim())
          .map((p) => p.trim())
          .join(" ") ||
        pay.payerName ||
        user?.email ||
        "Candidate";

      existingRecordKeys.add(key);
      recordsToInsert.push({
        referrerAccountId: account._id,
        referrerUserId: account.userId,
        referredCandidateId: cand._id,
        referredUserId: pay.userId,
        referredName,
        referredEmail: pay.payerEmail || user?.email || "",
        referralCode: account.code,
        program,
        paymentId: pay._id || null,
        enrollmentAmount: baseAmount,
        commissionAmount: shouldCreditNow ? computeCommissionAmount(account, baseAmount) : 0,
        status: shouldCreditNow
          ? REFERRAL_RECORD_STATUSES.APPROVED
          : REFERRAL_RECORD_STATUSES.PENDING_FULL_PAYMENT,
        creditedAt: shouldCreditNow ? new Date() : null,
      });
    }

    if (recordsToInsert.length > 0) {
      await ReferralRecord.insertMany(recordsToInsert, { ordered: false }).catch((err) => {
        if (err?.code !== 11000) throw err;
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

export const getCandidateReferralCodeIfEligible = async (userId, candidateId) => {
  if (!userId && !candidateId) return null;

  let existing = await ReferralAccount.findOne({
    $or: [
      ...(candidateId ? [{ candidateId }] : []),
      ...(userId ? [{ userId }] : []),
    ],
  })
    .select("code status commissionType commissionValue")
    .lean();

  if (existing) {
    return existing;
  }

  if (!candidateId) return null;

  const [approvedInternship, approvedLaunchpad] = await Promise.all([
    InternshipEnrollment.findOne({
      candidateId,
      status: { $in: APPROVED_INTERNSHIP_STATUSES },
    })
      .select("candidateId status")
      .lean(),
    LaunchpadEnrollment.findOne({
      candidateId,
      status: { $in: APPROVED_LAUNCHPAD_STATUSES },
    })
      .select("candidateId enrollmentId totalFee status")
      .lean(),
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

export const getCandidateReferEarnOverview = async (userId) => {
  const candidate = await Candidate.findOne({ userId }).lean();
  if (!candidate) {
    throw new ApiError(404, "Candidate profile not found.");
  }

  const [accountDoc, joinedReferrals] = await Promise.all([
    getCandidateReferralCodeIfEligible(userId, candidate._id),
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

export const updateCandidateReferralBankDetails = async (userId, bankData) => {
  const candidate = await Candidate.findOne({ userId }).lean();
  if (!candidate) {
    throw new ApiError(404, "Candidate profile not found.");
  }

  const accountDoc = await getCandidateReferralCodeIfEligible(
    userId,
    candidate._id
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
