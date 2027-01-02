import mongoose from "mongoose";

const refundSchema = new mongoose.Schema(
  {
    requestId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    candidateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Candidate",
      required: true,
      index: true,
    },
    enrollmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "InternshipEnrollment",
      required: true,
      unique: true,
    },
    orderId: {
      type: String,
      required: true,
    },
    programName: {
      type: String,
      required: true,
      default: "Premium Internship Program",
    },
    amount: {
      type: Number,
      required: true,
      default: 8000,
    },
    reason: {
      type: String,
      default: "30 days cycle over",
    },
    status: {
      type: String,
      enum: ["PENDING", "APPROVED", "REJECTED"],
      default: "PENDING",
      index: true,
    },
    requestedOn: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

const Refund = mongoose.model("Refund", refundSchema);
export default Refund;
