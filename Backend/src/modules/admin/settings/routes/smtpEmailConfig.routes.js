import express from "express";
import { authMiddleware } from "../../../../middlewares/auth.middleware.js";
import { requireAdminModulePermission } from "../../../../middlewares/admin.middleware.js";
import {
    getEmailSettingsController,
    sendTestMailController,
} from "../controllers/smtpEmailConfig.controller.js";

const router = express.Router();
router.use(authMiddleware, requireAdminModulePermission("settings"));

/**
 * @swagger
 * components:
 *   schemas:
 *
 *     EmailSettingsResponse:
 *       type: object
 *       properties:
 *         provider:
 *           type: string
 *           description: Email service provider
 *           example: "SendGrid"
 *
 *         smtpHost:
 *           type: string
 *           description: SMTP server hostname
 *           example: "smtp.sendgrid.net"
 *
 *         smtpPort:
 *           type: integer
 *           description: SMTP server port
 *           example: 587
 *
 *         smtpSecure:
 *           type: string
 *           description: Transport security mode
 *           example: "TLS"
 *
 *         smtpAuthenticated:
 *           type: boolean
 *           description: Whether the SMTP configuration has been successfully authenticated
 *           example: true
 *
 *         smtpLastCheckedAt:
 *           type: string
 *           format: date-time
 *           nullable: true
 *           description: Last time SMTP authentication was verified
 *           example: "2026-08-22T08:30:00.000Z"
 *
 *         senderIdentity:
 *           type: string
 *           description: Default sender name and email address
 *           example: "HireShala Team <noreply@hireshala.com>"
 *
 *         isSmtpPassConfigured:
 *           type: boolean
 *           description: Whether an SMTP credential is configured on the server
 *           example: true
 *
 *         apiKeyMasked:
 *           type: string
 *           description: Masked placeholder indicating whether SMTP credentials are configured (plaintext secrets are never exposed)
 *           example: "••••••••••••••••"
 *
 *
 *     SendTestMailResponse:
 *       type: object
 *       properties:
 *         message:
 *           type: string
 *           description: Result of the test email operation
 *           example: "Test email sent successfully"
 *
 *         smtpAuthenticated:
 *           type: boolean
 *           description: Whether SMTP authentication was successful
 *           example: true
 */

/**
 * @swagger
 * /api/v1/admin/settings/email:
 *   get:
 *     summary: Fetch email & deliverability configuration (read-only)
 *     tags: [Admin Settings - Email]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Email settings fetched successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/EmailSettingsResponse'
 *       401:
 *         description: Unauthorized
 */
router.get("/",
    getEmailSettingsController
);

/**
 * @swagger
 * /api/v1/admin/settings/email/test:
 *   post:
 *     summary: Send a test email using the current SMTP configuration
 *     description: Sends a test email to the logged-in Admin's own address and updates the smtpAuthenticated status based on the result.
 *     tags: [Admin Settings - Email]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Test email sent successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SendTestMailResponse'
 *       400:
 *         description: Failed to send test email (SMTP connection/auth error)
 *       401:
 *         description: Unauthorized
 */
router.post("/test",
    sendTestMailController
);

export default router;