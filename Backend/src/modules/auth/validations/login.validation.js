import { z } from "zod";
import { AUTH_PORTALS } from "../../../constants/roles.constant.js";

export const loginSchema = z.object({

    email: z
        .string()
        .trim()
        .toLowerCase()
        .email("Invalid email address"),

    password: z
        .string()
        .min(8, "Password must contain at least 8 characters"),

    portal: z.enum(AUTH_PORTALS).optional(),

});