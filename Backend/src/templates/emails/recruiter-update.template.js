import { escapeHtml, safeEmailUrl } from "../../utils/html.util.js";

const paragraph = (value) =>
  `<p style="margin:0 0 14px; color:#475569; font-size:14px; line-height:1.8;">${escapeHtml(value)}</p>`;

const reasonBox = (label, value) => `
              <div style="margin:0 0 20px; padding:14px 16px; background:#f3f7ff; border:1px solid #dce8ff; border-radius:10px;">
                <p style="margin:0 0 4px; color:#475569; font-size:12px; font-weight:600;">${escapeHtml(label)}</p>
                <p style="margin:0; color:#172554; font-size:14px; line-height:1.7; white-space:pre-line;">${escapeHtml(value)}</p>
              </div>`;

const detailsTable = (details) => `
              <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation" style="margin:0 0 20px; border:1px solid #dce8ff; border-radius:10px;">
                ${details
                  .map(
                    ({ label, value }) =>
                      `<tr><td style="padding:10px 16px; color:#475569; font-size:13px;">${escapeHtml(label)}</td><td align="right" style="padding:10px 16px; color:#172554; font-size:14px; font-weight:600;">${escapeHtml(value)}</td></tr>`,
                  )
                  .join("\n                ")}
              </table>`;

/**
 * Shared layout for every non-OTP email sent to a recruiter.
 * All values are plain text; escaping happens here.
 */
export const recruiterUpdateTemplate = ({
  subject,
  heading,
  name = "",
  greeting = name ? `Hi ${name},` : "Hi,",
  // The last line is the team name, shown in bold.
  signOff = ["Best regards,", "Team HireShala"],
  paragraphs = [],
  details = [],
  // How many paragraphs come before the details table. All of them by default.
  detailsAfter = paragraphs.length,
  reasonLabel = "Reason",
  reason = "",
  // How many paragraphs come before the reason box. All of them by default.
  reasonAfter = paragraphs.length,
  buttonText = "",
  buttonUrl = "",
}) => {
  // Paragraphs with the details table and reason box placed between them.
  const arrange = (texts, detailsBlock, reasonBlock) =>
    [...texts, null].flatMap((text, index) => [
      ...(details.length && index === detailsAfter ? [detailsBlock()] : []),
      ...(reason && index === reasonAfter ? [reasonBlock()] : []),
      ...(text === null ? [] : [text]),
    ]);
  const signOffHtml = [
    ...signOff.slice(0, -1).map(escapeHtml),
    `<strong style="color:#1769e0;">${escapeHtml(signOff.at(-1))}</strong>`,
  ].join("<br>");
  const url = buttonText ? safeEmailUrl(buttonUrl, "") : "";

  const button = url
    ? `
              <p style="margin:24px 0 0;"><a href="${escapeHtml(url)}" style="display:inline-block; padding:12px 24px; background:#1769e0; color:#ffffff; border-radius:8px; font-size:14px; font-weight:700; text-decoration:none;">${escapeHtml(buttonText)}</a></p>`
    : "";

  return {
    subject,
    html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0; padding:0; background-color:#f3f6fb; font-family:Arial, Helvetica, sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation" style="background:#f3f6fb; padding:40px 15px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation" style="max-width:560px; background:#ffffff; border-radius:12px; overflow:hidden;">
          <tr>
            <td align="center" style="padding:30px 25px 24px; border-bottom:3px solid #1769e0;">
              <p style="margin:0; color:#1769e0; font-size:28px; font-weight:700;">HireShala</p>
              <p style="margin:7px 0 0; color:#64748b; font-size:12px;">Connecting Talent with Opportunities</p>
            </td>
          </tr>
          <tr>
            <td style="padding:32px 36px 30px;">
              <h1 style="margin:0 0 20px; color:#172554; font-size:22px; line-height:1.4;">${escapeHtml(heading)}</h1>
              ${paragraph(greeting)}
              ${arrange(
                paragraphs.map(paragraph),
                () => detailsTable(details),
                () => reasonBox(reasonLabel, reason),
              ).join("\n              ")}${button}
              <p style="margin:25px 0 0; color:#475569; font-size:14px; line-height:1.7;">${signOffHtml}</p>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:22px 25px; background:#f8fafc; border-top:1px solid #edf0f5;">
              <p style="margin:0; color:#64748b; font-size:11px;">This is an automated email about your HireShala recruiter account.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`,
    text: [
      greeting,
      ...arrange(
        paragraphs,
        () => details.map(({ label, value }) => `${label}: ${value}`).join("\n"),
        () => `${reasonLabel}: ${reason}`,
      ),
      ...(url ? [`${buttonText}: ${url}`] : []),
      signOff.join("\n"),
    ].join("\n\n"),
  };
};

export default recruiterUpdateTemplate;
