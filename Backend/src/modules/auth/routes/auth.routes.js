 import express from "express";

import {
    
    sendOtpController,
    loginController,
    refreshTokenController,
    logoutController,
    forgotPasswordController,
    verifyOtp,
    verifyResetOtpController,
    resetPasswordController , 
    getMeController,
    changePasswordController,
    changeEmailController,
    updateOwnProfileController,
    googleLoginController,
    sendCandidateLoginOtpController,
    verifyCandidateLoginOtpController
} from "../controllers/auth.controller.js";
import { subscribeSessionEventsController } from "../../../utils/sessionEvents.util.js";

import {
    changePasswordSchema
} from "../validations/changepassword.validation.js";
import { validate } from "../validations/validation.middleware.js";

 
import { sendOtpSchema } from "../validations/otp.validation.js";
import { loginSchema } from "../validations/login.validation.js";
import { verifyOtpSchema } from "../validations/verifyotp.validation.js";
import { forgotPasswordSchema } from "../validations/forgotpassword.validation.js";
 
import { verifyResetOtpSchema } from "../validations/verifyresetopt.validation.js";
import { resetPasswordSchema } from "../validations/resetpassword.valdiation.js";


import { authMiddleware } from "../../../middlewares/auth.middleware.js";
import {
    loginRateLimiter,
    otpRateLimiter,
    otpVerifyRateLimiter,
    refreshTokenRateLimiter,
    googleLoginRateLimiter,
    credentialMutationRateLimiter,
} from "../../../middlewares/rateLimiter.middleware.js";
import {
    changeEmailSchema
} from "../validations/changeemail.validation.js";
import {
    updateProfileSchema
} from "../validations/updateprofile.validation.js";
import {
    googleLoginSchema
} from "../validations/google.validation.js";
import {
    sendCandidateLoginOtpSchema,
    verifyCandidateLoginOtpSchema
} from "../validations/candidateOtpLogin.validation.js";
import { OTP_PURPOSE } from "../../../constants/otp.constant.js";

const authenticateChangeEmailOtp = (req, res, next) => {
    if (
        [
            OTP_PURPOSE.CHANGE_EMAIL_CURRENT,
            OTP_PURPOSE.CHANGE_EMAIL,
        ].includes(req.body?.purpose)
    ) {
        return authMiddleware(req, res, next);
    }

    return next();
};

const router = express.Router();



/**
 * @swagger
 * tags:
 *   name: Auth
 *   description: Authentication and user management APIs
 */






/**
 * @swagger
 * /api/v1/auth/send-otp:
 *   post:
 *     summary: Send OTP
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - purpose
 *             properties:
 *               email:
 *                 type: string
 *                 example: rahul@gmail.com
 *               phone:
 *                 type: string
 *                 description: Optional alternative to email for phone OTPs (E.164 format). If both are supplied, the existing email flow is used.
 *                 example: "+919876543210"
 *               purpose:
 *                 type: string
 *                 enum:
 *                   - REGISTER
 *                   - LOGIN
 *                   - FORGOT_PASSWORD
 *                   - CHANGE_EMAIL_CURRENT
 *                   - CHANGE_EMAIL
 *                   - PHONE_VERIFICATION
 *                 example: REGISTER
 *
 *     responses:
 *       200:
 *         description: OTP sent successfully
 *
 *       400:
 *         description: Validation error
 *
 *       409:
 *         description: User already exists
 */


router.post(
    "/send-otp",
    otpRateLimiter,
    validate(sendOtpSchema),
    authenticateChangeEmailOtp,
    sendOtpController
);





/**
 * @swagger
 * /api/v1/auth/verify-otp:
 *   post:
 *     summary: Verify OTP
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - otp
 *               - purpose
 *             properties:
 *               email:
 *                 type: string
 *                 example: rahul@gmail.com
 *               phone:
 *                 type: string
 *                 description: Optional alternative to email for phone OTPs (E.164 format). Use the same identifier supplied to send-otp.
 *                 example: "+919876543210"
 *
 *               otp:
 *                 type: string
 *                 example: "123456"
 *
 *               purpose:
 *                 type: string
 *                 example: REGISTER
 *
 *     responses:
 *       200:
 *         description: OTP verified successfully
 *
 *       400:
 *         description: Invalid or expired OTP
 */


router.post(
    "/verify-otp",
    otpVerifyRateLimiter,
    validate(verifyOtpSchema),
    authenticateChangeEmailOtp,
    verifyOtp
);
/**
 * @swagger
 * /api/v1/auth/login:
 *   post:
 *     summary: Login user
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - password
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: rahul@gmail.com
 *
 *               password:
 *                 type: string
 *                 format: password
 *                 example: StrongPass123
 *
 *     responses:
 *       200:
 *         description: Login successful
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *
 *       401:
 *         description: Invalid email or password
 *
 *       403:
 *         description: Email not verified or account disabled
 *
 *       404:
 *         description: User not found
 */


router.post(
    "/login",
    loginRateLimiter,
    validate(loginSchema),
    loginController
);






/**
 * @swagger
 * /api/v1/auth/refresh-token:
 *   post:
 *     summary: Refresh access token
 *     description: Generate new access token using refresh token
 *     tags: [Auth]
 *
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *
 *             required:
 *               - refreshToken
 *
 *             properties:
 *               refreshToken:
 *                 type: string
 *                 example: eyJhbGciOiJIUzI1NiIsInR5cCI6...
 *
 *
 *     responses:
 *
 *       200:
 *         description: Token refreshed successfully
 *         content:
 *           application/json:
 *             example:
 *               success: true
 *               message: Token refreshed successfully
 *
 *
 *       400:
 *         description: Refresh token required
 *
 *
 *       401:
 *         description: Invalid or expired refresh token
 *
 *
 *       404:
 *         description: User not found
 */


router.post(
    "/refresh-token",
    refreshTokenRateLimiter,
    refreshTokenController
);







/**
 * @swagger
 * /api/v1/auth/logout:
 *   post:
 *     summary: Logout user
 *     description: Clears refresh token and logs out authenticated user
 *     tags: [Auth]
 *
 *     security:
 *       - bearerAuth: []
 *
 *
 *     responses:
 *
 *       200:
 *         description: Logout successful
 *         content:
 *           application/json:
 *             example:
 *               success: true
 *               message: Logout successful
 *
 *
 *       401:
 *         description: Unauthorized user
 */


router.post(
    "/logout",
    authMiddleware,
    logoutController
);

/**
 * @swagger
 * /api/v1/auth/forgot-password:
 *   post:
 *     summary: Forgot password request
 *     description: Sends password reset OTP to registered email
 *     tags: [Auth]
 *
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *
 *             required:
 *               - email
 *
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: rahul@gmail.com
 *
 *
 *     responses:
 *
 *       200:
 *         description: Password reset OTP sent successfully
 *
 *       400:
 *         description: Validation error
 *
 *       404:
 *         description: User not found
 *
 *       500:
 *         description: Internal server error
 */


router.post(
    "/forgot-password",
    otpRateLimiter,
    validate(forgotPasswordSchema),
    forgotPasswordController
);








/**
 * @swagger
 * /api/v1/auth/verify-reset-otp:
 *   post:
 *     summary: Verify reset password OTP
 *     description: Verify OTP before allowing password reset
 *     tags: [Auth]
 *
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *
 *             required:
 *               - email
 *               - otp
 *
 *             properties:
 *
 *               email:
 *                 type: string
 *                 format: email
 *                 example: rahul@gmail.com
 *
 *               otp:
 *                 type: string
 *                 example: "123456"
 *
 *
 *     responses:
 *
 *       200:
 *         description: OTP verified successfully
 *
 *       400:
 *         description: Invalid or expired OTP
 *
 *       404:
 *         description: OTP not found
 */


router.post(
    "/verify-reset-otp",
    otpVerifyRateLimiter,
    validate(verifyResetOtpSchema),
    verifyResetOtpController
);









/**
 * @swagger
 * /api/v1/auth/reset-password:
 *   post:
 *     summary: Reset password
 *     description: Reset password after successful OTP verification
 *     tags: [Auth]
 *
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *
 *             required:
 *               - email
 *               - newPassword
 *               - confirmPassword
 *
 *             properties:
 *
 *               email:
 *                 type: string
 *                 format: email
 *                 example: rahul@gmail.com
 *
 *               newPassword:
 *                 type: string
 *                 format: password
 *                 example: NewStrongPass123
 *
 *               confirmPassword:
 *                 type: string
 *                 format: password
 *                 example: NewStrongPass123
 *
 *
 *     responses:
 *
 *       200:
 *         description: Password reset successfully
 *         content:
 *           application/json:
 *             example:
 *               success: true
 *               message: Password reset successfully
 *
 *
 *       400:
 *         description: Validation error or OTP verification required
 *
 *
 *       404:
 *         description: User not found
 *
 *
 *       500:
 *         description: Internal server error
 */


router.post(
    "/reset-password",
    otpVerifyRateLimiter,
    validate(resetPasswordSchema),
    resetPasswordController
);
/**
 * @swagger
 * /api/v1/auth/me:
 *   get:
 *     summary: Get current logged-in user
 *     description: Fetch profile details of the authenticated user using access token
 *     tags: [Auth]
 *
 *     security:
 *       - bearerAuth: []
 *
 *     responses:
 *
 *       200:
 *         description: User profile fetched successfully
 *         content:
 *           application/json:
 *             example:
 *               success: true
 *               message: User profile fetched successfully
 *               data:
 *                 id: 665a123456789
 *                 email: rahul@gmail.com
 *                 role: candidate
 *                 isEmailVerified: true
 *                 isActive: true
 *                 createdAt: 2026-07-22T10:30:00.000Z
 *
 *
 *       401:
 *         description: Unauthorized user or invalid token
 *
 *
 *       404:
 *         description: User not found
 *
 *
 *       500:
 *         description: Internal server error
 */


router.get(
    "/me",
    authMiddleware,
    getMeController
);

router.patch(
    "/me",
    authMiddleware,
    validate(updateProfileSchema),
    updateOwnProfileController
);

/**
 * @swagger
 * /api/v1/auth/change-password:
 *   patch:
 *     summary: Change password
 *     description: Change password for authenticated user
 *     tags: [Auth]
 *
 *     security:
 *       - bearerAuth: []
 *
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - currentPassword
 *               - newPassword
 *               - confirmPassword
 *
 *             properties:
 *
 *               currentPassword:
 *                 type: string
 *                 format: password
 *                 example: OldPassword123
 *
 *               newPassword:
 *                 type: string
 *                 format: password
 *                 example: NewPassword123
 *
 *               confirmPassword:
 *                 type: string
 *                 format: password
 *                 example: NewPassword123
 *
 *
 *     responses:
 *
 *       200:
 *         description: Password changed successfully
 *
 *       401:
 *         description: Current password incorrect
 *
 *       404:
 *         description: User not found
 *
 *       500:
 *         description: Internal server error
 */


router.patch(
    "/change-password",
    authMiddleware,
    credentialMutationRateLimiter,
    validate(changePasswordSchema),
    changePasswordController
);
/**
 * @swagger
 * /api/v1/auth/change-email:
 *   patch:
 *     summary: Change user email
 *     description: Update email after verifying OTPs for the current and new email addresses
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - newEmail
 *             properties:
 *               newEmail:
 *                 type: string
 *                 format: email
 *                 example: newemail@gmail.com
 *
 *     responses:
 *       200:
 *         description: Email updated successfully
 *
 *       400:
 *         description: Validation error
 *
 *       409:
 *         description: Email already registered
 *
 *       401:
 *         description: Unauthorized
 *
 *       404:
 *         description: User not found
 */


router.patch(
    "/change-email",
    authMiddleware,
    credentialMutationRateLimiter,
    validate(changeEmailSchema),
    changeEmailController
);
/**
 * @swagger
 * /api/v1/auth/google:
 *   post:
 *     summary: Login or signup using Google
 *     description: Authenticate user using Google OAuth ID token. If user does not exist, a new account is created.
 *     tags: [Auth]
 *
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *
 *             required:
 *               - token
 *
 *             properties:
 *
 *               token:
 *                 type: string
 *                 example: "google_id_token_here"
 *
 *
 *     responses:
 *
 *       200:
 *         description: Google authentication successful
 *         content:
 *           application/json:
 *             example:
 *               success: true
 *               message: Google login successful
 *               data:
 *                 user:
 *                   id: "64f123abc456"
 *                   email: "user@gmail.com"
 *                   role: "student"
 *                   provider: "GOOGLE"
 *                 accessToken: "jwt_access_token"
 *                 refreshToken: "jwt_refresh_token"
 *
 *
 *       400:
 *         description: Invalid Google token
 *
 *
 *       500:
 *         description: Internal server error
 */


router.post(
    "/google",
    googleLoginRateLimiter,
    validate(googleLoginSchema),
    googleLoginController
);

router.post(
    "/candidate/login-otp/send",
    otpRateLimiter,
    validate(sendCandidateLoginOtpSchema),
    sendCandidateLoginOtpController
);

router.post(
    "/candidate/login-otp/verify",
    otpVerifyRateLimiter,
    validate(verifyCandidateLoginOtpSchema),
    verifyCandidateLoginOtpController
);

router.get("/session-events", subscribeSessionEventsController);

export default router;
