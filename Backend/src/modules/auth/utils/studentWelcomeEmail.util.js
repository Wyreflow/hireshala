import { sendWelcomeEmail } from "../../../services/email.service.js";
import logger from "../../../config/logger.config.js";

/**
 * Send the student welcome email without failing the caller on SMTP errors.
 */
export const sendStudentWelcomeEmail = async (user, firstName, lastName) => {
  try {
    const name = [firstName, lastName]
      .filter((part) => typeof part === "string")
      .map((part) => part.trim())
      .filter(Boolean)
      .join(" ");
    await sendWelcomeEmail(user.email, name);
  } catch (error) {
    logger.error("Failed to send student welcome email", {
      userId: String(user._id),
      message: error instanceof Error ? error.message : String(error),
    });
  }
};
