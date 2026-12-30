import mongoose from "mongoose";

/**
 * What an admin did to a recruiter account. The newest entry that has a
 * resultingStatus tells whether the account is active, blocked, blacklisted or
 * deleted, so the recruiter record itself never has to change.
 */
export const ACCESS_ACTIONS = Object.freeze({
  BLOCK: "block",
  UNBLOCK: "unblock",
  BLACKLIST: "blacklist",
  UNBLACKLIST: "unblacklist",
  DELETE: "delete",
  REJECT: "reject",
});

export const ACCESS_STATUS = Object.freeze({
  ACTIVE: "active",
  BLOCKED: "blocked",
  BLACKLISTED: "blacklisted",
  DELETED: "deleted",
});

const recruiterAccessActionSchema = new mongoose.Schema(
  {
    recruiterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Recruiter",
      required: true,
    },

    action: {
      type: String,
      enum: Object.values(ACCESS_ACTIONS),
      required: true,
    },

    // Null for a rejection: it changes verification, not access.
    resultingStatus: {
      type: String,
      enum: [...Object.values(ACCESS_STATUS), null],
      default: null,
    },

    reason: {
      type: String,
      trim: true,
      default: "",
    },

    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    // The emails a deleted account gave up, kept so support can still find the old account.
    releasedEmails: {
      user: { type: String, default: "" },
      personal: { type: String, default: "" },
      company: { type: String, default: "" },
    },

    // Posts hidden while the account is blocked, so unblocking restores exactly those.
    hiddenJobIds: {
      type: [mongoose.Schema.Types.ObjectId],
      default: [],
    },

    hiddenInternshipIds: {
      type: [mongoose.Schema.Types.ObjectId],
      default: [],
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

recruiterAccessActionSchema.index({ recruiterId: 1, createdAt: -1 });
recruiterAccessActionSchema.index({ resultingStatus: 1, recruiterId: 1, createdAt: -1 });

const RecruiterAccessAction = mongoose.model(
  "RecruiterAccessAction",
  recruiterAccessActionSchema
);

export default RecruiterAccessAction;
