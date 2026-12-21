import { escapeHtml } from "../../utils/html.util.js";

export const registrationOtpLayoutTemplate = ({
  subject,
  contentBeforeOtp,
  contentAfterOtp,
  otpLabel,
  otp,
  expiryMinutes,
  text,
}) => {
  if (
    typeof contentBeforeOtp !== "string" ||
    typeof contentAfterOtp !== "string" ||
    typeof otp !== "string" ||
    !otp.trim()
  ) {
    throw new TypeError("Registration OTP email content is incomplete");
  }

  return {
    subject,
    html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>HireShala Account Verification</title>
</head>
<body style="margin:0; padding:0; background-color:#f3f6fb; font-family:Arial, Helvetica, sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation" style="background:#f3f6fb; padding:40px 15px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation" style="max-width:560px; background:#ffffff; border-radius:12px; overflow:hidden;">
          <tr>
            <td align="center" style="padding:30px 25px 24px;">
              <h1 style="margin:0; color:#1769e0; font-size:28px; font-weight:700; letter-spacing:-0.5px;">HireShala</h1>
              <p style="margin:7px 0 0; color:#64748b; font-size:12px;">Connecting Talent with Opportunities</p>
            </td>
          </tr>
          <tr>
            <td style="height:3px; background:#1769e0; font-size:0; line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:32px 36px 30px;">
              ${contentBeforeOtp}
              <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation" style="background:#f3f7ff; border:1px solid #dce8ff; border-radius:10px;">
                <tr>
                  <td align="center" style="padding:24px 15px;">
                    <p style="margin:0 0 12px; color:#475569; font-size:12px; font-weight:600; text-transform:uppercase; letter-spacing:1px;">${escapeHtml(otpLabel)}</p>
                    <p style="margin:0; color:#1769e0; font-size:32px; font-weight:700; letter-spacing:9px;">${escapeHtml(otp.trim())}</p>
                    <p style="margin:13px 0 0; color:#64748b; font-size:12px;">This OTP is valid for ${escapeHtml(expiryMinutes)} minutes.</p>
                  </td>
                </tr>
              </table>
              ${contentAfterOtp}
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:22px 25px; background:#f8fafc; border-top:1px solid #edf0f5;">
              <p style="margin:0 0 8px; color:#64748b; font-size:11px; line-height:1.6;">If you did not create this account, please ignore this email.</p>
              <p style="margin:0; color:#94a3b8; font-size:11px;">&copy; ${new Date().getFullYear()} HireShala. All rights reserved.</p>
              <p style="margin:7px 0 0; color:#94a3b8; font-size:11px;">This is an automated email. Please do not reply.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`,
    text,
  };
};

export default registrationOtpLayoutTemplate;
