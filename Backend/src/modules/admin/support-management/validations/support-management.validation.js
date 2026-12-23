import { z } from "zod";
import {
  parseRequestPart,
  strictQueryString,
  strictIntQuery,
  emptyStringToUndefined,
} from "../../../../utils/validation.util.js";

export const getSupportTicketsQuerySchema = z
  .object({
    search: strictQueryString("Search", 100),
    status: strictQueryString("Status", 50),
    category: strictQueryString("Category", 50),
    page: strictIntQuery("Page", { defaultValue: 1, min: 1, max: 100000 }),
    limit: strictIntQuery("Limit", { defaultValue: 10, min: 1, max: 100 }),
    sortBy: z.preprocess(
      emptyStringToUndefined,
      z.enum(["createdAt", "pendingDays"]).optional()
    ),
    sortOrder: z.preprocess(
      (val) => {
        const cleaned = emptyStringToUndefined(val);
        return typeof cleaned === "string" ? cleaned.trim().toLowerCase() : cleaned;
      },
      z.enum(["asc", "desc"]).optional()
    ),
  })
  .strict();

export const validateSupportTicketsQuery = parseRequestPart(
  getSupportTicketsQuerySchema,
  "query"
);
