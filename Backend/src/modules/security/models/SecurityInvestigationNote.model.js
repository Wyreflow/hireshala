import mongoose from "mongoose";
import {
  INCIDENT_STATUS_VALUES,
  INVESTIGATION_NOTE_ACTION_VALUES,
} from "../constants/security.constants.js";
import { attachAppendOnlyHooks } from "./SecurityEvent.model.js";

const containmentReferenceSchema = new mongoose.Schema(
  {
    action: { type: String, required: true, trim: true, maxlength: 64 },
    targetType: { type: String, required: true, trim: true, maxlength: 40 },
    targetId: { type: String, required: true, trim: true, maxlength: 128 },
    expiresAt: { type: Date, default: null },
  },
  { _id: false, strict: true },
);

const securityInvestigationNoteSchema = new mongoose.Schema(
  {
    noteId: { type: String, required: true, trim: true, maxlength: 80 },
    incidentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SecurityIncident",
      required: true,
    },
    eventId: { type: String, trim: true, maxlength: 80, default: null },
    actionType: { type: String, required: true, enum: INVESTIGATION_NOTE_ACTION_VALUES },
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    authorRole: { type: String, trim: true, maxlength: 40, default: "system" },
    previousStatus: {
      type: String,
      enum: [...INCIDENT_STATUS_VALUES, null],
      default: null,
    },
    nextStatus: {
      type: String,
      enum: [...INCIDENT_STATUS_VALUES, null],
      default: null,
    },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    legalHold: { type: Boolean, default: null },
    containmentRef: { type: containmentReferenceSchema, default: null },
    note: { type: String, required: true, trim: true, maxlength: 2000 },
  },
  {
    collection: "security_investigation_notes",
    strict: "throw",
    timestamps: { createdAt: true, updatedAt: false },
  },
);

securityInvestigationNoteSchema.index({ noteId: 1 }, { unique: true });
securityInvestigationNoteSchema.index({ incidentId: 1, createdAt: 1 });
securityInvestigationNoteSchema.index({ eventId: 1, createdAt: 1 });

attachAppendOnlyHooks(
  securityInvestigationNoteSchema,
  "SecurityInvestigationNote",
  "SECURITY_NOTE_IMMUTABLE",
);

const SecurityInvestigationNote =
  mongoose.models.SecurityInvestigationNote ||
  mongoose.model("SecurityInvestigationNote", securityInvestigationNoteSchema);

export default SecurityInvestigationNote;
