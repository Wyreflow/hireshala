import { z } from "zod";
import {
  objectIdSchema,
  optionalText,
  parseRequestPart,
  requiredText,
  strictQueryString,
  strictIntQuery,
  scalarDateQuery,
} from "../../../../utils/validation.util.js";

export const getAuditLogsQuerySchema = z
  .object({
    search: strictQueryString("Search", 100),
    action: strictQueryString("Action", 100),
    module: strictQueryString("Module", 100),
    userId: strictQueryString("User ID", 100),
    startDate: scalarDateQuery("startDate"),
    endDate: scalarDateQuery("endDate"),
    page: strictIntQuery("Page", { defaultValue: 1, min: 1, max: 100000 }),
    limit: strictIntQuery("Limit", { defaultValue: 10, min: 1, max: 100 }),
  })
  .strict();

export const auditLogParamsSchema = z
  .object({
    id: objectIdSchema,
  })
  .strict();

export const createAuditLogBodySchema = z
  .object({
    action: requiredText("Action", 120),
    module: optionalText("Module", 120),
    description: optionalText("Description", 1000),
    targetId: optionalText("Target ID", 120).nullable(),
    targetType: optionalText("Target type", 120).nullable(),
    changes: z.record(z.string(), z.unknown()).nullable().optional(),
    status: z.enum(["SUCCESS", "FAILED"]).optional(),
  })
  .strict();

export const validateAuditLogsQuery = parseRequestPart(
  getAuditLogsQuerySchema,
  "query"
);
export const validateAuditLogParams = parseRequestPart(
  auditLogParamsSchema,
  "params"
);
export const validateCreateAuditLog = parseRequestPart(
  createAuditLogBodySchema,
  "body"
);
