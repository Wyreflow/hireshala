import { z } from "zod";
import {
  INCIDENT_SOURCE_VALUES,
  INCIDENT_STATUS_VALUES,
  RISK_LEVEL_VALUES,
  SECURITY_CATEGORY_VALUES,
  SECURITY_PORTAL_VALUES,
  SECURITY_SEVERITY_VALUES,
} from "../constants/security.constants.js";
import {
  emptyStringToUndefined,
  objectIdSchema,
  optionalText,
  parseRequestPart,
  requiredText,
  scalarDateQuery,
  strictIntQuery,
  strictQueryString,
} from "../../../utils/validation.util.js";

const optionalEnumQuery = (values, label) =>
  z.preprocess(
    emptyStringToUndefined,
    z.enum(values, { message: `Invalid ${label}` }).optional(),
  );

const optionalBooleanQuery = () =>
  z.preprocess(
    emptyStringToUndefined,
    z.union([z.boolean(), z.enum(["true", "false"]).transform((v) => v === "true")]).optional(),
  );

const PARTITION_KEY_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export const securityStatsQuerySchema = z
  .object({
    portal: optionalEnumQuery(SECURITY_PORTAL_VALUES, "portal"),
    hours: strictIntQuery("Hours", { defaultValue: 24, min: 1, max: 720 }),
  })
  .strict();

export const securityEventsQuerySchema = z
  .object({
    portal: optionalEnumQuery(SECURITY_PORTAL_VALUES, "portal"),
    category: optionalEnumQuery(SECURITY_CATEGORY_VALUES, "category"),
    severity: optionalEnumQuery(SECURITY_SEVERITY_VALUES, "severity"),
    eventType: strictQueryString("Event type", 80),
    ruleId: strictQueryString("Rule ID", 100),
    incidentId: z.preprocess(emptyStringToUndefined, objectIdSchema.optional()),
    actorUserId: z.preprocess(emptyStringToUndefined, objectIdSchema.optional()),
    ipHash: strictQueryString("IP hash", 128),
    search: strictQueryString("Search", 100),
    startDate: scalarDateQuery("startDate"),
    endDate: scalarDateQuery("endDate"),
    sortOrder: optionalEnumQuery(["asc", "desc"], "sortOrder"),
    page: strictIntQuery("Page", { defaultValue: 1, min: 1, max: 100000 }),
    limit: strictIntQuery("Limit", { defaultValue: 20, min: 1, max: 100 }),
  })
  .strict();

export const securityEventsExportQuerySchema = securityEventsQuerySchema
  .omit({ page: true, limit: true })
  .extend({
    format: optionalEnumQuery(["csv", "json"], "format"),
    limit: strictIntQuery("Limit", { defaultValue: 500, min: 1, max: 2000 }),
  })
  .strict();

export const securityEventIdParamSchema = z
  .object({
    eventId: requiredText("Event ID", 80),
  })
  .strict();

export const securityIncidentsQuerySchema = z
  .object({
    status: optionalEnumQuery(INCIDENT_STATUS_VALUES, "status"),
    severity: optionalEnumQuery(SECURITY_SEVERITY_VALUES, "severity"),
    riskLevel: optionalEnumQuery(RISK_LEVEL_VALUES, "riskLevel"),
    incidentSource: optionalEnumQuery(INCIDENT_SOURCE_VALUES, "incidentSource"),
    portal: optionalEnumQuery(SECURITY_PORTAL_VALUES, "portal"),
    legalHold: optionalBooleanQuery(),
    assignedTo: z.preprocess(emptyStringToUndefined, objectIdSchema.optional()),
    search: strictQueryString("Search", 100),
    startDate: scalarDateQuery("startDate"),
    endDate: scalarDateQuery("endDate"),
    page: strictIntQuery("Page", { defaultValue: 1, min: 1, max: 100000 }),
    limit: strictIntQuery("Limit", { defaultValue: 20, min: 1, max: 100 }),
  })
  .strict();

export const incidentIdParamSchema = z
  .object({
    id: objectIdSchema,
  })
  .strict();

export const updateIncidentStatusBodySchema = z
  .object({
    status: z.enum(INCIDENT_STATUS_VALUES, { message: "Invalid incident status" }),
    note: requiredText("Investigation note", 1500),
  })
  .strict();

export const assignIncidentBodySchema = z
  .object({
    assignedTo: objectIdSchema.nullable(),
    note: optionalText("Assignment note", 1500),
  })
  .strict();

export const legalHoldIncidentBodySchema = z
  .object({
    legalHold: z.boolean({ required_error: "legalHold boolean is required" }),
    reason: requiredText("Legal hold reason", 500),
  })
  .strict();

export const addIncidentNoteBodySchema = z
  .object({
    note: requiredText("Investigation note", 1500),
  })
  .strict();

export const securityAnalyticsQuerySchema = z
  .object({
    portal: optionalEnumQuery(SECURITY_PORTAL_VALUES, "portal"),
    hours: strictIntQuery("Hours", { defaultValue: 24, min: 1, max: 720 }),
  })
  .strict();

export const flaggedIpsQuerySchema = z
  .object({
    portal: optionalEnumQuery(SECURITY_PORTAL_VALUES, "portal"),
    hours: strictIntQuery("Hours", { defaultValue: 24, min: 1, max: 720 }),
    page: strictIntQuery("Page", { defaultValue: 1, min: 1, max: 1000 }),
    limit: strictIntQuery("Limit", { defaultValue: 20, min: 1, max: 100 }),
  })
  .strict();

export const checkpointsQuerySchema = z
  .object({
    partitionKey: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().regex(PARTITION_KEY_REGEX, "Invalid partitionKey (YYYY-MM)").optional(),
    ),
    page: strictIntQuery("Page", { defaultValue: 1, min: 1, max: 1000 }),
    limit: strictIntQuery("Limit", { defaultValue: 20, min: 1, max: 100 }),
  })
  .strict();

export const verifyChainBodySchema = z
  .object({
    partitionKey: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().regex(PARTITION_KEY_REGEX, "Invalid partitionKey (YYYY-MM)").optional(),
    ),
    fromSeq: strictIntQuery("fromSeq", { defaultValue: 1, min: 1, max: 100000000 }),
    toSeq: strictIntQuery("toSeq", { min: 1, max: 100000000 }),
    requireExternalAnchor: z.boolean().optional().default(false),
  })
  .strict();

export const createCheckpointBodySchema = z
  .object({
    partitionKey: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().regex(PARTITION_KEY_REGEX, "Invalid partitionKey (YYYY-MM)").optional(),
    ),
  })
  .strict();

export const validateSecurityStatsQuery = parseRequestPart(securityStatsQuerySchema, "query");
export const validateSecurityEventsQuery = parseRequestPart(securityEventsQuerySchema, "query");
export const validateSecurityEventsExportQuery = parseRequestPart(
  securityEventsExportQuerySchema,
  "query",
);
export const validateSecurityEventIdParam = parseRequestPart(
  securityEventIdParamSchema,
  "params",
);
export const validateSecurityIncidentsQuery = parseRequestPart(
  securityIncidentsQuerySchema,
  "query",
);
export const validateIncidentIdParam = parseRequestPart(incidentIdParamSchema, "params");
export const validateUpdateIncidentStatusBody = parseRequestPart(
  updateIncidentStatusBodySchema,
  "body",
);
export const validateAssignIncidentBody = parseRequestPart(assignIncidentBodySchema, "body");
export const validateLegalHoldIncidentBody = parseRequestPart(
  legalHoldIncidentBodySchema,
  "body",
);
export const validateAddIncidentNoteBody = parseRequestPart(addIncidentNoteBodySchema, "body");
export const validateSecurityAnalyticsQuery = parseRequestPart(
  securityAnalyticsQuerySchema,
  "query",
);
export const validateFlaggedIpsQuery = parseRequestPart(flaggedIpsQuerySchema, "query");
export const validateCheckpointsQuery = parseRequestPart(checkpointsQuerySchema, "query");
export const validateVerifyChainBody = parseRequestPart(verifyChainBodySchema, "body");
export const validateCreateCheckpointBody = parseRequestPart(createCheckpointBodySchema, "body");
