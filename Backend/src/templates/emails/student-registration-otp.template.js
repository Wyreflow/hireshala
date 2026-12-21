import { escapeHtml } from "../../utils/html.util.js";
import { registrationOtpLayoutTemplate } from "./registration-otp-layout.template.js";

export const studentRegistrationOtpTemplate = ({
  studentName,
  otp,
  expiryMinutes = 10,
}) => {
  const requiredValues = { studentName, otp };
  for (const [field, value] of Object.entries(requiredValues)) {
    if (typeof value !== "string" || !value.trim()) {
      throw new TypeError(`${field} is required for student OTP email`);
    }
  }

  const safeStudentName = escapeHtml(studentName.trim());
  const plainStudentName = studentName.trim().replace(/\s+/g, " ");
  const contentBeforeOtp = `
    <h2 style="margin:0 0 10px; color:#172554; font-size:22px; line-height:1.4; font-weight:700;">Verify Your Student Account</h2>
    <p style="margin:0 0 25px; color:#64748b; font-size:13px; line-height:1.6;">Complete your registration and get started with HireShala.</p>
    <p style="margin:0 0 14px; color:#334155; font-size:14px; line-height:1.7;">Hi <strong>${safeStudentName}</strong>,</p>
    <p style="margin:0 0 14px; color:#475569; font-size:14px; line-height:1.8;">Thank you for creating your account on Hireshala!</p>
    <p style="margin:0 0 22px; color:#475569; font-size:14px; line-height:1.8;">To complete your registration, please verify your email address using the OTP below:</p>
  `;
  const contentAfterOtp = `
    <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation" style="margin-top:22px;">
      <tr>
        <td width="22" valign="top" style="padding-top:2px;"><span style="color:#1769e0; font-size:15px;">&#9432;</span></td>
        <td>
          <p style="margin:0; color:#64748b; font-size:12px; line-height:1.7;">Please do not share it with anyone.</p>
        </td>
      </tr>
    </table>
    <p style="margin:25px 0 0; color:#475569; font-size:14px; line-height:1.8;">Once verified, you'll be able to complete your profile and explore jobs, internships, and career opportunities on Hireshala.</p>
    <p style="margin:18px 0 0; color:#475569; font-size:14px; line-height:1.8;">Your next step starts here!</p>
    <p style="margin:25px 0 0; color:#475569; font-size:14px; line-height:1.7;">Regards,<br><strong style="color:#1769e0;">Team Hireshala</strong></p>
  `;

  return registrationOtpLayoutTemplate({
    subject: "Verify Your Student Account | HireShala",
    contentBeforeOtp,
    contentAfterOtp,
    otpLabel: "Your Verification OTP",
    otp,
    expiryMinutes,
    text: `Hi ${plainStudentName},\n\nThank you for creating your account on Hireshala!\n\nTo complete your registration, please verify your email address using the OTP below:\n\nYour Verification OTP: ${otp.trim()}\n\nThis OTP is valid for ${expiryMinutes} minutes. Please do not share it with anyone.\n\nOnce verified, you'll be able to complete your profile and explore jobs, internships, and career opportunities on Hireshala.\n\nYour next step starts here!\n\nRegards,\nTeam Hireshala`,
  });
};

export default studentRegistrationOtpTemplate;
