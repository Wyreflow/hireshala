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
  isPremiumOpportunity = false,
  premiumPayment = null,
  jobId = "",
} = {}) => {
  const name = normalizeText(studentName, "there");
  const title = normalizeText(opportunityTitle, "Opportunity");
  const company = normalizeText(companyName);
  const type = normalizeText(opportunityType, "Job");
  const code = normalizeText(applicationCode);
  const applicationsUrl = `${(
    process.env.FRONTEND_URL || "http://localhost:5173"
  ).replace(/\/+$/, "")}/student/applications`;
  const subject = isPremiumOpportunity
    ? "Your Premium Opportunity application and payment are confirmed"
    : "Your HireShala application was submitted";
  const paymentDate = premiumPayment?.paymentDate
    ? new Date(premiumPayment.paymentDate).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "N/A";
  const amountPaid = Number(premiumPayment?.amount);
  const amountText = Number.isFinite(amountPaid)
    ? amountPaid.toLocaleString("en-IN", { maximumFractionDigits: 2 })
    : "0";
  const premiumIntro = isPremiumOpportunity
    ? "Your payment has been successfully received! Your application for the job opportunity listed under Hireshala Premium Opportunities has been successfully submitted."
    : `Your application for this ${type} opportunity has been received:`;
  const premiumDetails = isPremiumOpportunity
    ? `
      <p style="margin:0 0 10px;font-size:14px;font-weight:700;">Application &amp; Payment Details</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px;">
        <tr><td style="padding:4px 0;font-size:14px;">Application ID: ${escapeHtml(code)}</td></tr>
        <tr><td style="padding:4px 0;font-size:14px;">Payment Date: ${escapeHtml(paymentDate)}</td></tr>
        <tr><td style="padding:4px 0;font-size:14px;">Company Name: ${escapeHtml(company)}</td></tr>
        <tr><td style="padding:4px 0;font-size:14px;">Job Title: ${escapeHtml(title)}</td></tr>
        <tr><td style="padding:4px 0;font-size:14px;">Job ID: ${escapeHtml(jobId)}</td></tr>
        <tr><td style="padding:4px 0;font-size:14px;">Application Fee: ₹${escapeHtml(amountText)}</td></tr>
        <tr><td style="padding:4px 0;font-size:14px;">Payment Status: Successful</td></tr>
        <tr><td style="padding:4px 0;font-size:14px;">Application Status: Applied</td></tr>
      </table>`
    : `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;background-color:#f8fafc;border:1px solid #e5e7eb;border-radius:6px;">
        <tr><td style="padding:16px 18px;font-size:14px;line-height:22px;color:#374151;">
          <strong>${escapeHtml(title)}</strong>
          ${company ? `<br />${escapeHtml(company)}` : ""}
          ${code ? `<br /><span style="color:#6b7280;">Application ID: ${escapeHtml(code)}</span>` : ""}
        </td></tr>
      </table>`;

  return {
    subject,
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
              ${isPremiumOpportunity ? "" : '<h1 style="margin:0 0 16px;font-size:22px;line-height:30px;color:#1f3b64;">Application submitted successfully</h1>'}
              <p style="margin:0 0 20px;font-size:14px;line-height:22px;color:#5f6368;">
                ${escapeHtml(premiumIntro)}
              </p>
              ${isPremiumOpportunity ? '<p style="margin:0 0 20px;font-size:14px;line-height:22px;color:#5f6368;">Thank you for choosing Hireshala. We\'re excited to help you explore exclusive career opportunities.</p>' : ""}
              ${premiumDetails}
              ${isPremiumOpportunity
                ? `<p style="margin:18px 0 8px;font-size:14px;font-weight:700;color:#202124;">What's Next?</p>
              <p style="margin:0 0 8px;font-size:14px;line-height:22px;color:#5f6368;">Your application has been submitted successfully and will proceed through the recruitment process.</p>
              <p style="margin:0 0 20px;font-size:14px;line-height:22px;color:#5f6368;">You can log in to your Hireshala student dashboard to track your application status and receive updates.</p>`
                : `<p style="margin:0 0 20px;font-size:14px;line-height:22px;color:#5f6368;">You can view your application and track its status from your HireShala account.</p>`}
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;">
                <tr>
                  <td align="center" bgcolor="#0b57d0" style="border-radius:5px;">
                    <a href="${escapeHtml(applicationsUrl)}" style="display:inline-block;padding:12px 20px;border:1px solid #0b57d0;border-radius:5px;color:#ffffff;text-decoration:none;font-size:14px;line-height:20px;font-weight:600;">
                      ${isPremiumOpportunity ? "View My Application" : "View My Applications"}
                    </a>
                  </td>
                </tr>
              </table>
              ${isPremiumOpportunity ? '<p style="margin:0 0 16px;font-size:14px;line-height:22px;color:#5f6368;">We wish you the very best for your application!</p>' : ""}
              <p style="margin:0;font-size:14px;line-height:22px;color:#5f6368;">
                ${isPremiumOpportunity ? "Best Regards," : "Best wishes,"}<br />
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

${isPremiumOpportunity
  ? `Your payment has been successfully received! Your application for the job opportunity listed under Hireshala Premium Opportunities has been successfully submitted.

Thank you for choosing Hireshala. We're excited to help you explore exclusive career opportunities.

Application & Payment Details
- Application ID: ${code}
- Payment Date: ${paymentDate}
- Company Name: ${company}
- Job Title: ${title}
- Job ID: ${jobId}
- Application Fee: ₹${amountText}
- Payment Status: Successful
- Application Status: Applied

What's Next?

Your application has been submitted successfully and will proceed through the recruitment process.

You can log in to your Hireshala student dashboard to track your application status and receive updates.

View My Application: ${applicationsUrl}

We wish you the very best for your application!

Best Regards,
Team Hireshala
Connecting Talent with Opportunities.`
  : `Your application for this ${type} opportunity has been received:
${title}${company ? `\n${company}` : ""}${code ? `\nApplication ID: ${code}` : ""}`}
${isPremiumOpportunity ? "" : `

You can view your application and track its status from your HireShala account:
${applicationsUrl}

Best wishes,
Team Hireshala
Connecting Talent with Opportunities.`}`,
  };
};

export default applicationSubmittedTemplate;
