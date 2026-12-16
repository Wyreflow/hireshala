import { randomInt } from "node:crypto";

/**
 * Generate a cryptographically random 6-digit OTP string.
 */
export const generateOTP = () => randomInt(100000, 1000000).toString();
