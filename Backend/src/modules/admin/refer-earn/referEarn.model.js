import mongoose from "mongoose";

export const REFERRAL_PROGRAMS = Object.freeze({
  INTERNSHIP_PROGRAM: "Internship Program",
  CORPORATE_LAUNCHPAD: "Corporate Launchpad",
});

export const REFERRAL_COMMISSION_TYPES = Object.freeze({
  FIXED: "Fixed",
  PERCENTAGE: "Percentage",
});

export const REFERRAL_ACCOUNT_STATUSES = Object.freeze({
  ACTIVE: "Active",
  INACTIVE: "Inactive",
});

export const REFERRAL_RECORD_STATUSES = Object.freeze({
  PENDING_FULL_PAYMENT: "Pending Full Payment",
  APPROVED: "Approved",
  VOIDED: "Voided",
});

export const BANK_VERIFICATION_STATUSES = Object.freeze([
  "Not Submitted",
  "Not Verified",
  "Verified",
  "Rejected",
]);

const referralSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: "default_referral_settings",
    },
    commissionType: {
      type: String,
      enum: Object.values(REFERRAL_COMMISSION_TYPES),
      default: REFERRAL_COMMISSION_TYPES.FIXED,
      required: true,
    },
    commissionValue: {
      type: Number,
      default: 1000,
      min: 0.01,
      required: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

export const ReferralSettings =
  mongoose.models.ReferralSettings ||
  mongoose.model("ReferralSettings", referralSettingsSchema);

const referralBankSchema = new mongoose.Schema(
  {
    holder: { type: String, trim: true, default: "" },
    name: { type: String, trim: true, default: "" },
    account: { type: String, trim: true, default: "" },
    ifsc: { type: String, trim: true, uppercase: true, default: "" },
    branch: { type: String, trim: true, default: "" },
    status: {
      type: String,
      enum: BANK_VERIFICATION_STATUSES,
      default: "Not Submitted",
    },
  },
  { _id: false }
);

const referralPayoutSchema = new mongoose.Schema(
  {
    amount: { type: Number, required: true, min: 0.01 },
    date: { type: String, required: true, trim: true },
    transaction: { type: String, required: true, trim: true, maxlength: 120 },
    remark: { type: String, trim: true, default: "", maxlength: 300 },
    recordedBy: { type: String, trim: true, default: "Admin" },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const referralAccountSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    candidateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Candidate",
      required: true,
      index: true,
    },
    hireshalaId: {
      type: String,
      trim: true,
      default: "",
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      trim: true,
      default: "",
    },
    mobile: {
      type: String,
      trim: true,
      default: "",
    },
    program: {
      type: String,
      enum: Object.values(REFERRAL_PROGRAMS),
      required: true,
      index: true,
    },
    enrollmentId: {
      type: String,
      trim: true,
      default: "",
    },
    enrollmentAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    code: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      unique: true,
      index: true,
      maxlength: 40,
    },
    commissionType: {
      type: String,
      enum: Object.values(REFERRAL_COMMISSION_TYPES),
      default: REFERRAL_COMMISSION_TYPES.FIXED,
      required: true,
    },
    commissionValue: {
      type: Number,
      default: 1000,
      min: 0.01,
      required: true,
    },
    status: {
      type: String,
      enum: Object.values(REFERRAL_ACCOUNT_STATUSES),
      default: REFERRAL_ACCOUNT_STATUSES.ACTIVE,
      index: true,
    },
    bank: {
      type: referralBankSchema,
      default: () => ({ status: "Not Submitted" }),
    },
    payouts: {
      type: [referralPayoutSchema],
      default: [],
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

referralAccountSchema.index({ userId: 1, program: 1 }, { unique: true });
referralAccountSchema.index({ candidateId: 1, program: 1 }, { unique: true });
referralAccountSchema.index({ createdAt: -1 });

export const ReferralAccount =
  mongoose.models.ReferralAccount ||
  mongoose.model("ReferralAccount", referralAccountSchema);

const referralRecordSchema = new mongoose.Schema(
  {
    referrerAccountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ReferralAccount",
      required: true,
      index: true,
    },
    referrerUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    referredCandidateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Candidate",
      required: true,
      index: true,
    },
    referredUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    referredName: {
      type: String,
      required: true,
      trim: true,
    },
    referredEmail: {
      type: String,
      trim: true,
      default: "",
    },
    referralCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    program: {
      type: String,
      enum: Object.values(REFERRAL_PROGRAMS),
      required: true,
      index: true,
    },
    paymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Payment",
      default: null,
    },
    enrollmentAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    commissionAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: Object.values(REFERRAL_RECORD_STATUSES),
      default: REFERRAL_RECORD_STATUSES.APPROVED,
      index: true,
    },
    creditedAt: {
      type: Date,
      default: null,
    },
    voidedAt: {
      type: Date,
      default: null,
    },
    voidReason: {
      type: String,
      trim: true,
      default: "",
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

referralRecordSchema.index(
  { referredUserId: 1, program: 1 },
  { unique: true }
);
referralRecordSchema.index({ referrerAccountId: 1, createdAt: -1 });

export const ReferralRecord =
  mongoose.models.ReferralRecord ||
  mongoose.model("ReferralRecord", referralRecordSchema);
