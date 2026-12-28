import mongoose from "mongoose";
import { CHECKPOINT_VERSION, GENESIS_HASH } from "../constants/security.constants.js";
import { attachAppendOnlyHooks } from "./SecurityEvent.model.js";

const externalAnchorSchema = new mongoose.Schema(
  {
    configured: { type: Boolean, required: true, default: false },
    anchored: { type: Boolean, required: true, default: false },
    status: {
      type: String,
      enum: ["NOT_CONFIGURED", "ANCHORED", "FAILED"],
      default: "NOT_CONFIGURED",
    },
    sinkType: { type: String, trim: true, maxlength: 64, default: "NONE" },
    anchorRef: { type: String, trim: true, maxlength: 256, default: null },
    anchoredAt: { type: Date, default: null },
    errorMessage: { type: String, trim: true, maxlength: 256, default: null },
  },
  { _id: false, strict: true },
);

const securityCheckpointSchema = new mongoose.Schema(
  {
    checkpointId: { type: String, required: true, trim: true, maxlength: 80 },
    checkpointVersion: { type: Number, required: true, enum: [CHECKPOINT_VERSION] },
    partitionKey: {
      type: String,
      required: true,
      trim: true,
      match: /^\d{4}-(0[1-9]|1[0-2])$/,
    },
    fromSeq: { type: Number, required: true, min: 1 },
    toSeq: { type: Number, required: true, min: 1 },
    eventCount: { type: Number, required: true, min: 1 },
    headHash: { type: String, required: true, trim: true, match: /^[a-f0-9]{64}$/ },
    prevCheckpointHash: { type: String, required: true, trim: true, default: GENESIS_HASH },
    hmacSignature: { type: String, required: true, trim: true, match: /^[a-f0-9]{64}$/ },
    externalAnchor: { type: externalAnchorSchema, default: () => ({}) },
    createdAt: { type: Date, required: true, default: () => new Date() },
  },
  {
    collection: "security_checkpoints",
    strict: "throw",
    timestamps: false,
  },
);

securityCheckpointSchema.index({ checkpointId: 1 }, { unique: true });
securityCheckpointSchema.index({ partitionKey: 1, toSeq: -1 });
securityCheckpointSchema.index({ partitionKey: 1, fromSeq: 1, toSeq: 1 }, { unique: true });

attachAppendOnlyHooks(
  securityCheckpointSchema,
  "SecurityCheckpoint",
  "SECURITY_CHECKPOINT_IMMUTABLE",
);

const SecurityCheckpoint =
  mongoose.models.SecurityCheckpoint ||
  mongoose.model("SecurityCheckpoint", securityCheckpointSchema);

export default SecurityCheckpoint;
