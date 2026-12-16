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

export const welcomeTemplate = (name = "there") => {
  const studentName =
    typeof name === "string" && name.trim() ? name.trim() : "there";
  const safeStudentName = escapeHtml(studentName);
  let frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";
  while (frontendUrl.endsWith("/")) {
    frontendUrl = frontendUrl.slice(0, -1);
  }
  const loginUrl = `${frontendUrl}/student-login`;

  return {
    subject: "Welcome to HireShala!",
    html: `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Welcome to HireShala</title>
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
              <p style="margin:0 0 16px;font-size:15px;line-height:22px;color:#202124;">
                Hi ${safeStudentName},
              </p>
              <h1 style="margin:0 0 16px;font-size:22px;line-height:30px;color:#1f3b64;">
                Welcome to HireShala!
              </h1>
              <p style="margin:0 0 22px;font-size:14px;line-height:22px;color:#5f6368;">
                We're excited to have you on board. Your student account has been successfully created, and you're now one step closer to exploring new career opportunities.
              </p>
              <p style="margin:0 0 10px;font-size:15px;line-height:22px;font-weight:700;color:#202124;">
                With HireShala, you can:
              </p>
              <ul style="margin:0 0 24px;padding-left:22px;font-size:14px;line-height:22px;color:#5f6368;">
                <li style="margin-bottom:8px;"><strong>Explore Jobs &amp; Internships:</strong> Discover opportunities that match your skills, interests, and career goals.</li>
                <li style="margin-bottom:8px;"><strong>Apply for Opportunities:</strong> Apply to jobs and internships directly through your student dashboard.</li>
                <li style="margin-bottom:8px;"><strong>Enroll in Premium Programs:</strong> Access exclusive career and internship programs designed to help you gain practical experience.</li>
                <li><strong>Get Career Support:</strong> Explore professional guidance and support to help you prepare for your next career move.</li>
              </ul>
              <p style="margin:0 0 16px;font-size:15px;line-height:22px;font-weight:700;color:#202124;">
                What's Next?
              </p>
              <p style="margin:0 0 20px;font-size:14px;line-height:22px;color:#5f6368;">
                Log in to your HireShala account and start exploring opportunities!
              </p>
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;">
                <tr>
                  <td align="center" bgcolor="#0b57d0" style="border-radius:5px;">
                    <a href="${escapeHtml(loginUrl)}" style="display:inline-block;padding:12px 20px;border:1px solid #0b57d0;border-radius:5px;color:#ffffff;text-decoration:none;font-size:14px;line-height:20px;font-weight:600;">
                      Login to Your Account
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 22px;font-size:14px;line-height:22px;color:#5f6368;">
                We're glad to be a part of your journey. Here's to new opportunities, learning, and career growth!
              </p>
              <p style="margin:0;font-size:14px;line-height:22px;color:#5f6368;">
                Team HireShala<br />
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
    text: `Hi ${studentName},

Welcome to HireShala!

We're excited to have you on board. Your student account has been successfully created, and you're now one step closer to exploring new career opportunities.

With HireShala, you can:
- Explore Jobs & Internships: Discover opportunities that match your skills, interests, and career goals.
- Apply for Opportunities: Apply to jobs and internships directly through your student dashboard.
- Enroll in Premium Programs: Access exclusive career and internship programs designed to help you gain practical experience.
- Get Career Support: Explore professional guidance and support to help you prepare for your next career move.

What's Next?

Log in to your HireShala account and start exploring opportunities!
Login to Your Account: ${loginUrl}

We're glad to be a part of your journey. Here's to new opportunities, learning, and career growth!

Team HireShala
Connecting Talent with Opportunities.`,
  };
};

export default welcomeTemplate;
