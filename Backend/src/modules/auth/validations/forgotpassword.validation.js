import { z } from "zod";
import { AUTH_PORTALS } from "../../../constants/roles.constant.js";


// Forgot Password Validation

export const forgotPasswordSchema = z.object({

    email: z
        .string()
        .email("Invalid email format")
        .toLowerCase()
        .trim(),

    portal: z.enum(AUTH_PORTALS).optional(),

});