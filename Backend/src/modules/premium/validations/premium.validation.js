import { z } from "zod";
import { PREMIUM_BATCHES } from "../constants/premium.constants.js";
import { isValidEmailSyntax } from "../../../utils/validation.util.js";

export const createNeedHelpSchema = z.object({
  program: z.enum([
    "PREMIUM_INTERNSHIP",
    "CORPORATE_LAUNCHPAD",
    "GENERAL",
  ]).optional().default("GENERAL"),

  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(100, "Full name cannot exceed 100 characters"),

  email: z
    .string({ required_error: "Email address is required" })
    .trim()
    .min(1, "Email address is required")
    .max(254, "Email address cannot exceed 254 characters")
    .refine(isValidEmailSyntax, { message: "Invalid email format" })
    .transform((value) => value.toLowerCase()),

  whatsappNumber: z
    .string()
    .trim()
    .transform((val) => val.replace(/\D/g, "").slice(-10))
    .refine(
      (val) => /^[6-9]\d{9}$/.test(val),
      { message: "WhatsApp number must be a valid 10-digit Indian mobile number" }
    ),

  supportSubject: z
    .string()
    .trim()
    .min(2, "Support subject must be at least 2 characters")
    .max(100, "Support subject cannot exceed 100 characters")
    .optional(),

  subject: z
    .string()
    .trim()
    .min(2, "Subject must be at least 2 characters")
    .max(100, "Subject cannot exceed 100 characters")
    .optional(),

  querySummary: z
    .string()
    .trim()
    .min(3, "Query summary must be at least 3 characters")
    .max(500, "Query summary cannot exceed 500 characters")
    .optional(),

  summary: z
    .string()
    .trim()
    .min(3, "Summary must be at least 3 characters")
    .max(500, "Summary cannot exceed 500 characters")
    .optional(),

  messageDescription: z
    .string()
    .trim()
    .min(5, "Message description must be at least 5 characters")
    .max(2000, "Message description cannot exceed 2000 characters")
    .optional(),

  message: z
    .string()
    .trim()
    .min(5, "Message must be at least 5 characters")
    .max(2000, "Message cannot exceed 2000 characters")
    .optional(),

  interest: z
    .string()
    .trim()
    .max(2000)
    .optional(),
}).strict().transform((data) => {
  const supportSubject = data.supportSubject || data.subject || "General Inquiry";
  const querySummary = data.querySummary || data.summary || "General Query";
  const messageDescription = data.messageDescription || data.message || data.interest || querySummary;

  return {
    ...data,
    program: data.program || "GENERAL",
    supportSubject,
    querySummary,
    messageDescription,
  };
});




//   // Skill Proficiency

// const skillProficiencySchema = z.object({
//   skill: z
//     .string()
//     .trim()
//     .min(1, "Skill is required"),

//   proficiency: z.enum([
//     "BASIC",
//     "BEGINNER",
//     "INTERMEDIATE",
//     "ADVANCED",
//     "EXPERT",
//   ]),
// });


//   // Internship Program Selection


// export const updateProgramSelectionSchema = z.object({
//   internshipProgramSelection: z.object({
//     internshipProgram: z.enum([
//       "PREMIUM_INTERNSHIP_PROGRAM",
//     ]),

//     preferredDomain: z.enum([
//       "SOFTWARE_DEVELOPMENT",
//       "WEB_DEVELOPMENT",
//       "MOBILE_APP_DEVELOPMENT",
//       "ARTIFICIAL_INTELLIGENCE",
//       "MACHINE_LEARNING",
//       "DATA_SCIENCE",
//     ]),

//     preferredBatch: z.enum([
//       "JULY_2025",
//     ]),

//     joiningAvailability: z.enum([
//       "IMMEDIATELY",
//       "WITHIN_A_WEEK",
//       "WITHIN_A_MONTH",
//       "TWO_TO_THREE_MONTHS",
//     ]),

//     preferredWorkMode: z.enum([
//       "ONSITE",
//       "REMOTE",
//       "HYBRID",
//       "OPEN_TO_ALL",
//     ]),
//   }),
// });


//  //  Role Readiness


// export const updateRoleReadinessSchema = z.object({
//   roleReadiness: z.object({
//     skillProficiencies: z
//       .array(skillProficiencySchema)
//       .default([]),

//     projectExperience: z
//       .string()
//       .trim()
//       .max(1000)
//       .optional(),

//     previousInternshipExperience: z
//       .string()
//       .trim()
//       .max(1000)
//       .optional(),

//     portfolio: z
//       .string()
//       .trim()
//       .url("Invalid portfolio URL")
//       .optional()
//       .or(z.literal("")),

//     github: z
//       .string()
//       .trim()
//       .url("Invalid GitHub URL")
//       .optional()
//       .or(z.literal("")),

//     linkedin: z
//       .string()
//       .trim()
//       .url("Invalid LinkedIn URL")
//       .optional()
//       .or(z.literal("")),

//     motivationStatement: z
//       .string()
//       .trim()
//       .max(150)
//       .optional(),
//   }),
// });


//   // Declaration


// export const updateDeclarationSchema = z.object({
//   declaration: z.object({
//     informationAccurate: z.boolean(),

//     agreeToTermsAndConditions: z.boolean(),

//     consentToPrivacyPolicy: z.boolean(),

//     acknowledgeRefundPolicy: z.boolean(),
//   }),
// });




//   // Submit Application


// export const submitPremiumApplicationSchema = z.object({
//   declaration: z.object({
//     informationAccurate: z.literal(true, {
//       errorMap: () => ({
//         message: "Please confirm the information is accurate.",
//       }),
//     }),

//     agreeToTermsAndConditions: z.literal(true, {
//       errorMap: () => ({
//         message: "Please accept the Terms & Conditions.",
//       }),
//     }),

//     consentToPrivacyPolicy: z.literal(true, {
//       errorMap: () => ({
//         message: "Please accept the Privacy Policy.",
//       }),
//     }),

//     acknowledgeRefundPolicy: z.literal(true, {
//       errorMap: () => ({
//         message: "Please acknowledge the Refund Policy.",
//       }),
//     }),
//   }),
// });


/* -------------------------------------------------------------------------- */
/*                              CONSTANTS                                     */
/* -------------------------------------------------------------------------- */

const SKILL_PROFICIENCY_LEVELS = [
  "BASIC",
  "BEGINNER",
  "INTERMEDIATE",
  "ADVANCED",
  "EXPERT",
];

const INTERNSHIP_PROGRAMS = [
  "PREMIUM_INTERNSHIP_PROGRAM",
];

const PREFERRED_DOMAINS = [
  "Web Development",
  "Mobile App Development",
  "Artificial Intelligence (AI)",
  "Machine Learning",
  "Data Analytics",
  "Cloud Computing",
  "Cyber Security",
  "Site Reliability Engineering (SRE)",
  "Full Stack Development",
  "Data Administration",
  "Product Management",
  "Finance",
  "Sales",
  "Human Resource",
  "Business Development",
  "Graphic Design",
  "ERP & SAP",
  "Oracle Technologies",
  "CRM Management",
  "Game Development",
  "Animation & VFX",
  "Media & Entertainment",
  "Automotive Engineering",
  "Intellectual Property (IP)",
  "Software Development",
  "Data Science",
  "UI/UX Design",
  "Digital Marketing",
  "Others",
];

const PREFERRED_BATCHES = PREMIUM_BATCHES;

const JOINING_AVAILABILITIES = [
  "IMMEDIATELY",
  "WITHIN_A_WEEK",
  "WITHIN_A_MONTH",
  "TWO_TO_THREE_MONTHS",
];

const WORK_MODES = [
  "ONSITE",
  "REMOTE",
  "HYBRID",
  "OPEN_TO_ALL",
];

/* -------------------------------------------------------------------------- */
/*                         SKILL PROFICIENCY                                  */
/* -------------------------------------------------------------------------- */

const skillProficiencySchema = z.object({
  skill: z
    .string()
    .trim()
    .min(1, "Skill is required"),

  proficiency: z.enum(SKILL_PROFICIENCY_LEVELS),
}).strict();

/* -------------------------------------------------------------------------- */
/*                     INTERNSHIP PROGRAM SELECTION                           */
/* -------------------------------------------------------------------------- */

const internshipProgramSelectionSchema = z.object({
  internshipProgram: z.enum(INTERNSHIP_PROGRAMS),

  preferredDomain: z.enum(PREFERRED_DOMAINS),

  preferredBatch: z.enum(PREFERRED_BATCHES),

  joiningAvailability: z.enum(JOINING_AVAILABILITIES),

  preferredWorkMode: z.enum(WORK_MODES),
}).strict();

/* -------------------------------------------------------------------------- */
/*                           ROLE READINESS                                   */
/* -------------------------------------------------------------------------- */

const roleReadinessSchema = z.object({
  skillProficiencies: z
    .array(skillProficiencySchema)
    .default([]),

  projectExperience: z
    .string()
    .trim()
    .max(1000)
    .optional(),

  previousInternshipExperience: z
    .string()
    .trim()
    .max(1000)
    .optional(),

  portfolio: z
    .string()
    .trim()
    .url({error : "Invalid portfolio URL"})
    .optional()
    .or(z.literal("")),

  github: z
    .string()
    .trim()
    .url({error : "Invalid GitHub URL"})
    .optional()
    .or(z.literal("")),

  linkedin: z
    .string()
    .trim()
    .url({error : "Invalid LinkedIn URL"})
    .optional()
    .or(z.literal("")),

  motivationStatement: z
    .string()
    .trim()
    .max(150)
    .optional(),
}).strict();

/* -------------------------------------------------------------------------- */
/*                              DECLARATION                                   */
/* -------------------------------------------------------------------------- */

const declarationSchema = z.object({
  informationAccurate: z.boolean(),

  agreeToTermsAndConditions: z.boolean(),

  consentToPrivacyPolicy: z.boolean(),

}).strict();

/* -------------------------------------------------------------------------- */
/*                         PREMIUM APPLICATION                                */
/* -------------------------------------------------------------------------- */

export const premiumApplicationSchema = z.object({
  action: z.enum([
    "SAVE_DRAFT",
    "SUBMIT",
  ]),

  internshipProgramSelection:
    internshipProgramSelectionSchema.optional(),

  roleReadiness:
    roleReadinessSchema.optional(),

  declaration:
    declarationSchema.optional(),
}).strict();