import mongoose from "mongoose";

export const Status = Object.freeze({
  UPCOMING: "UPCOMING",
  MISSED: "MISSED",
  COMPLETED: "COMPLETED",
  CANCELLED: "CANCELLED",
  RESCHEDULED: "RESCHEDULED",
});

const interviewSchema = new mongoose.Schema(
  {
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Application",
      required: true,
      index: true,
    },
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Job",
      required: false,
      default: null,
    },
    internshipId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Internship",
      required: false,
      default: null,
    },
    recruiterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    scheduledAt: {
      type: Date,
      required: true,
    },
    interviewType: {
      type: String,
      enum: ["PHONE", "VIDEO", "ONSITE", "TECHNICAL", "HR"],
      default: "VIDEO",
    },
    durationMinutes: {
      type: Number,
      min: 10,
      max: 240,
      default: 30,
    },
    meetingLink: {
      type: String,
      default: null,
    },
    location: {
      type: String,
      default: null,
    },
    notes: {
      type: String,
      default: null,
    },
    timezone: {
      type: String,
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    rescheduledAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: Object.values(Status),
      default: Status.UPCOMING,
    },
  },
  { timestamps: true },
);

// 🛡️ PRE-SAVE HOOK: Enforce data integrity rules
interviewSchema.pre("save", function () {
  const hasJob = Boolean(this.jobId);
  const hasInternship = Boolean(this.internshipId);

  // Rule 1: At least one must be provided
  if (!hasJob && !hasInternship) {
    throw new Error(
      "An interview must be linked to either a jobId or an internshipId.",
    );
  }

  // Rule 2: Cannot have both at the same time
  if (hasJob && hasInternship) {
    throw new Error(
      "An interview cannot have both a jobId and an internshipId simultaneously.",
    );
  }
});

interviewSchema.index({ recruiterId: 1, status: 1, scheduledAt: 1 });
interviewSchema.index({ jobId: 1, status: 1 });
interviewSchema.index({ internshipId: 1, status: 1 });

export const Interview = mongoose.model("Interview", interviewSchema);
export default Interview;
