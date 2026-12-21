import transporter, { isMailerConfigured, mailFrom } from "../config/mailer.config.js";
import logger from "../config/logger.config.js";
import otpTemplate from "../templates/emails/otp.template.js";
import recruiterRegistrationOtpTemplate from "../templates/emails/recruiter-registration-otp.template.js";
import studentRegistrationOtpTemplate from "../templates/emails/student-registration-otp.template.js";
import welcomeTemplate from "../templates/emails/welcome.template.js";
import enrollmentConfirmationTemplate from "../templates/emails/enrollment-confirmation.template.js";
import applicationStatusUpdatedTemplate from "../templates/emails/application-status-updated.template.js";
import { stripHeaderNewlines } from "../utils/html.util.js";

export const sendMail = async ({ to, subject, html, text, attachments = [] }) => {
  const safeSubject = stripHeaderNewlines(subject);
  const mail = {
    from: mailFrom,
    to,
    subject: safeSubject,
    html,
    text,
    attachments,
  };

  const result = await transporter.sendMail(mail);

  if (!isMailerConfigured) {
    logger.info("Email generated without configured SMTP transport", {
      subject: safeSubject,
    });
  }

  return result;
};

export const sendOtpEmail = async (
  to,
  otp,
  expiryMinutes = 5,
  registrationDetails = null,
) => {
  let template;
  if (registrationDetails?.type === "recruiter") {
    template = recruiterRegistrationOtpTemplate({
      ...registrationDetails,
      otp,
      expiryMinutes,
    });
  } else if (registrationDetails?.type === "student") {
    template = studentRegistrationOtpTemplate({
      ...registrationDetails,
      otp,
      expiryMinutes,
    });
  } else {
    template = otpTemplate(otp, expiryMinutes);
  }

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

export const sendApplicationStatusUpdatedEmail = async ({
  to,
  ...details
}) => {
  const template = applicationStatusUpdatedTemplate(details);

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
  sendApplicationStatusUpdatedEmail,
};
