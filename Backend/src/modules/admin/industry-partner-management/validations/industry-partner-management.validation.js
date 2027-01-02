import { z } from "zod";
import {
  emptyStringToUndefined,
  objectIdSchema,
  optionalText,
  parseRequestPart,
  requiredText,
  strictQueryString,
  strictIntQuery,
} from "../../../../utils/validation.util.js";

const PARTNER_CATEGORIES = ["WEBSITE_LOGO", "DIRECTORY", "NOT_LISTED"];

export const getPartnersQuerySchema = z
  .object({
    search: strictQueryString("Search", 100),
    visible: z.preprocess(
      emptyStringToUndefined,
      z
        .union([
          z.boolean(),
          z.enum(["true", "false", "all"]),
        ])
        .optional()
    ),
    category: strictQueryString("Category", 50),
    page: strictIntQuery("Page", { defaultValue: 1, min: 1, max: 100000 }),
    limit: strictIntQuery("Limit", { defaultValue: 20, min: 1, max: 100 }),
  })
  .strict();

export const partnerIdParamsSchema = z
  .object({
    id: objectIdSchema,
  })
  .strict();

const partnerBodyShape = {
  name: requiredText("Partner company name", 150),
  website: z.string().trim().max(500).optional(),
  logo: z.string().trim().max(1000).optional(),
  industry: optionalText("Industry", 120),
  companyType: optionalText("Company type", 120),
  location: z.string().trim().max(200).optional(),
  visible: z.boolean().optional(),
  category: z.enum(PARTNER_CATEGORIES).optional(),
};

export const createPartnerBodySchema = z.object(partnerBodyShape).strict();
export const updatePartnerBodySchema = z
  .object({
    ...partnerBodyShape,
    name: optionalText("Partner company name", 150),
  })
  .strict();

export const validatePartnersQuery = parseRequestPart(
  getPartnersQuerySchema,
  "query"
);
export const validatePartnerParams = parseRequestPart(
  partnerIdParamsSchema,
  "params"
);
export const validateCreatePartner = parseRequestPart(
  createPartnerBodySchema,
  "body"
);
export const validateUpdatePartner = parseRequestPart(
  updatePartnerBodySchema,
  "body"
);
