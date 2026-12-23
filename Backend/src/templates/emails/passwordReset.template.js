import { escapeHtml } from "../../utils/html.util.js";

export const passwordResetTemplate = (otp, name = "there") => {
  const plainName =
    typeof name === "string" && name.trim()
      ? name.trim().replace(/\s+/g, " ")
      : "there";
  const safeName = escapeHtml(plainName);
  const safeOtp = escapeHtml(otp);

  return {
    subject: "Password Reset OTP – Hireshala",
    html: `
      <!DOCTYPE html>
      <html lang="en">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Password Reset OTP - Hireshala</title>
        </head>
        <body style="margin:0; padding:0; background-color:#f3f6fb; font-family:Arial, Helvetica, sans-serif;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation" style="background:#f3f6fb; padding:40px 15px;">
            <tr>
              <td align="center">
                <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation" style="max-width:560px; background:#ffffff; border-radius:12px; overflow:hidden;">
                  <tr>
                    <td align="center" style="padding:30px 25px 24px;">
                      <h1 style="margin:0; color:#1769e0; font-size:28px; font-weight:700; letter-spacing:-0.5px;">
                        Hireshala
                      </h1>
                      <p style="margin:7px 0 0; color:#64748b; font-size:12px;">
                        Jobs. Internships. Career Support.
                      </p>
                    </td>
                  </tr>
                  <tr>
                    <td style="height:3px; background:#1769e0; font-size:0; line-height:0;">&nbsp;</td>
                  </tr>
                  <tr>
                    <td style="padding:32px 36px 30px;">
                      <h2 style="margin:0 0 10px; color:#172554; font-size:22px; line-height:1.4; font-weight:700;">
                        Reset Your Password
                      </h2>
                      <p style="margin:0 0 25px; color:#64748b; font-size:13px; line-height:1.6;">
                        Verify your identity to securely reset your Hireshala account password.
                      </p>
                      <p style="margin:0 0 14px; color:#334155; font-size:14px; line-height:1.7;">
                        Hi <strong>${safeName}</strong>,
                      </p>
                      <p style="margin:0 0 14px; color:#475569; font-size:14px; line-height:1.8;">
                        We received a request to reset the password for your Hireshala account.
                      </p>
                      <p style="margin:0 0 22px; color:#475569; font-size:14px; line-height:1.8;">
                        Use the OTP below to verify your identity and proceed with resetting your password.
                      </p>
                      <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation" style="background:#f3f7ff; border:1px solid #dce8ff; border-radius:10px;">
                        <tr>
                          <td align="center" style="padding:24px 15px;">
                            <p style="margin:0 0 12px; color:#475569; font-size:12px; font-weight:600; text-transform:uppercase; letter-spacing:1px;">
                              Your OTP
                            </p>
                            <p style="margin:0; color:#1769e0; font-size:32px; font-weight:700; letter-spacing:9px;">
                              ${safeOtp}
                            </p>
                            <p style="margin:13px 0 0; color:#64748b; font-size:12px;">
                              Valid for 10 minutes
                            </p>
                          </td>
                        </tr>
                      </table>
                      <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation" style="margin-top:22px;">
                        <tr>
                          <td width="22" valign="top" style="padding-top:2px;">
                            <span style="color:#1769e0; font-size:15px;">&#9432;</span>
                          </td>
                          <td>
                            <p style="margin:0; color:#64748b; font-size:12px; line-height:1.7;">
                              Please do not share this OTP with anyone.
                            </p>
                          </td>
                        </tr>
                      </table>
                      <p style="margin:25px 0 0; color:#475569; font-size:14px; line-height:1.8;">
                        If you didn't request a password reset, you can safely ignore this email.
                      </p>
                      <p style="margin:25px 0 0; color:#475569; font-size:14px; line-height:1.7;">
                        Best Regards,<br>
                        <strong style="color:#1769e0;">Team Hireshala</strong><br>
                        Jobs. Internships. Career Support.
                      </p>
                    </td>
                  </tr>
                  <tr>
                    <td align="center" style="padding:22px 25px; background:#f8fafc; border-top:1px solid #edf0f5;">
                      <p style="margin:0; color:#94a3b8; font-size:11px;">
                        This is an automated email. Please do not reply.
                      </p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </body>
      </html>
    `,
    text: `Password Reset OTP - Hireshala

Hi ${plainName},

We received a request to reset the password for your Hireshala account.

Use the OTP below to verify your identity and proceed with resetting your password.

Your OTP: ${otp}

This OTP is valid for 10 minutes. Please do not share it with anyone.

If you didn't request a password reset, you can safely ignore this email.

Best Regards,
Team Hireshala
Jobs. Internships. Career Support.`,
  };
};

export default passwordResetTemplate;
