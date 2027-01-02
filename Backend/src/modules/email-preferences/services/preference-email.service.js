import { sendMail } from "../../../services/email.service.js";
import { isEmailCategoryEnabledForUser } from "./email-preference.service.js";

// Use this only for optional product emails. Authentication, security, payment,
// and other transactional emails must continue to call sendMail directly.
export const sendPreferenceEmail = async ({ userId, category, email }) => {
  const enabled = await isEmailCategoryEnabledForUser(userId, category);

  if (!enabled) {
    return { sent: false, reason: "EMAIL_PREFERENCE_DISABLED" };
  }

  const result = await sendMail(email);
  if (result?.skipped) {
    return { sent: false, reason: result.reason };
  }

  return { sent: true, result };
};
