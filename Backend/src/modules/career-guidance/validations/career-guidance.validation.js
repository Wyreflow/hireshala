import mongoose from "mongoose";
import { z } from "zod";
import ApiError from "../../../utils/apiError.util.js";
import {
  BOOKING_STATUSES,
  CANDIDATE_TYPES,
  CAREER_STATUSES,
  CONTACT_METHODS,
  PREFERRED_DOMAINS,
  QUALIFICATIONS,
  SUPPORT_SERVICES,
} from "../models/career-guidance.model.js";

export const createConsultationSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters.").max(100),
  mobileNumber: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number starting with 6-9."),
  emailAddress: z.string().trim().email("Enter a valid email address.").max(254),
  candidateType: z.enum(CANDIDATE_TYPES),
  qualification: z.enum(QUALIFICATIONS),
  preferredDomain: z.enum(PREFERRED_DOMAINS),
  careerStatus: z.enum(CAREER_STATUSES),
  supportNeeded: z.enum(SUPPORT_SERVICES),
  goalsAndChallenges: z.string().trim().max(500).optional().default(""),
  preferredContactMethod: z.enum(CONTACT_METHODS),
  termsAccepted: z.literal(true, {
    errorMap: () => ({
      message: "Please accept the Terms & Conditions and Privacy Policy.",
    }),
  }),
});

const consultationIdSchema = z.object({
  id: z.string().optional(),
  consultationId: z.string().optional(),
}).refine(
  ({ id, consultationId }) => {
    const value = id || consultationId;
    return Boolean(value && mongoose.Types.ObjectId.isValid(value));
  },
  { message: "Invalid consultation ID." },
);

const paymentOrderSchema = z.object({
  consultationId: z
    .string()
    .refine((id) => mongoose.Types.ObjectId.isValid(id), "Invalid consultation ID."),
  planId: z.enum(["oneMonth", "threeMonths", "sixMonths", "oneYear"]),
  // The price the candidate was looking at. When given, the order is only created
  // if it is still the current price.
  expectedAmount: z.number().positive().finite().optional(),
});

const paymentVerificationSchema = z.object({
  razorpay_order_id: z.string().trim().min(1),
  razorpay_payment_id: z.string().trim().min(1),
  razorpay_signature: z.string().trim().min(1),
});

const bookingStatusSchema = z.object({
  bookingStatus: z.enum(Object.values(BOOKING_STATUSES)),
});

const createTicketSchema = z.object({
  topic: z.string().trim().min(1).max(120),
  availability: z.enum(["10 AM–12 PM", "2 PM–4 PM", "4 PM–6 PM", "6 PM–8 PM"]),
  summary: z.string().trim().max(500).optional().default(""),
});

const ticketIdSchema = z.object({
  ticketId: z.string().trim().min(1).max(100),
});

const validatePart = (schema, part, assign = false) => (req, _res, next) => {
  const result = schema.safeParse(req[part]);
  if (!result.success) {
    return next(
      new ApiError(400, "Validation failed.", "VALIDATION_ERROR", result.error.issues),
    );
  }
  if (assign) req[part] = result.data;
  next();
};

export const validateCreateConsultation = validatePart(
  createConsultationSchema,
  "body",
  true,
);
export const validateConsultationId = validatePart(consultationIdSchema, "params");
export const validatePaymentOrder = validatePart(
  paymentOrderSchema,
  "body",
  true,
);
export const validatePaymentVerification = validatePart(
  paymentVerificationSchema,
  "body",
  true,
);
export const validateBookingStatus = validatePart(
  bookingStatusSchema,
  "body",
  true,
);
export const validateCreateTicket = validatePart(
  createTicketSchema,
  "body",
  true,
);
export const validateTicketId = validatePart(ticketIdSchema, "params", true);
