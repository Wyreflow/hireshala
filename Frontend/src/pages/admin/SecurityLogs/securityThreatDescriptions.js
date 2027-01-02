/**
 * Plain-English threat catalog and metadata formatters for the Admin Security Logs UI.
 * Keeps technical rule/event identifiers intact while giving non-technical admins
 * immediate explanations, concrete examples, and recommended triage checks.
 */

export const THREAT_DESCRIPTIONS = Object.freeze({
  // Application-Layer Attacks (INJECTION / UPLOAD / SSRF)
  SQL_INJECTION_INDICATOR: {
    title: "Database Query Attack Attempt (SQL Injection)",
    category: "INJECTION",
    meaning:
      "Someone entered database query commands (such as UNION SELECT, OR 1=1, or DROP TABLE) into a search box, filter, or form field.",
    example: "Searching for `1 UNION SELECT null,password FROM users--` in a job search bar.",
    whatToCheck:
      "Confirm the request only returned normal public data or an error, and check whether the same IP/account is probing multiple endpoints.",
  },
  NOSQL_INJECTION_ATTEMPT: {
    title: "Database Operator Injection Blocked (NoSQL)",
    category: "INJECTION",
    meaning:
      "Someone sent MongoDB query operators (keys starting with `$` like `$ne` or `$gt`) to try bypassing login or database filters.",
    example: "Sending `{\"email\": {\"$ne\": null}}` instead of a normal email string during login.",
    whatToCheck:
      "HireShala automatically blocked this with HTTP 400. Check the actor/IP for repeated automated probing.",
  },
  PROTOTYPE_POLLUTION_ATTEMPT: {
    title: "JavaScript Object Tampering Blocked (Prototype Pollution)",
    category: "INJECTION",
    meaning:
      "Someone sent reserved object keys (`__proto__`, `constructor`, or `prototype`) in JSON trying to corrupt server memory or elevate privileges.",
    example: "Posting `{\"constructor\": {\"prototype\": {\"isAdmin\": true}}}` in a request body.",
    whatToCheck:
      "Automatically blocked with HTTP 400. Review other recent events from this IP or account.",
  },
  XSS_ATTACK_INDICATOR: {
    title: "Malicious Script Injection Attempt (XSS)",
    category: "INJECTION",
    meaning:
      "Someone submitted HTML/JavaScript execution code (such as `<script>`, `onerror=`, or `javascript:`) trying to run scripts in another user's browser.",
    example: "Typing `<script>alert(1)</script>` into a search input or profile field.",
    whatToCheck:
      "Verify whether the input came from a public scanner or an authenticated account submitting unsafe content.",
  },
  COMMAND_INJECTION_INDICATOR: {
    title: "Server Shell Command Attack Attempt",
    category: "INJECTION",
    meaning:
      "Someone combined shell separators (`;`, `&&`, `||`) with OS commands (like `cat`, `whoami`, `curl`, `bash`) trying to execute server commands.",
    example: "Submitting `dev; cat /etc/passwd` in a query parameter.",
    whatToCheck:
      "Check if this IP is running an automated vulnerability scanner across multiple endpoints.",
  },
  TEMPLATE_OR_JS_INJECTION_INDICATOR: {
    title: "Server Template / Code Injection Probe (SSTI)",
    category: "INJECTION",
    meaning:
      "Someone sent template/code evaluation syntax (such as `{{7*7}}` or `${process.env}`) testing if the server evaluates raw expressions.",
    example: "Passing `{{7*7}}` into a query string or text input.",
    whatToCheck:
      "Verify responses returned literal text (never evaluated output) and check for companion injection probes.",
  },
  PATH_TRAVERSAL_INDICATOR: {
    title: "Server File-Directory Escape Attempt (Path Traversal)",
    category: "INJECTION",
    meaning:
      "Someone used `../` sequences or system file paths (`/etc/passwd`, `C:\\Windows\\`) trying to read files outside allowed folders.",
    example: "Requesting `../../../etc/passwd` in a search or parameter field.",
    whatToCheck:
      "Verify no file download endpoint was abused and inspect other probes from this IP hash.",
  },
  REQUEST_MANIPULATION_INDICATOR: {
    title: "Abnormal Request Structure / Parameter Pollution",
    category: "INJECTION",
    meaning:
      "A request contained suspicious structural anomalies such as duplicated array query keys, double-encoded characters, or excessive JSON nesting.",
    example: "Sending `?a=1&a=2&b=1&b=2&c=1&c=2&d=1&d=2&e=1&e=2` to confuse input parsers.",
    whatToCheck:
      "Usually automated fuzzing or scraping tools; check if coupled with SQLi/XSS events from the same source.",
  },
  CSRF_ORIGIN_VALIDATION_FAILED: {
    title: "Untrusted Cross-Site Request Blocked (CSRF)",
    category: "INJECTION",
    meaning:
      "A browser-cookie authenticated change request arrived from an untrusted or missing website origin instead of HireShala's frontend.",
    example: "An external site attempting a hidden POST action using a logged-in user's cookie.",
    whatToCheck:
      "HireShala blocked the action with HTTP 403. Confirm the origin domain is not a legitimate HireShala URL.",
  },

  // Upload & SSRF
  SUSPICIOUS_UPLOAD_FILENAME: {
    title: "Dangerous Upload Filename Detected",
    category: "UPLOAD",
    meaning:
      "An account tried uploading a file with an executable or disguised double extension (such as `.pdf.php`, `.exe`, or `.ps1`).",
    example: "Uploading `shell.pdf.php` disguised as a PDF resume.",
    whatToCheck:
      "Check whether the account repeatedly tries uploading non-document files.",
  },
  SUSPICIOUS_UPLOAD_MIME_MISMATCH: {
    title: "Disguised File Content Rejected (MIME Mismatch)",
    category: "UPLOAD",
    meaning:
      "The uploaded file's actual binary header did not match its declared file extension or MIME type (e.g., an executable renamed to `.pdf`).",
    example: "Uploading script/text bytes labeled as `application/pdf`.",
    whatToCheck:
      "Rejected automatically with HTTP 400. Review the uploader's account activity.",
  },
  SUSPICIOUS_UPLOAD_CONTENT: {
    title: "Invalid or Corrupt File Upload Rejected",
    category: "UPLOAD",
    meaning:
      "An uploaded file failed binary content verification for JPG, PNG, WEBP, PDF, DOC, DOCX, or CSV.",
    example: "Submitting non-PDF content to a resume upload endpoint.",
    whatToCheck:
      "Could be a broken client upload or deliberate probing if repeated multiple times.",
  },
  SSRF_RESTRICTED_TARGET_ATTEMPT: {
    title: "Internal Network / Cloud Metadata Access Blocked (SSRF)",
    category: "SSRF",
    meaning:
      "Someone submitted an internal IP (`127.0.0.1`, `192.168.x.x`) or cloud metadata address (`169.254.169.254`) trying to make HireShala's server fetch internal secrets.",
    example: "Saving `http://169.254.169.254/latest/meta-data/` as a resume link.",
    whatToCheck:
      "Blocked before fetching. Investigate the actor immediately if this occurred intentionally from an account.",
  },
  SSRF_REDIRECT_LIMIT_EXCEEDED: {
    title: "External URL Redirect Abuse Blocked (SSRF)",
    category: "SSRF",
    meaning:
      "A submitted external link triggered excessive HTTP redirects or redirected toward a blocked internal host.",
    example: "A link bouncing through multiple open redirects into an internal IP.",
    whatToCheck:
      "Verify the link was rejected with HTTP 502 and inspect the user's profile submissions.",
  },

  // Authentication & Brute Force
  AUTH_LOGIN_ACCOUNT_BRUTE_FORCE: {
    title: "Repeated Wrong Password Attempts on One Account",
    category: "AUTH",
    meaning:
      "Multiple failed password attempts (5+ within 15 minutes) targeted a specific email address, suggesting password guessing.",
    example: "Trying 5+ wrong passwords on the same user account in a short burst.",
    whatToCheck:
      "Check if a successful login followed right after (`AUTH_SUCCESS_AFTER_BRUTE_FORCE`) or if an unknown IP is attacking a user.",
  },
  AUTH_LOGIN_SOURCE_BRUTE_FORCE: {
    title: "High Volume of Failed Logins From One IP",
    category: "AUTH",
    meaning:
      "One IP address produced 10+ failed login attempts within 15 minutes across HireShala.",
    example: "An automated bot hammering the login endpoint from a single IP.",
    whatToCheck:
      "Check the Flagged IPs tab to see all targeted portals and risk score for this IP hash.",
  },
  AUTH_PASSWORD_SPRAY: {
    title: "Password Spraying Across Multiple Accounts",
    category: "AUTH",
    meaning:
      "A single IP tried logging into 5 or more different accounts with wrong passwords—classic credential-stuffing or password-spraying behavior.",
    example: "Testing one common password across many student/recruiter emails.",
    whatToCheck:
      "Look for any successful login from this IP hash and watch for OTP spray from the same source.",
  },
  AUTH_DISTRIBUTED_TARGETING: {
    title: "One Account Attacked From Multiple IPs",
    category: "AUTH",
    meaning:
      "Failed logins against the same account came from 4+ distinct IP addresses, which can indicate a distributed botnet attack.",
    example: "Different proxy IPs attempting passwords on one recruiter/admin email.",
    whatToCheck:
      "Contact the account owner if unauthorized, or verify whether the user simply logged in across networks.",
  },
  AUTH_SUCCESS_AFTER_BRUTE_FORCE: {
    title: "Successful Login Immediately After Repeated Failures",
    category: "AUTH",
    meaning:
      "An account logged in successfully right after 4+ consecutive failed attempts—either the user remembered their password or an attacker guessed it.",
    example: "5 failed passwords followed by a 200 OK login.",
    whatToCheck:
      "Check if GeoIP or Device events fired on that login (new country/device increases compromise likelihood).",
  },

  // OTP Abuse
  OTP_GENERATION_ABUSE: {
    title: "Excessive OTP Code Requests",
    category: "OTP",
    meaning:
      "An unusually high number of OTP send/resend requests (4+ within 15 minutes) targeted one email or phone number.",
    example: "Automated script repeatedly calling `/auth/send-otp` for one user.",
    whatToCheck:
      "Rate limiting caps sends automatically; check if the source is also spraying other contacts.",
  },
  OTP_MULTI_ACCOUNT_ABUSE: {
    title: "OTP Spam Across Multiple Accounts",
    category: "OTP",
    meaning:
      "A single IP requested OTPs for 4+ different emails or phone numbers (SMS/email bombing or enumeration).",
    example: "One script triggering OTP emails to dozens of accounts.",
    whatToCheck:
      "Inspect the IP hash in Flagged IPs to monitor email/SMS abuse.",
  },
  OTP_VERIFICATION_FAILED_BURST: {
    title: "Repeated Wrong OTP Verification Tries",
    category: "OTP",
    meaning:
      "Someone entered wrong 6-digit OTP codes 3+ times in a row trying to guess a verification code.",
    example: "Submitting incorrect OTP codes repeatedly on `/auth/verify-otp`.",
    whatToCheck:
      "Verify whether it reached lockout (`OTP_LOCKOUT_EXCEEDED`).",
  },
  OTP_LOCKOUT_EXCEEDED: {
    title: "OTP Verification Lockout Triggered",
    category: "OTP",
    meaning:
      "Too many incorrect OTP guesses triggered a temporary security lockout for that OTP challenge.",
    example: "Exceeding max failed OTP verification tries.",
    whatToCheck:
      "Normal protection worked as intended; monitor if the source starts targeting other accounts.",
  },
  OTP_EXPIRED_ATTEMPT_BURST: {
    title: "Repeated Expired OTP Submissions",
    category: "OTP",
    meaning:
      "3+ attempts were made using already-expired OTP codes.",
    example: "Replaying an old OTP code repeatedly.",
    whatToCheck:
      "Low severity alone, unless combined with automation bursts.",
  },
  OTP_AUTOMATED_BRUTE_FORCE: {
    title: "High-Speed Automated OTP Guessing",
    category: "OTP",
    meaning:
      "6+ OTP verification attempts occurred within 60 seconds, faster than normal human typing.",
    example: "A script trying OTP codes rapidly in a loop.",
    whatToCheck:
      "Confirm no verification succeeded after the burst.",
  },

  // Sessions & JWT
  SESSION_REFRESH_REPLAY_DETECTED: {
    title: "Possible Stolen Session Token Replay (CRITICAL)",
    category: "SESSION",
    meaning:
      "An already-used, rotated refresh token was sent again outside the 10-second multi-tab grace window. Either the user or an attacker holds a stolen copy of the previous token.",
    example: "Replaying an old Recruiter/Admin refresh token after a newer session already rotated it.",
    whatToCheck:
      "High priority: HireShala automatically rejected it with 401 and invalidated the rotated session. Verify with the account owner if needed.",
  },
  SESSION_CONCURRENT_REFRESH_RACE: {
    title: "Multi-Tab Concurrent Token Refresh",
    category: "SESSION",
    meaning:
      "Two browser tabs refreshed the session almost simultaneously within the 10-second grace period (usually harmless browser behavior).",
    example: "Opening two HireShala tabs at once after idle time.",
    whatToCheck:
      "Informational/LOW unless accompanied by GeoIP or device changes.",
  },
  SESSION_REVOKED_REFRESH_REUSE: {
    title: "Logged-Out Refresh Token Reused",
    category: "SESSION",
    meaning:
      "A refresh token belonging to an already logged-out or revoked session was submitted.",
    example: "Calling `/auth/refresh-token` after clicking Logout.",
    whatToCheck:
      "Verify it returned 401 and check if it comes from a different IP/device than usual.",
  },
  SESSION_REVOKED_ACCESS_ATTEMPT: {
    title: "Logged-Out Access Token Reused",
    category: "SESSION",
    meaning:
      "Multiple requests arrived carrying an access JWT whose server session was already revoked.",
    example: "Browser tab or script keeping an old token after admin logout/revocation.",
    whatToCheck:
      "Confirm requests failed with 401 (`SESSION_REVOKED`).",
  },
  SESSION_INVALID_JWT_BURST: {
    title: "Repeated Invalid / Tampered JWT Tokens",
    category: "SESSION",
    meaning:
      "5+ requests from the same source carried malformed or invalid-signature JWT Bearer tokens.",
    example: "Sending modified or forged `Authorization: Bearer ...` headers.",
    whatToCheck:
      "Check if this is a broken client cache or active token tampering probe.",
  },
  SESSION_EXPIRED_REFRESH_LOOP: {
    title: "Repeated Expired Token Refresh Loop",
    category: "SESSION",
    meaning:
      "8+ refresh requests arrived using an expired refresh token (commonly a stuck browser tab or script).",
    example: "An open tab left running for days without re-logging in.",
    whatToCheck:
      "Typically benign client retry noise unless paired with other anomalies.",
  },

  // GeoIP & Devices
  GEO_NEW_COUNTRY: {
    title: "Login From a New Country",
    category: "AUTH",
    meaning:
      "The account logged in from a country not seen in its recent 30-day login history (estimated via IP location).",
    example: "First login resolved to a different country via GeoIP.",
    whatToCheck:
      "Often legitimate travel or VPN use—investigate only if combined with device changes or unusual actions.",
  },
  GEO_COUNTRY_CHANGE: {
    title: "Rapid Country Switch Between Logins",
    category: "AUTH",
    meaning:
      "The account logged in from two different countries within a 6-hour window.",
    example: "Login from India followed 2 hours later by a login from the US.",
    whatToCheck:
      "Confirm whether the user turned on a VPN or if someone else accessed the account.",
  },
  GEO_IMPOSSIBLE_TRAVEL: {
    title: "Impossible Geographic Travel Between Logins",
    category: "AUTH",
    meaning:
      "Two logins occurred >500 km apart faster than physically possible (>900 km/h implied travel speed).",
    example: "Logging in from India and the UK seconds/minutes apart.",
    whatToCheck:
      "Check `DEVICE_LOCATION_COMBINATION` and whether this account is a privileged Admin/Recruiter.",
  },
  GEO_UNUSUAL_NETWORK: {
    title: "Unusual Hosting / Network Origin",
    category: "AUTH",
    meaning:
      "Login originated from an unusual network range or cloud/datacenter IP rather than a normal residential ISP.",
    example: "Logging in through a cloud server or commercial proxy.",
    whatToCheck:
      "Verify whether the user runs a VPN/proxy or if automated access is occurring.",
  },
  GEO_REPEATED_ANOMALY: {
    title: "Multiple Location Anomalies on Account",
    category: "AUTH",
    meaning:
      "3+ distinct location anomalies triggered on the same account within 24 hours.",
    example: "Rapid logins jumping across India, US, and UK.",
    whatToCheck:
      "Contact the user or inspect recent profile/job actions taken by the account.",
  },
  DEVICE_FIRST_SEEN: {
    title: "First Login From This Device Profile",
    category: "SESSION",
    meaning:
      "First time HireShala observed this privacy-safe browser + OS device fingerprint for this account.",
    example: "Signing in on a new phone, laptop, or fresh browser.",
    whatToCheck:
      "Normal when switching devices; monitor alongside GeoIP alerts.",
  },
  DEVICE_BROWSER_CHANGE: {
    title: "Browser Changed Between Sessions",
    category: "SESSION",
    meaning:
      "The account switched to a different browser family (routine Chrome/Firefox/Edge minor updates are ignored).",
    example: "Switching from Chrome to Firefox or Safari.",
    whatToCheck:
      "Low severity by itself; useful context during incident triage.",
  },
  DEVICE_OS_CHANGE: {
    title: "Operating System Changed Between Logins",
    category: "SESSION",
    meaning:
      "The account logged in from a different OS (e.g., Windows to Linux or macOS to iOS).",
    example: "Logging in on Windows and shortly after from a Linux machine.",
    whatToCheck:
      "Check if `DEVICE_LOCATION_COMBINATION` also fired.",
  },
  DEVICE_CATEGORY_CHANGE: {
    title: "Device Type Switched (Desktop / Mobile)",
    category: "SESSION",
    meaning:
      "The account switched between desktop and mobile/tablet within a short timeframe.",
    example: "Switching from a Windows PC to an iPhone within an hour.",
    whatToCheck:
      "Common for mobile users, higher risk when paired with impossible travel.",
  },
  DEVICE_LOCATION_COMBINATION: {
    title: "New Device + Location Anomaly Combined",
    category: "AUTH",
    meaning:
      "Both an unfamiliar device/OS and a suspicious location change occurred on the exact same login—strong indicator of account sharing or credential compromise.",
    example: "Logging in from a new country AND a different OS/device at once.",
    whatToCheck:
      "Review actions taken right after this login and verify with the user if suspicious.",
  },
  DEVICE_REPEATED_CHANGES: {
    title: "Too Many Distinct Devices in 24 Hours",
    category: "SESSION",
    meaning:
      "4+ distinct browser/OS device profiles accessed the same account within 24 hours.",
    example: "Shared credentials or automated scripts rotating user-agents.",
    whatToCheck:
      "Inspect the account's recent logins and check for credential sharing.",
  },

  // RBAC, IDOR, Cross-Tenant & Admin Accountability
  RBAC_PERMISSION_DENIED_BURST: {
    title: "Repeated Unauthorized Access Denials (RBAC)",
    category: "RBAC",
    meaning:
      "An authenticated user hit 3+ permission-denied (403) endpoints within 15 minutes.",
    example: "A student or recruiter repeatedly calling routes restricted to other roles.",
    whatToCheck:
      "See which paths were requested (`Request Path`) to tell apart a UI bug from intentional probing.",
  },
  RBAC_PRIVILEGED_PORTAL_ABUSE: {
    title: "Sensitive Admin Routes Probed Without Permission",
    category: "RBAC",
    meaning:
      "A non-authorized account received multiple 403 denials specifically targeting high-privilege admin areas (roles, audit logs, payments, settings).",
    example: "A student/recruiter token requesting `/api/v1/admin/access-management/roles` or `/admin/security/events`.",
    whatToCheck:
      "Check the account owner—regular users shouldn't be hitting admin APIs directly.",
  },
  RBAC_SUBADMIN_SCOPE_PROBE: {
    title: "Sub-Admin Probing Outside Assigned Modules",
    category: "RBAC",
    meaning:
      "A Sub-Admin account received denials across 3+ different admin modules it is not granted access to.",
    example: "A Sub-Admin with only Job view permissions calling Payment or Role APIs.",
    whatToCheck:
      "Verify whether the Sub-Admin genuinely needs expanded role access or is probing restricted areas.",
  },
  RBAC_IDOR_OWNERSHIP_VIOLATION: {
    title: "Attempted Access to Another User's Record (IDOR)",
    category: "RBAC",
    meaning:
      "An authenticated user tried viewing or editing resources (applications, jobs, companies, notifications) owned by a different user.",
    example: "Modifying an ID in an API URL to open someone else's job or application.",
    whatToCheck:
      "Access was blocked with 403. Inspect how many distinct IDs were targeted.",
  },
  RBAC_RESOURCE_ENUMERATION: {
    title: "Scanning Multiple Other Users' Resource IDs",
    category: "RBAC",
    meaning:
      "A user tried accessing 4+ different records or 2+ resource types belonging to other users (automated ID enumeration).",
    example: "Looping over application IDs or job IDs belonging to other users.",
    whatToCheck:
      "High indicator of deliberate scraping or IDOR probing by that authenticated account.",
  },
  RBAC_CROSS_TENANT_ATTEMPT: {
    title: "Cross-Organization / Cross-Company Access Attempt",
    category: "RBAC",
    meaning:
      "A recruiter or manager tried modifying or accessing a job, company, or hiring record belonging to a different organization.",
    example: "Recruiter A calling `PATCH /api/v1/jobs/<recruiterBJobId>`.",
    whatToCheck:
      "All attempts were blocked with 403. Verify whether this is a frontend bug or intentional tampering.",
  },
  ADMIN_PRIVILEGE_CHANGE: {
    title: "Admin Role or Sub-Admin Permission Changed",
    category: "RBAC",
    meaning:
      "An Administrator created, edited, or deleted a Sub-Admin account, role, or manager privilege.",
    example: "Adding a new Sub-Admin or modifying module permissions.",
    whatToCheck:
      "Routine accountability log—confirm the change was authorized by your admin team.",
  },
  ADMIN_DATA_EXPORT: {
    title: "Bulk Admin Data / Report Exported",
    category: "DATA_EXPORT",
    meaning:
      "An Administrator or permitted Sub-Admin downloaded a CSV/report export (sub-admins, payments, enrollments, or security events).",
    example: "Clicking Export CSV on Security Logs or Payment Management.",
    whatToCheck:
      "Verify the export matches expected admin operations.",
  },
  SECURITY_EVENTS_EXPORTED: {
    title: "Security Monitoring Logs Exported",
    category: "DATA_EXPORT",
    meaning:
      "An Administrator or permitted Sub-Admin exported security events as CSV or JSON.",
    example: "Clicking Export CSV in Security Logs.",
    whatToCheck:
      "Standard audit trail confirming who downloaded security telemetry.",
  },
  ADMIN_SENSITIVE_ACTION: {
    title: "Sensitive Administrative Action Logged",
    category: "RBAC",
    meaning:
      "A privileged admin operation ran (user/recruiter moderation, job/internship status edit, pricing/subscription update, or refund status change).",
    example: "Approving a company, updating pricing, or processing a refund status.",
    whatToCheck:
      "Accountability record preserving who performed the admin change and the outcome.",
  },
});

const CATEGORY_FALLBACKS = Object.freeze({
  AUTH: {
    meaning: "Unusual authentication or location pattern observed on login.",
    whatToCheck: "Check whether login attempts match legitimate user activity.",
  },
  SESSION: {
    meaning: "Unusual session token, JWT, or device fingerprint activity observed.",
    whatToCheck: "Verify invalid/revoked tokens were rejected and check if the user recognizes the device.",
  },
  OTP: {
    meaning: "High-volume or repeated failed OTP verification activity observed.",
    whatToCheck: "Verify rate limits held and check whether multiple accounts are being spammed.",
  },
  RBAC: {
    meaning: "Permission, ownership, or sensitive administrative boundary event recorded.",
    whatToCheck: "Confirm unauthorized calls returned 403 and admin actions were intentional.",
  },
  INJECTION: {
    meaning: "Request contained syntax or structure resembling an application-layer attack.",
    whatToCheck: "Confirm input was rejected or treated safely as literal text.",
  },
  UPLOAD: {
    meaning: "Uploaded file failed filename or binary content safety checks.",
    whatToCheck: "Confirm malicious files were rejected before cloud storage.",
  },
  SSRF: {
    meaning: "External URL fetch attempted to reach a restricted internal/private network address.",
    whatToCheck: "Confirm the URL was blocked and review the submitting account.",
  },
  DATA_EXPORT: {
    meaning: "Bulk administrative or security data export occurred.",
    whatToCheck: "Confirm the export was performed by an authorized administrator.",
  },
});

export const CATEGORY_LABELS = Object.freeze({
  AUTH: "Login & Location",
  SESSION: "Sessions & Devices",
  OTP: "OTP Verification",
  RBAC: "Permissions & Access",
  INJECTION: "Web & Code Attacks",
  RATE_LIMIT: "Traffic Limits",
  PAYMENT: "Payments",
  WEBHOOK: "Webhooks",
  UPLOAD: "File Uploads",
  SSRF: "Suspicious Links",
  DATA_EXPORT: "Data Downloads",
  INTEGRITY: "Log Tamper Checks",
});

export const getCategoryLabel = (category) => {
  const key = String(category || "").toUpperCase();
  return CATEGORY_LABELS[key] || formatEventCodeLabel(category);
};

export const CORRELATION_LABELS = Object.freeze({
  INJECTION_PLUS_SSRF_OR_UPLOAD: "Web Attack Combined With Malicious Upload or Link Probe",
  BRUTE_FORCE_PLUS_SUCCESS: "Repeated Password Failures Followed by Successful Login",
  MULTI_ACCOUNT_SPRAY_PLUS_OTP: "Credential Spraying Combined With OTP Spam",
  RBAC_PLUS_DATA_EXPORT: "Permission Probing Combined With Bulk Data Export",
  IMPOSSIBLE_TRAVEL_PLUS_DEVICE_CHANGE: "Impossible Travel Combined With New Device Login",
});

export const getCorrelationLabel = (pattern) =>
  CORRELATION_LABELS[String(pattern || "").toUpperCase()] ||
  formatEventCodeLabel(pattern);

const RULE_TO_EVENT_TYPE = Object.freeze({
  APP_SQL_INJECTION_INDICATOR: "SQL_INJECTION_INDICATOR",
  APP_NOSQL_OPERATOR_REJECTED: "NOSQL_INJECTION_ATTEMPT",
  APP_PROTOTYPE_POLLUTION_REJECTED: "PROTOTYPE_POLLUTION_ATTEMPT",
  APP_XSS_INDICATOR: "XSS_ATTACK_INDICATOR",
  APP_COMMAND_INJECTION_INDICATOR: "COMMAND_INJECTION_INDICATOR",
  APP_TEMPLATE_OR_JS_INJECTION: "TEMPLATE_OR_JS_INJECTION_INDICATOR",
  APP_PATH_TRAVERSAL_INDICATOR: "PATH_TRAVERSAL_INDICATOR",
  APP_REQUEST_MANIPULATION: "REQUEST_MANIPULATION_INDICATOR",
  APP_UPLOAD_SUSPICIOUS_FILENAME: "SUSPICIOUS_UPLOAD_FILENAME",
  APP_UPLOAD_MIME_MISMATCH: "SUSPICIOUS_UPLOAD_MIME_MISMATCH",
  APP_UPLOAD_INVALID_CONTENT: "SUSPICIOUS_UPLOAD_CONTENT",
  APP_SSRF_RESTRICTED_TARGET: "SSRF_RESTRICTED_TARGET_ATTEMPT",
  APP_SSRF_REDIRECT_ABUSE: "SSRF_REDIRECT_LIMIT_EXCEEDED",
  RULE_CSRF_ORIGIN_FAILURE_BURST: "CSRF_ORIGIN_VALIDATION_FAILED",
  RULE_AUTH_ACCOUNT_BRUTE_FORCE: "AUTH_LOGIN_ACCOUNT_BRUTE_FORCE",
  RULE_AUTH_SOURCE_BRUTE_FORCE: "AUTH_LOGIN_SOURCE_BRUTE_FORCE",
  RULE_AUTH_PASSWORD_SPRAY: "AUTH_PASSWORD_SPRAY",
  RULE_AUTH_DISTRIBUTED_TARGETING: "AUTH_DISTRIBUTED_TARGETING",
  RULE_AUTH_SUCCESS_AFTER_FAILURES: "AUTH_SUCCESS_AFTER_BRUTE_FORCE",
  RULE_OTP_GENERATION_ABUSE: "OTP_GENERATION_ABUSE",
  RULE_OTP_MULTI_CONTACT_ABUSE: "OTP_MULTI_ACCOUNT_ABUSE",
  RULE_OTP_VERIFY_FAIL_BURST: "OTP_VERIFICATION_FAILED_BURST",
  RULE_OTP_LOCKOUT_EXCEEDED: "OTP_LOCKOUT_EXCEEDED",
  RULE_OTP_AUTOMATION_BURST: "OTP_AUTOMATED_BRUTE_FORCE",
  RULE_SESSION_REFRESH_REPLAY: "SESSION_REFRESH_REPLAY_DETECTED",
  RULE_JWT_INVALID_SIGNATURE_BURST: "SESSION_INVALID_JWT_BURST",
  RULE_GEO_IMPOSSIBLE_TRAVEL: "GEO_IMPOSSIBLE_TRAVEL",
  RULE_DEVICE_LOCATION_COMBINATION: "DEVICE_LOCATION_COMBINATION",
  RULE_DEVICE_REPEATED_CHANGES: "DEVICE_REPEATED_CHANGES",
  RULE_RBAC_DENIAL_BURST: "RBAC_PERMISSION_DENIED_BURST",
  RULE_RBAC_PRIVILEGED_ESCALATION: "RBAC_PRIVILEGED_PORTAL_ABUSE",
  RULE_IDOR_OWNERSHIP_VIOLATION: "RBAC_IDOR_OWNERSHIP_VIOLATION",
  RULE_TENANT_CROSS_ORG_ACCESS: "RBAC_CROSS_TENANT_ATTEMPT",
  ADMIN_SECURITY_EVENTS_EXPORT: "SECURITY_EVENTS_EXPORTED",
});

export const getRulePlainTitle = (ruleId) => {
  if (!ruleId) return "Security Rule";
  const mappedEventType = RULE_TO_EVENT_TYPE[String(ruleId).trim()];
  if (mappedEventType && THREAT_DESCRIPTIONS[mappedEventType]) {
    return THREAT_DESCRIPTIONS[mappedEventType].title;
  }
  const normalized = String(ruleId)
    .replace(/^(RULE_|APP_)/, "")
    .replace(/_/g, " ");
  return formatEventCodeLabel(normalized.replace(/\s+/g, "_"));
};

export const formatEventCodeLabel = (code) => {
  if (!code) return "Security Event";
  return String(code)
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
};

export const getShortThreatSummary = (text, maxLen = 88) => {
  const clean = String(text || "").split(/\s+/).filter(Boolean).join(" ");
  if (!clean) return "";
  // Strip parenthetical examples to keep table summary crisp
  const withoutParens = clean.replace(/\([^)]*\)/g, "").split(/\s+/).filter(Boolean).join(" ");
  const base = withoutParens || clean;
  if (base.length <= maxLen) return base;
  const sliced = base.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${(lastSpace > 40 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
};

export const getThreatExplanation = (eventType, category = "") => {
  const exact = eventType ? THREAT_DESCRIPTIONS[eventType] : null;
  if (exact) {
    return {
      ...exact,
      shortMeaning: exact.shortMeaning || getShortThreatSummary(exact.meaning),
    };
  }
  const catFallback = CATEGORY_FALLBACKS[String(category || "").toUpperCase()] || {
    meaning: "Security monitoring rule detected suspicious or notable platform activity.",
    whatToCheck: "Review the actor, request path, and linked incident details.",
  };
  return {
    title: formatEventCodeLabel(eventType),
    category: category || "SECURITY",
    example: null,
    ...catFallback,
    shortMeaning: getShortThreatSummary(catFallback.meaning),
  };
};

const METADATA_LABELS = Object.freeze({
  requestPart: "Input Location",
  fieldName: "Input Field",
  isEncoded: "URL / Double Encoded",
  responseStatus: "Response HTTP Status",
  httpStatus: "Response HTTP Status",
  enforcedOutcome: "System Action",
  snippetHash: "Payload Hash (Safe ID)",
  observedLength: "Observed Size / Length",
  arrayPollutionKeys: "Duplicated Array Keys",
  rejectedKey: "Blocked Key",
  fingerprintScope: "Fingerprint Method",
  deviceHash: "Device Fingerprint Hash",
  browserFamily: "Browser",
  browserMajor: "Browser Major Version",
  osFamily: "Operating System",
  deviceCategory: "Device Type",
  deviceConfidence: "Device Match Confidence",
  observedCount: "Observed Count",
  threshold: "Trigger Threshold",
  geoCountry: "Detected Country",
  previousCountry: "Previous Country",
  distanceKm: "Estimated Distance (km)",
  impliedSpeedKmh: "Implied Speed (km/h)",
  geoConfidence: "GeoIP Confidence",
  declaredMimeType: "Declared File Type (MIME)",
  terminalExt: "File Extension",
  filenameHash: "Filename Hash",
  filenameLength: "Filename Length",
  sizeBytes: "File Size (bytes)",
  errorCode: "Validation Error Code",
  scheme: "URL Scheme",
  hostHash: "Target Host Hash",
  hasEmbeddedCredentials: "Embedded URL Credentials",
  hopCount: "Redirect Hops",
  decisionSource: "Module Check",
  reason: "Denial Reason",
  resourceType: "Target Resource Type",
  targetModule: "Requested Module",
  observedOrigin: "Request Origin",
  originState: "Origin Check Result",
  format: "Export Format",
  exportedCount: "Records Exported",
});

export const formatMetadataValue = (key, value) => {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (key === "enforcedOutcome") {
    const map = {
      rejected_400: "Blocked immediately (HTTP 400)",
      blocked_400: "Blocked restricted URL (HTTP 400)",
      blocked_502: "Blocked unsafe redirect (HTTP 502)",
    };
    return map[value] || String(value);
  }
  if (Array.isArray(value)) return value.join(", ") || "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

export const formatMetadataRows = (metadata) => {
  if (!metadata || typeof metadata !== "object") return [];
  return Object.entries(metadata).map(([key, value]) => ({
    key,
    label: METADATA_LABELS[key] || formatEventCodeLabel(key),
    value: formatMetadataValue(key, value),
  }));
};
