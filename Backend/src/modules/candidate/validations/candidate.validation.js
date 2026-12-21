// TODO: Implement
import { z } from "zod";


export const candidateSignupSchema = z.object({

    firstName: z
        .string()
        .min(2, "First name must be at least 2 characters")
        .max(50, "First name cannot exceed 50 characters")
        .trim(),


    lastName: z
        .string()
        .min(2, "Last name must be at least 2 characters")
        .max(50, "Last name cannot exceed 50 characters")
        .trim(),


    email: z
        .string()
        .email("Invalid email format")
        .trim()
        .toLowerCase(),


    password: z
        .string()
        .min(8, "Password must be at least 8 characters"),


    confirmPassword: z
        .string()

})
.refine(
    (data)=> data.password === data.confirmPassword,
    {
        message:"Passwords do not match",
        path:["confirmPassword"]
    }
);


const addressSchema = z.object({
  addressLine1: z.string().trim().optional(),

  addressLine2: z.string().trim().optional(),

  city: z.string().trim().optional(),

  state: z.string().trim().optional(),

  country: z.string().trim().optional(),

  pincode: z.string().trim().optional(),
});

// PERSONAL
export const personalUpdateSchema = z.preprocess(
  (raw) => {
    if (!raw || typeof raw !== "object") return raw;
    const data = { ...raw };
    if (data.permanentAddress && typeof data.permanentAddress === "object") {
      const p = data.permanentAddress;
      if (!p.address && (p.addressLine1 || p.city || p.state || p.pincode)) {
        data.permanentAddress = {
          sameAsCurrent: Boolean(p.sameAsCurrent),
          address: {
            addressLine1: p.addressLine1 || "",
            addressLine2: p.addressLine2 || "",
            city: p.city || "",
            state: p.state || "",
            country: p.country || "India",
            pincode: p.pincode || "",
          },
        };
      }
    }
    return data;
  },
  z
    .object({
      firstName: z.string().min(2).max(50).trim().optional(),
      lastName: z.string().min(2).max(50).trim().optional(),
      gender: z.string().optional(),
      contactNumber: z.string().regex(/^[6-9]\d{9}$/, "Invalid contact number").optional(),
      whatsappNumber: z.string().regex(/^[6-9]\d{9}$/, "Invalid WhatsApp number").optional(),
      dateOfBirth: z.union([z.string(), z.date()]).optional(),
      currentAddress: addressSchema.optional(),
      permanentAddress: z
        .union([
          z.object({
            sameAsCurrent: z.boolean().optional(),
            address: addressSchema.optional(),
          }),
          addressSchema.extend({ sameAsCurrent: z.boolean().optional() }),
        ])
        .optional(),
    })
    .passthrough()
);

// ACADEMICS
export const academicsUpdateSchema = z
  .object({
    schoolEducation: z
      .object({
        tenth: z
          .object({
            percentageRange: z.string().optional(),
          })
          .partial()
          .optional(),

        twelfthOrDiploma: z
          .object({
            type: z.string().optional(),
            percentageRange: z.string().optional(),
          })
          .partial()
          .optional(),
      })
      .partial()
      .optional(),

    higherEducation: z
      .object({
        collegeName: z.string().optional(),
        collegeLocation: z.string().optional(),
        collegeState: z.string().optional(),
        degree: z.string().optional(),
        branch: z.string().optional(),
        passingYear: z.union([z.number(), z.string().transform((v) => Number(v) || undefined)]).optional(),
      })
      .partial()
      .optional(),
  })
  .passthrough();

// EXPERIENCE
const experienceItemSchema = z
  .object({
    companyName: z.string().trim().min(1, "Company name is required").max(150),
    jobTitle: z.string().trim().min(1, "Job title is required").max(150),
    startDate: z.union([z.string(), z.date()]).nullable().optional(),
    endDate: z.union([z.string(), z.date()]).nullable().optional(),
    currentlyWorking: z.boolean().optional(),
  })
  .passthrough();

export const experienceUpdateSchema = z.preprocess(
  (raw) => {
    if (!raw || typeof raw !== "object") return raw;
    const data = { ...raw };
    if (data.hasInternshipExperience === false) {
      data.internshipExperiences = [];
    }
    if (data.hasFullTimeExperience === false) {
      data.fullTimeExperiences = [];
    }
    return data;
  },
  z
    .object({
      candidateType: z.enum(["student", "fresher", "experienced"]).optional(),
      workingExperience: z.union([z.string().trim().max(100), z.null()]).optional(),
      totalExperience: z.union([z.string().trim().max(100), z.null()]).optional(),
      totalExp: z.union([z.string().trim().max(100), z.null()]).optional(),
      hasInternshipExperience: z.boolean().optional(),
      internshipExperiences: z.array(experienceItemSchema).optional(),
      studentExperiences: z.array(experienceItemSchema).optional(),
      fresherExperiences: z.array(experienceItemSchema).optional(),
      hasFullTimeExperience: z.boolean().optional(),
      fullTimeExperiences: z.array(experienceItemSchema).optional(),
    })
    .passthrough()
);


// PREFERENCES
export const preferencesUpdateSchema = z.preprocess(
  (raw) => {
    if (!raw || typeof raw !== "object") return raw;
    const data = { ...raw };

    // Map opportunity -> preferredJobTypes
    if (!data.preferredJobTypes && data.opportunity) {
      data.preferredJobTypes = data.opportunity;
    }

    // Map location / city / cities -> preferredLocations
    if (!data.preferredLocations) {
      const loc = data.location || data.cities || data.city;
      if (loc) {
        data.preferredLocations = loc;
      }
    }

    // Map role / roles -> preferredRoles & preferredDomains
    if (!data.preferredRoles && (data.role || data.roles || data.preferredDomains)) {
      data.preferredRoles = data.role || data.roles || data.preferredDomains;
    }
    if (!data.preferredDomains && data.preferredRoles) {
      data.preferredDomains = data.preferredRoles;
    }

    return data;
  },
  z
    .object({
      preferredJobTypes: z.preprocess((val) => {
        if (typeof val === "string") return val.trim() ? [val.trim()] : [];
        if (Array.isArray(val)) return val.map((s) => String(s || "").trim()).filter(Boolean);
        return val;
      }, z.array(z.string().trim()).min(1, "Please select at least one opportunity")),

      preferredLocations: z.preprocess((val) => {
        if (typeof val === "string") return val.trim() ? [val.trim()] : [];
        if (Array.isArray(val)) return val.map((s) => String(s || "").trim()).filter(Boolean);
        return val;
      }, z.array(z.string().trim()).min(1, "Please add at least one preferred location")),

      preferredRoles: z.preprocess((val) => {
        if (val === undefined) return undefined;
        if (typeof val === "string") return val.trim() ? [val.trim()] : [];
        if (Array.isArray(val)) return val.map((s) => String(s || "").trim()).filter(Boolean);
        return val;
      }, z.array(z.string().trim()).optional()),

      preferredDomains: z.preprocess((val) => {
        if (val === undefined) return undefined;
        if (typeof val === "string") return val.trim() ? [val.trim()] : [];
        if (Array.isArray(val)) return val.map((s) => String(s || "").trim()).filter(Boolean);
        return val;
      }, z.array(z.string().trim()).optional()),

      skills: z.preprocess((val) => {
        if (val === undefined) return undefined;
        if (typeof val === "string") {
          return val
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
        }
        if (Array.isArray(val)) return val.map((s) => String(s || "").trim()).filter(Boolean);
        return val;
      }, z.array(z.string().trim().max(50, "Skill cannot exceed 50 characters")).optional()),

      workMode: z.string().trim().min(1, "Please select your preferred work mode"),

      availabilityToJoin: z.string().trim().min(1, "Please select your availability to join").optional(),

      willingToRelocate: z.boolean().optional(),

      openToWork: z.boolean().optional(),
    })
    .passthrough()
);

// SKILLS (managed from Resume/CV Link section; stored canonically at candidate.preferences.skills)
export const skillsUpdateSchema = z.object({
  skills: z.preprocess((val) => {
    if (typeof val === "string") {
      return val
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
    if (Array.isArray(val)) {
      return val.map((s) => String(s || "").trim()).filter(Boolean);
    }
    return val;
  }, z.array(z.string().trim().max(50, "Skill cannot exceed 50 characters"))),
});