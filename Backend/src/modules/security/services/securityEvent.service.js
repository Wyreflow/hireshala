import crypto from "crypto";
import mongoose from "mongoose";
import { z } from "zod";
import logger from "../../../config/logger.config.js";
import ApiError from "../../../utils/apiError.util.js";
import {
  CANONICAL_VERSION,
  FORBIDDEN_SECURITY_KEY_PATTERN,
  GENESIS_HASH,
  INVESTIGATION_NOTE_ACTIONS,
  RETENTION_DAYS_BY_SEVERITY,
  SECURITY_CATEGORY_VALUES,
  SECURITY_PORTAL_VALUES,
  SECURITY_SEVERITIES,
  SECURITY_SEVERITY_RANK,
  SECURITY_SEVERITY_VALUES,
} from "../constants/security.constants.js";
import SecurityEvent from "../models/SecurityEvent.model.js";
import SecurityChainHead from "../models/SecurityChainHead.model.js";
import SecurityIncident from "../models/SecurityIncident.model.js";
import SecurityInvestigationNote from "../models/SecurityInvestigationNote.model.js";
import {
  computeSecurityEventHash,
  getUtcPartitionKey,
  sanitizeEvidenceMetadata,
  sanitizeSecurityText,
  sha256Hex,
} from "../utils/canonicalize.util.js";
import { dispatchPassiveTelemetry } from "../utils/passiveTelemetry.util.js";
import { scoreRecordedSecurityEvent } from "./riskScoring.service.js";
import { dispatchSecurityAlertForCriticalEvent } from "./securityAlerts.service.js";

const DEFAULT_MAX_TX_RETRIES = 5;

const persistenceStats = {
  totalAppended: 0,
  duplicateSkipped: 0,
  transientFailures: 0,
  transactionConflicts: 0,
  validationFailures: 0,
  dbUnavailableFailures: 0,
  transactionsUnavailableFailures: 0,
  externalSinkFailures: 0,
  lastFailureAt: null,
  lastFailureCode: null,
  lastFailureMessage: null,
};

export const getSecurityPersistenceHealth = () => ({
  ...persistenceStats,
});

export const resetSecurityPersistenceHealthForTest = () => {
  persistenceStats.totalAppended = 0;
  persistenceStats.duplicateSkipped = 0;
  persistenceStats.transientFailures = 0;
  persistenceStats.transactionConflicts = 0;
  persistenceStats.validationFailures = 0;
  persistenceStats.dbUnavailableFailures = 0;
  persistenceStats.transactionsUnavailableFailures = 0;
  persistenceStats.externalSinkFailures = 0;
  persistenceStats.lastFailureAt = null;
  persistenceStats.lastFailureCode = null;
  persistenceStats.lastFailureMessage = null;
};

export const markExternalSinkFailure = (message) => {
  persistenceStats.externalSinkFailures += 1;
  persistenceStats.lastFailureAt = new Date().toISOString();
  persistenceStats.lastFailureCode = "EXTERNAL_SINK_UNAVAILABLE";
  persistenceStats.lastFailureMessage = sanitizeSecurityText(message, 200);
};

export class SecurityEventPersistenceError extends ApiError {
  constructor(statusCode, message, code, cause = null) {
    super(statusCode, message, code);
    this.name = "SecurityEventPersistenceError";
    if (cause) {
      this.cause = cause;
    }
  }
}

const recordFailureStat = (code, message) => {
  persistenceStats.lastFailureAt = new Date().toISOString();
  persistenceStats.lastFailureCode = code;
  persistenceStats.lastFailureMessage = sanitizeSecurityText(message, 200);

  if (code === "TRANSACTIONS_UNAVAILABLE") persistenceStats.transactionsUnavailableFailures += 1;
  else if (code === "DB_UNAVAILABLE") persistenceStats.dbUnavailableFailures += 1;
  else if (code === "VALIDATION_ERROR") persistenceStats.validationFailures += 1;
  else if (code === "TRANSACTION_CONFLICT_EXHAUSTED") persistenceStats.transactionConflicts += 1;
  else persistenceStats.transientFailures += 1;
};

const assertNoForbiddenTopLevelKeys = (obj, path = "input") => {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return;
  for (const key of Object.keys(obj)) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") {
      throw new ApiError(400, `Unsafe property ${key} rejected`, "UNSAFE_INPUT_KEY");
    }
    if (FORBIDDEN_SECURITY_KEY_PATTERN.test(key)) {
      throw new ApiError(
        400,
        `Sensitive property "${key}" is forbidden in security events (${path})`,
        "FORBIDDEN_SECURITY_FIELD",
      );
    }
  }
};

const optionalObjectIdSchema = z
  .union([
    z.instanceof(mongoose.Types.ObjectId),
    z.string().regex(/^[a-f0-9]{24}$/i, "Must be a 24-hex ObjectId"),
  ])
  .nullable()
  .optional();

const securityEventInputSchema = z.object({
  eventId: z.string().trim().min(8).max(80).optional(),
  category: z.enum(SECURITY_CATEGORY_VALUES),
  subcategory: z.string().trim().max(80).nullable().optional(),
  eventType: z.string().trim().regex(/^[A-Z0-9_]{3,80}$/, "Invalid eventType format"),
  severity: z.enum(SECURITY_SEVERITY_VALUES).default(SECURITY_SEVERITIES.LOW),
  riskScore: z.number().min(0).max(100).default(0),
  dedupKey: z.string().trim().max(128).nullable().optional(),
  associateIncident: z.boolean().optional(),
  incidentTitle: z.string().trim().max(200).optional(),
  actor: z.object({
    userId: optionalObjectIdSchema,
    role: z.string().trim().max(40).nullable().optional(),
    portal: z.enum(SECURITY_PORTAL_VALUES),
    emailMasked: z.string().trim().max(160).nullable().optional(),
    accountRef: z.string().trim().max(80).nullable().optional(),
    isAuthenticated: z.boolean().optional(),
  }),
  request: z
    .object({
      requestId: z.string().trim().max(80).nullable().optional(),
      method: z.string().trim().max(12).nullable().optional(),
      path: z.string().trim().max(256).nullable().optional(),
      statusCode: z.number().int().min(100).max(599).nullable().optional(),
      ipHash: z.string().trim().max(128).nullable().optional(),
      ipAddress: z.string().trim().max(64).nullable().optional(),
      userAgent: z.string().trim().max(512).nullable().optional(),
      deviceFingerprint: z.string().trim().max(128).nullable().optional(),
      origin: z.string().trim().max(256).nullable().optional(),
    })
    .optional(),
  resource: z
    .object({
      type: z.string().trim().max(64).nullable().optional(),
      id: z.string().trim().max(128).nullable().optional(),
      summary: z.string().trim().max(256).nullable().optional(),
    })
    .optional(),
  evidence: z.object({
    ruleId: z.string().trim().min(2).max(100),
    threshold: z.number().min(0).nullable().optional(),
    observedCount: z.number().min(0).nullable().optional(),
    windowSeconds: z.number().min(0).nullable().optional(),
    signals: z.array(z.string().trim().max(80)).max(20).optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
  }),
  occurredAt: z.union([z.date(), z.string().datetime()]).optional(),
});

const validateAndSanitizeSecurityEventInput = (rawInput) => {
  if (!rawInput || typeof rawInput !== "object" || Array.isArray(rawInput)) {
    throw new ApiError(400, "Security event payload must be an object", "VALIDATION_ERROR");
  }

  assertNoForbiddenTopLevelKeys(rawInput, "root");
  assertNoForbiddenTopLevelKeys(rawInput.actor, "actor");
  assertNoForbiddenTopLevelKeys(rawInput.request, "request");
  assertNoForbiddenTopLevelKeys(rawInput.resource, "resource");
  assertNoForbiddenTopLevelKeys(rawInput.evidence, "evidence");

  const parsed = securityEventInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ApiError(
      400,
      `Invalid security event payload: ${parsed.error.issues[0]?.message || "validation failed"}`,
      "VALIDATION_ERROR",
      parsed.error.issues,
    );
  }

  const data = parsed.data;
  const occurredAt = data.occurredAt ? new Date(data.occurredAt) : new Date();
  const retentionDays = RETENTION_DAYS_BY_SEVERITY[data.severity] ?? 30;
  const retentionExpiresAt = new Date(occurredAt.getTime() + retentionDays * 86400 * 1000);
  const partitionKey = getUtcPartitionKey(occurredAt);
  const eventId = data.eventId || crypto.randomUUID();

  const normalizedUserId = data.actor.userId
    ? new mongoose.Types.ObjectId(String(data.actor.userId))
    : null;

  const actor = {
    userId: normalizedUserId,
    role: data.actor.role ? sanitizeSecurityText(data.actor.role, 40) : null,
    portal: data.actor.portal,
    emailMasked: data.actor.emailMasked ? sanitizeSecurityText(data.actor.emailMasked, 160) : null,
    accountRef: data.actor.accountRef ? sanitizeSecurityText(data.actor.accountRef, 80) : null,
    isAuthenticated: Boolean(data.actor.isAuthenticated),
  };

  const request = {
    requestId: data.request?.requestId ? sanitizeSecurityText(data.request.requestId, 80) : null,
    method: data.request?.method ? sanitizeSecurityText(data.request.method, 12).toUpperCase() : null,
    path: data.request?.path ? sanitizeSecurityText(data.request.path.split("?")[0], 256) : null,
    statusCode: data.request?.statusCode ?? null,
    ipHash: data.request?.ipHash ? sanitizeSecurityText(data.request.ipHash, 128) : null,
    ipAddress: data.request?.ipAddress ? sanitizeSecurityText(data.request.ipAddress, 64) : null,
    userAgent: data.request?.userAgent ? sanitizeSecurityText(data.request.userAgent, 512) : null,
    deviceFingerprint: data.request?.deviceFingerprint
      ? sanitizeSecurityText(data.request.deviceFingerprint, 128)
      : null,
    origin: data.request?.origin ? sanitizeSecurityText(data.request.origin, 256) : null,
  };

  const resource = {
    type: data.resource?.type ? sanitizeSecurityText(data.resource.type, 64) : null,
    id: data.resource?.id ? sanitizeSecurityText(data.resource.id, 128) : null,
    summary: data.resource?.summary ? sanitizeSecurityText(data.resource.summary, 256) : null,
  };

  const evidence = {
    ruleId: sanitizeSecurityText(data.evidence.ruleId, 100),
    threshold: data.evidence.threshold ?? null,
    observedCount: data.evidence.observedCount ?? null,
    windowSeconds: data.evidence.windowSeconds ?? null,
    signals: (data.evidence.signals || []).map((s) => sanitizeSecurityText(s, 80)).filter(Boolean),
    metadata: sanitizeEvidenceMetadata(data.evidence.metadata),
  };

  const shouldAssociateIncident =
    data.associateIncident !== undefined
      ? data.associateIncident
      : data.severity !== SECURITY_SEVERITIES.LOW;

  const bucket30m = Math.floor(occurredAt.getTime() / (30 * 60 * 1000));
  const actorScope = actor.userId ? String(actor.userId) : request.ipHash || request.ipAddress || "anon";
  const dedupKey = data.dedupKey
    ? sanitizeSecurityText(data.dedupKey, 128)
    : shouldAssociateIncident
      ? sha256Hex(`${data.category}:${evidence.ruleId}:${actorScope}:${bucket30m}`)
      : null;

  return {
    eventId,
    partitionKey,
    category: data.category,
    subcategory: data.subcategory ? sanitizeSecurityText(data.subcategory, 80) : null,
    eventType: data.eventType,
    severity: data.severity,
    riskScore: data.riskScore,
    dedupKey,
    shouldAssociateIncident,
    incidentTitle: data.incidentTitle
      ? sanitizeSecurityText(data.incidentTitle, 200)
      : `${data.eventType} on ${actor.portal}`,
    actor,
    request,
    resource,
    evidence,
    occurredAt,
    retentionExpiresAt,
  };
};

export const checkMongoTransactionSupport = async (connection = mongoose.connection) => {
  if (!connection || connection.readyState !== 1) {
    return { supported: false, reason: "DB_NOT_CONNECTED" };
  }

  try {
    const topologyType = connection.client?.topology?.description?.type;
    if (
      topologyType === "ReplicaSetWithPrimary" ||
      topologyType === "ReplicaSetNoPrimary" ||
      topologyType === "Sharded"
    ) {
      return { supported: true, reason: null };
    }
    if (topologyType === "Single") {
      return { supported: false, reason: "STANDALONE_MONGODB_NO_TRANSACTIONS" };
    }

    const admin = connection.db?.admin?.();
    if (!admin || typeof admin.command !== "function") {
      return { supported: false, reason: "TOPOLOGY_UNAVAILABLE" };
    }

    const hello = await admin.command({ hello: 1 });
    if (hello?.setName || hello?.msg === "isdbgrid") {
      return { supported: true, reason: null };
    }
    return { supported: false, reason: "STANDALONE_MONGODB_NO_TRANSACTIONS" };
  } catch (error) {
    return {
      supported: false,
      reason: error?.message || "TOPOLOGY_CHECK_FAILED",
    };
  }
};

const isTransientTransactionError = (error) => {
  if (!error) return false;
  if (typeof error.hasErrorLabel === "function") {
    if (
      error.hasErrorLabel("TransientTransactionError") ||
      error.hasErrorLabel("UnknownTransactionCommitResult")
    ) {
      return true;
    }
  }
  const code = error.code;
  // 112 = WriteConflict, 11000 = DuplicateKey on sequence race, 251 = NoSuchTransaction
  return code === 112 || code === 11000 || code === 251;
};

const isTransactionsUnsupportedError = (error) => {
  const msg = String(error?.message || "");
  return (
    error?.code === 20 ||
    msg.includes("Transaction numbers are only allowed on a replica set member or mongos") ||
    msg.includes("transactions are not supported")
  );
};

const associateIncidentInSession = async ({
  validated,
  session,
  SecurityIncidentModel,
  SecurityInvestigationNoteModel,
}) => {
  if (!validated.shouldAssociateIncident || !validated.dedupKey) {
    return null;
  }

  let incident = await SecurityIncidentModel.findOne({
    dedupKey: validated.dedupKey,
  }).session(session);

  if (!incident) {
    const [created] = await SecurityIncidentModel.create(
      [
        {
          dedupKey: validated.dedupKey,
          title: validated.incidentTitle,
          category: validated.category,
          eventType: validated.eventType,
          severity: validated.severity,
          portal: validated.actor.portal,
          actorUserId: validated.actor.userId,
          primaryIpHash: validated.request.ipHash,
          maxRiskScore: validated.riskScore,
          eventCount: 1,
          firstSeenAt: validated.occurredAt,
          lastSeenAt: validated.occurredAt,
        },
      ],
      { session },
    );

    await SecurityInvestigationNoteModel.create(
      [
        {
          noteId: crypto.randomUUID(),
          incidentId: created._id,
          eventId: validated.eventId,
          actionType: INVESTIGATION_NOTE_ACTIONS.INCIDENT_CREATED,
          authorId: null,
          authorRole: "system",
          nextStatus: created.status,
          note: `Incident opened automatically from ${validated.eventType} (${validated.evidence.ruleId}).`,
        },
      ],
      { session },
    );

    return created._id;
  }

  const nextSeverity =
    (SECURITY_SEVERITY_RANK[validated.severity] || 0) >
    (SECURITY_SEVERITY_RANK[incident.severity] || 0)
      ? validated.severity
      : incident.severity;

  await SecurityIncidentModel.updateOne(
    { _id: incident._id },
    {
      $inc: { eventCount: 1 },
      $max: {
        maxRiskScore: validated.riskScore,
        lastSeenAt: validated.occurredAt,
      },
      $set: { severity: nextSeverity },
    },
    { session },
  );

  return incident._id;
};

/**
 * Appends a canonical, hash-chained SecurityEvent inside a MongoDB replica-set transaction.
 * MongoDB SecurityChainHead is the single authoritative sequence allocator.
 */
export const appendSecurityEvent = async (rawInput, options = {}) => {
  const {
    connection = mongoose.connection,
    models = {},
    transactionSupportChecker = checkMongoTransactionSupport,
    maxRetries = DEFAULT_MAX_TX_RETRIES,
  } = options;

  const SecurityEventModel = models.SecurityEvent || SecurityEvent;
  const SecurityChainHeadModel = models.SecurityChainHead || SecurityChainHead;
  const SecurityIncidentModel = models.SecurityIncident || SecurityIncident;
  const SecurityInvestigationNoteModel =
    models.SecurityInvestigationNote || SecurityInvestigationNote;

  let validated;
  try {
    validated = validateAndSanitizeSecurityEventInput(rawInput);
  } catch (error) {
    recordFailureStat("VALIDATION_ERROR", error.message);
    logger.error("Security event validation failed", {
      code: error?.code || "VALIDATION_ERROR",
      eventType: rawInput?.eventType,
      message: error.message,
    });
    throw new SecurityEventPersistenceError(400, error.message, "VALIDATION_ERROR", error);
  }

  if (!connection || connection.readyState !== 1) {
    const err = new SecurityEventPersistenceError(
      503,
      "MongoDB is not connected; cannot durably append SecurityEvent.",
      "DB_UNAVAILABLE",
    );
    recordFailureStat("DB_UNAVAILABLE", err.message);
    logger.error("Security event append failed: MongoDB unavailable", {
      code: err.code,
      eventId: validated.eventId,
      eventType: validated.eventType,
    });
    throw err;
  }

  const txSupport = await transactionSupportChecker(connection);
  if (!txSupport.supported) {
    const err = new SecurityEventPersistenceError(
      503,
      `MongoDB transactions are unavailable (${txSupport.reason || "replica set required"}); refusing unchained SecurityEvent write.`,
      "TRANSACTIONS_UNAVAILABLE",
    );
    recordFailureStat("TRANSACTIONS_UNAVAILABLE", err.message);
    logger.error("Security event append rejected: transactions unavailable", {
      code: err.code,
      reason: txSupport.reason,
      eventId: validated.eventId,
    });
    throw err;
  }

  let attempt = 0;
  let lastError = null;

  while (attempt < maxRetries) {
    attempt += 1;
    const session = await connection.startSession();

    try {
      let txOutcome = null;

      await session.withTransaction(
        async () => {
          const existing = await SecurityEventModel.findOne({
            eventId: validated.eventId,
          }).session(session);

          if (existing) {
            txOutcome = {
              durablyRecorded: true,
              created: false,
              duplicate: true,
              event: existing,
              incidentId: existing.incidentId || null,
            };
            return;
          }

          let head = await SecurityChainHeadModel.findById(validated.partitionKey).session(
            session,
          );

          if (!head) {
            [head] = await SecurityChainHeadModel.create(
              [
                {
                  _id: validated.partitionKey,
                  lastSeq: 0,
                  lastHash: GENESIS_HASH,
                },
              ],
              { session },
            );
          }

          const nextSeq = Number(head.lastSeq) + 1;
          const prevHash = Number(head.lastSeq) === 0 ? GENESIS_HASH : head.lastHash;

          const incidentId = await associateIncidentInSession({
            validated,
            session,
            SecurityIncidentModel,
            SecurityInvestigationNoteModel,
          });

          const eventCore = {
            canonicalVersion: CANONICAL_VERSION,
            eventId: validated.eventId,
            partitionKey: validated.partitionKey,
            sequence: nextSeq,
            incidentId,
            dedupKey: validated.dedupKey,
            category: validated.category,
            subcategory: validated.subcategory ?? null,
            eventType: validated.eventType,
            severity: validated.severity,
            riskScore: validated.riskScore,
            actor: validated.actor,
            request: validated.request,
            resource: validated.resource,
            evidence: validated.evidence,
            occurredAt: validated.occurredAt,
            retentionExpiresAt: validated.retentionExpiresAt,
          };

          const eventHash = computeSecurityEventHash(eventCore, prevHash);

          const headUpdate = await SecurityChainHeadModel.updateOne(
            { _id: validated.partitionKey, lastSeq: head.lastSeq },
            { $set: { lastSeq: nextSeq, lastHash: eventHash } },
            { session },
          );

          if (!headUpdate || headUpdate.modifiedCount !== 1) {
            const conflictErr = new Error("SecurityChainHead CAS conflict during transaction");
            conflictErr.code = 112;
            throw conflictErr;
          }

          const { canonicalVersion: _canonicalVersion, ...eventDocumentFields } = eventCore;
          const [createdEvent] = await SecurityEventModel.create(
            [
              {
                ...eventDocumentFields,
                integrity: {
                  prevHash,
                  eventHash,
                  canonicalVersion: CANONICAL_VERSION,
                },
              },
            ],
            { session },
          );

          txOutcome = {
            durablyRecorded: true,
            created: true,
            duplicate: false,
            event: createdEvent,
            incidentId,
          };
        },
        {
          readConcern: { level: "snapshot" },
          writeConcern: { w: "majority" },
          readPreference: "primary",
        },
      );

      if (txOutcome?.duplicate) {
        persistenceStats.duplicateSkipped += 1;
      } else {
        persistenceStats.totalAppended += 1;
      }

      return txOutcome;
    } catch (error) {
      lastError = error;

      if (isTransactionsUnsupportedError(error)) {
        const txErr = new SecurityEventPersistenceError(
          503,
          "MongoDB rejected transaction execution; replica set is required for hash-chained security events.",
          "TRANSACTIONS_UNAVAILABLE",
          error,
        );
        recordFailureStat("TRANSACTIONS_UNAVAILABLE", txErr.message);
        logger.error("Security event append failed: transactions unsupported", {
          code: txErr.code,
          eventId: validated.eventId,
          message: error.message,
        });
        throw txErr;
      }

      if (
        error?.name === "ValidationError" ||
        error?.name === "StrictModeError" ||
        (error instanceof ApiError && error.statusCode === 400)
      ) {
        const valErr = new SecurityEventPersistenceError(
          400,
          error.message,
          "VALIDATION_ERROR",
          error,
        );
        recordFailureStat("VALIDATION_ERROR", valErr.message);
        logger.error("Security event append permanent validation failure", {
          code: valErr.code,
          eventId: validated.eventId,
          message: error.message,
        });
        throw valErr;
      }

      if (isTransientTransactionError(error) && attempt < maxRetries) {
        const backoffMs = Math.min(100, 10 * attempt + Math.floor(Math.random() * 15));
        await new Promise((resolve) => setTimeout(resolve, backoffMs));
        continue;
      }

      const finalCode = isTransientTransactionError(error)
        ? "TRANSACTION_CONFLICT_EXHAUSTED"
        : "TRANSIENT_DB_ERROR";
      recordFailureStat(finalCode, error?.message || "Failed to append security event");
      logger.error("Security event append failed", {
        code: finalCode,
        attempts: attempt,
        eventId: validated.eventId,
        eventType: validated.eventType,
        message: error?.message,
      });

      throw new SecurityEventPersistenceError(
        503,
        "Unable to durably record security event.",
        finalCode,
        error,
      );
    } finally {
      await session.endSession().catch(() => {});
    }
  }

  recordFailureStat("TRANSACTION_CONFLICT_EXHAUSTED", lastError?.message || "Max retries exceeded");
  throw new SecurityEventPersistenceError(
    503,
    "Exceeded transaction retries while appending security event.",
    "TRANSACTION_CONFLICT_EXHAUSTED",
    lastError,
  );
};

/**
 * Passive telemetry helper: never crashes user-facing API calls on persistence failure,
 * never buffers in an unbounded queue, and honestly reports durablyRecorded=false.
 */
export const recordSecurityEventBestEffort = async (rawInput, options = {}) => {
  try {
    const result = await appendSecurityEvent(rawInput, options);

    if (result?.durablyRecorded && !result.duplicate && !options?.skipRiskScoring) {
      dispatchPassiveTelemetry(
        () =>
          scoreRecordedSecurityEvent(result.event, {
            redisClientProvider: options.redisClientProvider,
            connection: options.connection,
            models: options.models,
            incidentIdFromEvent: result.incidentId,
            allowDegradedEscalation: options.allowDegradedEscalation,
          }),
        "recordSecurityEventBestEffort.riskScoring",
      );
    }

    if (
      result?.durablyRecorded &&
      !result.duplicate &&
      result.event?.severity === SECURITY_SEVERITIES.CRITICAL
    ) {
      dispatchPassiveTelemetry(
        () =>
          dispatchSecurityAlertForCriticalEvent(result.event, {
            redisClientProvider: options.redisClientProvider,
            connection: options.connection,
            ...(options.alertOptions || {}),
          }),
        "recordSecurityEventBestEffort.criticalAlert",
      );
    }

    return result;
  } catch (error) {
    logger.error("Passive security telemetry persistence failed", {
      code: error?.code || "SECURITY_PERSISTENCE_FAILED",
      eventType: rawInput?.eventType,
      message: error?.message,
    });
    return {
      durablyRecorded: false,
      created: false,
      duplicate: false,
      event: null,
      incidentId: null,
      errorCode: error?.code || "SECURITY_PERSISTENCE_FAILED",
      message: error?.message || "Security event could not be durably recorded.",
    };
  }
};

/**
 * Appends an immutable investigation journal entry without mutating SecurityEvent.
 */
export const appendInvestigationNote = async (
  {
    noteId = crypto.randomUUID(),
    incidentId,
    eventId = null,
    actionType,
    authorId = null,
    authorRole = "system",
    previousStatus = null,
    nextStatus = null,
    assignedTo = null,
    legalHold = null,
    containmentRef = null,
    note,
  },
  { session = null, SecurityInvestigationNoteModel = SecurityInvestigationNote } = {},
) => {
  const payload = {
    noteId,
    incidentId,
    eventId,
    actionType,
    authorId,
    authorRole: sanitizeSecurityText(authorRole, 40) || "system",
    previousStatus,
    nextStatus,
    assignedTo,
    legalHold,
    containmentRef,
    note: sanitizeSecurityText(note, 2000),
  };

  if (session) {
    const [created] = await SecurityInvestigationNoteModel.create([payload], { session });
    return created;
  }
  return await SecurityInvestigationNoteModel.create(payload);
};
