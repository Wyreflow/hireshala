import crypto from "node:crypto";
import mongoose from "mongoose";
import logger from "../../../config/logger.config.js";
import { getRedisClient } from "../../../config/redis.config.js";
import {
  INCIDENT_SOURCES,
  INCIDENT_STATUSES,
  INVESTIGATION_NOTE_ACTIONS,
  RISK_LEVEL_TO_SEVERITY,
  RISK_LEVELS,
  SECURITY_PORTALS,
  SECURITY_SEVERITY_RANK,
} from "../constants/security.constants.js";
import {
  RISK_ESCALATION_CONFIG,
  RISK_LEVEL_THRESHOLDS,
  RISK_SCORING_WINDOW_SECONDS,
} from "../constants/riskScoring.constants.js";
import SecurityIncident from "../models/SecurityIncident.model.js";
import SecurityInvestigationNote from "../models/SecurityInvestigationNote.model.js";
import { sanitizeSecurityText, sha256Hex } from "../utils/canonicalize.util.js";
import {
  buildRiskScopeKey,
  checkGlobalEventRiskScored,
  computeScopeScoreFromBuckets,
  extractRiskScopes,
  getRiskBucketId,
  markGlobalEventRiskScored,
  readScopeWindowBuckets,
  recordBucketContribution,
  resolveSignalContribution,
} from "../utils/riskScoring.util.js";
import { dispatchPassiveTelemetry } from "../utils/passiveTelemetry.util.js";
import { dispatchSecurityAlertForRiskOutcome } from "./securityAlerts.service.js";

const RISK_LEVEL_RANK = Object.freeze({
  [RISK_LEVELS.LOW]: 1,
  [RISK_LEVELS.GUARDED]: 2,
  [RISK_LEVELS.ELEVATED]: 3,
  [RISK_LEVELS.HIGH]: 4,
  [RISK_LEVELS.CRITICAL]: 5,
});

const CLOSED_INCIDENT_STATUSES = new Set([
  INCIDENT_STATUSES.RESOLVED,
  INCIDENT_STATUSES.FALSE_POSITIVE,
]);

const ACTIVE_INCIDENT_STATUSES = new Set([
  INCIDENT_STATUSES.OPEN,
  INCIDENT_STATUSES.INVESTIGATING,
  INCIDENT_STATUSES.MITIGATED,
]);

const mergeBoundedUniqueStrings = (existingList = [], incomingList = [], maxItems = 30) => {
  const combined = Array.from(
    new Set([
      ...(Array.isArray(existingList) ? existingList : []),
      ...(Array.isArray(incomingList) ? incomingList : []),
    ]),
  ).filter(Boolean);
  return combined.slice(-maxItems);
};

const shouldReEscalateClosedIncident = (existing, assessment, nowDate) => {
  const closedAtMs = new Date(
    existing.resolvedAt || existing.updatedAt || existing.lastSeenAt || nowDate,
  ).getTime();
  const elapsedSeconds = Math.max(0, (nowDate.getTime() - closedAtMs) / 1000);

  if (existing.status === INCIDENT_STATUSES.FALSE_POSITIVE) {
    if (assessment.riskLevel === RISK_LEVELS.CRITICAL) {
      return { allow: true, reason: "CRITICAL_OVERRIDE_FALSE_POSITIVE" };
    }
    if (elapsedSeconds >= RISK_ESCALATION_CONFIG.FALSE_POSITIVE_SUPPRESS_SECONDS) {
      return { allow: true, reason: "FALSE_POSITIVE_WINDOW_ELAPSED" };
    }
    return { allow: false, reason: "FALSE_POSITIVE_SUPPRESSED" };
  }

  // RESOLVED
  if (
    assessment.riskLevel === RISK_LEVELS.HIGH ||
    assessment.riskLevel === RISK_LEVELS.CRITICAL
  ) {
    return { allow: true, reason: "RESOLVED_HIGH_OR_CRITICAL_RESURFACED" };
  }
  if (elapsedSeconds >= RISK_ESCALATION_CONFIG.REESCALATION_COOLDOWN_AFTER_RESOLVED_SECONDS) {
    return { allow: true, reason: "RESOLVED_COOLDOWN_ELAPSED" };
  }
  return { allow: false, reason: "RESOLVED_COOLDOWN_ACTIVE" };
};

const pickPrimaryEscalationScope = (scopeEvaluations = []) => {
  const candidates = scopeEvaluations.filter(
    (s) => s.score >= RISK_ESCALATION_CONFIG.MIN_ESCALATION_SCORE,
  );
  if (candidates.length === 0) return null;

  const priority = {
    actor_ip: 5,
    actor: 4,
    session: 3,
    ip: 2,
    resource: 1,
  };

  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return (priority[b.scopeType] || 0) - (priority[a.scopeType] || 0);
  });
  return candidates[0];
};

const RISK_LEVEL_VALUES_ORDERED = [
  RISK_LEVELS.LOW,
  RISK_LEVELS.GUARDED,
  RISK_LEVELS.ELEVATED,
  RISK_LEVELS.HIGH,
  RISK_LEVELS.CRITICAL,
];

const isEligibleOwnedThresholdIncident = (candidate, event, primaryScope) => {
  if (!candidate || candidate.incidentSource !== INCIDENT_SOURCES.EVENT_THRESHOLD) return false;
  if (!ACTIVE_INCIDENT_STATUSES.has(candidate.status)) return false;

  const eventActorId = event?.actor?.userId ? String(event.actor.userId) : null;
  const candidateActorId = candidate?.actorUserId ? String(candidate.actorUserId) : null;
  const eventIpHash = event?.request?.ipHash ? String(event.request.ipHash) : null;
  const candidateIpHash = candidate?.primaryIpHash ? String(candidate.primaryIpHash) : null;

  if (primaryScope.scopeType === "actor_ip") {
    return Boolean(
      eventActorId &&
        candidateActorId &&
        candidateActorId === eventActorId &&
        eventIpHash &&
        candidateIpHash &&
        candidateIpHash === eventIpHash,
    );
  }

  if (primaryScope.scopeType === "actor") {
    return Boolean(eventActorId && candidateActorId && candidateActorId === eventActorId);
  }

  if (primaryScope.scopeType === "ip") {
    return Boolean(eventIpHash && candidateIpHash && candidateIpHash === eventIpHash);
  }
  return false;
};

const buildOwnedThresholdAdoptionFilter = (candidate, event, primaryScope) => {
  if (!isEligibleOwnedThresholdIncident(candidate, event, primaryScope)) return null;

  const eventIpHash = event?.request?.ipHash ? String(event.request.ipHash) : null;
  if (primaryScope.scopeType === "actor_ip") {
    return {
      _id: candidate._id,
      incidentSource: INCIDENT_SOURCES.EVENT_THRESHOLD,
      status: { $in: Array.from(ACTIVE_INCIDENT_STATUSES) },
      actorUserId: candidate.actorUserId,
      primaryIpHash: eventIpHash,
    };
  }
  if (primaryScope.scopeType === "actor") {
    return {
      _id: candidate._id,
      incidentSource: INCIDENT_SOURCES.EVENT_THRESHOLD,
      status: { $in: Array.from(ACTIVE_INCIDENT_STATUSES) },
      actorUserId: candidate.actorUserId,
    };
  }
  if (primaryScope.scopeType === "ip") {
    return {
      _id: candidate._id,
      incidentSource: INCIDENT_SOURCES.EVENT_THRESHOLD,
      status: { $in: Array.from(ACTIVE_INCIDENT_STATUSES) },
      primaryIpHash: eventIpHash,
    };
  }
  return null;
};

const escalateScopeToIncident = async ({
  event,
  primaryScope,
  riskScopes,
  incidentIdFromEvent = null,
  reuseOwnedThresholdIncident = false,
  nowDate,
  connection = mongoose.connection,
  models = {},
}) => {
  const SecurityIncidentModel = models.SecurityIncident || SecurityIncident;
  const SecurityInvestigationNoteModel =
    models.SecurityInvestigationNote || SecurityInvestigationNote;

  const canWriteDb =
    Boolean(models.SecurityIncident) || (connection && connection.readyState === 1);
  if (!canWriteDb) {
    return {
      escalated: false,
      action: "SKIPPED_DB_UNAVAILABLE",
      degradedReason: "DB_UNAVAILABLE",
      incidentId: null,
    };
  }

  const dedupKey = sha256Hex(
    `risk_escalation:v1:${primaryScope.scopeType}:${primaryScope.scopeKey}`,
  );
  const mappedSeverity = RISK_LEVEL_TO_SEVERITY[primaryScope.riskLevel] || "LOW";

  // 1. Canonical risk-escalation dedupKey is the single concurrency authority.
  let existing = await SecurityIncidentModel.findOne({ dedupKey });

  // 2. If explicitly requested for a single-scope owned threshold incident and no canonical
  //    incident exists, atomically claim the eligible threshold incident onto canonical dedupKey
  //    so concurrent writers cannot adopt different threshold incidents for the same scope.
  const targetEventIncidentId = incidentIdFromEvent || event?.incidentId || null;
  if (!existing && reuseOwnedThresholdIncident === true && targetEventIncidentId) {
    const thresholdCandidate = await SecurityIncidentModel.findOne({ _id: targetEventIncidentId });
    const adoptionFilter = buildOwnedThresholdAdoptionFilter(
      thresholdCandidate,
      event,
      primaryScope,
    );
    if (adoptionFilter) {
      try {
        const adopted =
          typeof SecurityIncidentModel.findOneAndUpdate === "function"
            ? await SecurityIncidentModel.findOneAndUpdate(
                adoptionFilter,
                {
                  $set: {
                    dedupKey,
                    incidentSource: INCIDENT_SOURCES.RISK_ESCALATION,
                  },
                },
                { new: true },
              )
            : null;
        if (adopted) {
          existing = adopted;
        }
      } catch (error) {
        if (error?.code === 11000) {
          existing = await SecurityIncidentModel.findOne({ dedupKey });
        } else {
          throw error;
        }
      }
      if (!existing) {
        existing = await SecurityIncidentModel.findOne({ dedupKey });
      }
    }
  }

  const nextRiskScopesPayload = {
    actorKey: riskScopes.actorKey,
    ipKey: riskScopes.ipKey,
    resourceKey: riskScopes.resourceKey,
    sessionKey: riskScopes.sessionKey,
    actorIpKey: riskScopes.actorIpKey,
  };

  if (!existing) {
    const portal = event?.actor?.portal || SECURITY_PORTALS.PUBLIC;
    const title = sanitizeSecurityText(
      `Risk escalation (${primaryScope.riskLevel}) on ${portal} via ${primaryScope.scopeType}`,
      200,
    );

    try {
      const created = await SecurityIncidentModel.create({
        dedupKey,
        title,
        category: event?.category || "AUTH",
        eventType: event?.eventType || "RISK_ESCALATION",
        severity: mappedSeverity,
        portal,
        status: INCIDENT_STATUSES.OPEN,
        actorUserId: event?.actor?.userId || null,
        primaryIpHash: event?.request?.ipHash || null,
        maxRiskScore: primaryScope.score,
        currentRiskScore: primaryScope.score,
        riskLevel: primaryScope.riskLevel,
        incidentSource: INCIDENT_SOURCES.RISK_ESCALATION,
        contributingSignals: primaryScope.contributingSignals,
        correlationPatterns: primaryScope.correlationPatterns,
        scoringWindowSeconds: RISK_SCORING_WINDOW_SECONDS,
        riskScopes: nextRiskScopesPayload,
        escalatedAt: nowDate,
        lastEvaluatedAt: nowDate,
        eventCount: 1,
        firstSeenAt: nowDate,
        lastSeenAt: nowDate,
      });

      const thresholdRefSuffix = targetEventIncidentId
        ? ` Related threshold incident: ${String(targetEventIncidentId)}.`
        : "";
      await SecurityInvestigationNoteModel.create({
        noteId: crypto.randomUUID(),
        incidentId: created._id,
        eventId: event?.eventId || null,
        actionType: INVESTIGATION_NOTE_ACTIONS.RISK_ESCALATED,
        authorId: null,
        authorRole: "system",
        previousStatus: null,
        nextStatus: INCIDENT_STATUSES.OPEN,
        note: sanitizeSecurityText(
          `Risk escalation opened (${primaryScope.riskLevel}, score ${primaryScope.score}/100). Signals: ${primaryScope.contributingSignals.join(", ")}.${thresholdRefSuffix}`,
          2000,
        ),
      });

      return {
        escalated: true,
        action: "CREATED",
        newlyEscalated: true,
        incidentId: created._id,
        dedupKey,
        riskLevel: primaryScope.riskLevel,
        score: primaryScope.score,
      };
    } catch (error) {
      if (error?.code === 11000) {
        existing = await SecurityIncidentModel.findOne({ dedupKey });
      } else {
        throw error;
      }
    }
  }

  if (!existing) {
    return { escalated: false, action: "RACE_NOT_FOUND", incidentId: null };
  }

  const mergedSignals = mergeBoundedUniqueStrings(
    existing.contributingSignals,
    primaryScope.contributingSignals,
    30,
  );
  const mergedCorrelations = mergeBoundedUniqueStrings(
    existing.correlationPatterns,
    primaryScope.correlationPatterns,
    15,
  );

  // Active open/investigating/mitigated incident: atomic upgrade claim so concurrent writers
  // cannot emit duplicate transition notes, preserving status/assignee/legalHold/resolution history.
  if (ACTIVE_INCIDENT_STATUSES.has(existing.status)) {
    const prevLevel = existing.riskLevel || RISK_LEVELS.LOW;
    const prevRank = RISK_LEVEL_RANK[prevLevel] || 0;
    const targetRank = RISK_LEVEL_RANK[primaryScope.riskLevel] || 0;
    const lowerLevels = RISK_LEVEL_VALUES_ORDERED.filter(
      (lvl) => (RISK_LEVEL_RANK[lvl] || 0) < targetRank,
    );
    const nextSeverity =
      (SECURITY_SEVERITY_RANK[mappedSeverity] || 0) >
      (SECURITY_SEVERITY_RANK[existing.severity] || 0)
        ? mappedSeverity
        : existing.severity;

    let upgradedWon = false;
    let scoreWriteWon = false;
    const scoreProgressOrFilter = [
      { lastEvaluatedAt: null },
      { lastEvaluatedAt: { $exists: false } },
      { lastEvaluatedAt: { $lt: nowDate } },
      { lastEvaluatedAt: nowDate, currentRiskScore: { $lt: primaryScope.score } },
    ];

    if (targetRank > prevRank && typeof SecurityIncidentModel.findOneAndUpdate === "function") {
      const claimed = await SecurityIncidentModel.findOneAndUpdate(
        {
          _id: existing._id,
          status: { $in: Array.from(ACTIVE_INCIDENT_STATUSES) },
          riskLevel: { $in: lowerLevels },
          $or: scoreProgressOrFilter,
        },
        {
          $inc: { eventCount: 1 },
          $max: {
            maxRiskScore: primaryScope.score,
            lastSeenAt: nowDate,
          },
          $set: {
            currentRiskScore: primaryScope.score,
            riskLevel: primaryScope.riskLevel,
            severity: nextSeverity,
            contributingSignals: mergedSignals,
            correlationPatterns: mergedCorrelations,
            scoringWindowSeconds: RISK_SCORING_WINDOW_SECONDS,
            riskScopes:
              existing.riskScopes?.actorIpKey || existing.riskScopes?.actorKey
                ? existing.riskScopes
                : nextRiskScopesPayload,
            escalatedAt: existing.escalatedAt || nowDate,
            lastEvaluatedAt: nowDate,
          },
        },
        { new: true },
      );

      if (claimed) {
        upgradedWon = true;
        scoreWriteWon = true;
        await SecurityInvestigationNoteModel.create({
          noteId: crypto.randomUUID(),
          incidentId: existing._id,
          eventId: event?.eventId || null,
          actionType: INVESTIGATION_NOTE_ACTIONS.RISK_ESCALATED,
          authorId: null,
          authorRole: "system",
          previousStatus: claimed.status,
          nextStatus: claimed.status,
          note: sanitizeSecurityText(
            `Risk level escalated from ${prevLevel} to ${primaryScope.riskLevel} (score ${primaryScope.score}/100).`,
            2000,
          ),
        });
      }
    }

    if (!upgradedWon) {
      // Atomic conditional update: only write currentRiskScore if evaluation timestamp is newer
      // (allowing score decay over time) or equal-timestamp score is strictly higher.
      const claimedScoreWrite =
        typeof SecurityIncidentModel.findOneAndUpdate === "function"
          ? await SecurityIncidentModel.findOneAndUpdate(
              {
                _id: existing._id,
                status: { $in: Array.from(ACTIVE_INCIDENT_STATUSES) },
                $or: scoreProgressOrFilter,
              },
              {
                $inc: { eventCount: 1 },
                $max: {
                  maxRiskScore: primaryScope.score,
                  lastSeenAt: nowDate,
                },
                $set: {
                  currentRiskScore: primaryScope.score,
                  contributingSignals: mergedSignals,
                  correlationPatterns: mergedCorrelations,
                  scoringWindowSeconds: RISK_SCORING_WINDOW_SECONDS,
                  riskScopes:
                    existing.riskScopes?.actorIpKey || existing.riskScopes?.actorKey
                      ? existing.riskScopes
                      : nextRiskScopesPayload,
                  escalatedAt: existing.escalatedAt || nowDate,
                  lastEvaluatedAt: nowDate,
                },
              },
              { new: true },
            )
          : null;

      if (claimedScoreWrite) {
        scoreWriteWon = true;
      } else {
        // Stale or lower concurrent evaluation lost the score claim: update counters/metadata
        // without regressing currentRiskScore or lastEvaluatedAt.
        await SecurityIncidentModel.updateOne(
          {
            _id: existing._id,
            status: { $in: Array.from(ACTIVE_INCIDENT_STATUSES) },
          },
          {
            $inc: { eventCount: 1 },
            $max: {
              maxRiskScore: primaryScope.score,
              lastSeenAt: nowDate,
            },
            $set: {
              contributingSignals: mergedSignals,
              correlationPatterns: mergedCorrelations,
              scoringWindowSeconds: RISK_SCORING_WINDOW_SECONDS,
              riskScopes:
                existing.riskScopes?.actorIpKey || existing.riskScopes?.actorKey
                  ? existing.riskScopes
                  : nextRiskScopesPayload,
              escalatedAt: existing.escalatedAt || nowDate,
            },
          },
        );
      }
    }

    return {
      escalated: false,
      action: "UPDATED_EXISTING",
      newlyEscalated: false,
      levelUpgraded: upgradedWon,
      scoreUpdated: scoreWriteWon,
      incidentId: existing._id,
      dedupKey,
      riskLevel: upgradedWon ? primaryScope.riskLevel : existing.riskLevel,
      score: primaryScope.score,
    };
  }

  // Closed incident (RESOLVED / FALSE_POSITIVE): atomic conditional re-escalation preserving
  // resolvedAt/resolvedBy/assignedTo/legalHold and appending a new investigation note.
  if (CLOSED_INCIDENT_STATUSES.has(existing.status)) {
    const decision = shouldReEscalateClosedIncident(existing, primaryScope, nowDate);
    if (!decision.allow) {
      await SecurityIncidentModel.updateOne(
        { _id: existing._id },
        { $set: { lastEvaluatedAt: nowDate } },
      );
      return {
        escalated: false,
        action: "SUPPRESSED",
        reason: decision.reason,
        incidentId: existing._id,
        dedupKey,
      };
    }

    const nextSeverity =
      (SECURITY_SEVERITY_RANK[mappedSeverity] || 0) >
      (SECURITY_SEVERITY_RANK[existing.severity] || 0)
        ? mappedSeverity
        : existing.severity;

    const reopened =
      typeof SecurityIncidentModel.findOneAndUpdate === "function"
        ? await SecurityIncidentModel.findOneAndUpdate(
            { _id: existing._id, status: existing.status },
            {
              $inc: { eventCount: 1, reEscalationCount: 1 },
              $max: {
                maxRiskScore: primaryScope.score,
                lastSeenAt: nowDate,
              },
              $set: {
                status: INCIDENT_STATUSES.OPEN,
                currentRiskScore: primaryScope.score,
                riskLevel: primaryScope.riskLevel,
                severity: nextSeverity,
                contributingSignals: mergedSignals,
                correlationPatterns: mergedCorrelations,
                reEscalatedAt: nowDate,
                lastEvaluatedAt: nowDate,
              },
            },
            { new: true },
          )
        : null;

    if (!reopened) {
      return {
        escalated: false,
        action: "UPDATED_EXISTING",
        newlyEscalated: false,
        incidentId: existing._id,
        dedupKey,
      };
    }

    await SecurityInvestigationNoteModel.create({
      noteId: crypto.randomUUID(),
      incidentId: existing._id,
      eventId: event?.eventId || null,
      actionType: INVESTIGATION_NOTE_ACTIONS.RISK_REESCALATED,
      authorId: null,
      authorRole: "system",
      previousStatus: existing.status,
      nextStatus: INCIDENT_STATUSES.OPEN,
      note: sanitizeSecurityText(
        `Incident re-escalated from ${existing.status} (${decision.reason}) at ${primaryScope.riskLevel} (score ${primaryScope.score}/100).`,
        2000,
      ),
    });

    return {
      escalated: true,
      action: "RE_ESCALATED",
      newlyEscalated: true,
      reason: decision.reason,
      incidentId: existing._id,
      dedupKey,
      riskLevel: primaryScope.riskLevel,
      score: primaryScope.score,
    };
  }

  return { escalated: false, action: "UNCHANGED", incidentId: existing._id, dedupKey };
};

/**
 * Passive Redis-backed risk scoring and incident escalation for any recorded SecurityEvent.
 * - Per-scope atomic Lua idempotency + global completion marked ONLY after all Redis scopes succeed.
 * - Never enforces blocks, lockouts, permission changes, or revocations.
 * - Honestly reports `authority: "local_degraded"` when Redis is unavailable/unready.
 */
export const scoreRecordedSecurityEvent = async (event, options = {}) => {
  const {
    redisClientProvider = getRedisClient,
    connection = mongoose.connection,
    models = {},
    allowDegradedEscalation = false,
    reuseOwnedThresholdIncident = false,
  } = options;

  try {
    if (!event || typeof event !== "object") {
      return { scored: false, reason: "INVALID_EVENT" };
    }

    const eventId = event.eventId;
    const occurredAtDate = event.occurredAt ? new Date(event.occurredAt) : new Date();
    const occurredAtMs = Number.isNaN(occurredAtDate.getTime())
      ? Date.now()
      : occurredAtDate.getTime();

    const globalCheck = await checkGlobalEventRiskScored(eventId, { redisClientProvider });
    if (globalCheck.alreadyScored) {
      return {
        scored: false,
        duplicate: true,
        reason: "EVENT_ALREADY_SCORED",
        eventId: eventId || null,
        authority: globalCheck.authority,
      };
    }

    const scopes = extractRiskScopes(event);
    if (scopes.activeScopes.length === 0) {
      return {
        scored: false,
        reason: "NO_CORRELATABLE_SCOPE",
        eventId,
        authority: globalCheck.authority,
      };
    }

    const contribution = resolveSignalContribution(event);
    const bucketId = getRiskBucketId(occurredAtMs);
    let allRedisWritesSucceeded = true;
    let allRedisReadsSucceeded = true;
    let anyNewScopeApplied = false;

    const scopeEvaluations = [];
    for (const scope of scopes.activeScopes) {
      const writeRes = await recordBucketContribution(
        scope.type,
        scope.key,
        bucketId,
        contribution,
        eventId,
        { redisClientProvider },
      );
      if (writeRes.authority !== "redis") {
        allRedisWritesSucceeded = false;
      }
      if (writeRes.appliedThisCall) {
        anyNewScopeApplied = true;
      }

      const readRes = await readScopeWindowBuckets(scope.type, scope.key, bucketId, {
        redisClientProvider,
      });
      if (readRes.authority !== "redis") {
        allRedisReadsSucceeded = false;
      }

      const computed = computeScopeScoreFromBuckets(readRes.snapshots);
      scopeEvaluations.push({
        scopeType: scope.type,
        scopeKey: scope.key,
        appliedThisCall: writeRes.appliedThisCall,
        ...computed,
      });
    }

    // Only mark event globally scored after ALL Redis writes AND reads succeed.
    // If a Redis write or scope read fails, leave global completion unset so retry completes cleanly.
    let globalCompletionClaimed = false;
    if (allRedisWritesSucceeded && allRedisReadsSucceeded) {
      globalCompletionClaimed = await markGlobalEventRiskScored(eventId, {
        redisClientProvider,
        targetAuthority: "redis",
      });
    } else if (!allRedisWritesSucceeded && globalCheck.authority !== "redis") {
      // Pure local degraded path: record in bounded local memory map only
      globalCompletionClaimed = await markGlobalEventRiskScored(eventId, {
        redisClientProvider,
        targetAuthority: "local_degraded",
      });
    }

    if (!anyNewScopeApplied && !globalCompletionClaimed) {
      const highestDup = scopeEvaluations.reduce(
        (best, curr) => (!best || curr.score > best.score ? curr : best),
        null,
      );
      return {
        scored: false,
        duplicate: true,
        reason: "EVENT_ALREADY_SCORED_IN_SCOPES",
        eventId,
        highestScore: highestDup?.score ?? 0,
        highestRiskLevel: highestDup?.riskLevel ?? RISK_LEVELS.LOW,
        authority: allRedisWritesSucceeded && allRedisReadsSucceeded ? "redis" : "local_degraded",
        authoritative: allRedisWritesSucceeded && allRedisReadsSucceeded,
        degraded: !(allRedisWritesSucceeded && allRedisReadsSucceeded),
      };
    }

    const authority =
      allRedisWritesSucceeded && allRedisReadsSucceeded ? "redis" : "local_degraded";
    const authoritative = authority === "redis";
    const degraded = !authoritative;

    const highest = scopeEvaluations.reduce(
      (best, curr) => (!best || curr.score > best.score ? curr : best),
      null,
    );

    const primaryEscalationScope = pickPrimaryEscalationScope(scopeEvaluations);

    let escalation = { escalated: false, action: "BELOW_THRESHOLD" };
    if (primaryEscalationScope) {
      if (!authoritative && !allowDegradedEscalation) {
        escalation = {
          escalated: false,
          action: "DEFERRED_DEGRADED_AUTHORITY",
          degradedReason: "LOCAL_FALLBACK_NOT_GLOBALLY_AUTHORITATIVE",
          wouldEscalateLevel: primaryEscalationScope.riskLevel,
          wouldEscalateScore: primaryEscalationScope.score,
        };
      } else {
        escalation = await escalateScopeToIncident({
          event,
          primaryScope: primaryEscalationScope,
          riskScopes: scopes,
          incidentIdFromEvent: options.incidentIdFromEvent || event?.incidentId || null,
          reuseOwnedThresholdIncident,
          nowDate: occurredAtDate,
          connection,
          models,
        });

        if (
          escalation &&
          (escalation.action === "CREATED" ||
            escalation.action === "RE_ESCALATED" ||
            escalation.levelUpgraded === true)
        ) {
          dispatchPassiveTelemetry(
            () =>
              dispatchSecurityAlertForRiskOutcome(
                {
                  event,
                  primaryScope: primaryEscalationScope,
                  escalation,
                },
                {
                  redisClientProvider,
                  connection,
                  ...(options.alertOptions || {}),
                },
              ),
            "scoreRecordedSecurityEvent.securityAlerts",
          );
        }
      }
    }

    return {
      scored: true,
      duplicate: false,
      eventId,
      contribution: {
        ruleId: contribution.ruleId,
        weight: contribution.weight,
        explanation: contribution.explanation,
      },
      highestScore: highest?.score ?? 0,
      highestRiskLevel: highest?.riskLevel ?? RISK_LEVELS.LOW,
      scopeEvaluations,
      authority,
      authoritative,
      degraded,
      degradedReason: degraded ? "REDIS_UNAVAILABLE_LOCAL_FALLBACK" : null,
      escalation,
    };
  } catch (error) {
    logger.warn("Risk scoring suppressed non-fatal error", {
      eventId: event?.eventId || null,
      message: error?.message,
    });
    return {
      scored: false,
      degraded: true,
      authoritative: false,
      error: error?.message || "RISK_SCORING_FAILED",
    };
  }
};

/**
 * Inspect current risk score & level for any known scope identifier without mutating state.
 */
export const getScopeRiskSummary = async (
  { scopeType, rawIdentifier, hashedKey = null, nowMs = Date.now() } = {},
  { redisClientProvider = getRedisClient } = {},
) => {
  if (!scopeType || (!rawIdentifier && !hashedKey)) {
    return { available: false, reason: "INVALID_SCOPE_QUERY", score: 0, riskLevel: RISK_LEVELS.LOW };
  }

  const key = hashedKey
    ? String(hashedKey)
    : buildRiskScopeKey(scopeType, rawIdentifier);
  const bucketId = getRiskBucketId(nowMs);
  const readRes = await readScopeWindowBuckets(scopeType, key, bucketId, { redisClientProvider });
  const computed = computeScopeScoreFromBuckets(readRes.snapshots);

  return {
    available: true,
    scopeType,
    authority: readRes.authority,
    authoritative: readRes.authority === "redis",
    degraded: readRes.authority !== "redis",
    windowSeconds: RISK_SCORING_WINDOW_SECONDS,
    ...computed,
  };
};

export const RISK_THRESHOLDS_SUMMARY = RISK_LEVEL_THRESHOLDS;
