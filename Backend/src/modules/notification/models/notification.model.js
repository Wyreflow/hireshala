import mongoose from "mongoose";

export const NOTIFICATION_TYPES = Object.freeze({
  WELCOME: "WELCOME",
  APPLICATION_SUBMITTED: "APPLICATION_SUBMITTED",
  APPLICATION_SHORTLISTED: "APPLICATION_SHORTLISTED",
  INTERVIEW_SCHEDULED: "INTERVIEW_SCHEDULED",
  INTERVIEW_RESCHEDULED: "INTERVIEW_RESCHEDULED",
  INTERVIEW_CANCELLED: "INTERVIEW_CANCELLED",
  OFFER_RECEIVED: "OFFER_RECEIVED",
  OFFER_ACCEPTED: "OFFER_ACCEPTED",
  OFFER_REJECTED: "OFFER_REJECTED",
  NEW_CANDIDATE_APPLIED: "NEW_CANDIDATE_APPLIED",
  CANDIDATE_ACCEPTED_INTERVIEW: "CANDIDATE_ACCEPTED_INTERVIEW",
  CANDIDATE_DECLINED_INTERVIEW: "CANDIDATE_DECLINED_INTERVIEW",
  PASSWORD_UPDATED: "PASSWORD_UPDATED",
  PROFILE_VIEWED: "PROFILE_VIEWED",
  JOB_MATCH_FOUND: "JOB_MATCH_FOUND",
  OPPORTUNITY_MATCH_FOUND: "OPPORTUNITY_MATCH_FOUND",
  ADDITIONAL_INFORMATION_REQUESTED: "ADDITIONAL_INFORMATION_REQUESTED",
  ACCOUNT_STATUS_UPDATED: "ACCOUNT_STATUS_UPDATED",
  OPPORTUNITY_DELETED: "OPPORTUNITY_DELETED",
  OPPORTUNITY_REJECTED: "OPPORTUNITY_REJECTED",
  OPPORTUNITY_APPROVED: "OPPORTUNITY_APPROVED",
  OPPORTUNITY_RECHECK: "OPPORTUNITY_RECHECK",
  OPPORTUNITY_POSTED: "OPPORTUNITY_POSTED",
  LAUNCHPAD_APPROVED: "LAUNCHPAD_APPROVED",
  LAUNCHPAD_REJECTED: "LAUNCHPAD_REJECTED",
  LAUNCHPAD_STATUS_UPDATED: "LAUNCHPAD_STATUS_UPDATED",
});

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Notification recipient is required"],
      index: true,
    },

    title: {
      type: String,
      required: [true, "Notification title is required"],
      trim: true,
      maxlength: 120,
    },

    message: {
      type: String,
      required: [true, "Notification message is required"],
      trim: true,
      maxlength: 500,
    },

    type: {
      type: String,
      enum: Object.values(NOTIFICATION_TYPES),
      required: [true, "Notification type is required"],
      index: true,
    },

    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },

    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: undefined,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

notificationSchema.index({ recipient: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, isRead: 1 });

const Notification = mongoose.model("Notification", notificationSchema);

export default Notification;
