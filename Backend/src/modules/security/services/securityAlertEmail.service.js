import mongoose from "mongoose";
import env from "../../../config/env.config.js";
import logger from "../../../config/logger.config.js";
import { getRedisClient } from "../../../config/redis.config.js";
import { ROLES } from "../../../constants/roles.constant.js";
import User from "../../auth/models/user.model.js";
import { escapeHtml, safeEmailUrl, stripHeaderNewlines } from "../../../utils/html.util.js";
import { isDetectionRedisReady } from "../utils/detectionRedis.util.js";
import { sanitizeSecurityAlertPayload } from "../utils/securityAlertSanitizer.util.js";
import {
  EMAIL_ALERT_COOLDOWN_SECONDS,
  EMAIL_ELIGIBLE_SEVERITIES,
  EMAIL_RETRY_DEFAULT_DELAYS_MS,
  EMAIL_RETRY_MAX_ATTEMPTS,
  MAX_ALERT_MEMORY_ENTRIES,
  MAX_EMAIL_ALERTS_PER_HOUR,
  SECURITY_ALERT_REDIS_KEYS,
  TRANSIENT_SMTP_ERROR_CODES,
} from "../constants/securityAlerts.constants.js";

const EMAIL_VALIDATION_PATTERN = /^[A-Z0-9._%+-]+@(?:[A-Z0-9-]+\.)+[A-Z]{2,}$/i;

const emailCooldownMemory = new Map();
const emailHourlyMemory = new Map();

const pruneMap = (map, now) => {
  for (const [k, entry] of map.entries()) {
    if (entry.expiresAt <= now) map.delete(k);
  }
  while (map.size >= MAX_ALERT_MEMORY_ENTRIES) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
};

export const resetSecurityAlertEmailStateForTest = () => {
  emailCooldownMemory.clear();
  emailHourlyMemory.clear();
};

const normalizeAdminEmailList = (rawList) => {
  const result = new Set();
  for (const raw of rawList) {
    if (!raw || typeof raw !== "string") continue;
    for (const part of raw.split(/[\s,;]+/)) {
      const cleaned = part.trim().toLowerCase();
      if (cleaned && EMAIL_VALIDATION_PATTERN.test(cleaned)) {
        result.add(cleaned);
      }
    }
  }
  return Array.from(result);
};

/**
 * Resolve strictly authorized security-alert email recipients:
 * - Active platform ADMIN users from User collection
 * - Configured ADMIN_EMAIL environment recipients (if valid)
 * Never returns student, candidate, recruiter, manager, or unprivileged subadmin accounts.
 */
export const resolveAuthorizedSecurityAlertRecipients = async ({
  UserModel = User,
  connection = mongoose.connection,
  adminEmailEnv = env.ADMIN_EMAIL,
  recipientOverride = null,
} = {}) => {
  if (Array.isArray(recipientOverride) && recipientOverride.length > 0) {
    return normalizeAdminEmailList(recipientOverride);
  }

  const candidates = [];
  const canQueryUsers =
    UserModel &&
    typeof UserModel.find === "function" &&
    (UserModel !== User || connection?.readyState === 1);

  try {
    if (canQueryUsers) {
      const query = UserModel.find({
        role: ROLES.ADMIN,
        isActive: true,
      });
      const rows =
        typeof query?.select === "function"
          ? await query.select("email role isActive").limit(20).lean()
          : await query;

      if (Array.isArray(rows)) {
        for (const row of rows) {
          if (row?.role === ROLES.ADMIN && row?.isActive !== false && row?.email) {
            candidates.push(String(row.email));
          }
        }
      }
    }
  } catch (error) {
    logger.warn("Security alert recipient DB lookup failed; falling back to ADMIN_EMAIL", {
      message: error?.message,
    });
  }

  if (adminEmailEnv) {
    candidates.push(String(adminEmailEnv));
  }

  return normalizeAdminEmailList(candidates);
};

/**
 * Build sanitized HTML and plain-text email bodies free of raw PII, IPs, tokens, or secrets.
 */
export const buildSecurityAlertEmailContent = (
  rawAlert,
  { frontendBaseUrl = process.env.FRONTEND_URL || env.FRONTEND_URL || "http://localhost:5173" } = {},
) => {
  const alert = sanitizeSecurityAlertPayload(rawAlert);
  let trimmedFrontend = String(frontendBaseUrl || "").trim();
  while (trimmedFrontend.endsWith("/")) {
    trimmedFrontend = trimmedFrontend.slice(0, -1);
  }

  const securityLogsUrl = safeEmailUrl(
    alert.incidentId
      ? `${trimmedFrontend}/admin/security-logs?incident=${encodeURIComponent(alert.incidentId)}`
      : `${trimmedFrontend}/admin/security-logs`,
    "#",
  );

  const subject = stripHeaderNewlines(
    `[HireShala Security][${alert.severity}] ${alert.title}`,
  ).slice(0, 180);

  const signalsText =
    alert.contributingSignals.length > 0 ? alert.contributingSignals.join(", ") : "None";
  const corrText =
    alert.correlationPatterns.length > 0 ? alert.correlationPatterns.join(", ") : "None";

  const badgeBg = alert.severity === "CRITICAL" ? "#b91c1c" : "#d97706";

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f5f7fa;font-family:Arial,Helvetica,sans-serif;color:#1f2937;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f5f7fa;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid #e5e7eb;border-radius:10px;">
          <tr>
            <td style="padding:20px 28px;border-bottom:1px solid #e5e7eb;">
              <span style="display:inline-block;padding:4px 10px;border-radius:4px;background-color:${badgeBg};color:#ffffff;font-size:12px;font-weight:700;letter-spacing:0.4px;">
                ${escapeHtml(alert.severity)} SECURITY ALERT
              </span>
              <h1 style="margin:12px 0 0;font-size:18px;line-height:24px;color:#111827;">
                ${escapeHtml(alert.title)}
              </h1>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 28px;font-size:14px;line-height:21px;color:#374151;">
              <p style="margin:0 0 16px;">${escapeHtml(alert.summary)}</p>
              <table role="presentation" width="100%" cellpadding="6" cellspacing="0" border="0" style="background-color:#f9fafb;border:1px solid #e5e7eb;border-radius:6px;margin-bottom:18px;font-size:13px;">
                <tr><td style="font-weight:700;width:150px;">Alert Type</td><td>${escapeHtml(alert.alertType)}</td></tr>
                <tr><td style="font-weight:700;">Category / Event</td><td>${escapeHtml(alert.category)} / ${escapeHtml(alert.eventType)}</td></tr>
                <tr><td style="font-weight:700;">Portal</td><td>${escapeHtml(alert.portal)}</td></tr>
                <tr><td style="font-weight:700;">Risk Score</td><td>${escapeHtml(alert.score !== null ? `${alert.score}/100 (${alert.riskLevel || alert.severity})` : alert.severity)}</td></tr>
                <tr><td style="font-weight:700;">Incident Ref</td><td>${escapeHtml(alert.incidentId || alert.dedupKeyPrefix || alert.alertId)}</td></tr>
                <tr><td style="font-weight:700;">Signals</td><td>${escapeHtml(signalsText)}</td></tr>
                <tr><td style="font-weight:700;">Correlations</td><td>${escapeHtml(corrText)}</td></tr>
                <tr><td style="font-weight:700;">Occurred At (UTC)</td><td>${escapeHtml(alert.occurredAt)}</td></tr>
              </table>
              <p style="margin:0 0 18px;font-size:13px;color:#4b5563;">
                ${escapeHtml(alert.actionRequired)}
              </p>
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="center" bgcolor="#0b57d0" style="border-radius:5px;">
                    <a href="${escapeHtml(securityLogsUrl)}" style="display:inline-block;padding:11px 18px;border:1px solid #0b57d0;border-radius:5px;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;">
                      Open Admin Security Logs
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `${alert.severity} SECURITY ALERT: ${alert.title}`,
    `Summary: ${alert.summary}`,
    `Alert Type: ${alert.alertType}`,
    `Category / Event: ${alert.category} / ${alert.eventType}`,
    `Portal: ${alert.portal}`,
    `Risk Score: ${alert.score !== null ? `${alert.score}/100 (${alert.riskLevel || alert.severity})` : alert.severity}`,
    `Incident Ref: ${alert.incidentId || alert.dedupKeyPrefix || alert.alertId}`,
    `Signals: ${signalsText}`,
    `Correlations: ${corrText}`,
    `Occurred At (UTC): ${alert.occurredAt}`,
    `Action: ${alert.actionRequired}`,
    `Admin URL: ${securityLogsUrl}`,
  ].join("\n");

  return { subject, html, text, alert };
};

const getUtcHourKey = (nowMs = Date.now()) => {
  const iso = new Date(nowMs).toISOString();
  return `${iso.slice(0, 10).replace(/-/g, "")}${iso.slice(11, 13)}`;
};

const claimEmailCooldownAndQuota = async ({
  dedupKeyPrefix,
  severity,
  cooldownSeconds,
  maxPerHour = MAX_EMAIL_ALERTS_PER_HOUR,
  redisClientProvider = getRedisClient,
}) => {
  const cdKey = SECURITY_ALERT_REDIS_KEYS.emailCooldown(dedupKeyPrefix, severity);
  const hourKey = SECURITY_ALERT_REDIS_KEYS.emailHourlyQuota(getUtcHourKey());
  const now = Date.now();

  try {
    const redis = redisClientProvider?.();
    if (isDetectionRedisReady(redis) && typeof redis.set === "function") {
      const cdRes = await redis.set(cdKey, "1", { EX: cooldownSeconds, NX: true });
      if (cdRes !== "OK") {
        return { allowed: false, reason: "EMAIL_COOLDOWN_ACTIVE", authority: "redis" };
      }

      if (typeof redis.incr === "function") {
        const count = await redis.incr(hourKey);
        if (count === 1 && typeof redis.expire === "function") {
          await redis.expire(hourKey, 3600);
        }
        if (count > maxPerHour) {
          return { allowed: false, reason: "EMAIL_HOURLY_CAP_REACHED", authority: "redis" };
        }
      }
      return { allowed: true, authority: "redis" };
    }
  } catch (error) {
    logger.warn("Security email cooldown Redis check failed; using local memory fallback", {
      message: error?.message,
    });
  }

  pruneMap(emailCooldownMemory, now);
  pruneMap(emailHourlyMemory, now);

  const existingCd = emailCooldownMemory.get(cdKey);
  if (existingCd && existingCd.expiresAt > now) {
    return { allowed: false, reason: "EMAIL_COOLDOWN_ACTIVE", authority: "local_degraded" };
  }

  const hourEntry = emailHourlyMemory.get(hourKey) || {
    count: 0,
    expiresAt: now + 3600 * 1000,
  };
  if (hourEntry.count >= maxPerHour) {
    return { allowed: false, reason: "EMAIL_HOURLY_CAP_REACHED", authority: "local_degraded" };
  }

  emailCooldownMemory.set(cdKey, { expiresAt: now + cooldownSeconds * 1000 });
  hourEntry.count += 1;
  emailHourlyMemory.set(hourKey, hourEntry);
  return { allowed: true, authority: "local_degraded" };
};

const isTransientMailError = (error) => {
  if (!error) return false;
  if (TRANSIENT_SMTP_ERROR_CODES.has(error.code)) return true;
  const codeNum = Number(error.responseCode);
  if (codeNum >= 400 && codeNum < 500) return true;
  const msg = String(error.message || "").toLowerCase();
  return msg.includes("timeout") || msg.includes("econnreset") || msg.includes("temporarily");
};

const waitMs = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const defaultSecurityMailSender = async (mail) => {
  const emailSvc = await import("../../../services/email.service.js");
  if (typeof emailSvc.sendMail === "function") {
    return emailSvc.sendMail(mail);
  }
  const { default: transporter, mailFrom } = await import("../../../config/mailer.config.js");
  return transporter.sendMail({
    from: mailFrom,
    to: mail.to,
    subject: stripHeaderNewlines(mail.subject),
    html: mail.html,
    text: mail.text,
  });
};

/**
 * Dispatch a High/Critical sanitized email alert to authorized Admin recipients
 * with atomic deduplication/cooldown, hourly circuit breaking, and bounded transient retries.
 * Never throws into callers.
 */
export const dispatchSecurityAlertEmail = async (
  rawAlert,
  {
    redisClientProvider = getRedisClient,
    UserModel = User,
    connection = mongoose.connection,
    adminEmailEnv = env.ADMIN_EMAIL,
    recipientOverride = null,
    mailSender = defaultSecurityMailSender,
    allowRealMailInTest = false,
    maxPerHour = MAX_EMAIL_ALERTS_PER_HOUR,
    retryDelaysMs = EMAIL_RETRY_DEFAULT_DELAYS_MS,
    maxAttempts = EMAIL_RETRY_MAX_ATTEMPTS,
    frontendBaseUrl,
  } = {},
) => {
  try {
    const alert = sanitizeSecurityAlertPayload(rawAlert);
    if (!EMAIL_ELIGIBLE_SEVERITIES.has(alert.severity)) {
      return { sent: false, skipped: true, reason: "BELOW_EMAIL_SEVERITY_THRESHOLD" };
    }

    if (
      process.env.NODE_ENV === "test" &&
      mailSender === defaultSecurityMailSender &&
      !allowRealMailInTest
    ) {
      return { sent: false, skipped: true, reason: "TEST_ENV_LIVE_SMTP_SUPPRESSED" };
    }

    const recipients = await resolveAuthorizedSecurityAlertRecipients({
      UserModel,
      connection,
      adminEmailEnv,
      recipientOverride,
    });
    if (recipients.length === 0) {
      return { sent: false, skipped: true, reason: "NO_AUTHORIZED_RECIPIENTS" };
    }

    const dedupPrefix = alert.dedupKeyPrefix || alert.incidentId || alert.alertId;
    const cooldownSeconds =
      EMAIL_ALERT_COOLDOWN_SECONDS[alert.severity] || EMAIL_ALERT_COOLDOWN_SECONDS.HIGH;

    const gate = await claimEmailCooldownAndQuota({
      dedupKeyPrefix: dedupPrefix,
      severity: alert.severity,
      cooldownSeconds,
      maxPerHour,
      redisClientProvider,
    });
    if (!gate.allowed) {
      return {
        sent: false,
        skipped: true,
        reason: gate.reason,
        authority: gate.authority,
      };
    }

    const { subject, html, text } = buildSecurityAlertEmailContent(alert, {
      frontendBaseUrl,
    });

    let lastError = null;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        await mailSender({
          to: recipients,
          subject,
          html,
          text,
        });
        return {
          sent: true,
          attempts: attempt,
          recipientCount: recipients.length,
          severity: alert.severity,
          alertId: alert.alertId,
        };
      } catch (error) {
        lastError = error;
        if (attempt < maxAttempts && isTransientMailError(error)) {
          const delay = retryDelaysMs[attempt - 1] ?? 150;
          if (delay > 0) await waitMs(delay);
          continue;
        }
        break;
      }
    }

    logger.warn("Security alert email delivery failed after retries", {
      alertId: alert.alertId,
      severity: alert.severity,
      recipientCount: recipients.length,
      message: lastError?.message,
    });
    return {
      sent: false,
      failed: true,
      error: lastError?.message || "EMAIL_DELIVERY_FAILED",
      recipientCount: recipients.length,
      alertId: alert.alertId,
    };
  } catch (error) {
    logger.warn("Security alert email dispatch suppressed unexpected error", {
      message: error?.message,
    });
    return {
      sent: false,
      failed: true,
      error: error?.message || "EMAIL_DISPATCH_ERROR",
    };
  }
};
