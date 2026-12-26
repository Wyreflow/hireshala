import mongoose from "mongoose";

export const PORTAL_TYPES = Object.freeze({
  STUDENT: "student",
  RECRUITER: "recruiter",
});

const loginEventSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    portal: {
      type: String,
      enum: Object.values(PORTAL_TYPES),
      required: true,
    },
    role: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    loggedInAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
  },
  {
    versionKey: false,
  }
);

loginEventSchema.index({ loggedInAt: 1, portal: 1, userId: 1 });

const LoginEvent =
  mongoose.models.LoginEvent ||
  mongoose.model("LoginEvent", loginEventSchema);

export default LoginEvent;
