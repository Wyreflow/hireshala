import mongoose from "mongoose";
import { escapeSearchTerm } from "../../../utils/regex.util.js";
import SecurityEvent from "../models/SecurityEvent.model.js";
import SecurityIncident from "../models/SecurityIncident.model.js";
import SecurityInvestigationNote from "../models/SecurityInvestigationNote.model.js";
import SecurityCheckpoint from "../models/SecurityCheckpoint.model.js";
import SecurityChainHead from "../models/SecurityChainHead.model.js";

const buildDateRangeFilter = (startDate, endDate) => {
  if (!startDate && !endDate) return null;
  const range = {};
  if (startDate) {
    range.$gte = new Date(startDate);
  }
  if (endDate) {
    const end = new Date(endDate);
    if (!Number.isNaN(end.getTime())) {
      if (String(endDate).length <= 10) {
        end.setUTCHours(23, 59, 59, 999);
      }
      range.$lte = end;
    }
  }
  return Object.keys(range).length > 0 ? range : null;
};

/**
 * Strips potentially raw IP literal from request subdocument on dashboard read paths.
 */
export const projectSafeEventRecord = (doc) => {
  if (!doc) return null;
  const plain = typeof doc.toObject === "function" ? doc.toObject() : { ...doc };
  if (plain.request && typeof plain.request === "object") {
    const { ipAddress: _ignoredIp, ...safeReq } = plain.request;
    plain.request = safeReq;
  }
  return plain;
};

export const buildSecurityEventsFilter = ({
  portal,
  category,
  severity,
  eventType,
  ruleId,
  incidentId,
  actorUserId,
  matchedActorUserIds = [],
  ipHash,
  search,
  startDate,
  endDate,
} = {}) => {
  const filter = {};
  if (portal) filter["actor.portal"] = portal;
  if (category) filter.category = category;
  if (severity) filter.severity = severity;
  if (eventType) filter.eventType = eventType;
  if (ruleId) filter["evidence.ruleId"] = ruleId;
  if (incidentId && mongoose.Types.ObjectId.isValid(incidentId)) {
    filter.incidentId = new mongoose.Types.ObjectId(String(incidentId));
  }
  if (actorUserId && mongoose.Types.ObjectId.isValid(actorUserId)) {
    filter["actor.userId"] = new mongoose.Types.ObjectId(String(actorUserId));
  }
  if (ipHash) filter["request.ipHash"] = ipHash;

  const dateRange = buildDateRangeFilter(startDate, endDate);
  if (dateRange) filter.occurredAt = dateRange;

  const escaped = escapeSearchTerm(search);
  if (escaped) {
    filter.$or = [
      { eventId: { $regex: escaped, $options: "i" } },
      { eventType: { $regex: escaped, $options: "i" } },
      { "evidence.ruleId": { $regex: escaped, $options: "i" } },
      { "request.path": { $regex: escaped, $options: "i" } },
      { "resource.summary": { $regex: escaped, $options: "i" } },
      { "actor.accountRef": { $regex: escaped, $options: "i" } },
      { "actor.emailMasked": { $regex: escaped, $options: "i" } },
      ...(Array.isArray(matchedActorUserIds) && matchedActorUserIds.length > 0
        ? [{ "actor.userId": { $in: matchedActorUserIds } }]
        : []),
    ];
  }
  return filter;
};

export const findSecurityEvents = async (
  params,
  { SecurityEventModel = SecurityEvent } = {},
) => {
  const page = Math.max(1, Number(params?.page) || 1);
  const limit = Math.max(1, Math.min(100, Number(params?.limit) || 20));
  const skip = (page - 1) * limit;
  const sortDirection = params?.sortOrder === "asc" ? 1 : -1;
  const filter = buildSecurityEventsFilter(params);

  const [rows, totalRecords] = await Promise.all([
    SecurityEventModel.find(filter)
      .select("-request.ipAddress")
      .sort({ occurredAt: sortDirection, sequence: sortDirection })
      .skip(skip)
      .limit(limit)
      .lean(),
    SecurityEventModel.countDocuments(filter),
  ]);

  return {
    events: rows.map(projectSafeEventRecord),
    totalRecords,
  };
};

export const findSecurityEventsForExport = async (
  params,
  { SecurityEventModel = SecurityEvent } = {},
) => {
  const limit = Math.max(1, Math.min(2000, Number(params?.limit) || 500));
  const sortDirection = params?.sortOrder === "asc" ? 1 : -1;
  const filter = buildSecurityEventsFilter(params);

  const rows = await SecurityEventModel.find(filter)
    .select("-request.ipAddress")
    .sort({ occurredAt: sortDirection, sequence: sortDirection })
    .limit(limit)
    .lean();

  return rows.map(projectSafeEventRecord);
};

export const findSecurityEventByIdentifier = async (
  identifier,
  { SecurityEventModel = SecurityEvent } = {},
) => {
  const trimmed = String(identifier || "").trim();
  if (!trimmed) return null;

  const query = mongoose.Types.ObjectId.isValid(trimmed)
    ? { $or: [{ eventId: trimmed }, { _id: new mongoose.Types.ObjectId(trimmed) }] }
    : { eventId: trimmed };

  const doc = await SecurityEventModel.findOne(query).select("-request.ipAddress").lean();
  return projectSafeEventRecord(doc);
};

export const buildSecurityIncidentsFilter = ({
  status,
  severity,
  riskLevel,
  incidentSource,
  portal,
  legalHold,
  assignedTo,
  matchedActorUserIds = [],
  search,
  startDate,
  endDate,
} = {}) => {
  const filter = {};
  if (status) filter.status = status;
  if (severity) filter.severity = severity;
  if (riskLevel) filter.riskLevel = riskLevel;
  if (incidentSource) filter.incidentSource = incidentSource;
  if (portal) filter.portal = portal;
  if (typeof legalHold === "boolean") filter.legalHold = legalHold;
  if (assignedTo && mongoose.Types.ObjectId.isValid(assignedTo)) {
    filter.assignedTo = new mongoose.Types.ObjectId(String(assignedTo));
  }

  const dateRange = buildDateRangeFilter(startDate, endDate);
  if (dateRange) filter.lastSeenAt = dateRange;

  const escaped = escapeSearchTerm(search);
  if (escaped) {
    filter.$or = [
      { title: { $regex: escaped, $options: "i" } },
      { eventType: { $regex: escaped, $options: "i" } },
      { dedupKey: { $regex: escaped, $options: "i" } },
      { contributingSignals: { $regex: escaped, $options: "i" } },
      ...(Array.isArray(matchedActorUserIds) && matchedActorUserIds.length > 0
        ? [{ actorUserId: { $in: matchedActorUserIds } }]
        : []),
    ];
  }
  return filter;
};

export const findSecurityIncidents = async (
  params,
  { SecurityIncidentModel = SecurityIncident } = {},
) => {
  const page = Math.max(1, Number(params?.page) || 1);
  const limit = Math.max(1, Math.min(100, Number(params?.limit) || 20));
  const skip = (page - 1) * limit;
  const filter = buildSecurityIncidentsFilter(params);

  const [incidents, totalRecords] = await Promise.all([
    SecurityIncidentModel.find(filter)
      .sort({ lastSeenAt: -1, maxRiskScore: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    SecurityIncidentModel.countDocuments(filter),
  ]);

  return { incidents, totalRecords };
};

export const findSecurityIncidentWithContext = async (
  incidentId,
  {
    SecurityIncidentModel = SecurityIncident,
    SecurityInvestigationNoteModel = SecurityInvestigationNote,
    SecurityEventModel = SecurityEvent,
  } = {},
) => {
  const incident = await SecurityIncidentModel.findById(incidentId).lean();
  if (!incident) return null;

  const [notes, relatedEventsRaw] = await Promise.all([
    SecurityInvestigationNoteModel.find({ incidentId: incident._id })
      .sort({ createdAt: 1 })
      .limit(100)
      .lean(),
    SecurityEventModel.find({ incidentId: incident._id })
      .select("-request.ipAddress")
      .sort({ occurredAt: -1 })
      .limit(25)
      .lean(),
  ]);

  return {
    incident,
    notes,
    relatedEvents: relatedEventsRaw.map(projectSafeEventRecord),
  };
};

export const aggregateSecurityStats = async (
  { portal, hours = 24 } = {},
  {
    SecurityEventModel = SecurityEvent,
    SecurityIncidentModel = SecurityIncident,
    SecurityCheckpointModel = SecurityCheckpoint,
    SecurityChainHeadModel = SecurityChainHead,
  } = {},
) => {
  const since = new Date(Date.now() - Math.max(1, Number(hours) || 24) * 3600 * 1000);
  const eventMatch = { occurredAt: { $gte: since } };
  if (portal) eventMatch["actor.portal"] = portal;

  const incidentMatch = {};
  if (portal) incidentMatch.portal = portal;

  const [eventSeverityAgg, portalAgg, categoryAgg, incidentStatusAgg, riskIncidentAgg, latestCheckpoint, chainHeads] =
    await Promise.all([
      SecurityEventModel.aggregate([
        { $match: eventMatch },
        { $group: { _id: "$severity", count: { $sum: 1 } } },
      ]),
      SecurityEventModel.aggregate([
        { $match: { occurredAt: { $gte: since } } },
        { $group: { _id: "$actor.portal", count: { $sum: 1 } } },
      ]),
      SecurityEventModel.aggregate([
        { $match: eventMatch },
        { $group: { _id: "$category", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      SecurityIncidentModel.aggregate([
        { $match: incidentMatch },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      SecurityIncidentModel.aggregate([
        { $match: { ...incidentMatch, status: { $in: ["OPEN", "INVESTIGATING", "MITIGATED"] } } },
        { $group: { _id: "$riskLevel", count: { $sum: 1 }, maxScore: { $max: "$currentRiskScore" } } },
      ]),
      SecurityCheckpointModel.findOne().sort({ createdAt: -1 }).lean(),
      SecurityChainHeadModel.find().sort({ _id: -1 }).limit(6).lean(),
    ]);

  return {
    windowHours: Number(hours) || 24,
    since: since.toISOString(),
    eventSeverityAgg,
    portalAgg,
    categoryAgg,
    incidentStatusAgg,
    riskIncidentAgg,
    latestCheckpoint,
    chainHeads,
  };
};

export const aggregateSecurityAnalytics = async (
  { portal, hours = 24 } = {},
  { SecurityEventModel = SecurityEvent, SecurityIncidentModel = SecurityIncident } = {},
) => {
  const since = new Date(Date.now() - Math.max(1, Number(hours) || 24) * 3600 * 1000);
  const match = { occurredAt: { $gte: since } };
  if (portal) match["actor.portal"] = portal;

  const [timeline, topRules, topCategories, topCorrelations] = await Promise.all([
    SecurityEventModel.aggregate([
      { $match: match },
      {
        $group: {
          _id: {
            hour: { $dateToString: { format: "%Y-%m-%dT%H:00:00Z", date: "$occurredAt" } },
            severity: "$severity",
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { "_id.hour": 1 } },
    ]),
    SecurityEventModel.aggregate([
      { $match: match },
      {
        $group: {
          _id: "$evidence.ruleId",
          count: { $sum: 1 },
          highOrCritical: {
            $sum: { $cond: [{ $in: ["$severity", ["HIGH", "CRITICAL"]] }, 1, 0] },
          },
        },
      },
      { $sort: { count: -1 } },
      { $limit: 12 },
    ]),
    SecurityEventModel.aggregate([
      { $match: match },
      { $group: { _id: "$category", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    SecurityIncidentModel.aggregate([
      { $match: { lastSeenAt: { $gte: since }, ...(portal ? { portal } : {}) } },
      { $unwind: "$correlationPatterns" },
      { $group: { _id: "$correlationPatterns", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 },
    ]),
  ]);

  return {
    windowHours: Number(hours) || 24,
    since: since.toISOString(),
    timeline,
    topRules,
    topCategories,
    topCorrelations,
  };
};

export const aggregateFlaggedIps = async (
  { portal, hours = 24, page = 1, limit = 20 } = {},
  { SecurityEventModel = SecurityEvent } = {},
) => {
  const since = new Date(Date.now() - Math.max(1, Number(hours) || 24) * 3600 * 1000);
  const match = {
    occurredAt: { $gte: since },
    "request.ipHash": { $ne: null },
  };
  if (portal) match["actor.portal"] = portal;

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.max(1, Math.min(100, Number(limit) || 20));
  const skip = (pageNum - 1) * limitNum;

  const grouped = await SecurityEventModel.aggregate([
    { $match: match },
    {
      $group: {
        _id: "$request.ipHash",
        eventCount: { $sum: 1 },
        highCount: {
          $sum: { $cond: [{ $eq: ["$severity", "HIGH"] }, 1, 0] },
        },
        criticalCount: {
          $sum: { $cond: [{ $eq: ["$severity", "CRITICAL"] }, 1, 0] },
        },
        maxRiskScore: { $max: "$riskScore" },
        categories: { $addToSet: "$category" },
        portals: { $addToSet: "$actor.portal" },
        lastSeenAt: { $max: "$occurredAt" },
      },
    },
    { $sort: { criticalCount: -1, highCount: -1, eventCount: -1, lastSeenAt: -1 } },
    {
      $facet: {
        items: [{ $skip: skip }, { $limit: limitNum }],
        totalCount: [{ $count: "total" }],
      },
    },
  ]);

  const first = grouped?.[0] || { items: [], totalCount: [] };
  return {
    items: first.items || [],
    totalRecords: first.totalCount?.[0]?.total || 0,
  };
};

export const findSecurityCheckpoints = async (
  { partitionKey, page = 1, limit = 20 } = {},
  { SecurityCheckpointModel = SecurityCheckpoint, SecurityChainHeadModel = SecurityChainHead } = {},
) => {
  const filter = partitionKey ? { partitionKey } : {};
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.max(1, Math.min(100, Number(limit) || 20));
  const skip = (pageNum - 1) * limitNum;

  const [checkpoints, totalRecords, chainHeads] = await Promise.all([
    SecurityCheckpointModel.find(filter)
      .sort({ partitionKey: -1, toSeq: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    SecurityCheckpointModel.countDocuments(filter),
    SecurityChainHeadModel.find(partitionKey ? { _id: partitionKey } : {})
      .sort({ _id: -1 })
      .limit(12)
      .lean(),
  ]);

  return { checkpoints, totalRecords, chainHeads };
};
