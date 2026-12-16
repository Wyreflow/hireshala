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

const formatDate = (value) => {
  if (!value) return "N/A";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "N/A"
    : date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
};

const formatAmount = (value) => {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })
    : "0";
};

export const enrollmentConfirmationTemplate = ({
  studentName = "there",
  programName = "your program",
  enrollmentId = "N/A",
  enrollmentDate,
  planName = "Career Support",
  planDuration = "N/A",
  amountPaid = 0,
  expiryDate,
  registrationDate,
  totalFee = 0,
  remainingAmount = 0,
} = {}) => {
  const name = normalizeText(studentName, "there");
  const program = normalizeText(programName, "your program");
  const dashboardUrl = `${(
    process.env.FRONTEND_URL || "http://localhost:5173"
  ).replace(/\/+$/, "")}/student/dashboard`;
  const isInternship = program === "Internship Program";
  const isLaunchpad = program === "Corporate Launchpad";

  let subject = "Your HireShala payment was successful";
  let heading = "Payment successful";
  let intro = `Your payment was successful, and your enrollment for ${program} has been recorded.`;
  let details = "";
  let nextSteps = "We’ll contact you with the next steps and updates about your enrollment.";
  let textDetails = "";
  let introExtra = "";
  let nextStepsExtra = "";
  let closing = "";

  if (program === "Career Support") {
    subject = "Your Career Support Plan enrollment is confirmed";
    heading = "";
    intro =
      "Congratulations! Your payment has been successfully completed, and you are now officially enrolled in the Hireshala Career Support Plan.";
    introExtra =
      "We're excited to support you in your career journey and help you take the next step towards your professional goals.";
    details = `
      <p style="margin:0 0 10px;font-size:14px;font-weight:700;">Enrollment Details</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px;">
        <tr><td style="padding:4px 0;font-size:14px;">Enrollment ID: ${escapeHtml(enrollmentId)}</td></tr>
        <tr><td style="padding:4px 0;font-size:14px;">Enrollment Date: ${escapeHtml(formatDate(enrollmentDate))}</td></tr>
        <tr><td style="padding:4px 0;font-size:14px;">Plan Name: ${escapeHtml(planName)}</td></tr>
        <tr><td style="padding:4px 0;font-size:14px;">Plan Duration: ${escapeHtml(planDuration)}</td></tr>
        <tr><td style="padding:4px 0;font-size:14px;">Plan Amount: ₹${escapeHtml(formatAmount(amountPaid))}</td></tr>
        <tr><td style="padding:4px 0;font-size:14px;">Payment Status: Successful</td></tr>
        <tr><td style="padding:4px 0;font-size:14px;">Plan Valid Until: ${escapeHtml(formatDate(expiryDate))}</td></tr>
      </table>`;
    textDetails = `Enrollment Details\n- Enrollment ID: ${enrollmentId}\n- Enrollment Date: ${formatDate(enrollmentDate)}\n- Plan Name: ${planName}\n- Plan Duration: ${planDuration}\n- Plan Amount: ₹${formatAmount(amountPaid)}\n- Payment Status: Successful\n- Plan Valid Until: ${formatDate(expiryDate)}`;
    nextSteps =
      "What's Included in Your Plan?\n\nYou can now access the career support services included in your selected plan, such as:\n\n- Personalized career guidance and counselling.\n- Resume building and improvement support.\n- Interview preparation and career readiness.\n- Professional guidance to help you explore suitable opportunities.\n\nWhat's Next?\n\nYour enrollment is now active! Log in to your Hireshala student dashboard to view your plan details and access your career support services.";
    closing =
      "Thank you for choosing Hireshala. We're looking forward to being a part of your career journey!";
  } else if (isInternship) {
    subject = "Your Internship Program enrollment is confirmed";
    heading = "";
    intro =
      "Congratulations! Your payment has been successfully received, and your enrollment in the Hireshala Internship Program is confirmed.";
    introExtra =
      "We're excited to be a part of your professional journey and help you gain practical experience, develop industry-relevant skills, and take your first step towards a successful career.";
    details = `
      <p style="margin:0 0 10px;font-size:14px;font-weight:700;">Enrollment Details</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px;">
        <tr><td style="padding:4px 0;font-size:14px;">Enrollment ID: ${escapeHtml(enrollmentId)}</td></tr>
        <tr><td style="padding:4px 0;font-size:14px;">Enrollment Date: ${escapeHtml(formatDate(enrollmentDate))}</td></tr>
        <tr><td style="padding:4px 0;font-size:14px;">Program Name: Hireshala Internship Program</td></tr>
        <tr><td style="padding:4px 0;font-size:14px;">Enrollment Fee: ₹${escapeHtml(formatAmount(amountPaid))}</td></tr>
        <tr><td style="padding:4px 0;font-size:14px;">Payment Status: Successful</td></tr>
        <tr><td style="padding:4px 0;font-size:14px;">Enrollment Status: Confirmed</td></tr>
      </table>`;
    textDetails = `Enrollment Details\n- Enrollment ID: ${enrollmentId}\n- Enrollment Date: ${formatDate(enrollmentDate)}\n- Program Name: Hireshala Internship Program\n- Enrollment Fee: ₹${formatAmount(amountPaid)}\n- Payment Status: Successful\n- Enrollment Status: Confirmed`;
    nextSteps =
      "What's Next?\n\nOur team will connect with you regarding the internship process and further steps.";
    nextStepsExtra =
      "In the meantime, you can log in to your Hireshala student dashboard to view your enrollment details and stay updated.";
    closing =
      "Thank you for choosing Hireshala. We look forward to supporting you throughout your internship journey!";
  } else if (isLaunchpad) {
    subject = "Your Corporate Launchpad registration is confirmed";
    heading = "";
    intro =
      "Congratulations! Your registration for the Hireshala Corporate Launchpad Program has been successfully confirmed.";
    introExtra =
      "We're excited to have you onboard! This program is designed to help you develop industry-relevant skills, gain practical exposure, and prepare for your professional journey.";
    details = `
      <p style="margin:0 0 10px;font-size:14px;font-weight:700;">Registration Details</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px;">
        <tr><td style="padding:4px 0;font-size:14px;">Registration ID: ${escapeHtml(enrollmentId)}</td></tr>
        <tr><td style="padding:4px 0;font-size:14px;">Registration Date: ${escapeHtml(formatDate(registrationDate))}</td></tr>
        <tr><td style="padding:4px 0;font-size:14px;">Program Name: Hireshala Corporate Launchpad</td></tr>
        <tr><td style="padding:4px 0;font-size:14px;">Total Program Fee: ₹${escapeHtml(formatAmount(totalFee))}</td></tr>
        <tr><td style="padding:4px 0;font-size:14px;">Registration Amount Paid: ₹${escapeHtml(formatAmount(amountPaid))}</td></tr>
        <tr><td style="padding:4px 0;font-size:14px;">Remaining Amount: ₹${escapeHtml(formatAmount(remainingAmount))}</td></tr>
        <tr><td style="padding:4px 0;font-size:14px;">Payment Status: Registration Payment Successful</td></tr>
        <tr><td style="padding:4px 0;font-size:14px;">Registration Status: Confirmed</td></tr>
      </table>`;
    textDetails = `Registration Details\n- Registration ID: ${enrollmentId}\n- Registration Date: ${formatDate(registrationDate)}\n- Program Name: Hireshala Corporate Launchpad\n- Total Program Fee: ₹${formatAmount(totalFee)}\n- Registration Amount Paid: ₹${formatAmount(amountPaid)}\n- Remaining Amount: ₹${formatAmount(remainingAmount)}\n- Payment Status: Registration Payment Successful\n- Registration Status: Confirmed`;
    nextSteps =
      "What's Next?\n\nYour registration is confirmed. The remaining program fee will be payable as per the communicated payment schedule when your training begins.";
    nextStepsExtra =
      "Our team will connect with you regarding the onboarding process and further instructions.\n\nYou can log in to your Hireshala student dashboard to view your registration details and stay updated.";
    closing =
      "Thank you for choosing Hireshala. We look forward to being a part of your learning and career journey!";
  }

  return {
    subject,
    html: `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Enrollment confirmed</title>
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
              ${heading ? `<h1 style="margin:0 0 16px;font-size:22px;line-height:30px;color:#1f3b64;">${escapeHtml(heading)}</h1>` : ""}
              <p style="margin:0 0 16px;font-size:14px;line-height:22px;color:#5f6368;">
                ${escapeHtml(intro)}
              </p>
              ${introExtra ? `<p style="margin:0 0 16px;font-size:14px;line-height:22px;color:#5f6368;">${escapeHtml(introExtra)}</p>` : ""}
              ${details}
              ${isLaunchpad
                ? `<p style="margin:18px 0 8px;font-size:14px;font-weight:700;color:#202124;">What's Next?</p>
              <p style="margin:0 0 8px;font-size:14px;line-height:22px;color:#5f6368;">Your registration is confirmed. The remaining program fee will be payable as per the communicated payment schedule when your training begins.</p>
              <p style="margin:0 0 8px;font-size:14px;line-height:22px;color:#5f6368;">Our team will connect with you regarding the onboarding process and further instructions.</p>
              <p style="margin:0 0 22px;font-size:14px;line-height:22px;color:#5f6368;">You can log in to your Hireshala student dashboard to view your registration details and stay updated.</p>`
                : isInternship
                  ? `<p style="margin:18px 0 8px;font-size:14px;font-weight:700;color:#202124;">What's Next?</p>
              <p style="margin:0 0 8px;font-size:14px;line-height:22px;color:#5f6368;">Our team will connect with you regarding the internship process and further steps.</p>
              <p style="margin:0 0 22px;font-size:14px;line-height:22px;color:#5f6368;">In the meantime, you can log in to your Hireshala student dashboard to view your enrollment details and stay updated.</p>`
                  : program === "Career Support"
                    ? `<p style="margin:18px 0 8px;font-size:14px;font-weight:700;color:#202124;">What's Included in Your Plan?</p>
              <p style="margin:0 0 8px;font-size:14px;line-height:22px;color:#5f6368;">You can now access the career support services included in your selected plan, such as:</p>
              <p style="margin:0 0 18px;font-size:14px;line-height:22px;color:#5f6368;">• Personalized career guidance and counselling.<br />• Resume building and improvement support.<br />• Interview preparation and career readiness.<br />• Professional guidance to help you explore suitable opportunities.</p>
              <p style="margin:18px 0 8px;font-size:14px;font-weight:700;color:#202124;">What's Next?</p>
              <p style="margin:0 0 22px;font-size:14px;line-height:22px;color:#5f6368;">Your enrollment is now active! Log in to your Hireshala student dashboard to view your plan details and access your career support services.</p>`
                : `<p style="margin:0 0 22px;font-size:14px;line-height:22px;color:#5f6368;">${escapeHtml(nextSteps)}</p>`}
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;">
                <tr><td align="center" bgcolor="#0b57d0" style="border-radius:5px;">
                  <a href="${escapeHtml(dashboardUrl)}" style="display:inline-block;padding:12px 20px;border:1px solid #0b57d0;border-radius:5px;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;">Go to My Dashboard</a>
                </td></tr>
              </table>
              ${closing ? `<p style="margin:0 0 16px;font-size:14px;line-height:22px;color:#5f6368;">${escapeHtml(closing)}</p>` : ""}
              <p style="margin:0;font-size:14px;line-height:22px;color:#5f6368;">
                ${isLaunchpad || isInternship || program === "Career Support" ? "Best Regards," : "Best wishes,"}<br />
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

${intro}

${introExtra ? `${introExtra}\n` : ""}
${textDetails}

${nextSteps}

${nextStepsExtra ? `${nextStepsExtra}\n` : ""}
Go to My Dashboard: ${dashboardUrl}

${closing ? `${closing}\n` : ""}
${isLaunchpad || isInternship || program === "Career Support" ? "Best Regards," : "Best wishes,"}
Team HireShala
Connecting Talent with Opportunities.`,
  };
};

export default enrollmentConfirmationTemplate;
