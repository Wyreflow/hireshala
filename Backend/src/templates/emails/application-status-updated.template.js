const escapeHtml = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });

const formatDate = (value) => {
  const date = value ? new Date(value) : new Date();
  return Number.isNaN(date.getTime())
    ? "N/A"
    : date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
};

export const applicationStatusUpdatedTemplate = ({
  studentName = "there",
  opportunityTitle = "Opportunity",
  companyName = "N/A",
  applicationId = "",
  previousStatus = "N/A",
  newStatus = "N/A",
  updatedOn = new Date(),
} = {}) => {
  const name = studentName.trim() || "there";
  const title = opportunityTitle || "Opportunity";
  const company = companyName || "N/A";
  const date = formatDate(updatedOn);
  const applicationsUrl = `${(
    process.env.FRONTEND_URL || "http://localhost:5173"
  ).replace(/\/+$/, "")}/student/applications`;
  const isSelected = String(newStatus).toLowerCase() === "selected";
  const subject = isSelected
    ? "Congratulations! Your application has been selected"
    : "Your HireShala application status has been updated";
  const updateMessage = isSelected
    ? `We are pleased to inform you that your application for ${title} at ${company} has been marked as Selected.`
    : "We wanted to inform you that the status of your application has been updated.";
  const details = isSelected
    ? `
            <tr><td style="padding:4px 0;font-size:14px;">Opportunity: ${escapeHtml(title)}</td></tr>
            <tr><td style="padding:4px 0;font-size:14px;">Company: ${escapeHtml(company)}</td></tr>
            <tr><td style="padding:4px 0;font-size:14px;">Application ID: ${escapeHtml(applicationId)}</td></tr>
            <tr><td style="padding:4px 0;font-size:14px;">Status: Selected</td></tr>
            <tr><td style="padding:4px 0;font-size:14px;">Updated On: ${escapeHtml(date)}</td></tr>`
    : `
            <tr><td style="padding:4px 0;font-size:14px;">Opportunity: ${escapeHtml(title)}</td></tr>
            <tr><td style="padding:4px 0;font-size:14px;">Company: ${escapeHtml(company)}</td></tr>
            <tr><td style="padding:4px 0;font-size:14px;">Application ID: ${escapeHtml(applicationId)}</td></tr>
            <tr><td style="padding:4px 0;font-size:14px;">Previous Status: ${escapeHtml(previousStatus)}</td></tr>
            <tr><td style="padding:4px 0;font-size:14px;">Updated Status: ${escapeHtml(newStatus)}</td></tr>
            <tr><td style="padding:4px 0;font-size:14px;">Updated On: ${escapeHtml(date)}</td></tr>`;
  const nextSteps = isSelected
    ? "Please log in to your Hireshala account to check for further updates and any next steps shared by the recruiter."
    : "You can log in to your Hireshala account to view the latest application status and any further updates.";
  const closing = isSelected
    ? "Keep up the great work, and all the best for what comes next!"
    : "Thank you for choosing Hireshala for your career journey!";

  return {
    subject,
    html: `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Application status updated</title>
</head>
<body style="margin:0;padding:0;background-color:#f5f7fa;font-family:Arial,Helvetica,sans-serif;color:#202124;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f5f7fa;padding:30px 15px;">
    <tr><td align="center">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid #e5e7eb;border-radius:10px;">
        <tr><td style="padding:24px 30px;border-bottom:1px solid #eeeeee;font-size:20px;line-height:28px;font-weight:700;">HireShala</td></tr>
        <tr><td style="padding:30px;">
          <p style="margin:0 0 16px;font-size:15px;line-height:22px;">Hi ${escapeHtml(name)},</p>
          ${isSelected ? '<p style="margin:0 0 12px;font-size:14px;line-height:22px;font-weight:700;">Congratulations!</p>' : ""}
          <p style="margin:0 0 12px;font-size:14px;line-height:22px;color:#5f6368;">${escapeHtml(updateMessage)}</p>
          ${isSelected ? '<p style="margin:0 0 18px;font-size:14px;line-height:22px;color:#5f6368;">Your application has successfully moved to the next stage.</p>' : ""}
          <p style="margin:0 0 10px;font-size:14px;font-weight:700;">Application Details:</p>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;">
            ${details}
          </table>
          <p style="margin:0 0 20px;font-size:14px;line-height:22px;color:#5f6368;">${escapeHtml(nextSteps)}</p>
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px;">
            <tr><td align="center" bgcolor="#0b57d0" style="border-radius:5px;">
              <a href="${escapeHtml(applicationsUrl)}" style="display:inline-block;padding:12px 20px;border:1px solid #0b57d0;border-radius:5px;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;">View My Application</a>
            </td></tr>
          </table>
          <p style="margin:0 0 16px;font-size:14px;line-height:22px;color:#5f6368;">${escapeHtml(closing)}</p>
          <p style="margin:0;font-size:14px;line-height:22px;color:#5f6368;">Best Regards,<br /><strong>Team Hireshala</strong><br /><span style="font-size:12px;color:#9aa0a6;">Connecting Talent with Opportunities.</span></p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`,
    text: `Hi ${name},

    ${isSelected ? `Congratulations!

    ${updateMessage}

    Your application has successfully moved to the next stage.` : updateMessage}

Application Details:
- Opportunity: ${title}
- Company: ${company}
- Application ID: ${applicationId}
    - ${isSelected ? "Status: Selected" : `Previous Status: ${previousStatus}\n- Updated Status: ${newStatus}`}
- Updated On: ${date}

    ${nextSteps}
View My Application: ${applicationsUrl}

    ${closing}

Best Regards,
Team Hireshala
Connecting Talent with Opportunities.`,
  };
};

export default applicationStatusUpdatedTemplate;
