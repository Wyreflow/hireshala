import { z } from "zod";
import {
  parseRequestPart,
  strictQueryString,
  strictIntQuery,
  scalarDateQuery,
} from "../../../../utils/validation.util.js";

export const getInterviewsQuerySchema = z
  .object({
    status: strictQueryString("Status", 50),
    interviewType: strictQueryString("Interview type", 50),
    startDate: scalarDateQuery("startDate"),
    endDate: scalarDateQuery("endDate"),
    page: strictIntQuery("Page", { defaultValue: 1, min: 1, max: 100000 }),
    limit: strictIntQuery("Limit", { defaultValue: 10, min: 1, max: 100 }),
  })
  .strict();

export const validateInterviewsQuery = parseRequestPart(
  getInterviewsQuerySchema,
  "query"
);
