import mongoose from "mongoose";

const ticketSchema = new mongoose.Schema(
  {
    // ==========================================
    // RECRUITER CONNECTION
    // ==========================================
    recruiterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Recruiter",
      required: true,
      index: true,
    },

    customCategory: {
      type: String,
      trim: true,
      maxlength: [100, "Custom category cannot exceed 100 characters"],
      default: "",
    },

    // ==========================================
    // TICKET IDENTIFIER
    // Example: TKT-9204
    // ==========================================
    ticketNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    // ==========================================
    // TICKET CATEGORY
    // ==========================================
    category: {
      type: String,
      enum: [
        "JOB_POSTING",
        "CANDIDATE_APPLICATIONS",
        "CANDIDATE_SCREENING",
        "PROFILE_VERIFICATION",
        "ACCOUNT_LOGIN",
        "PAYMENT_BILLING",
        "OTHER",
      ],
      required: true,
      index: true,
    },

    customCategory: {
      type: String,
      trim: true,
      maxlength: [100, "Custom category cannot exceed 100 characters"],
      default: "",
    },

    // ==========================================
    // TICKET SUBJECT
    // ==========================================
    subject: {
      type: String,
      required: [true, "Ticket subject is required"],
      trim: true,
      minlength: [3, "Subject must be at least 3 characters"],
      maxlength: [150, "Subject cannot exceed 150 characters"],
    },

    // ==========================================
    // DETAILED ISSUE DESCRIPTION
    // ==========================================
    description: {
      type: String,
      required: [true, "Ticket description is required"],
      trim: true,
      minlength: [5, "Description must be at least 5 characters"],
      maxlength: [2000, "Description cannot exceed 2000 characters"],
    },
    message: {
      type: String,
      trim: true,
    },

    // ==========================================
    // TICKET STATUS
    // ==========================================
    status: {
      type: String,
      enum: [
        "OPEN",
        "PENDING",
        "RESOLVED",
        "CLOSED",
      ],
      default: "OPEN",
      index: true,
    },

    resolvedAt: {
      type: Date,
      default: null,
    },
// ==========================================
// TICKET ACTIVITY LOGS
// ==========================================
activityLogs: [
  {
    action: {
      type: String,
      required: true,
      trim: true,
    },

    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },

    performedByRole: {
      type: String,
      enum: [
        "RECRUITER",
        "ADMIN",
      ],
      required: true,
    },

    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
],
// ==========================================
// TICKET REPLIES
// ==========================================
replies: [
  {
    sender: {
      type: mongoose.Schema.Types.ObjectId,
    },
    senderRole: {
      type: String,
      enum: ["ADMIN", "RECRUITER", "USER"],
      default: "ADMIN",
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
],
// ==========================================
// LAST UPDATED BY
// ==========================================
lastUpdatedBy: {
  type: String,
  enum: [
    "RECRUITER",
    "ADMIN",
  ],
},
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

ticketSchema.index({ recruiterId: 1, status: 1, createdAt: -1 });
ticketSchema.index({ recruiterId: 1, createdAt: -1 });

const Ticket = mongoose.model(
  "Ticket",
  ticketSchema
);

export default Ticket;