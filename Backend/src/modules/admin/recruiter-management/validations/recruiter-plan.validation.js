import { z } from "zod";

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const updateRecruiterPlanSchema = z
  .object({
    planType: z.enum(["Default", "Custom", "Disabled"]),
    customFreeLimit: z.coerce.number().int().min(1).max(10000).optional(),
    customValidFrom: z
      .string()
      .regex(isoDateRegex, "Custom Validity From must be YYYY-MM-DD")
      .optional()
      .or(z.literal("")),
    customValidTo: z
      .string()
      .regex(isoDateRegex, "Custom Validity To must be YYYY-MM-DD")
      .optional()
      .or(z.literal("")),
    customAppLimitType: z.enum(["Number", "Unlimited"]).optional(),
    customAppLimitNumber: z.coerce.number().int().min(1).max(100000).optional(),
    customStatus: z.enum(["Active", "Expired", "Inactive"]).optional(),
    customVisibilityDays: z.coerce.number().int().min(1).max(3650).optional(),
    customPlanPrice: z.coerce.number().min(0).max(10000000).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.planType !== "Custom") return;

    if (!data.customFreeLimit || data.customFreeLimit < 1) {
      ctx.addIssue({
        code: "custom",
        path: ["customFreeLimit"],
        message: "Please enter a valid custom monthly free job limit (minimum 1).",
      });
    }

    if (!data.customValidFrom || !data.customValidTo) {
      ctx.addIssue({
        code: "custom",
        path: ["customValidFrom"],
        message: "Please select both Custom Validity From and To dates.",
      });
    } else if (data.customValidTo < data.customValidFrom) {
      ctx.addIssue({
        code: "custom",
        path: ["customValidTo"],
        message: "Custom Validity To date must be on or after the From date.",
      });
    }

    const appType = data.customAppLimitType || "Number";
    if (
      appType === "Number" &&
      (!data.customAppLimitNumber || data.customAppLimitNumber < 1)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["customAppLimitNumber"],
        message:
          "Please enter a valid numeric application limit per job or select Unlimited.",
      });
    }
  });
