import { escapeHtml } from "../../utils/html.util.js";
import { registrationOtpLayoutTemplate } from "./registration-otp-layout.template.js";

export const recruiterRegistrationOtpTemplate = ({
  firstName,
  companyName,
  otp,
  expiryMinutes = 10,
}) => {
  const requiredValues = { firstName, companyName, otp };
  for (const [field, value] of Object.entries(requiredValues)) {
    if (typeof value !== "string" || !value.trim()) {
      throw new TypeError(`${field} is required for recruiter OTP email`);
    }
  }

  const safeFirstName = escapeHtml(firstName.trim());
  const safeCompanyName = escapeHtml(companyName.trim());
  const plainFirstName = firstName.trim().replace(/\s+/g, " ");
  const plainCompanyName = companyName.trim().replace(/\s+/g, " ");

  const contentBeforeOtp = `
    <h2 style="margin:0 0 10px; color:#172554; font-size:22px; line-height:1.4; font-weight:700;">Verify Your Recruiter Account</h2>
    <p style="margin:0 0 25px; color:#64748b; font-size:13px; line-height:1.6;">One final step to complete your HireShala registration.</p>
    <p style="margin:0 0 14px; color:#334155; font-size:14px; line-height:1.7;">Hi <strong>${safeFirstName}</strong>,</p>
    <p style="margin:0 0 14px; color:#475569; font-size:14px; line-height:1.8;">
      Thank you for registering with HireShala! Your recruiter account for
      <strong style="color:#172554;">${safeCompanyName}</strong> is almost ready.
    </p>
    <p style="margin:0 0 22px; color:#475569; font-size:14px; line-height:1.8;">Please verify your email address using the One-Time Password (OTP) below.</p>
  `;

  const contentAfterOtp = `
    <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation" style="margin-top:22px;">
      <tr>
        <td width="22" valign="top" style="padding-top:2px;"><span style="color:#1769e0; font-size:15px;">&#9432;</span></td>
        <td>
          <p style="margin:0; color:#64748b; font-size:12px; line-height:1.7;">
            For your security, never share this OTP with anyone. HireShala will never ask you to disclose your verification code.
          </p>
        </td>
      </tr>
    </table>
    <p style="margin:25px 0 0; color:#475569; font-size:14px; line-height:1.8;">Once verified, you can access your HireShala recruiter account and start exploring hiring opportunities.</p>
    <p style="margin:25px 0 0; color:#475569; font-size:14px; line-height:1.7;">Best regards,<br><strong style="color:#1769e0;">Team HireShala</strong></p>
  `;

  return registrationOtpLayoutTemplate({
    subject: "Verify Your Recruiter Account | HireShala",
    contentBeforeOtp,
    contentAfterOtp,
    otpLabel: "Your Verification Code",
    otp,
    expiryMinutes,
    text: `Verify Your Recruiter Account\n\nHi ${plainFirstName},\n\nThank you for registering with HireShala! Your recruiter account for ${plainCompanyName} is almost ready.\n\nYour verification code is ${otp.trim()}. It is valid for ${expiryMinutes} minutes.\n\nFor your security, never share this OTP with anyone.\n\nBest regards,\nTeam HireShala`,
  });
};

export default recruiterRegistrationOtpTemplate;
