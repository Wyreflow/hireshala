import transporter, { isMailerConfigured, mailFrom } from "../config/mailer.config.js";
import logger from "../config/logger.config.js";
import otpTemplate from "../templates/emails/otp.template.js";
import welcomeTemplate from "../templates/emails/welcome.template.js";
import enrollmentConfirmationTemplate from "../templates/emails/enrollment-confirmation.template.js";

export const sendMail = async ({ to, subject, html, text, attachments = [] }) => {
  const mail = {
    from: mailFrom,
    to,
    subject,
    html,
    text,
    attachments,
  };

  const result = await transporter.sendMail(mail);

  if (!isMailerConfigured) {
    logger.info("Email generated without configured SMTP transport", {
      subject,
    });
  }

  return result;
};

export const sendOtpEmail = async (to, otp, expiryMinutes = 5) => {
  const template = otpTemplate(otp, expiryMinutes);

  return sendMail({
    to,
    ...template,
  });
};

export const sendWelcomeEmail = async (to, name) => {
  const template = welcomeTemplate(name);

  return sendMail({
    to,
    ...template,
  });
};

export const sendEnrollmentConfirmationEmail = async ({
  to,
  studentName,
  programName,
  ...details
}) => {
  const template = enrollmentConfirmationTemplate({
    studentName,
    programName,
    ...details,
  });

  return sendMail({
    to,
    ...template,
  });
};

export default {
  sendMail,
  sendOtpEmail,
  sendWelcomeEmail,
  sendEnrollmentConfirmationEmail,
};
