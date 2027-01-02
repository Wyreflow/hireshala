
import mongoose from "mongoose";

export const PRICING_KEYS = Object.freeze({
  INTERNSHIP_PROGRAM: "INTERNSHIP_PROGRAM",
  CAREER_LAUNCHPAD: "CAREER_LAUNCHPAD",
  CAREER_GUIDANCE: "CAREER_GUIDANCE",
  JOB_POSTING: "JOB_POSTING",
  FREE_JOB_POST: "FREE_JOB_POST",
  PAID_JOB_POST: "PAID_JOB_POST",
  PREMIUM_OPPORTUNITY: "PREMIUM_OPPORTUNITY",
  ADMIN_NOTICE_BOARD: "ADMIN_NOTICE_BOARD",
  TOP_ANNOUNCEMENT_STRIP: "TOP_ANNOUNCEMENT_STRIP",
});

const pricingModelSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      enum: Object.values(PRICING_KEYS),
      required: [true, "Pricing model key is required"],
      unique: true,
      index: true,
    },

    name: {
      type: String,
      required: [true, "Pricing model name is required"],
      trim: true,
    },

    description: {
      type: String,
      required: [true, "Pricing model description is required"],
      trim: true,
    },

    // Price must be configured by the admin (actual/regular amount).
    price: {
      type: Number,
      default: null,
      min: 0,
    },

    discountedPrice: {
      type: Number,
      default: null,
      min: 0,
    },

    discountDurationDays: {
      type: Number,
      default: null,
      min: 1,
      validate: {
        validator: (value) =>
          value === null || value === undefined || Number.isInteger(value),
        message: "Discount duration must be a whole number",
      },
    },

    discountExpiresAt: {
      type: Date,
      default: null,
    },

    currency: {
      type: String,
      default: "INR",
      trim: true,
    },

    selectionTimeline: {
      type: Number,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "Selection timeline must be a whole number",
      },
    },

    reapplyCooldownValue: {
      type: Number,
      default: 15,
      min: 0,
      validate: {
        validator: (value) =>
          value === null || value === undefined || Number.isInteger(value),
        message: "Re-apply cooldown value must be a whole number",
      },
    },

    reapplyCooldownUnit: {
      type: String,
      enum: ["DAYS", "HOURS", "MINUTES"],
      default: "DAYS",
    },

    programDuration: {
      type: Number,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "Program duration must be a whole number",
      },
    },
    registrationCharge: {
      type: Number,
      default: 0,
      min: 0,
    },

    candidateWaitlist: {
      type: Number,
      default: 500,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "Candidate waitlist must be a whole number",
      },
    },

    deploymentCommitment: {
      type: Number,
      default: 60,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "Deployment commitment must be a whole number",
      },
    },

    features: {
      type: [
        {
          type: String,
          trim: true,
        },
      ],
      default: [],
    },

    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },

    couponCelebrationEnabled: {
      type: Boolean,
      default: true,
    },

    disabledDescription: {
      type: String,
      trim: true,
      default: "",
    },

    // Recruiter-specific configurations
    jobPostsPerMonth: {
      type: Number,
      default: 5,
    },

    applicationsPerJob: {
      type: Number,
      default: 50,
    },

    postLiveDuration: {
      type: Number,
      default: 30,
    },

    visibilityDuration: {
      type: Number,
      default: 30,
    },

    applicationCapacity: {
      type: String,
      default: "Set a limit",
    },

    // Corporate Launchpad: who can join, and the profiles a candidate can pick.
    candidateType: {
      type: String,
      trim: true,
      maxlength: 200,
    },

    profiles: {
      type: [
        new mongoose.Schema(
          {
            profileName: { type: String, required: true, trim: true, maxlength: 150 },
            locationAndWorkmode: { type: String, trim: true, maxlength: 400, default: "" },
            description: { type: String, trim: true, maxlength: 1500, default: "" },
            // Used by the Internship Profiles page; Launchpad profiles ignore them.
            candidateType: { type: String, enum: ["FRESHER", "EXPERIENCED", "BOTH"], default: "BOTH" },
            isActive: { type: Boolean, default: true },
            createdAt: { type: Date, default: Date.now },
          }
        ),
      ],
      default: undefined,
    },

    // Multi-plan configurations (e.g. Career Support)
    plans: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

const PricingModel = mongoose.model("PricingModel", pricingModelSchema);

export default PricingModel;
