import mongoose from "mongoose";

export const DEFAULT_DEPLOYMENT_COMMITMENT_DAYS = 60;

export const LAUNCHPAD_TIME_CYCLE_MODES = Object.freeze({
  LEGACY: "LEGACY",
  SNAPSHOT: "SNAPSHOT",
});

/**
 * Parse a positive integer commitment duration in days; returns null otherwise.
 */
export const parseValidCommitmentDays = (value) => {
  if (
    value === null ||
    value === undefined ||
    value === "" ||
    typeof value === "boolean"
  ) {
    return null;
  }
  const numeric = Number(value);
  return Number.isInteger(numeric) && numeric >= 1 ? numeric : null;
};

/**
 * Resolve the commitment duration snapshot from a pricing config record.
 */
export const resolveLaunchpadCommitmentDays = (pricing) =>
  parseValidCommitmentDays(pricing?.deploymentCommitment) ??
  DEFAULT_DEPLOYMENT_COMMITMENT_DAYS;

/**
 * Resolve the canonical registration start date: Payment.paymentDate || LaunchpadEnrollment.createdAt.
 */
export const resolveLaunchpadRegistrationStartDate = ({
  paymentDate,
  createdAt,
} = {}) => {
  if (paymentDate) {
    const parsedPaymentDate = new Date(paymentDate);
    if (!Number.isNaN(parsedPaymentDate.getTime())) {
      return parsedPaymentDate;
    }
  }
  if (createdAt) {
    const parsedCreatedAt = new Date(createdAt);
    if (!Number.isNaN(parsedCreatedAt.getTime())) {
      return parsedCreatedAt;
    }
  }
  return new Date();
};

const launchpadPaymentEntrySchema = new mongoose.Schema(
  {
    date: {
      type: Date,
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 1,
    },
    mode: {
      type: String,
      required: true,
      trim: true,
    },
    account: {
      type: String,
      trim: true,
      default: "",
    },
    verification: {
      type: String,
      trim: true,
      default: "Verified — Receipt confirmed",
    },
    reference: {
      type: String,
      trim: true,
      default: "",
    },
    remarks: {
      type: String,
      trim: true,
      default: "",
    },
    recordedBy: {
      type: String,
      trim: true,
      default: "Admin",
    },
    isOffline: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

const launchpadEnrollmentSchema = new mongoose.Schema(
  {
    enrollmentId: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
    },

    candidateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Candidate",
      required: true,
      index: true,
    },

    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CorporateLaunchpadApplication",
      required: true,
      unique: true,
      index: true,
    },

    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "IndustryPartner",
      default: null,
      index: true,
    },

    status: {
      type: String,
      enum: [
        "PENDING",
        "ONGOING",
        "COMPLETED",
        "ONBOARDED",
        "CLOSED",
        "REJECTED",
        "REFUND",
      ],
      default: "PENDING",
      index: true,
    },

    totalFee: {
      type: Number,
      default: 120000,
      min: 0,
    },

    rejectionReason: {
      type: String,
      trim: true,
      default: "",
    },

    payments: {
      type: [launchpadPaymentEntrySchema],
      default: [],
    },

    startDate: {
      type: Date,
      default: null,
    },

    completedAt: {
      type: Date,
      default: null,
    },

    onboardedAt: {
      type: Date,
      default: null,
    },

    onboardingStartDate: {
      type: Date,
      default: null,
    },

    onboardingEndDate: {
      type: Date,
      default: null,
    },

    onboardingCompanyName: {
      type: String,
      trim: true,
      maxlength: 150,
      default: "",
    },

    rejectedAt: {
      type: Date,
      default: null,
    },

    refundedAt: {
      type: Date,
      default: null,
    },

    closedAt: {
      type: Date,
      default: null,
    },

    deploymentCommitmentDays: {
      type: Number,
      min: 1,
      default: null,
      validate: {
        validator: (value) =>
          value === null || parseValidCommitmentDays(value) !== null,
        message: "Deployment commitment days must be a whole number",
      },
    },

    registrationStartDate: {
      type: Date,
      default: null,
    },

    timeCycleMode: {
      type: String,
      enum: [...Object.values(LAUNCHPAD_TIME_CYCLE_MODES), null],
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

const LaunchpadEnrollment = mongoose.model(
  "LaunchpadEnrollment",
  launchpadEnrollmentSchema
);

export default LaunchpadEnrollment;