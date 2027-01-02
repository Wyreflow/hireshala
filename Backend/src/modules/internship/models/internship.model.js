import mongoose from "mongoose";
import { isDeadlinePassed } from "../../../helpers/opportunityExpiry.helper.js";

export const INTERNSHIP_WORK_MODES = Object.freeze({
  ONSITE: "ONSITE",
  HYBRID: "HYBRID",
  REMOTE: "REMOTE",
});

export const INTERNSHIP_POSTED_BY_TYPES = Object.freeze({
  MANAGED_BY_HIRESHALA: "MANAGED_BY_HIRESHALA",
  POSTED_DIRECTLY_BY_COMPANY: "POSTED_DIRECTLY_BY_COMPANY",
});

export const INTERNSHIP_STATUS = Object.freeze({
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

// Drafts may be saved incomplete. Every other status needs the full listing.
const requiredUnlessDraft = (message) => [
  function () {
    return this.status !== INTERNSHIP_STATUS.DRAFT;
  },
  message,
];

const internshipSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Internship title is required"],
      trim: true,
      maxlength: 120,
      index: true,
    },

    internshipId: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
    },

    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: [true, "Company id is required"],
      index: true,
    },

    recruiterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Recruiter",
      required: [true, "Recruiter id is required"],
      index: true,
    },

    postedByType: {
      type: String,
      enum: Object.values(INTERNSHIP_POSTED_BY_TYPES),
      default: INTERNSHIP_POSTED_BY_TYPES.POSTED_DIRECTLY_BY_COMPANY,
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
          const allowed = Object.values(INTERNSHIP_WORK_MODES);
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
      enum: Object.values(INTERNSHIP_WORK_MODES),
      default: [],
      index: true,
    },

    numberOfOpenings: {
      type: Number,
      required: requiredUnlessDraft("Number of openings is required"),
      min: 1,
    },

    internshipDuration: {
      type: String,
      required: requiredUnlessDraft("Internship duration is required"),
      trim: true,
      maxlength: 50,
    },

    department: {
      type: String,
      required: requiredUnlessDraft("Department is required"),
      trim: true,
      maxlength: 100,
    },

    category: {
      type: String,
      required: requiredUnlessDraft("Category is required"),
      trim: true,
      maxlength: 100,
    },

    location: {
      type: String,
      required: requiredUnlessDraft("Location is required"),
      trim: true,
      maxlength: 250,
    },

    applicationDeadline: {
      type: Date,
      required: requiredUnlessDraft("Application deadline is required"),
    },

    aboutRole: {
      type: String,
      required: requiredUnlessDraft("About role is required"),
      trim: true,
      maxlength: 4000,
    },

    rolesAndResponsibilities: {
      type: String,
      required: requiredUnlessDraft("Roles and responsibilities are required"),
      trim: true,
      maxlength: 4000,
    },

    requirements: {
      type: String,
      required: requiredUnlessDraft("Requirements are required"),
      trim: true,
      maxlength: 4000,
    },

    preferredQualification: {
      type: String,
      required: false,
      default: "",
      trim: true,
      maxlength: 4000,
    },

    eligibility: {
      type: String,
      required: requiredUnlessDraft("Eligibility is required"),
      trim: true,
      maxlength: 4000,
    },

    additionalInfo: {
      type: String,
      trim: true,
      default: "",
      maxlength: 4000,
    },

    skills: {
      type: [String],
      default: [],
    },

    internshipType: {
      type: String,
      required: requiredUnlessDraft("Internship type is required"),
      trim: true,
      maxlength: 50,
    },

    stipend: {
      min: {
        type: Number,
        default: 0,
      },
      max: {
        type: Number,
        default: 0,
      },
    },

    perks: {
      type: [String],
      default: [],
    },

    additionalPerks: {
      type: String,
      trim: true,
      default: "",
      maxlength: 1000,
    },

    // Legacy field kept for old rows. New rows always store upper case; the
    // server decides the plan, never the client.
    postingPlan: {
      type: String,
      enum: ["FREE", "PREMIUM", "free", "premium"],
      default: "FREE",
      set: (value) => (typeof value === "string" ? value.toUpperCase() : value),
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

    status: {
      type: String,
      enum: Object.values(INTERNSHIP_STATUS),
      default: INTERNSHIP_STATUS.DRAFT,
      index: true,
    },

    deletionReason: {
      type: String,
      trim: true,
      maxlength: 500,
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
      maxlength: 500,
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
      maxlength: 500,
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

    publishedAt: {
      type: Date,
      default: null,
    },

    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },

    // Set by admins (pinned for the home page). Never accepted from recruiters.
    isFeatured: {
      type: Boolean,
      default: false,
      index: true,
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

    applicationCount: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

internshipSchema.index({ isActive: 1, createdAt: -1 });

// Public list: filter on status/isActive/deadline, newest first, stable on _id.
internshipSchema.index({
  status: 1,
  isActive: 1,
  applicationDeadline: 1,
  createdAt: -1,
  _id: -1,
});

// Recruiter dashboard / list and company page.
internshipSchema.index({ recruiterId: 1, status: 1, createdAt: -1 });
internshipSchema.index({ companyId: 1, status: 1, createdAt: -1 });

internshipSchema.index({
  title: "text",
  department: "text",
  category: "text",
  location: "text",
});

internshipSchema.virtual("isExpired").get(function () {
  return (
    this.status === INTERNSHIP_STATUS.EXPIRED ||
    isDeadlinePassed(this.applicationDeadline)
  );
});

const Internship = mongoose.model("Internship", internshipSchema);

export default Internship;
