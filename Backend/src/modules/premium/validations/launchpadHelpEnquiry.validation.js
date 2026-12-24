import { z } from "zod";
import { HELP_ENQUIRY_TOPICS } from "../models/launchpadHelpEnquiry.model.js";

const requiredText = (label, max = 150) =>
    z
        .string({ required_error: `${label} is required` })
        .trim()
        .min(1, `${label} is required`)
        .max(max, `${label} cannot exceed ${max} characters`);

const optionalText = (label, max = 150) =>
    z
        .string()
        .trim()
        .max(max, `${label} cannot exceed ${max} characters`)
        .optional()
        .default("");

export const createHelpEnquirySchema = z
    .object({
        fullName: z
            .string()
            .trim()
            .min(2, "Full name must contain at least 2 characters")
            .max(100, "Full name cannot exceed 100 characters"),

        mobileNumber: z
            .string()
            .trim()
            .regex(
                /^[6-9]\d{9}$/,
                "Please enter a valid 10-digit Indian mobile number"
            ),

        email: z
            .string()
            .trim()
            .email("Please enter a valid email address")
            .max(254, "Email cannot exceed 254 characters")
            .transform((value) => value.toLowerCase()),

        city: requiredText("Current city", 100),
        college: requiredText("College / university name", 200),
        qualification: requiredText("Qualification", 100),
        academicStatus: requiredText("Academic status", 100),
        passingYear: requiredText("Passing year", 20),
        careerDomain: requiredText("Preferred career domain", 150),
        workMode: requiredText("Preferred work mode", 50),
        preferredLocation: optionalText("Preferred job location", 150),
        experienceLevel: requiredText("Experience level", 100),
        skills: requiredText("Key skills", 2000),
        joiningAvailability: requiredText("Joining availability", 100),
        programCommitment: requiredText("Program commitment", 100),

        topic: z.enum(HELP_ENQUIRY_TOPICS, {
            errorMap: () => ({ message: "Please select a valid enquiry topic" }),
        }),

        question: optionalText("Question", 2000),
        contactMethod: requiredText("Preferred contact method", 50),
        callbackTime: optionalText("Preferred callback time", 50),
        consentAccepted: z.literal(true, {
            errorMap: () => ({ message: "Please agree to be contacted regarding your enquiry" }),
        }),
    })
    .strict();

export const validateCreateHelpEnquiry = (req, res, next) => {
    const result = createHelpEnquirySchema.safeParse(req.body);

    if (!result.success) {
        return res.status(400).json({
            success: false,
            message: "Validation failed",
            errors: result.error.issues.map((issue) => ({
                field: issue.path.join("."),
                message: issue.message,
            })),
        });
    }

    req.body = result.data;
    next();
};
