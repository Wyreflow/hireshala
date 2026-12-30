import mongoose from "mongoose";

export const PAYMENT_MODULES = Object.freeze({
  CAREER_GUIDANCE: "CareerGuidance",
  CORPORATE_LAUNCHPAD: "CorporateLaunchpad",
  INTERNSHIP_PROGRAM: "InternshipProgram",
  RECRUITER_POSTING: "RecruiterPosting",
  // Application fee paid by a candidate to apply to a Managed (Premium) job or internship.
  // The value is the Mongoose model name, so refPath can populate referenceId.
  JOB: "Job",
  INTERNSHIP: "Internship",
  PREMIUM_OPPORTUNITY: "PremiumOpportunity",
});

export const PAYMENT_STATUSES = Object.freeze({
  PENDING: "PENDING",
  SUCCESS: "SUCCESS",
  FAILED: "FAILED",
});

const paymentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: false,
      default: null,
      index: true,
    },
    moduleType: {
      type: String,
      required: true,
      enum: Object.values(PAYMENT_MODULES),
      index: true,
    },
    referenceId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      refPath: "moduleType",
    },
    amount: {
      type: Number,
      required: true,
    },
    currency: {
      type: String,
      default: "INR",
    },
    paymentStatus: {
      type: String,
      enum: Object.values(PAYMENT_STATUSES),
      default: PAYMENT_STATUSES.PENDING,
      index: true,
    },
    razorpayOrderId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    razorpayPaymentId: {
      type: String,
      default: null,
    },
    razorpaySignature: {
      type: String,
      default: null,
    },
    paymentDate: {
      type: Date,
      default: null,
    },
    transactionMode: {
      type: String,
      default: null,
    },
    uniqueId: {
      type: String,
    },
    transactionId: {
      type: String,
    },
    payerName: {
      type: String,
      default: null,
    },
    payerEmail: {
      type: String,
      default: null,
    },
    payerMobile: {
      type: String,
      default: null,
    },
    enrollmentType: {
      type: String,
      default: null,
    },
    // Corporate Launchpad and Internship Program: what the candidate chose in the
    // registration form.
    selectedProfile: {
      type: String,
      trim: true,
      maxlength: 150,
      default: null,
    },
    selectedCandidateType: {
      type: String,
      trim: true,
      maxlength: 50,
      default: null,
    },
    selectedQualification: {
      type: String,
      trim: true,
      maxlength: 100,
      default: null,
    },
    selectedCareerDomain: {
      type: String,
      trim: true,
      maxlength: 150,
      default: null,
    },
    selectedJoiningAvailability: {
      type: String,
      trim: true,
      maxlength: 100,
      default: null,
    },
    couponCode: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: 40,
      default: null,
    },
    discountAmount: {
      type: Number,
      min: 0,
      default: 0,
    },
    originalAmount: {
      type: Number,
      min: 0,
      default: null,
    },
    couponRedeemed: {
      type: Boolean,
      default: false,
    },
    brokerCommissionEarned: {
      type: Number,
      min: 0,
      default: 0,
    },
    brokerCommissionGranted: {
      type: Boolean,
      default: false,
    },
    referralCode: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: 40,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

paymentSchema.index(
  { uniqueId: 1 },
  { unique: true, partialFilterExpression: { uniqueId: { $type: "string" } } }
);

paymentSchema.index(
  { transactionId: 1 },
  { unique: true, partialFilterExpression: { transactionId: { $type: "string" } } }
);
paymentSchema.index({ paymentStatus: 1, moduleType: 1, paymentDate: -1, createdAt: -1 });
paymentSchema.index(
  { paymentStatus: 1, couponCode: 1, paymentDate: -1 },
  { partialFilterExpression: { couponCode: { $type: "string" } } }
);
paymentSchema.index(
  { referralCode: 1, paymentStatus: 1, moduleType: 1 },
  { partialFilterExpression: { referralCode: { $type: "string" } } }
);

export default mongoose.model("Payment", paymentSchema);