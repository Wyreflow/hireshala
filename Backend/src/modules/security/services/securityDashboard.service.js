import crypto from "node:crypto";
import mongoose from "mongoose";
import ApiError from "../../../utils/apiError.util.js";
import ROLES from "../../../constants/roles.constant.js";
import { escapeSearchTerm } from "../../../utils/regex.util.js";
import User from "../../auth/models/user.model.js";
import Candidate from "../../candidate/models/candidate.model.js";
import Recruiter from "../../recruiter/models/recruiter.model.js";
import SubAdminProfile from "../../admin/access-management/models/adminProfile.model.js";
import Manager from "../../admin/hrmanager-management/models/manager.model.js";
import AdminProfile from "../../admin/settings/models/adminProfile.model.js";
import {
  INCIDENT_STATUSES,
  INVESTIGATION_NOTE_ACTIONS,
  RISK_LEVELS,
  SECURITY_CATEGORIES,
  SECURITY_PORTAL_VALUES,
  SECURITY_PORTALS,
  SECURITY_SEVERITIES,
  SECURITY_SEVERITY_VALUES,
} from "../constants/security.constants.js";
import SecurityIncident from "../models/SecurityIncident.model.js";
import SecurityInvestigationNote from "../models/SecurityInvestigationNote.model.js";
import { getUtcPartitionKey, sanitizeSecurityText } from "../utils/canonicalize.util.js";
import { dispatchPassiveTelemetry } from "../utils/passiveTelemetry.util.js";
import {
  appendInvestigationNote,
  getSecurityPersistenceHealth,
  recordSecurityEventBestEffort,
} from "./securityEvent.service.js";
import { createSecurityCheckpoint, verifySecurityChain } from "./securityChain.service.js";
import { getScopeRiskSummary } from "./riskScoring.service.js";
import {
  aggregateFlaggedIps,
  aggregateSecurityAnalytics,
  aggregateSecurityStats,
  findSecurityCheckpoints,
  findSecurityEventByIdentifier,
  findSecurityEvents,
  findSecurityEventsForExport,
  findSecurityIncidents,
  findSecurityIncidentWithContext,
} from "../repositories/securityDashboard.repository.js";

const buildPagination = (page, limit, totalRecords) => {
  const safeLimit = Math.max(1, Number(limit) || 20);
  const safePage = Math.max(1, Number(page) || 1);
  return {
    currentPage: safePage,
    limit: safeLimit,
    totalRecords,
    totalPages: Math.ceil(totalRecords / safeLimit) || 1,
  };
};

const toCountMap = (rows = [], allowedKeys = []) => {
  const map = {};
  for (const key of allowedKeys) {
    map[key] = 0;
  }
  for (const row of rows) {
    if (row?._id !== null && row?._id !== undefined) {
      map[String(row._id)] = Number(row.count) || 0;
    }
  }
  return map;
};

/**
 * RFC-4180 CSV field serializer with spreadsheet formula-injection neutralization.
 */
export const escapeCsvCell = (value) => {
  if (value === null || value === undefined) return '""';
  let str = String(value).replace(/\r?\n|\r/g, " ");
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
};

export const formatSecurityEventsCsv = (events = []) => {
  const headers = [
    "eventId",
    "occurredAt",
    "partitionKey",
    "sequence",
    "portal",
    "category",
    "subcategory",
    "eventType",
    "severity",
    "riskScore",
    "ruleId",
    "method",
    "path",
    "statusCode",
    "ipHash",
    "actorRole",
    "actorName",
    "actorAccountId",
    "actorEmail",
    "accountRef",
    "incidentId",
  ];
  const lines = [headers.join(",")];

  for (const evt of events) {
    lines.push(
      [
        evt.eventId,
        evt.occurredAt ? new Date(evt.occurredAt).toISOString() : "",
        evt.partitionKey || "",
        evt.sequence ?? "",
        evt.actor?.portal || "",
        evt.category || "",
        evt.subcategory || "",
        evt.eventType || "",
        evt.severity || "",
        evt.riskScore ?? 0,
        evt.evidence?.ruleId || "",
        evt.request?.method || "",
        evt.request?.path || "",
        evt.request?.statusCode ?? "",
        evt.request?.ipHash || "",
        evt.actor?.role || "",
        evt.actorProfile?.name || "",
        evt.actorProfile?.accountId || "",
        evt.actorProfile?.email || evt.actor?.emailMasked || "",
        evt.actor?.accountRef || "",
        evt.incidentId ? String(evt.incidentId) : "",
      ]
        .map(escapeCsvCell)
        .join(","),
    );
  }
  return lines.join("\n");
};

const safeFindAll = async (promise) => {
  try {
    const rows = await promise;
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
};

/**
 * Resolves human-readable account identity (name, portal account ID, email, role)
 * across all HireShala portals for authorized dashboard reads without modifying
 * immutable SecurityEvent records.
 */
export const resolveActorProfilesByIds = async (rawIds = []) => {
  const uniqueIds = Array.from(
    new Set(
      (rawIds || [])
        .map((id) => (id ? String(id).trim() : ""))
        .filter((id) => id && mongoose.Types.ObjectId.isValid(id)),
    ),
  );
  if (uniqueIds.length === 0) return new Map();

  const objectIds = uniqueIds.map((id) => new mongoose.Types.ObjectId(id));

  const [users, candidates, recruiters, subAdmins, managers, adminProfiles] = await Promise.all([
    safeFindAll(User.find({ _id: { $in: objectIds } }).select("_id email role studentId").lean()),
    safeFindAll(Candidate.find({ userId: { $in: objectIds } }).select("userId firstName lastName").lean()),
    safeFindAll(
      Recruiter.find({ userId: { $in: objectIds } })
        .select("userId firstName lastName companyName recruiterUniqueId")
        .lean(),
    ),
    safeFindAll(SubAdminProfile.find({ user: { $in: objectIds } }).select("user fullName").lean()),
    safeFindAll(Manager.find({ userId: { $in: objectIds } }).select("userId fullName managerID").lean()),
    safeFindAll(
      AdminProfile.find({ userId: { $in: objectIds } })
        .select("userId name organizationName")
        .lean(),
    ),
  ]);

  const userMap = new Map(users.map((u) => [String(u._id), u]));
  const candidateMap = new Map(candidates.map((c) => [String(c.userId), c]));
  const recruiterMap = new Map(recruiters.map((r) => [String(r.userId), r]));
  const subAdminMap = new Map(subAdmins.map((s) => [String(s.user), s]));
  const managerMap = new Map(managers.map((m) => [String(m.userId), m]));
  const adminMap = new Map(adminProfiles.map((a) => [String(a.userId), a]));

  const profiles = new Map();
  for (const uid of uniqueIds) {
    const u = userMap.get(uid) || null;
    const cand = candidateMap.get(uid) || null;
    const rec = recruiterMap.get(uid) || null;
    const sub = subAdminMap.get(uid) || null;
    const mgr = managerMap.get(uid) || null;
    const adm = adminMap.get(uid) || null;

    if (!u && !cand && !rec && !sub && !mgr && !adm) continue;

    let name = null;
    let accountId = u?.studentId || null;
    let companyName = null;

    if (cand) {
      name = [cand.firstName, cand.lastName].filter(Boolean).join(" ").trim() || null;
    } else if (rec) {
      name = [rec.firstName, rec.lastName].filter(Boolean).join(" ").trim() || null;
      accountId = rec.recruiterUniqueId || accountId;
      companyName = rec.companyName || null;
    } else if (mgr) {
      name = mgr.fullName || null;
      accountId = mgr.managerID || accountId;
    } else if (sub) {
      name = sub.fullName || null;
    } else if (adm) {
      name = adm.name || null;
      companyName = adm.organizationName || null;
    }

    if (!name && u?.email) {
      name = u.email.split("@")[0];
    }

    profiles.set(uid, {
      userId: uid,
      accountId: accountId || uid,
      name: name || accountId || uid,
      email: u?.email || null,
      role: u?.role || null,
      ...(companyName ? { companyName } : {}),
    });
  }

  return profiles;
};

export const findMatchingActorUserIds = async (search) => {
  const trimmed = String(search || "").trim();
  if (trimmed.length < 2) return [];

  const matched = new Set();
  if (mongoose.Types.ObjectId.isValid(trimmed)) {
    matched.add(new mongoose.Types.ObjectId(trimmed));
  }

  const escaped = escapeSearchTerm(trimmed);
  if (!escaped) return Array.from(matched);
  const rx = { $regex: escaped, $options: "i" };

  const [users, candidates, recruiters, subAdmins, managers, adminProfiles] = await Promise.all([
    safeFindAll(User.find({ $or: [{ email: rx }, { studentId: rx }] }).select("_id").limit(25).lean()),
    safeFindAll(Candidate.find({ $or: [{ firstName: rx }, { lastName: rx }] }).select("userId").limit(25).lean()),
    safeFindAll(
      Recruiter.find({
        $or: [{ firstName: rx }, { lastName: rx }, { companyName: rx }, { recruiterUniqueId: rx }],
      })
        .select("userId")
        .limit(25)
        .lean(),
    ),
    safeFindAll(SubAdminProfile.find({ fullName: rx }).select("user").limit(25).lean()),
    safeFindAll(Manager.find({ $or: [{ fullName: rx }, { managerID: rx }] }).select("userId").limit(25).lean()),
    safeFindAll(AdminProfile.find({ name: rx }).select("userId").limit(25).lean()),
  ]);

  for (const row of users) if (row?._id) matched.add(String(row._id));
  for (const row of candidates) if (row?.userId) matched.add(String(row.userId));
  for (const row of recruiters) if (row?.userId) matched.add(String(row.userId));
  for (const row of subAdmins) if (row?.user) matched.add(String(row.user));
  for (const row of managers) if (row?.userId) matched.add(String(row.userId));
  for (const row of adminProfiles) if (row?.userId) matched.add(String(row.userId));

  return Array.from(matched)
    .slice(0, 50)
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));
};

const attachActorProfiles = async (
  { events = [], incidents = [] },
  resolveActorsFn = resolveActorProfilesByIds,
) => {
  const userIds = [];
  for (const evt of events) {
    if (evt?.actor?.userId) userIds.push(evt.actor.userId);
  }
  for (const inc of incidents) {
    if (inc?.actorUserId) userIds.push(inc.actorUserId);
    if (inc?.assignedTo) userIds.push(inc.assignedTo);
  }

  if (userIds.length === 0) {
    return { events, incidents };
  }

  const profilesMap = await resolveActorsFn(userIds);
  if (!profilesMap || profilesMap.size === 0) {
    return { events, incidents };
  }

  const enrichedEvents = events.map((evt) => {
    const uid = evt?.actor?.userId ? String(evt.actor.userId) : null;
    const actorProfile = uid ? profilesMap.get(uid) || null : null;
    return actorProfile ? { ...evt, actorProfile } : evt;
  });

  const enrichedIncidents = incidents.map((inc) => {
    const uid = inc?.actorUserId ? String(inc.actorUserId) : null;
    const aid = inc?.assignedTo ? String(inc.assignedTo) : null;
    const actorProfile = uid ? profilesMap.get(uid) || null : null;
    const assignedToProfile = aid ? profilesMap.get(aid) || null : null;
    if (!actorProfile && !assignedToProfile) return inc;
    return {
      ...inc,
      ...(actorProfile ? { actorProfile } : {}),
      ...(assignedToProfile ? { assignedToProfile } : {}),
    };
  });

  return { events: enrichedEvents, incidents: enrichedIncidents };
};

export const getSecurityDashboardStatsService = async (
  params = {},
  { repos = {}, persistenceHealthFn = getSecurityPersistenceHealth } = {},
) => {
  const stats = await (repos.aggregateSecurityStats || aggregateSecurityStats)(params);
  const bySeverity = toCountMap(stats.eventSeverityAgg, SECURITY_SEVERITY_VALUES);
  const byPortal = toCountMap(stats.portalAgg, SECURITY_PORTAL_VALUES);
  const byCategory = toCountMap(stats.categoryAgg);
  const incidentsByStatus = toCountMap(
    stats.incidentStatusAgg,
    Object.values(INCIDENT_STATUSES),
  );
  const totalEvents = Object.values(bySeverity).reduce((sum, n) => sum + n, 0);
  const totalIncidents = Object.values(incidentsByStatus).reduce((sum, n) => sum + n, 0);
  const activeHighRiskCount = (stats.riskIncidentAgg || []).reduce(
    (sum, r) =>
      r._id === RISK_LEVELS.HIGH || r._id === RISK_LEVELS.CRITICAL
        ? sum + Number(r.count || 0)
        : sum,
    0,
  );

  return {
    windowHours: stats.windowHours,
    since: stats.since,
    events: {
      total: totalEvents,
      bySeverity,
      byPortal,
      byCategory,
    },
    incidents: {
      total: totalIncidents,
      byStatus: incidentsByStatus,
      openCount: incidentsByStatus.OPEN || 0,
      investigatingCount: incidentsByStatus.INVESTIGATING || 0,
      activeHighRiskCount,
    },
    integrity: {
      persistenceHealth: persistenceHealthFn(),
      latestCheckpoint: stats.latestCheckpoint || null,
      chainHeads: stats.chainHeads || [],
    },
  };
};

export const listSecurityEventsService = async (params = {}, { repos = {} } = {}) => {
  const page = Math.max(1, Number(params.page) || 1);
  const limit = Math.max(1, Math.min(100, Number(params.limit) || 20));
  const matchedActorUserIds = params.search
    ? await (repos.findMatchingActorUserIds || findMatchingActorUserIds)(params.search)
    : [];
  const { events, totalRecords } = await (repos.findSecurityEvents || findSecurityEvents)({
    ...params,
    matchedActorUserIds,
    page,
    limit,
  });

  const { events: enrichedEvents } = await attachActorProfiles(
    { events },
    repos.resolveActorProfilesByIds,
  );

  return {
    events: enrichedEvents,
    pagination: buildPagination(page, limit, totalRecords),
  };
};

export const getSecurityEventDetailService = async (
  eventId,
  { repos = {} } = {},
) => {
  const event = await (repos.findSecurityEventByIdentifier || findSecurityEventByIdentifier)(
    eventId,
  );
  if (!event) {
    throw new ApiError(404, "Security event not found.", "SECURITY_EVENT_NOT_FOUND");
  }

  let linkedIncident = null;
  if (event.incidentId) {
    linkedIncident = await (repos.findSecurityIncidentWithContext || findSecurityIncidentWithContext)(
      event.incidentId,
    );
  }

  const { events: [enrichedEvent], incidents: [enrichedIncident] } = await attachActorProfiles(
    {
      events: [event],
      incidents: linkedIncident?.incident ? [linkedIncident.incident] : [],
    },
    repos.resolveActorProfilesByIds,
  );

  return {
    event: enrichedEvent,
    incident: enrichedIncident || linkedIncident?.incident || null,
    investigationNotes: linkedIncident?.notes || [],
  };
};

export const exportSecurityEventsService = async (
  params = {},
  { actor = {}, req = null, repos = {}, recordEventFn = recordSecurityEventBestEffort } = {},
) => {
  const format = params.format === "json" ? "json" : "csv";
  const matchedActorUserIds = params.search
    ? await (repos.findMatchingActorUserIds || findMatchingActorUserIds)(params.search)
    : [];
  const rawEvents = await (repos.findSecurityEventsForExport || findSecurityEventsForExport)({
    ...params,
    matchedActorUserIds,
  });
  const { events } = await attachActorProfiles(
    { events: rawEvents },
    repos.resolveActorProfilesByIds,
  );

  // Passively log security evidence exports without blocking the download
  dispatchPassiveTelemetry(
    () =>
      recordEventFn({
        eventId: `sec-export-${crypto.randomUUID()}`,
        category: SECURITY_CATEGORIES.DATA_EXPORT,
        subcategory: "SECURITY_EVENTS_EXPORT",
        eventType: "SECURITY_EVENTS_EXPORTED",
        severity: SECURITY_SEVERITIES.LOW,
        actor: {
          userId: actor?.id || actor?._id || null,
          role: actor?.role || "admin",
          portal: SECURITY_PORTALS.ADMIN,
          isAuthenticated: true,
        },
        request: req
          ? {
              method: req.method,
              path: req.originalUrl || req.path,
              statusCode: 200,
            }
          : {},
        resource: {
          type: "SECURITY_EVENT_EXPORT",
          id: format.toUpperCase(),
          summary: sanitizeSecurityText(
            `Exported ${events.length} sanitized security events as ${format.toUpperCase()}`,
            200,
          ),
        },
        evidence: {
          ruleId: "ADMIN_SECURITY_EVENTS_EXPORT",
          observedCount: events.length,
          signals: [`format:${format}`],
          metadata: {
            format,
            exportedCount: events.length,
          },
        },
      }),
    "exportSecurityEventsService.auditExport",
  );

  if (format === "json") {
    return {
      format: "json",
      contentType: "application/json; charset=utf-8",
      filename: `security-events-${Date.now()}.json`,
      body: JSON.stringify({ exportedAt: new Date().toISOString(), count: events.length, events }, null, 2),
      count: events.length,
    };
  }

  return {
    format: "csv",
    contentType: "text/csv; charset=utf-8",
    filename: `security-events-${Date.now()}.csv`,
    body: formatSecurityEventsCsv(events),
    count: events.length,
  };
};

export const listSecurityIncidentsService = async (params = {}, { repos = {} } = {}) => {
  const page = Math.max(1, Number(params.page) || 1);
  const limit = Math.max(1, Math.min(100, Number(params.limit) || 20));
  const matchedActorUserIds = params.search
    ? await (repos.findMatchingActorUserIds || findMatchingActorUserIds)(params.search)
    : [];
  const { incidents, totalRecords } = await (
    repos.findSecurityIncidents || findSecurityIncidents
  )({
    ...params,
    matchedActorUserIds,
    page,
    limit,
  });

  const { incidents: enrichedIncidents } = await attachActorProfiles(
    { incidents },
    repos.resolveActorProfilesByIds,
  );

  return {
    incidents: enrichedIncidents,
    pagination: buildPagination(page, limit, totalRecords),
  };
};

export const getSecurityIncidentDetailService = async (id, { repos = {} } = {}) => {
  const detail = await (repos.findSecurityIncidentWithContext || findSecurityIncidentWithContext)(
    id,
  );
  if (!detail) {
    throw new ApiError(404, "Security incident not found.", "SECURITY_INCIDENT_NOT_FOUND");
  }
  const { events: enrichedRelated, incidents: [enrichedIncident] } = await attachActorProfiles(
    {
      events: detail.relatedEvents || [],
      incidents: detail.incident ? [detail.incident] : [],
    },
    repos.resolveActorProfilesByIds,
  );
  return {
    ...detail,
    incident: enrichedIncident || detail.incident,
    relatedEvents: enrichedRelated,
  };
};

export const updateIncidentStatusService = async (
  { id, status, note, actor = {} },
  {
    SecurityIncidentModel = SecurityIncident,
    SecurityInvestigationNoteModel = SecurityInvestigationNote,
    appendNoteFn = appendInvestigationNote,
  } = {},
) => {
  const existing = await SecurityIncidentModel.findById(id);
  if (!existing) {
    throw new ApiError(404, "Security incident not found.", "SECURITY_INCIDENT_NOT_FOUND");
  }

  const previousStatus = existing.status;
  const nowDate = new Date();
  const isClosing =
    status === INCIDENT_STATUSES.RESOLVED || status === INCIDENT_STATUSES.FALSE_POSITIVE;
  const actorId = actor?.id || actor?._id || null;

  const setFields = { status };
  if (isClosing) {
    setFields.resolvedAt = existing.resolvedAt || nowDate;
    setFields.resolvedBy = existing.resolvedBy || actorId;
  }

  const updated = await SecurityIncidentModel.findOneAndUpdate(
    { _id: existing._id },
    { $set: setFields },
    { new: true },
  );

  const journal = await appendNoteFn(
    {
      incidentId: existing._id,
      actionType: INVESTIGATION_NOTE_ACTIONS.STATUS_CHANGED,
      authorId: actorId,
      authorRole: actor?.role || "admin",
      previousStatus,
      nextStatus: status,
      note: sanitizeSecurityText(note, 1500),
    },
    { SecurityInvestigationNoteModel },
  );

  return { incident: updated, note: journal };
};

export const assignIncidentService = async (
  { id, assignedTo, note = null, actor = {} },
  {
    SecurityIncidentModel = SecurityIncident,
    SecurityInvestigationNoteModel = SecurityInvestigationNote,
    UserModel = User,
    appendNoteFn = appendInvestigationNote,
  } = {},
) => {
  const existing = await SecurityIncidentModel.findById(id);
  if (!existing) {
    throw new ApiError(404, "Security incident not found.", "SECURITY_INCIDENT_NOT_FOUND");
  }

  let targetAssigneeId = null;
  if (assignedTo !== null && assignedTo !== undefined) {
    if (!mongoose.Types.ObjectId.isValid(String(assignedTo))) {
      throw new ApiError(400, "Invalid assignee user ID.", "INVALID_ASSIGNEE_ID");
    }
    const targetUser = await UserModel.findById(assignedTo)
      .select("_id role isActive")
      .lean();
    if (
      !targetUser ||
      !targetUser.isActive ||
      ![ROLES.ADMIN, ROLES.SUB_ADMIN].includes(String(targetUser.role))
    ) {
      throw new ApiError(
        400,
        "Assignee must be an active administrator or sub-admin account.",
        "INVALID_SECURITY_ASSIGNEE",
      );
    }
    targetAssigneeId = targetUser._id;
  }

  const updated = await SecurityIncidentModel.findOneAndUpdate(
    { _id: existing._id },
    { $set: { assignedTo: targetAssigneeId } },
    { new: true },
  );

  const defaultNote = targetAssigneeId
    ? `Incident assigned to analyst ${String(targetAssigneeId)}.`
    : "Incident unassigned.";
  const journal = await appendNoteFn(
    {
      incidentId: existing._id,
      actionType: INVESTIGATION_NOTE_ACTIONS.ASSIGNED,
      authorId: actor?.id || actor?._id || null,
      authorRole: actor?.role || "admin",
      previousStatus: existing.status,
      nextStatus: existing.status,
      assignedTo: targetAssigneeId,
      note: sanitizeSecurityText(note || defaultNote, 1500),
    },
    { SecurityInvestigationNoteModel },
  );

  return { incident: updated, note: journal };
};

export const updateIncidentLegalHoldService = async (
  { id, legalHold, reason, actor = {} },
  {
    SecurityIncidentModel = SecurityIncident,
    SecurityInvestigationNoteModel = SecurityInvestigationNote,
    appendNoteFn = appendInvestigationNote,
  } = {},
) => {
  const existing = await SecurityIncidentModel.findById(id);
  if (!existing) {
    throw new ApiError(404, "Security incident not found.", "SECURITY_INCIDENT_NOT_FOUND");
  }

  const actorId = actor?.id || actor?._id || null;
  const cleanReason = sanitizeSecurityText(reason, 500);
  const updated = await SecurityIncidentModel.findOneAndUpdate(
    { _id: existing._id },
    {
      $set: {
        legalHold: Boolean(legalHold),
        legalHoldReason: cleanReason,
        legalHoldUpdatedBy: actorId,
        legalHoldUpdatedAt: new Date(),
      },
    },
    { new: true },
  );

  const journal = await appendNoteFn(
    {
      incidentId: existing._id,
      actionType: INVESTIGATION_NOTE_ACTIONS.LEGAL_HOLD_CHANGED,
      authorId: actorId,
      authorRole: actor?.role || "admin",
      previousStatus: existing.status,
      nextStatus: existing.status,
      legalHold: Boolean(legalHold),
      note: sanitizeSecurityText(
        `Legal hold ${legalHold ? "enabled" : "released"}: ${cleanReason}`,
        1500,
      ),
    },
    { SecurityInvestigationNoteModel },
  );

  return { incident: updated, note: journal };
};

export const addIncidentNoteService = async (
  { id, note, actor = {} },
  {
    SecurityIncidentModel = SecurityIncident,
    SecurityInvestigationNoteModel = SecurityInvestigationNote,
    appendNoteFn = appendInvestigationNote,
  } = {},
) => {
  const existing = await SecurityIncidentModel.findById(id);
  if (!existing) {
    throw new ApiError(404, "Security incident not found.", "SECURITY_INCIDENT_NOT_FOUND");
  }

  const journal = await appendNoteFn(
    {
      incidentId: existing._id,
      actionType: INVESTIGATION_NOTE_ACTIONS.NOTE_ADDED,
      authorId: actor?.id || actor?._id || null,
      authorRole: actor?.role || "admin",
      previousStatus: existing.status,
      nextStatus: existing.status,
      note: sanitizeSecurityText(note, 1500),
    },
    { SecurityInvestigationNoteModel },
  );

  return { incident: existing, note: journal };
};

export const getSecurityAnalyticsService = async (params = {}, { repos = {} } = {}) => {
  return (repos.aggregateSecurityAnalytics || aggregateSecurityAnalytics)(params);
};

export const listFlaggedIpsService = async (
  params = {},
  { repos = {}, scopeSummaryFn = getScopeRiskSummary } = {},
) => {
  const page = Math.max(1, Number(params.page) || 1);
  const limit = Math.max(1, Math.min(100, Number(params.limit) || 20));
  const { items, totalRecords } = await (repos.aggregateFlaggedIps || aggregateFlaggedIps)({
    ...params,
    page,
    limit,
  });

  const flaggedIps = await Promise.all(
    items.map(async (item) => {
      const liveRisk = await scopeSummaryFn({
        scopeType: "ip",
        rawIdentifier: item._id,
      }).catch(() => null);

      return {
        ipHash: item._id,
        eventCount: item.eventCount,
        highCount: item.highCount,
        criticalCount: item.criticalCount,
        maxEventRiskScore: item.maxRiskScore || 0,
        liveRiskScore: liveRisk?.score ?? 0,
        liveRiskLevel: liveRisk?.riskLevel || RISK_LEVELS.LOW,
        liveRiskAuthority: liveRisk?.authority || "unavailable",
        categories: item.categories || [],
        portals: item.portals || [],
        lastSeenAt: item.lastSeenAt,
      };
    }),
  );

  return {
    flaggedIps,
    pagination: buildPagination(page, limit, totalRecords),
  };
};

export const listSecurityCheckpointsService = async (params = {}, { repos = {} } = {}) => {
  const page = Math.max(1, Number(params.page) || 1);
  const limit = Math.max(1, Math.min(100, Number(params.limit) || 20));
  const { checkpoints, totalRecords, chainHeads } = await (
    repos.findSecurityCheckpoints || findSecurityCheckpoints
  )({
    ...params,
    page,
    limit,
  });

  return {
    checkpoints,
    chainHeads,
    pagination: buildPagination(page, limit, totalRecords),
  };
};

export const verifySecurityChainService = async (
  { partitionKey = getUtcPartitionKey(), fromSeq = 1, toSeq, requireExternalAnchor = false } = {},
  { verifyFn = verifySecurityChain } = {},
) => {
  return verifyFn({
    partitionKey,
    fromSeq,
    toSeq,
    requireExternalAnchor,
  });
};

export const createSecurityCheckpointService = async (
  { partitionKey = getUtcPartitionKey() } = {},
  { createCheckpointFn = createSecurityCheckpoint } = {},
) => {
  return createCheckpointFn({ partitionKey });
};
