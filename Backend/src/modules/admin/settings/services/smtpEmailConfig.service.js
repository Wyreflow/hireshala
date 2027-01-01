
import PlatformSettings from "../models/platformSettingsGeneral.model.js"; // adjust path
import AdminProfile from "../models/adminProfile.model.js"; // adjust path
import ApiError from "../../../../utils/apiError.util.js"; // adjust path
import env from "../../../../config/env.config.js"; // adjust path
import logger from "../../../../config/logger.config.js";
import { sendMail } from "../../../../services/email.service.js"; // adjust path

const SETTINGS_KEY = "platform_settings";

export const seedEmailSettingsFromEnv = async () => {

    const existing = await PlatformSettings.findOne({ key: SETTINGS_KEY });

    if (existing) {
        return; // already seeded — don't overwrite whatever is currently in Mongo
    }

    const result = await PlatformSettings.create({
        key: SETTINGS_KEY,
        general: {
            platformName: "HireShala",
            officialWebsite: "www.hireshala.com",
            supportEmail: "support@hireshala.com"
        },
    });

};

export const getEmailSettings = async () => {

    const smtpHost = env.SMTP_HOST || "Not configured";
    const smtpPort = env.SMTP_PORT || 587;
    const smtpSecure = env.SMTP_SECURE ? "TLS" : "NONE";

    const apiKey = env.SMTP_PASS || "";
    const isSmtpPassConfigured = Boolean(apiKey);
    const apiKeyMasked = isSmtpPassConfigured ? "••••••••••••••••" : "Not configured";

    // Sender identity — derived live from the single Admin's profile, not a stored field
    const adminProfile = await AdminProfile.findOne().populate("userId", "email");
    const senderName = adminProfile?.name || env.MAIL_FROM_NAME || "HireShala Team";
    const senderEmail = adminProfile?.userId?.email || env.MAIL_FROM_ADDRESS || "no-reply@hireshala.com";

    // The only two fields that live in Mongo — set by the test-mail action, not by env
    let settings = await PlatformSettings.findOne({ key: SETTINGS_KEY });

    if (!settings) {
        settings = await PlatformSettings.create({
            key: SETTINGS_KEY,
            general: {
                platformName: "HireShala",
                officialWebsite: "www.hireshala.com",
                supportEmail: "support@hireshala.com",
            },
        });
    }

    return {
        smtpHost,
        smtpPort,
        smtpSecure,
        smtpAuthenticated: settings.email?.smtpAuthenticated || false,
        smtpLastCheckedAt: settings.email?.smtpLastCheckedAt || null,
        senderIdentity: `${senderName} <${senderEmail}>`,
        isSmtpPassConfigured,
        apiKeyMasked,
    };

};

export const sendTestMail = async (adminEmail) => {

    if (!adminEmail) {
        throw new ApiError(400, "Admin email address is required");
    }

    try {
        const result = await sendMail({
            to: adminEmail,
            subject: "Test Email — HireShala SMTP Configuration",
            html: "<p>This is a test email confirming your SMTP relay is working correctly.</p>",
            text: "This is a test email confirming your SMTP relay is working correctly.",
        });

        const smtpLastCheckedAt = new Date();
        await PlatformSettings.findOneAndUpdate(
            { key: SETTINGS_KEY },
            {
                $set: {
                    "email.smtpAuthenticated": true,
                    "email.smtpLastCheckedAt": smtpLastCheckedAt,
                },
            },
            { upsert: true }
        );

        return {
            success: true,
            message: "Test email sent successfully",
            messageId: result?.messageId || null,
            smtpAuthenticated: true,
            smtpLastCheckedAt,
        };

    } catch (error) {

        logger.error("Failed to send SMTP test email", {
            code: error?.code || "SMTP_ERROR",
            responseCode: error?.responseCode || null,
            command: error?.command || null,
        });

        await PlatformSettings.findOneAndUpdate(
            { key: SETTINGS_KEY },
            {
                $set: {
                    "email.smtpAuthenticated": false,
                    "email.smtpLastCheckedAt": new Date(),
                },
            },
            { upsert: true }
        );

        throw new ApiError(400, "Failed to send test email. Please check your SMTP configuration.");

    }

};