import crypto from "crypto";
import mongoose from "mongoose";
import logger from "../../../config/logger.config.js";
import ApiError from "../../../utils/apiError.util.js";
import {
  CANONICAL_VERSION,
  CHECKPOINT_VERSION,
  GENESIS_HASH,
  SECURITY_SEVERITIES,
} from "../constants/security.constants.js";
import { SECURITY_ALERT_TYPES } from "../constants/securityAlerts.constants.js";
import { dispatchPassiveTelemetry } from "../utils/passiveTelemetry.util.js";
import { dispatchSecurityAlertForIntegrityAnomaly } from "./securityAlerts.service.js";
import SecurityEvent from "../models/SecurityEvent.model.js";
import SecurityChainHead from "../models/SecurityChainHead.model.js";
import SecurityCheckpoint from "../models/SecurityCheckpoint.model.js";
import { computeSecurityEventHash, getUtcPartitionKey } from "../utils/canonicalize.util.js";
import {
  createExternalCheckpointSink,
  signCheckpoint,
  verifyCheckpointSignature,
} from "../utils/checkpointSigning.util.js";
import {
  checkMongoTransactionSupport,
  markExternalSinkFailure,
} from "./securityEvent.service.js";

const toPlain = (doc) => (doc && typeof doc.toObject === "function" ? doc.toObject() : doc);

/**
 * Creates an append-only HMAC-signed checkpoint for a partition's latest events
 * and attempts to anchor it to the configured external immutable sink.
 */
export const createSecurityCheckpoint = async (
  {
    partitionKey = getUtcPartitionKey(),
    checkpointId = crypto.randomUUID(),
    externalSink = createExternalCheckpointSink(),
    secretOptions = {},
    models = {},
  } = {},
) => {
  const SecurityEventModel = models.SecurityEvent || SecurityEvent;
  const SecurityChainHeadModel = models.SecurityChainHead || SecurityChainHead;
  const SecurityCheckpointModel = models.SecurityCheckpoint || SecurityCheckpoint;

  const head = toPlain(await SecurityChainHeadModel.findById(partitionKey));
  if (!head || Number(head.lastSeq) < 1) {
    throw new ApiError(
      400,
      `No security events exist for partition ${partitionKey} to checkpoint.`,
      "NO_EVENTS_TO_CHECKPOINT",
    );
  }

  const lastCheckpoint = toPlain(
    await SecurityCheckpointModel.findOne({ partitionKey }).sort({ toSeq: -1 }),
  );
  const fromSeq = lastCheckpoint ? Number(lastCheckpoint.toSeq) + 1 : 1;
  const toSeq = Number(head.lastSeq);

  if (fromSeq > toSeq) {
    throw new ApiError(
      400,
      `Partition ${partitionKey} is already checkpointed through sequence ${toSeq}.`,
      "NO_NEW_EVENTS_TO_CHECKPOINT",
    );
  }

  const expectedCount = toSeq - fromSeq + 1;
  const actualCount = await SecurityEventModel.countDocuments({
    partitionKey,
    sequence: { $gte: fromSeq, $lte: toSeq },
  });

  if (actualCount !== expectedCount) {
    throw new ApiError(
      409,
      `Cannot sign checkpoint for ${partitionKey} [${fromSeq}..${toSeq}]: expected ${expectedCount} events, found ${actualCount}.`,
      "CHECKPOINT_SEQUENCE_GAP",
    );
  }

  const tailEvent = toPlain(
    await SecurityEventModel.findOne({ partitionKey, sequence: toSeq }),
  );
  if (!tailEvent || tailEvent.integrity?.eventHash !== head.lastHash) {
    throw new ApiError(
      409,
      `Chain head hash mismatch at sequence ${toSeq}; refusing to sign checkpoint.`,
      "CHECKPOINT_HEAD_MISMATCH",
    );
  }

  const createdAt = new Date();
  const prevCheckpointHash = lastCheckpoint ? lastCheckpoint.hmacSignature : GENESIS_HASH;
  const checkpointCore = {
    checkpointId,
    checkpointVersion: CHECKPOINT_VERSION,
    partitionKey,
    fromSeq,
    toSeq,
    eventCount: expectedCount,
    headHash: head.lastHash,
    prevCheckpointHash,
    createdAt,
  };

  const hmacSignature = signCheckpoint(checkpointCore, secretOptions);

  let externalAnchor = {
    configured: false,
    anchored: false,
    status: "NOT_CONFIGURED",
    sinkType: "NONE",
    anchorRef: null,
    anchoredAt: null,
    errorMessage: null,
  };

  if (externalSink && externalSink.isConfigured()) {
    try {
      const sinkResult = await externalSink.writeCheckpoint({
        ...checkpointCore,
        hmacSignature,
      });
      externalAnchor = {
        configured: Boolean(sinkResult.configured),
        anchored: Boolean(sinkResult.anchored),
        status: sinkResult.status || "ANCHORED",
        sinkType: sinkResult.sinkType || externalSink.sinkType || "EXTERNAL",
        anchorRef: sinkResult.anchorRef || checkpointId,
        anchoredAt: sinkResult.anchoredAt || new Date(),
        errorMessage: null,
      };
    } catch (error) {
      markExternalSinkFailure(error?.message || "External sink write failed");
      logger.error("External security checkpoint sink failed", {
        checkpointId,
        partitionKey,
        message: error?.message,
      });
      externalAnchor = {
        configured: true,
        anchored: false,
        status: "FAILED",
        sinkType: externalSink.sinkType || "EXTERNAL",
        anchorRef: null,
        anchoredAt: null,
        errorMessage: String(error?.message || "External sink write failed").slice(0, 256),
      };
      dispatchPassiveTelemetry(
        () =>
          dispatchSecurityAlertForIntegrityAnomaly({
            alertType: SECURITY_ALERT_TYPES.EXTERNAL_CHECKPOINT_SINK_FAILED,
            partitionKey,
            checkpointId,
            severity: SECURITY_SEVERITIES.HIGH,
            message: "External immutable checkpoint sink write failed.",
            anomalyCount: 1,
          }),
        "createSecurityCheckpoint.externalSinkFailure",
      );
    }
  }

  const saved = await SecurityCheckpointModel.create({
    ...checkpointCore,
    hmacSignature,
    externalAnchor,
  });

  return saved;
};

/**
 * Verifies sequence continuity, previous-hash linkage, recomputed SHA-256 hashes,
 * canonical version compatibility, HMAC-signed checkpoints, and external anchor consistency.
 */
export const verifySecurityChain = async ({
  partitionKey = getUtcPartitionKey(),
  fromSeq = 1,
  toSeq = null,
  externalSink = createExternalCheckpointSink(),
  secretOptions = {},
  requireExternalAnchor = false,
  connection = mongoose.connection,
  transactionSupportChecker = checkMongoTransactionSupport,
  models = {},
} = {}) => {
  const SecurityEventModel = models.SecurityEvent || SecurityEvent;
  const SecurityChainHeadModel = models.SecurityChainHead || SecurityChainHead;
  const SecurityCheckpointModel = models.SecurityCheckpoint || SecurityCheckpoint;

  const anomalies = [];
  const txSupport = await transactionSupportChecker(connection);
  const transactionGuaranteeAvailable = Boolean(txSupport?.supported);

  if (!transactionGuaranteeAvailable) {
    anomalies.push({
      type: "TRANSACTION_GUARANTEE_UNAVAILABLE",
      message: `Replica-set transaction guarantee unavailable (${txSupport?.reason || "unknown"}).`,
    });
  }

  const startSeq = Math.max(1, Number(fromSeq) || 1);
  const seqFilter = { $gte: startSeq };
  if (toSeq !== null && toSeq !== undefined) {
    seqFilter.$lte = Number(toSeq);
  }

  const eventsRaw = await SecurityEventModel.find({
    partitionKey,
    sequence: seqFilter,
  }).sort({ sequence: 1 });
  const events = eventsRaw.map(toPlain);

  const head = toPlain(await SecurityChainHeadModel.findById(partitionKey));
  const checkpointsRaw = await SecurityCheckpointModel.find({ partitionKey }).sort({
    toSeq: 1,
  });
  const checkpoints = checkpointsRaw.map(toPlain);

  if (events.length === 0) {
    if (head && Number(head.lastSeq) > 0) {
      anomalies.push({
        type: "MISSING_EVENTS_FOR_HEAD",
        expectedLastSeq: head.lastSeq,
        message: "Chain head exists but requested event range is empty.",
      });
    } else if (!transactionGuaranteeAvailable) {
      return {
        status: "UNVERIFIED",
        partitionKey,
        sequenceRange: { fromSeq: startSeq, toSeq: toSeq ?? 0 },
        verifiedCount: 0,
        checkpointsVerified: 0,
        externalAnchorStatus: externalSink?.isConfigured?.() ? "NOT_CHECKED" : "NOT_CONFIGURED",
        transactionGuaranteeAvailable,
        anomalies,
      };
    }

    return {
      status: anomalies.length > 0 ? "TAMPERED" : "VERIFIED",
      partitionKey,
      sequenceRange: { fromSeq: startSeq, toSeq: toSeq ?? 0 },
      verifiedCount: 0,
      checkpointsVerified: 0,
      externalAnchorStatus: externalSink?.isConfigured?.() ? "NOT_CHECKED" : "NOT_CONFIGURED",
      transactionGuaranteeAvailable,
      anomalies,
    };
  }

  let expectedPrevHash = GENESIS_HASH;
  if (startSeq > 1) {
    const anchorPrev = toPlain(
      await SecurityEventModel.findOne({ partitionKey, sequence: startSeq - 1 }),
    );
    if (!anchorPrev) {
      anomalies.push({
        type: "MISSING_PREVIOUS_ANCHOR",
        sequence: startSeq - 1,
        message: `Cannot verify prevHash at sequence ${startSeq}: prior event ${startSeq - 1} missing.`,
      });
    } else {
      expectedPrevHash = anchorPrev.integrity?.eventHash;
    }
  }

  const verifiedHashBySeq = new Map();
  let expectedSeq = startSeq;
  let verifiedCount = 0;

  for (const event of events) {
    while (expectedSeq < Number(event.sequence)) {
      anomalies.push({
        type: "MISSING_SEQUENCE",
        sequence: expectedSeq,
        message: `Sequence gap detected: missing sequence ${expectedSeq}.`,
      });
      expectedSeq += 1;
    }

    const version = event.integrity?.canonicalVersion;
    if (version !== CANONICAL_VERSION) {
      anomalies.push({
        type: "UNSUPPORTED_CANONICAL_VERSION",
        sequence: event.sequence,
        eventId: event.eventId,
        version,
      });
      expectedSeq = Number(event.sequence) + 1;
      continue;
    }

    if (event.sequence === 1 && event.integrity?.prevHash !== GENESIS_HASH) {
      anomalies.push({
        type: "PREV_HASH_MISMATCH",
        sequence: event.sequence,
        eventId: event.eventId,
        expected: GENESIS_HASH,
        actual: event.integrity?.prevHash,
      });
    } else if (
      event.sequence > 1 &&
      expectedSeq === Number(event.sequence) &&
      verifiedHashBySeq.size + (startSeq === 1 ? 0 : 1) > 0 &&
      event.integrity?.prevHash !== expectedPrevHash
    ) {
      anomalies.push({
        type: "PREV_HASH_MISMATCH",
        sequence: event.sequence,
        eventId: event.eventId,
        expected: expectedPrevHash,
        actual: event.integrity?.prevHash,
      });
    }

    const recomputedHash = computeSecurityEventHash(event, event.integrity?.prevHash);
    if (recomputedHash !== event.integrity?.eventHash) {
      anomalies.push({
        type: "EVENT_HASH_TAMPERED",
        sequence: event.sequence,
        eventId: event.eventId,
        expected: recomputedHash,
        actual: event.integrity?.eventHash,
      });
    } else {
      verifiedCount += 1;
    }

    verifiedHashBySeq.set(Number(event.sequence), event.integrity?.eventHash);
    expectedPrevHash = event.integrity?.eventHash;
    expectedSeq = Number(event.sequence) + 1;
  }

  const lastObservedEvent = events[events.length - 1];
  const verifyingUpToHead = toSeq === null || toSeq === undefined;
  if (verifyingUpToHead && head) {
    if (Number(head.lastSeq) !== Number(lastObservedEvent.sequence)) {
      anomalies.push({
        type: "CHAIN_HEAD_SEQUENCE_MISMATCH",
        expected: head.lastSeq,
        actual: lastObservedEvent.sequence,
      });
    } else if (head.lastHash !== lastObservedEvent.integrity?.eventHash) {
      anomalies.push({
        type: "CHAIN_HEAD_HASH_MISMATCH",
        expected: head.lastHash,
        actual: lastObservedEvent.integrity?.eventHash,
      });
    }
  }

  let checkpointsVerified = 0;
  let expectedPrevCheckpointHash = GENESIS_HASH;
  let externalAnchorStatus = externalSink?.isConfigured?.() ? "VERIFIED" : "NOT_CONFIGURED";

  if (requireExternalAnchor && !externalSink?.isConfigured?.()) {
    externalAnchorStatus = "NOT_CONFIGURED";
    anomalies.push({
      type: "EXTERNAL_ANCHOR_REQUIRED_NOT_CONFIGURED",
      message: "External immutable checkpoint sink is required but not configured.",
    });
  }

  for (const cp of checkpoints) {
    if (cp.prevCheckpointHash !== expectedPrevCheckpointHash) {
      anomalies.push({
        type: "CHECKPOINT_CHAIN_MISMATCH",
        checkpointId: cp.checkpointId,
        expected: expectedPrevCheckpointHash,
        actual: cp.prevCheckpointHash,
      });
    }

    const sigCheck = verifyCheckpointSignature(cp, secretOptions);
    if (!sigCheck.valid) {
      anomalies.push({
        type: "INVALID_CHECKPOINT_SIGNATURE",
        checkpointId: cp.checkpointId,
        reason: sigCheck.reason,
      });
    } else {
      checkpointsVerified += 1;
    }

    if (verifiedHashBySeq.has(Number(cp.toSeq))) {
      const eventHashAtSeq = verifiedHashBySeq.get(Number(cp.toSeq));
      if (eventHashAtSeq !== cp.headHash) {
        anomalies.push({
          type: "CHECKPOINT_HEAD_HASH_MISMATCH",
          checkpointId: cp.checkpointId,
          toSeq: cp.toSeq,
          expected: eventHashAtSeq,
          actual: cp.headHash,
        });
      }
    }

    if (externalSink?.isConfigured?.()) {
      const extResult = await externalSink.verifyCheckpoint(cp);
      if (!extResult.verified) {
        externalAnchorStatus = "MISMATCH";
        anomalies.push({
          type: "EXTERNAL_CHECKPOINT_MISMATCH",
          checkpointId: cp.checkpointId,
          reason: extResult.reason,
        });
      }
    }

    expectedPrevCheckpointHash = cp.hmacSignature;
  }

  const hasTamperAnomaly = anomalies.some(
    (a) =>
      a.type !== "TRANSACTION_GUARANTEE_UNAVAILABLE" &&
      a.type !== "EXTERNAL_ANCHOR_REQUIRED_NOT_CONFIGURED",
  );

  let status = "VERIFIED";
  if (hasTamperAnomaly) {
    status = "TAMPERED";
    dispatchPassiveTelemetry(
      () =>
        dispatchSecurityAlertForIntegrityAnomaly({
          alertType: SECURITY_ALERT_TYPES.CHAIN_INTEGRITY_TAMPERED,
          partitionKey,
          severity: SECURITY_SEVERITIES.CRITICAL,
          message: "Security log hash-chain verification detected integrity anomalies.",
          anomalyCount: anomalies.length,
        }),
      "verifySecurityChain.tampered",
    );
  } else if (anomalies.length > 0) {
    status = "UNVERIFIED";
  }

  return {
    status,
    partitionKey,
    sequenceRange: {
      fromSeq: Number(events[0].sequence),
      toSeq: Number(lastObservedEvent.sequence),
    },
    verifiedCount,
    totalEventsChecked: events.length,
    headHash: lastObservedEvent.integrity?.eventHash || null,
    checkpointsVerified,
    externalAnchorStatus,
    transactionGuaranteeAvailable,
    anomalies,
  };
};
