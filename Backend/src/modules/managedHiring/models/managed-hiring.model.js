import mongoose from "mongoose";

export const MANAGED_HIRING_STATUS = {
  NEW: "NEW",
  CONTACTED: "CONTACTED",
  IN_PROGRESS: "IN_PROGRESS",
  COMPLETED: "COMPLETED",
  CANCELLED: "CANCELLED",
};

export const MANAGED_HIRING_MODELS = Object.freeze({
  PERMANENT_RECRUITMENT: "PERMANENT_RECRUITMENT",
  BULK_HIRING: "BULK_HIRING",
  EXECUTIVE_SEARCH: "EXECUTIVE_SEARCH",
  RPO: "RPO",
});

const managedHiringRequestSchema = new mongoose.Schema(
  {
    company: {
      name: {
        type: String,
        required: true,
        trim: true,
      },
      contactPersonName: {
        type: String,
        required: true,
        trim: true,
      },
      designation: {
        type: String,
        required: true,
        trim: true,
      },
      workEmail: {
        type: String,
        required: true,
        trim: true,
        lowercase: true,
      },
      phone: {
        type: String,
        required: true,
        trim: true,
      },
      website: {
        type: String,
        required: true,
        trim: true,
      },
      address: {
        type: String,
        required: true,
        trim: true,
      },
      country: {
        type: String,
        required: true,
        trim: true,
      },
    },

    hiring: {
      jobRole: {
        type: String,
        required: true,
        trim: true,
      },

      hiringType: {
        type: [{
          type: String,
          enum: ["FULL_TIME", "INTERNSHIP", "CONTRACT", "PART_TIME"],
        }],
        required: true,
        validate: {
          validator: (values) => values.length > 0,
          message: "Select at least one hiring type",
        },
      },

      hiringModel: {
        type: String,
        enum: Object.values(MANAGED_HIRING_MODELS),
      },

      candidateType: {
        type: [{
          type: String,
          enum: ["FRESHER", "EXPERIENCED", "BOTH"],
        }],
        required: true,
        validate: {
          validator: (values) => values.length > 0,
          message: "Select at least one candidate type",
        },
      },

      jobLocation: {
        type: [{
          type: String,
          trim: true,
        }],
        required: true,
        validate: {
          validator: (values) =>
            Array.isArray(values) &&
            values.length > 0 &&
            values.every((value) => typeof value === "string" && value.trim().length > 0),
          message: "Job location is required",
        },
      },

      numberOfOpenings: {
        type: Number,
        required: true,
        min: 1,
        validate: {
          validator: Number.isInteger,
          message: "Number of openings must be an integer",
        },
      },

      experienceRequired: {
        type: String,
        trim: true,
        maxlength: 100,
        default: "",
      },

      salaryRange: {
        type: String,
        required: true,
        trim: true,
      },

      expectedTimeline: {
        type: String,
        enum: [
          "WITHIN_7_DAYS",
          "WITHIN_15_DAYS",
          "WITHIN_30_DAYS",
          "MORE_THAN_30_DAYS",
        ],
        required: true,
      },

      jobDetails: {
        type: String,
        required: true,
        trim: true,
      },
    },

    status: {
      type: String,
      enum: Object.values(MANAGED_HIRING_STATUS),
      default: "NEW",
    },

    resolvedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

managedHiringRequestSchema.index({ status: 1, createdAt: -1 });

const ManagedHiringRequest = mongoose.model(
  "ManagedHiringRequest",
  managedHiringRequestSchema
);

export default ManagedHiringRequest;