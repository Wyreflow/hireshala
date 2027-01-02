import { z } from "zod";
import {
  BANK_VERIFICATION_STATUSES,
  REFERRAL_ACCOUNT_STATUSES,
  REFERRAL_COMMISSION_TYPES,
  REFERRAL_PROGRAMS,
} from "./referEarn.model.js";

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const IFSC_REGEX = /^[A-Z0-9]{11}$/;

const commissionTypeAndValueRefinement = (schema) =>
  schema.superRefine((data, ctx) => {
    const type = data.commissionType ?? data.type;
    const value = data.commissionValue ?? data.value;
    if (type === REFERRAL_COMMISSION_TYPES.PERCENTAGE && Number(value) > 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [data.commissionValue !== undefined ? "commissionValue" : "value"],
        message: "Percentage commission cannot exceed 100%.",
      });
    }
  });

export const updateDefaultReferralSettingsSchema =
  commissionTypeAndValueRefinement(
    z.object({
      type: z.enum(Object.values(REFERRAL_COMMISSION_TYPES)),
      value: z.coerce
        .number({ invalid_type_error: "Enter a valid commission value." })
        .finite()
        .positive("Commission value must be greater than 0."),
    })
  );

export const updateReferralAccountSchema = commissionTypeAndValueRefinement(
  z.object({
    type: z.enum(Object.values(REFERRAL_COMMISSION_TYPES)),
    value: z.coerce
      .number({ invalid_type_error: "Enter a valid commission value." })
      .finite()
      .positive("Commission value must be greater than 0."),
    status: z.enum(Object.values(REFERRAL_ACCOUNT_STATUSES)),
  })
);

const IFSC_MSG =
  "IFSC code must be 11 alphanumeric characters (e.g. HDFC0001234).";

export const adminUpdateBankDetailsSchema = z.object({
  holder: z.string().trim().min(2, "Account holder name is required.").max(120),
  name: z.string().trim().min(2, "Bank name is required.").max(120),
  account: z.string().trim().min(4, "Account number is required.").max(40),
  ifsc: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => IFSC_REGEX.test(v), {
      message: IFSC_MSG,
    }),
  branch: z.string().trim().max(24, "Branch name must be less than 25 characters.").optional().default(""),
  status: z.enum(BANK_VERIFICATION_STATUSES).default("Not Verified"),
});

export const candidateUpdateBankDetailsSchema = z.object({
  holder: z.string().trim().min(2, "Account holder name is required.").max(120),
  name: z.string().trim().min(2, "Bank name is required.").max(120),
  account: z.string().trim().min(4, "Account number is required.").max(40),
  ifsc: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => IFSC_REGEX.test(v), {
      message: IFSC_MSG,
    }),
  branch: z.string().trim().max(24, "Branch name must be less than 25 characters.").optional().default(""),
  program: z.enum(Object.values(REFERRAL_PROGRAMS)).optional(),
});

export const recordReferralPayoutSchema = z.object({
  amount: z.coerce
    .number({ invalid_type_error: "Enter a valid payout amount." })
    .finite()
    .positive("Payout amount must be greater than 0."),
  date: z
    .string()
    .trim()
    .refine((v) => DATE_REGEX.test(v), {
      message: "Payment date must be in YYYY-MM-DD format.",
    }),
  transaction: z
    .string()
    .trim()
    .min(2, "Transaction / UTR ID is required.")
    .max(120),
  remark: z.string().trim().max(300).optional().default(""),
});

export const validateCandidateReferralCodeSchema = z.object({
  code: z
    .string({ required_error: "Enter a referral code." })
    .trim()
    .min(3, "Enter a valid referral code.")
    .max(40, "Referral code is too long.")
    .transform((v) => v.toUpperCase()),
  program: z.enum(Object.values(REFERRAL_PROGRAMS)),
});
