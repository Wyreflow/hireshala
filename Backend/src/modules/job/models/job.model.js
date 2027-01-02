import mongoose from "mongoose";
import { isDeadlinePassed } from "../../../helpers/opportunityExpiry.helper.js";

export const JOB_WORK_MODES = Object.freeze({
  REMOTE: "REMOTE",
  HYBRID: "HYBRID",
  WORK_FROM_OFFICE: "WORK_FROM_OFFICE",
});

export const JOB_STATUS = Object.freeze({
  DRAFT: "DRAFT",
  UNDER_REVIEW: "UNDER_REVIEW",
  RECHECK: "RECHECK",
  PUBLISHED: "PUBLISHED",
  REJECTED: "REJECTED",
  CLOSED: "CLOSED",
  EXPIRED: "EXPIRED",
  ON_HOLD: "ON_HOLD",
  PENDING_PAYMENT: "PENDING_PAYMENT",
  DELETED: "DELETED",
});

export const JOB_POSTED_BY_TYPES = Object.freeze({
  MANAGED_BY_HIRESHALA: "MANAGED_BY_HIRESHALA",
  POSTED_DIRECTLY_BY_COMPANY: "POSTED_DIRECTLY_BY_COMPANY",
});

export const EMPLOYMENT_TYPES = Object.freeze({
  FULL_TIME: "FULL_TIME",
  CONTRACT: "CONTRACT",
  PART_TIME: "PART_TIME",
});

// Drafts may be saved incomplete. Every other status needs the full listing.
const requiredUnlessDraft = (message) => [
  function () {
    return this.status !== JOB_STATUS.DRAFT;
  },
  message,
];

const jobSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: [true, "Company id is required"],
    },
    recruiterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Recruiter",
      required: [true, "Recruiter id is required"],
    },
    jobId: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
    },
    employmentType: {
      type: String,
      required: requiredUnlessDraft("Employment type is required"),
      enum: Object.values(EMPLOYMENT_TYPES),
      index: true,
    },
    numberOfOpenings: {
      type: Number,
      min: 0,
      default: 0,
    },
    experience: {
      type: String,
      required: requiredUnlessDraft("Experience is required"),
      trim: true,
      maxlength: 100,
    },
    location: {
      city: {
        type: String,
        required: requiredUnlessDraft("City is required"),
        trim: true,
      },
      state: {
        type: String,
        
      },
      country: {
        type: String,
        default: "India",
        trim: true,
      },
    },
    workMode: {
      type: String,
      required: requiredUnlessDraft("Work mode is required"),
      validate: {
        validator(value) {
          if (value === undefined || value === null || value === "") {
            return true;
          }
          const tokens = String(value)
            .split(",")
            .map((part) => part.trim())
            .filter(Boolean);
          const allowed = Object.values(JOB_WORK_MODES);
          return (
            tokens.length > 0 &&
            tokens.every((token) => allowed.includes(token))
          );
        },
        message: "Invalid work mode",
      },
      index: true,
    },
    workModes: {
      type: [String],
      enum: Object.values(JOB_WORK_MODES),
      default: [],
      index: true,
    },
    applicationEndDate: {
      type: Date,
      default: null,
    },
    aboutTheRole: {
      type: String,
      required: requiredUnlessDraft("About the role is required"),
      trim: true,
      maxlength: 8000,
      index: true,
      default: "",
    },
    roleResponsibilities: {
      type: [String],
      default: [],
    },
    requirements: {
      type: [String],
      default: [],
    },
    preferredQualifications: {
      type: [String],
      default: [],
    },
    eligibility: {
      type: [String],
      default: [],
    },
    additionalInfo: {
      type: String,
      trim: true,
      maxLength: 5000,
      default: "",
    },
    skills: {
      type: [String],
      default: [],
    },
    title: {
      type: String,
      required: [true, "Job title is required"],
      trim: true,
      maxlength: 120,
      index: true,
    },
    package: {
      isNotDisclosed: {
        type: Boolean,
        default: false,
      },
      minCTC: {
        type: Number,
        min: 0,
        default: null,
      },
      maxCTC: {
        type: Number,
        min: 0,
        default: null,
      },
    },
    additionalCompensation: {
      type: String,
      trim: true,
      maxLength: 1000,
      default: "",
    },
    employeeBenefits: {
      type: [String],
      default: [],
    },
    additionalEmployeeBenefits: {
      type: String,
      trim: true,
      maxLength: 5000,
      default: "",
    },
    hiringHighlights: {
      type: [String],
      default: [],
    },
    postedByType: {
      type: String,
      enum: Object.values(JOB_POSTED_BY_TYPES),
      default: JOB_POSTED_BY_TYPES.POSTED_DIRECTLY_BY_COMPANY,
      index: true,
    },
    isManaged: {
      type: Boolean,
      default: false,
      index: true,
    },
    badge: {
      type: String,
      default: "",
    },
    publishedAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: Object.values(JOB_STATUS),
      default: JOB_STATUS.DRAFT,
    },
    deletionReason: {
      type: String,
      trim: true,
      maxLength: 500,
      default: "",
    },
    deletedAt: {
      type: Date,
      default: null,
    },
    deletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
    deletedByRole: {
      type: String,
      enum: ["ADMIN", "RECRUITER", null],
      default: null,
      index: true,
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxLength: 500,
      default: "",
    },
    rejectedAt: {
      type: Date,
      default: null,
    },
    rejectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    recheckReason: {
      type: String,
      trim: true,
      maxLength: 500,
      default: "",
    },
    recheckedAt: {
      type: Date,
      default: null,
    },
    recheckedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    postingPlan: {
      type: String,
      enum: ["FREE", "PREMIUM", "free", "premium"],
      default: "free",
    },
    plan: {
      type: String,
      enum: ["FREE", "PREMIUM"],
      default: "FREE",
    },
    isPaid: {
      type: Boolean,
      default: false,
      index: true,
    },
    paymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Payment",
      default: null,
    },
    paidVisibilityDays: {
      type: Number,
      default: null,
      min: 1,
    },
    paidExpiresAt: {
      type: Date,
      default: null,
    },
    closedAt: {
      type: Date,
      default: null,
    },
    reopenedAt: {
      type: Date,
      default: null,
    },
    // The last automatic email about this record, so a double click cannot send it twice.
    lastEmailEvent: {
      type: new mongoose.Schema({ event: String, at: Date }, { _id: false }),
      default: undefined,
      select: false,
    },
    // The last date the "closing soon" email was about, not when it was sent.
    expiryReminderSentFor: {
      type: Date,
      default: null,
      select: false,
    },
    // The last date the "post has closed" email was about, not when it was sent.
    closedEmailSentFor: {
      type: Date,
      default: null,
      select: false,
    },
    reopenHistory: {
      type: [
        new mongoose.Schema(
          {
            closedAt: { type: Date, default: null },
            reopenedAt: { type: Date, required: true },
            reopenedByRole: { type: String, enum: ["RECRUITER", "ADMIN"], required: true },
            reopenedById: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
            previousDeadline: { type: Date, default: null },
            newDeadline: { type: Date, default: null },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    contactEmail: {
      type: String,
      trim: true,
      default: "",
    },
    applicationInstructions: {
      type: String,
      trim: true,
      default: "",
    },
    views: {
      type: Number,
      default: 0,
      min: 0,
    },
    uniqueViews: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

jobSchema.index({
  title: "text",
  "location.city": "text",
  "location.state": "text",
});

jobSchema.index({ workMode: 1, status: 1, createdAt: -1 });
jobSchema.index({ status: 1, applicationEndDate: 1, createdAt: -1, _id: -1 });
jobSchema.index({ recruiterId: 1, status: 1, createdAt: -1 });
jobSchema.index({ companyId: 1, status: 1, createdAt: -1 });

jobSchema.virtual("isExpired").get(function () {
  return this.status === JOB_STATUS.EXPIRED || isDeadlinePassed(this.applicationEndDate);
});

const Job = mongoose.model("Job", jobSchema);

export default Job;