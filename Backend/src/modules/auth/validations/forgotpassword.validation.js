import { z } from "zod";
import { AUTH_PORTALS } from "../../../constants/roles.constant.js";
import { isStrictEmailSyntax } from "../../../utils/emailValidation.util.js";


// Forgot Password Validation

export const forgotPasswordSchema = z.object({

    email: z
        .string()
        .trim()
        .toLowerCase()
        .refine((email) => isStrictEmailSyntax(email, { maxLength: 100 }), {
            message: "Invalid email format",
        }),

    portal: z.enum(AUTH_PORTALS).optional(),

});