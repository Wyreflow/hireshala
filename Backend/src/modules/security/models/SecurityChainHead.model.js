import mongoose from "mongoose";
import { GENESIS_HASH } from "../constants/security.constants.js";

const securityChainHeadSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      required: true,
      trim: true,
      match: /^\d{4}-(0[1-9]|1[0-2])$/,
    },
    lastSeq: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    lastHash: {
      type: String,
      required: true,
      trim: true,
      default: GENESIS_HASH,
    },
  },
  {
    collection: "security_chain_heads",
    strict: "throw",
    timestamps: { createdAt: true, updatedAt: true },
  },
);

const SecurityChainHead =
  mongoose.models.SecurityChainHead ||
  mongoose.model("SecurityChainHead", securityChainHeadSchema);

export default SecurityChainHead;
