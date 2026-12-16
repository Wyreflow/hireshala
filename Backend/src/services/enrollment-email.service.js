import { findUserById } from "../modules/auth/repositories/auth.repository.js";
import emailService from "./email.service.js";
import logger from "../config/logger.config.js";

const sendEnrollmentConfirmationSafely = async ({
  userId,
  candidate,
  programName,
  ...details
}) => {
  try {
    const user = await findUserById(userId);
    if (!user?.email) {
      logger.warn("Skipped enrollment confirmation email: student email not found", {
        userId: String(userId),
        programName,
      });
      return;
    }

    const studentName = [candidate?.firstName, candidate?.lastName]
      .filter((part) => typeof part === "string")
      .map((part) => part.trim())
      .filter(Boolean)
      .join(" ");

    await emailService.sendEnrollmentConfirmationEmail({
      to: user.email,
      studentName,
      programName,
      ...details,
    });
  } catch (error) {
    logger.error("Failed to send enrollment confirmation email", {
      userId: String(userId),
      programName,
      message: error instanceof Error ? error.message : String(error),
    });
  }
};

export default {
  sendEnrollmentConfirmationSafely,
};
