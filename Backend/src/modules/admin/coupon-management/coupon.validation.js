import { z } from "zod";
import {
  COUPON_DISCOUNT_TYPES,
  COUPON_EXPIRY_TYPES,
  COUPON_PROGRAMS,
  COUPON_STATUSES,
  COUPON_TYPES,
  COUPON_USAGE_TYPES,
} from "./coupon.model.js";

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const CODE_REGEX = /^[A-Z0-9_-]{3,40}$/;

const baseCouponShape = {
  voucherType: z
    .enum(Object.values(COUPON_TYPES))
    .default(COUPON_TYPES.DISCOUNT_VOUCHER),
  name: z
    .string({ required_error: "Voucher / coupon name is required." })
    .trim()
    .min(2, "Name must be at least 2 characters.")
    .max(120, "Name cannot exceed 120 characters."),
  code: z
    .string({ required_error: "Voucher / coupon code is required." })
    .trim()
    .transform((val) => val.toUpperCase())
    .refine((val) => CODE_REGEX.test(val), {
      message: "Code must be 3-40 uppercase letters, numbers, hyphens, or underscores.",
    }),
  discountType: z.enum(Object.values(COUPON_DISCOUNT_TYPES)),
  discountValue: z.coerce
    .number({ invalid_type_error: "Enter a valid discount value." })
    .finite()
    .positive("Discount value must be greater than 0."),
  applicableProgram: z
    .enum(Object.values(COUPON_PROGRAMS))
    .default(COUPON_PROGRAMS.BOTH),
  usageType: z
    .enum(Object.values(COUPON_USAGE_TYPES))
    .default(COUPON_USAGE_TYPES.UNLIMITED),
  usageLimit: z.coerce.number().int().min(0).optional().default(0),
  expiryType: z
    .enum(Object.values(COUPON_EXPIRY_TYPES))
    .default(COUPON_EXPIRY_TYPES.LIFETIME),
  expiryDate: z.string().trim().optional().default(""),
  status: z.enum(Object.values(COUPON_STATUSES)).default(COUPON_STATUSES.ACTIVE),
  internalNote: z.string().trim().max(500).optional().default(""),
};

const applyCouponBusinessRefinements = (schema) =>
  schema.superRefine((data, ctx) => {
    if (
      data.discountType === COUPON_DISCOUNT_TYPES.PERCENTAGE &&
      data.discountValue > 100
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["discountValue"],
        message: "Percentage discount cannot exceed 100%.",
      });
    }

    if (
      data.usageType === COUPON_USAGE_TYPES.LIMITED &&
      (!Number.isInteger(data.usageLimit) || data.usageLimit < 1)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["usageLimit"],
        message: "Enter a valid maximum usage limit (at least 1).",
      });
    }

    if (data.expiryType === COUPON_EXPIRY_TYPES.LIMITED) {
      if (!data.expiryDate || !DATE_ONLY_REGEX.test(data.expiryDate)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["expiryDate"],
          message: "Select a valid expiry date (YYYY-MM-DD).",
        });
      }
    }
  });

export const createCouponSchema = applyCouponBusinessRefinements(
  z.object(baseCouponShape)
);

export const updateCouponSchema = applyCouponBusinessRefinements(
  z.object(baseCouponShape)
);

export const validateCandidateCouponSchema = z.object({
  code: z
    .string({ required_error: "Enter a coupon or voucher code." })
    .trim()
    .min(1, "Enter a coupon or voucher code.")
    .max(40, "Invalid coupon or voucher code.")
    .transform((val) => val.toUpperCase()),
  program: z.enum([
    COUPON_PROGRAMS.INTERNSHIP_PROGRAM,
    COUPON_PROGRAMS.CORPORATE_LAUNCHPAD,
  ]),
});
