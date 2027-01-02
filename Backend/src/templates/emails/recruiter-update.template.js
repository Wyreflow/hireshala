import { escapeHtml, safeEmailUrl } from "../../utils/html.util.js";

// A fixed public address: an image on localhost cannot load in an inbox.
const LOGO_URL = "https://hireshala.com/favicon.png";

// Email apps support little CSS, so this layout uses only tables and inline styles.
const TABLE = 'role="presentation" cellpadding="0" cellspacing="0" border="0"';

const paragraph = (value) =>
  `<p style="margin:0 0 16px; color:#475569; font-size:15px; line-height:24px;">${escapeHtml(value)}</p>`;

const reasonBox = (label, value) => `
              <table ${TABLE} width="100%" style="margin:0 0 16px; background-color:#f5f8fe; border-left:4px solid #1769e0; border-radius:12px;">
                <tr>
                  <td style="padding:16px;">
                    <p style="margin:0 0 4px; color:#64748b; font-size:13px; line-height:20px; font-weight:600;">${escapeHtml(label)}</p>
                    <p style="margin:0; color:#0f172a; font-size:15px; line-height:24px; white-space:pre-line; word-break:break-word;">${escapeHtml(value)}</p>
                  </td>
                </tr>
              </table>`;

const detailsTitle = ({ title, icon }) => `
                <tr>
                  <td colspan="2" style="padding:0 0 10px; color:#0f172a; font-size:18px; line-height:26px; font-weight:700;"><span aria-hidden="true" style="font-size:20px;">${escapeHtml(icon)}</span>&nbsp; ${escapeHtml(title)}</td>
                </tr>`;

const detailsRow = ({ label, value }) => `
                <tr>
                  <td width="38%" valign="top" style="padding:7px 12px 7px 0; color:#64748b; font-size:15px; line-height:22px; word-break:break-word;">${escapeHtml(label)}:</td>
                  <td valign="top" style="padding:7px 0; color:#0f172a; font-size:15px; line-height:22px; font-weight:600; word-break:break-word;">${escapeHtml(value)}</td>
                </tr>`;

const detailsTable = (group, index) => `
              <table ${TABLE} width="100%" style="margin:${index ? 20 : 8}px 0 0;">${group.title ? detailsTitle(group) : ""}${group.rows.map(detailsRow).join("")}
              </table>`;

const detailsText = ({ title, rows }) =>
  [...(title ? [title] : []), ...rows.map(({ label, value }) => `${label}: ${value}`)].join("\n");

const buttonHtml = (text, url) => `
              <table ${TABLE} style="margin:20px 0 28px;">
                <tr>
                  <td align="center" bgcolor="#1769e0" style="border-radius:26px;"><a href="${escapeHtml(url)}" style="display:inline-block; padding:14px 36px; color:#ffffff; font-size:15px; line-height:22px; font-weight:700; text-decoration:none; border-radius:26px;">${escapeHtml(text)}</a></td>
                </tr>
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
  // Groups of rows: [{ title, icon, rows: [{ label, value }] }]. Title and icon are optional.
  details = [],
  // How many paragraphs come before the details. All of them by default.
  detailsAfter = paragraphs.length,
  reasonLabel = "Reason",
  reason = "",
  // How many paragraphs come before the reason box. All of them by default.
  reasonAfter = paragraphs.length,
  buttonText = "",
  buttonUrl = "",
  // In HTML, puts the button right after the details instead of before the sign-off.
  buttonAfterDetails = false,
}) => {
  // Paragraphs with the reason box and details placed between them, box first.
  const arrange = (texts, detailsBlock, reasonBlock) =>
    [...texts, null].flatMap((text, index) => [
      ...(reason && index === reasonAfter ? [reasonBlock()] : []),
      ...(details.length && index === detailsAfter ? [detailsBlock()] : []),
      ...(text === null ? [] : [text]),
    ]);
  const signOffHtml = [
    ...signOff.slice(0, -1).map(escapeHtml),
    `<strong style="color:#0b2a6f;">${escapeHtml(signOff.at(-1))}</strong>`,
  ].join("<br>");
  const url = buttonText ? safeEmailUrl(buttonUrl, "") : "";
  const button = url ? buttonHtml(buttonText, url) : "";
  const isButtonInside = buttonAfterDetails && details.length > 0;

  return {
    subject,
    html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0; padding:0; background-color:#eef3fb; font-family:Arial, Helvetica, sans-serif;">
  <table ${TABLE} width="100%" style="background-color:#eef3fb;">
    <tr>
      <td align="center" style="padding:28px 12px;">
        <table ${TABLE} width="100%" style="max-width:600px; background-color:#ffffff; border-radius:16px;">
          <tr>
            <td style="padding:20px 20px 0;">
              <table ${TABLE} width="100%" style="background-color:#f5f8fe; border-radius:12px;">
                <tr>
                  <td align="center" style="padding:12px;">
                    <table ${TABLE}>
                      <tr>
                        <td style="padding-right:10px;"><img src="${LOGO_URL}" width="40" height="40" alt="" style="display:block; border:0;"></td>
                        <td style="color:#0b2a6f; font-size:22px; line-height:28px; font-weight:700;">Hire<span style="color:#1769e0;">shala</span></td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 28px 32px;">
              <h1 style="margin:0 0 20px; color:#0f172a; font-size:22px; line-height:30px;">${escapeHtml(heading)}</h1>
              ${paragraph(greeting)}
              ${arrange(
                paragraphs.map(paragraph),
                () => details.map(detailsTable).join("") + (isButtonInside ? button : ""),
                () => reasonBox(reasonLabel, reason),
              ).join("\n              ")}${isButtonInside ? "" : button}
              <p style="margin:24px 0 0; color:#475569; font-size:15px; line-height:24px;">${signOffHtml}</p>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:18px 28px; border-top:1px solid #e6edf8; color:#64748b; font-size:12px; line-height:18px;">This is an automated email about your HireShala recruiter account.</td>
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
        () => details.map(detailsText).join("\n\n"),
        () => `${reasonLabel}: ${reason}`,
      ),
      ...(url ? [`${buttonText}: ${url}`] : []),
      signOff.join("\n"),
    ].join("\n\n"),
  };
};

export default recruiterUpdateTemplate;
