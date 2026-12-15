const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });

const normalizeText = (value, fallback = "") =>
  typeof value === "string" && value.trim() ? value.trim() : fallback;

export const applicationSubmittedTemplate = ({
  studentName = "there",
  opportunityTitle = "Opportunity",
  companyName = "",
  opportunityType = "Job",
  applicationCode = "",
} = {}) => {
  const name = normalizeText(studentName, "there");
  const title = normalizeText(opportunityTitle, "Opportunity");
  const company = normalizeText(companyName);
  const type = normalizeText(opportunityType, "Job");
  const code = normalizeText(applicationCode);
  const rawFrontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";
  let baseFrontendUrl = rawFrontendUrl;
  while (baseFrontendUrl.endsWith("/")) {
    baseFrontendUrl = baseFrontendUrl.slice(0, -1);
  }
  const applicationsUrl = `${baseFrontendUrl}/student/applications`;

  return {
    subject: "Your HireShala application was submitted",
    html: `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Application submitted</title>
</head>
<body style="margin:0;padding:0;background-color:#f5f7fa;font-family:Arial,Helvetica,sans-serif;color:#202124;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f5f7fa;padding:30px 15px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid #e5e7eb;border-radius:10px;">
          <tr>
            <td style="padding:24px 30px;border-bottom:1px solid #eeeeee;font-size:20px;line-height:28px;font-weight:700;color:#202124;">
              HireShala
            </td>
          </tr>
          <tr>
            <td style="padding:30px;">
              <p style="margin:0 0 16px;font-size:15px;line-height:22px;color:#202124;">Hi ${escapeHtml(name)},</p>
              <h1 style="margin:0 0 16px;font-size:22px;line-height:30px;color:#1f3b64;">Application submitted successfully</h1>
              <p style="margin:0 0 20px;font-size:14px;line-height:22px;color:#5f6368;">
                Your application for this ${escapeHtml(type)} opportunity has been received:
              </p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;background-color:#f8fafc;border:1px solid #e5e7eb;border-radius:6px;">
                <tr>
                  <td style="padding:16px 18px;font-size:14px;line-height:22px;color:#374151;">
                    <strong>${escapeHtml(title)}</strong>
                    ${company ? `<br />${escapeHtml(company)}` : ""}
                    ${code ? `<br /><span style="color:#6b7280;">Application ID: ${escapeHtml(code)}</span>` : ""}
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 20px;font-size:14px;line-height:22px;color:#5f6368;">
                You can view your application and track its status from your HireShala account.
              </p>
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;">
                <tr>
                  <td align="center" bgcolor="#0b57d0" style="border-radius:5px;">
                    <a href="${escapeHtml(applicationsUrl)}" style="display:inline-block;padding:12px 20px;border:1px solid #0b57d0;border-radius:5px;color:#ffffff;text-decoration:none;font-size:14px;line-height:20px;font-weight:600;">
                      View My Applications
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:0;font-size:14px;line-height:22px;color:#5f6368;">
                Best wishes,<br />
                <strong>Team HireShala</strong><br />
                <span style="font-size:12px;color:#9aa0a6;">Connecting Talent with Opportunities.</span>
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
    text: `Hi ${name},

Your application for this ${type} opportunity has been received:
${title}${company ? `\n${company}` : ""}${code ? `\nApplication ID: ${code}` : ""}

You can view your application and track its status from your HireShala account:
${applicationsUrl}

Best wishes,
Team HireShala
Connecting Talent with Opportunities.`,
  };
};

export default applicationSubmittedTemplate;
