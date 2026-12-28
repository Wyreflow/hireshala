import mongoose from "mongoose";
import ApiError from "../../../utils/apiError.util.js";
import {
  CANONICAL_VERSION,
  FORBIDDEN_SECURITY_KEY_PATTERN,
  SECURITY_CATEGORY_VALUES,
  SECURITY_PORTAL_VALUES,
  SECURITY_SEVERITY_VALUES,
} from "../constants/security.constants.js";

const IMMUTABLE_OPS = [
  "updateOne",
  "updateMany",
  "findOneAndUpdate",
  "findByIdAndUpdate",
  "replaceOne",
  "findOneAndReplace",
  "deleteOne",
  "deleteMany",
  "findOneAndDelete",
  "findByIdAndDelete",
];

export const attachAppendOnlyHooks = (schema, modelLabel, errorCode) => {
  const rejectMutation = function () {
    throw new ApiError(
      500,
      `${modelLabel} records are append-only and immutable.`,
      errorCode,
    );
  };

  for (const op of IMMUTABLE_OPS) {
    schema.pre(op, rejectMutation);
  }

  schema.pre("save", function () {
    if (!this.isNew) {
      rejectMutation();
    }
  });
};

const hasForbiddenKeyRecursive = (value, depth = 0) => {
  if (!value || typeof value !== "object" || depth > 4) return false;
  if (Array.isArray(value)) {
    return value.some((item) => hasForbiddenKeyRecursive(item, depth + 1));
  }
  return Object.keys(value).some(
    (key) =>
      key === "__proto__" ||
      key === "constructor" ||
      key === "prototype" ||
      FORBIDDEN_SECURITY_KEY_PATTERN.test(key) ||
      hasForbiddenKeyRecursive(value[key], depth + 1),
  );
};

const securityActorSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    role: { type: String, trim: true, maxlength: 40, default: null },
    portal: { type: String, enum: SECURITY_PORTAL_VALUES, required: true },
    emailMasked: { type: String, trim: true, maxlength: 160, default: null },
    accountRef: { type: String, trim: true, maxlength: 80, default: null },
    isAuthenticated: { type: Boolean, default: false },
  },
  { _id: false, strict: true },
);

const securityRequestSchema = new mongoose.Schema(
  {
    requestId: { type: String, trim: true, maxlength: 80, default: null },
    method: { type: String, trim: true, maxlength: 12, default: null },
    path: { type: String, trim: true, maxlength: 256, default: null },
    statusCode: { type: Number, min: 100, max: 599, default: null },
    ipHash: { type: String, trim: true, maxlength: 128, default: null },
    ipAddress: { type: String, trim: true, maxlength: 64, default: null },
    userAgent: { type: String, trim: true, maxlength: 512, default: null },
    deviceFingerprint: { type: String, trim: true, maxlength: 128, default: null },
    origin: { type: String, trim: true, maxlength: 256, default: null },
  },
  { _id: false, strict: true },
);

const securityResourceSchema = new mongoose.Schema(
  {
    type: { type: String, trim: true, maxlength: 64, default: null },
    id: { type: String, trim: true, maxlength: 128, default: null },
    summary: { type: String, trim: true, maxlength: 256, default: null },
  },
  { _id: false, strict: true },
);

const securityEvidenceSchema = new mongoose.Schema(
  {
    ruleId: { type: String, required: true, trim: true, maxlength: 100 },
    threshold: { type: Number, min: 0, default: null },
    observedCount: { type: Number, min: 0, default: null },
    windowSeconds: { type: Number, min: 0, default: null },
    signals: {
      type: [{ type: String, trim: true, maxlength: 80 }],
      default: [],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length <= 20,
        message: "evidence.signals cannot exceed 20 entries",
      },
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
      validate: {
        validator: (val) =>
          val !== null &&
          typeof val === "object" &&
          !Array.isArray(val) &&
          !hasForbiddenKeyRecursive(val),
        message: "evidence.metadata must be a sanitized object without sensitive keys",
      },
    },
  },
  { _id: false, strict: true },
);

const securityIntegritySchema = new mongoose.Schema(
  {
    prevHash: { type: String, required: true, trim: true, maxlength: 128 },
    eventHash: { type: String, required: true, trim: true, match: /^[a-f0-9]{64}$/ },
    canonicalVersion: { type: Number, required: true, enum: [CANONICAL_VERSION] },
  },
  { _id: false, strict: true },
);

const securityEventSchema = new mongoose.Schema(
  {
    eventId: { type: String, required: true, trim: true, maxlength: 80 },
    partitionKey: {
      type: String,
      required: true,
      trim: true,
      match: /^\d{4}-(0[1-9]|1[0-2])$/,
    },
    sequence: { type: Number, required: true, min: 1 },
    incidentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SecurityIncident",
      default: null,
    },
    dedupKey: { type: String, trim: true, maxlength: 128, default: null },
    category: { type: String, required: true, enum: SECURITY_CATEGORY_VALUES },
    subcategory: { type: String, trim: true, maxlength: 80, default: null },
    eventType: {
      type: String,
      required: true,
      trim: true,
      match: /^[A-Z0-9_]{3,80}$/,
    },
    severity: { type: String, required: true, enum: SECURITY_SEVERITY_VALUES },
    riskScore: { type: Number, required: true, min: 0, max: 100, default: 0 },
    actor: { type: securityActorSchema, required: true },
    request: { type: securityRequestSchema, default: () => ({}) },
    resource: { type: securityResourceSchema, default: () => ({}) },
    evidence: { type: securityEvidenceSchema, required: true },
    integrity: { type: securityIntegritySchema, required: true },
    occurredAt: { type: Date, required: true },
    retentionExpiresAt: { type: Date, required: true },
  },
  {
    collection: "security_events",
    strict: "throw",
    timestamps: { createdAt: true, updatedAt: false },
  },
);

securityEventSchema.index({ partitionKey: 1, sequence: 1 }, { unique: true });
securityEventSchema.index({ eventId: 1 }, { unique: true });
securityEventSchema.index({ "integrity.eventHash": 1 }, { unique: true });
securityEventSchema.index({ "actor.portal": 1, occurredAt: -1 });
securityEventSchema.index({ severity: 1, category: 1, occurredAt: -1 });
securityEventSchema.index({ eventType: 1, occurredAt: -1 });
securityEventSchema.index({ "actor.userId": 1, occurredAt: -1 });
securityEventSchema.index({ "request.ipHash": 1, occurredAt: -1 });
securityEventSchema.index({ incidentId: 1, occurredAt: -1 });
securityEventSchema.index({ retentionExpiresAt: 1 });

attachAppendOnlyHooks(securityEventSchema, "SecurityEvent", "SECURITY_EVENT_IMMUTABLE");

const SecurityEvent =
  mongoose.models.SecurityEvent || mongoose.model("SecurityEvent", securityEventSchema);

export default SecurityEvent;
