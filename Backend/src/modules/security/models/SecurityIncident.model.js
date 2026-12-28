import mongoose from "mongoose";
import {
  INCIDENT_SOURCES,
  INCIDENT_SOURCE_VALUES,
  INCIDENT_STATUSES,
  INCIDENT_STATUS_VALUES,
  RISK_LEVELS,
  RISK_LEVEL_VALUES,
  SECURITY_CATEGORY_VALUES,
  SECURITY_PORTAL_VALUES,
  SECURITY_SEVERITY_VALUES,
} from "../constants/security.constants.js";

const riskScopesSchema = new mongoose.Schema(
  {
    actorKey: { type: String, trim: true, maxlength: 128, default: null },
    ipKey: { type: String, trim: true, maxlength: 128, default: null },
    resourceKey: { type: String, trim: true, maxlength: 128, default: null },
    sessionKey: { type: String, trim: true, maxlength: 128, default: null },
    actorIpKey: { type: String, trim: true, maxlength: 128, default: null },
  },
  { _id: false, strict: true },
);

const securityIncidentSchema = new mongoose.Schema(
  {
    dedupKey: { type: String, required: true, trim: true, maxlength: 128 },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    category: { type: String, required: true, enum: SECURITY_CATEGORY_VALUES },
    eventType: {
      type: String,
      required: true,
      trim: true,
      match: /^[A-Z0-9_]{3,80}$/,
    },
    severity: { type: String, required: true, enum: SECURITY_SEVERITY_VALUES },
    portal: { type: String, required: true, enum: SECURITY_PORTAL_VALUES },
    status: {
      type: String,
      required: true,
      enum: INCIDENT_STATUS_VALUES,
      default: INCIDENT_STATUSES.OPEN,
    },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    actorUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    primaryIpHash: { type: String, trim: true, maxlength: 128, default: null },
    maxRiskScore: { type: Number, required: true, min: 0, max: 100, default: 0 },
    currentRiskScore: { type: Number, required: true, min: 0, max: 100, default: 0 },
    riskLevel: {
      type: String,
      required: true,
      enum: RISK_LEVEL_VALUES,
      default: RISK_LEVELS.LOW,
    },
    incidentSource: {
      type: String,
      required: true,
      enum: INCIDENT_SOURCE_VALUES,
      default: INCIDENT_SOURCES.EVENT_THRESHOLD,
    },
    contributingSignals: {
      type: [{ type: String, trim: true, maxlength: 100 }],
      default: [],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length <= 30,
        message: "contributingSignals cannot exceed 30 entries",
      },
    },
    correlationPatterns: {
      type: [{ type: String, trim: true, maxlength: 80 }],
      default: [],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length <= 15,
        message: "correlationPatterns cannot exceed 15 entries",
      },
    },
    scoringWindowSeconds: { type: Number, min: 0, default: null },
    riskScopes: { type: riskScopesSchema, default: () => ({}) },
    escalatedAt: { type: Date, default: null },
    reEscalatedAt: { type: Date, default: null },
    reEscalationCount: { type: Number, required: true, min: 0, default: 0 },
    lastEvaluatedAt: { type: Date, default: null },
    eventCount: { type: Number, required: true, min: 1, default: 1 },
    firstSeenAt: { type: Date, required: true },
    lastSeenAt: { type: Date, required: true },
    legalHold: { type: Boolean, required: true, default: false },
    legalHoldReason: { type: String, trim: true, maxlength: 500, default: null },
    legalHoldUpdatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    legalHoldUpdatedAt: { type: Date, default: null },
    resolvedAt: { type: Date, default: null },
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  {
    collection: "security_incidents",
    strict: "throw",
    timestamps: true,
  },
);

securityIncidentSchema.index({ dedupKey: 1 }, { unique: true });
securityIncidentSchema.index({ status: 1, severity: 1, lastSeenAt: -1 });
securityIncidentSchema.index({ portal: 1, status: 1, lastSeenAt: -1 });
securityIncidentSchema.index({ assignedTo: 1, status: 1 });
securityIncidentSchema.index({ legalHold: 1, status: 1 });
securityIncidentSchema.index({ incidentSource: 1, riskLevel: 1, lastSeenAt: -1 });
securityIncidentSchema.index({ actorUserId: 1, status: 1, lastSeenAt: -1 });

const SecurityIncident =
  mongoose.models.SecurityIncident ||
  mongoose.model("SecurityIncident", securityIncidentSchema);

export default SecurityIncident;
