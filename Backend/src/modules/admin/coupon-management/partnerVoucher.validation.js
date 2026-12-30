import { z } from "zod";
import {
  COUPON_DISCOUNT_TYPES,
  COUPON_EXPIRY_TYPES,
  COUPON_PROGRAMS,
  COUPON_STATUSES,
  COUPON_USAGE_TYPES,
} from "./coupon.model.js";
import {
  PARTNER_STUDENT_DISCOUNT_FLAGS,
  PARTNER_TRANSFER_MODES,
} from "./partnerVoucher.model.js";

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const CODE_REGEX = /^[A-Z0-9_-]{3,40}$/;

const buildPartnerVoucherShape = ({ partnerLabel, defaultVoucherType }) => ({
  name: z
    .string({ required_error: `${partnerLabel} name is required.` })
    .trim()
    .min(2, `${partnerLabel} name must be at least 2 characters.`)
    .max(120, `${partnerLabel} name cannot exceed 120 characters.`),
  email: z
    .string({ required_error: "Email ID is required." })
    .trim()
    .email("Enter a valid email address.")
    .max(160, "Email ID cannot exceed 160 characters."),
  mobile: z
    .string({ required_error: "Mobile number is required." })
    .trim()
    .min(8, "Enter a valid mobile number.")
    .max(25, "Mobile number cannot exceed 25 characters."),
  whatsapp: z.string().trim().max(25).optional().default(""),
  instagram: z.string().trim().max(300).optional().default(""),
  linkedin: z.string().trim().max(300).optional().default(""),
  address: z.string().trim().max(500).optional().default(""),

  voucherType: z.string().trim().max(60).optional().default(defaultVoucherType),
  voucherName: z
    .string({ required_error: "Voucher name is required." })
    .trim()
    .min(2, "Voucher name must be at least 2 characters.")
    .max(120, "Voucher name cannot exceed 120 characters."),
  code: z
    .string({ required_error: `${partnerLabel} voucher code is required.` })
    .trim()
    .transform((val) => val.toUpperCase())
    .refine((val) => CODE_REGEX.test(val), {
      message: "Code must be 3-40 uppercase letters, numbers, hyphens, or underscores.",
    }),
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

  commissionType: z.enum(Object.values(COUPON_DISCOUNT_TYPES)),
  commissionValue: z.coerce
    .number({ invalid_type_error: "Enter a valid commission value." })
    .finite()
    .positive("Commission value must be greater than 0."),

  studentDiscount: z
    .enum(Object.values(PARTNER_STUDENT_DISCOUNT_FLAGS))
    .default(PARTNER_STUDENT_DISCOUNT_FLAGS.YES),
  studentDiscountType: z
    .enum(["", ...Object.values(COUPON_DISCOUNT_TYPES)])
    .optional()
    .default(""),
  studentDiscountValue: z.coerce.number().finite().min(0).optional().default(0),

  accountHolder: z
    .string({ required_error: "Bank account holder name is required." })
    .trim()
    .min(2, "Bank account holder name must be at least 2 characters.")
    .max(120),
  bankName: z
    .string({ required_error: "Bank name is required." })
    .trim()
    .min(2, "Bank name must be at least 2 characters.")
    .max(120),
  accountNumber: z
    .string({ required_error: "Account number is required." })
    .trim()
    .min(4, "Account number must be at least 4 characters.")
    .max(60),
  ifsc: z
    .string({ required_error: "IFSC code is required." })
    .trim()
    .transform((val) => val.toUpperCase())
    .refine((val) => val.length >= 4 && val.length <= 20, {
      message: "Enter a valid IFSC code.",
    }),
  branch: z
    .string({ required_error: "Bank branch is required." })
    .trim()
    .min(2, "Bank branch must be at least 2 characters.")
    .max(120),

  status: z.enum(Object.values(COUPON_STATUSES)).default(COUPON_STATUSES.ACTIVE),
  note: z.string().trim().max(500).optional().default(""),
});

const applyPartnerRefinements = (schema) =>
  schema.superRefine((data, ctx) => {
    if (
      data.commissionType === COUPON_DISCOUNT_TYPES.PERCENTAGE &&
      data.commissionValue > 100
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["commissionValue"],
        message: "Percentage commission cannot exceed 100%.",
      });
    }

    if (data.studentDiscount === PARTNER_STUDENT_DISCOUNT_FLAGS.YES) {
      if (!data.studentDiscountType) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["studentDiscountType"],
          message: "Select a student discount type.",
        });
      }
      if (!Number.isFinite(data.studentDiscountValue) || data.studentDiscountValue <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["studentDiscountValue"],
          message: "Enter a valid student discount greater than 0.",
        });
      }
      if (
        data.studentDiscountType === COUPON_DISCOUNT_TYPES.PERCENTAGE &&
        data.studentDiscountValue > 100
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["studentDiscountValue"],
          message: "Student percentage discount cannot exceed 100%.",
        });
      }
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

    if (
      data.expiryType === COUPON_EXPIRY_TYPES.LIMITED &&
      (!data.expiryDate || !DATE_ONLY_REGEX.test(data.expiryDate))
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["expiryDate"],
        message: "Select a valid expiry date (YYYY-MM-DD).",
      });
    }
  });

const recordPartnerTransferSchema = z.object({
  amount: z.coerce
    .number({ invalid_type_error: "Enter a valid transfer amount." })
    .finite()
    .positive("Transfer amount must be greater than 0."),
  date: z
    .string({ required_error: "Transfer date is required." })
    .trim()
    .refine((val) => DATE_ONLY_REGEX.test(val), {
      message: "Select a valid transfer date (YYYY-MM-DD).",
    }),
  bank: z
    .string({ required_error: "Bank name is required." })
    .trim()
    .min(2, "Enter a valid bank name.")
    .max(120),
  holder: z
    .string({ required_error: "Beneficiary / account holder name is required." })
    .trim()
    .min(2, "Enter beneficiary / account holder name.")
    .max(120),
  account: z.string().trim().max(60).optional().default(""),
  ifsc: z
    .string()
    .trim()
    .max(20)
    .transform((val) => val.toUpperCase())
    .optional()
    .default(""),
  mode: z.enum(PARTNER_TRANSFER_MODES).default("NEFT"),
  txn: z
    .string({ required_error: "Transaction ID / UTR is required." })
    .trim()
    .min(2, "Transaction ID / UTR is required.")
    .max(100),
  remarks: z.string().trim().max(500).optional().default(""),
});

/**
 * Builds create, update, and transfer validation schemas for a partner voucher type.
 */
export const createPartnerVoucherSchemas = ({ partnerLabel, defaultVoucherType }) => {
  const shape = buildPartnerVoucherShape({ partnerLabel, defaultVoucherType });
  return {
    createSchema: applyPartnerRefinements(z.object(shape)),
    updateSchema: applyPartnerRefinements(z.object(shape)),
    recordTransferSchema: recordPartnerTransferSchema,
  };
};
