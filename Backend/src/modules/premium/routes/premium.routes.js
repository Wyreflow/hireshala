import express from "express";
import internshipProgramPaymentController from "../controllers/internshipProgramPayment.controller.js";
import corporateLaunchpadPaymentController from "../controllers/corporateLaunchpadPayment.controller.js";
import premiumController from "../controllers/premium.controller.js";
import premiumPaymentController from "../controllers/premiumPayment.controller.js";


import { validate } from "../../../middlewares/validate.middleware.js";
import {
  createNeedHelpSchema, premiumApplicationSchema
} from "../validations/premium.validation.js";
import { updatePersonalInformationSchema, corporateLaunchpadApplicationSchema } from "../validations/corporateLaunchpad.validation.js";
import { authMiddleware, optionalAuthMiddleware } from "../../../middlewares/auth.middleware.js";
import { requireCompletedCandidateProfile } from "../../../middlewares/requireCompletedCandidateProfile.middleware.js";
import corporateLaunchpadController from "../controllers/corporateLaunchpad.controller.js";
import { internshipProgramQuerySchema } from "../validations/internshipProgramQuery.validation.js"
import { createInternshipProgramQuery } from "../controllers/internshipProgramQuery.controller.js";
import {
  getProgramPricingController,
} from "../controllers/programPricing.controller.js";

import {
  createHelpEnquiryController,
} from "../controllers/launchpadHelpEnquiry.controller.js";

import {
  createHelpEnquirySchema,
} from "../validations/launchpadHelpEnquiry.validation.js";
import { publicEnquiryRateLimiter } from "../../../middlewares/rateLimiter.middleware.js";
import { validateCandidateCouponController } from "../controllers/candidateCoupon.controller.js";
import { validateCandidateCouponSchema } from "../../admin/coupon-management/coupon.validation.js";
import {
  getCandidateReferEarnOverviewController,
  updateCandidateReferralBankController,
  validateCandidateReferralCodeController,
} from "../../admin/refer-earn/referEarn.controller.js";
import {
  candidateUpdateBankDetailsSchema,
  validateCandidateReferralCodeSchema,
} from "../../admin/refer-earn/referEarn.validation.js";

const router = express.Router();

/*
 * --------------------------------------------------------------------------
 * Public Career Program Pricing
 * --------------------------------------------------------------------------
 */

router.get(
  "/program-pricing",
  getProgramPricingController
);

/**
 * @swagger
 * /api/v1/premium/need-help:
 *   post:
 *     summary: Submit a Premium Need Help Request
 *     description: Allows a user to submit an enquiry for the Premium Internship Program before logging in.
 *     tags:
 *       - Premium
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - fullName
 *               - email
 *               - whatsappNumber
 *               - supportSubject
 *               - querySummary
 *               - messageDescription
 *               - program
 *             properties:
 *               fullName:
 *                 type: string
 *                 example: Aman Mishra
 *               email:
 *                 type: string
 *                 format: email
 *                 example: aman@gmail.com
 *               whatsappNumber:
 *                 type: string
 *                 example: "9876543210"
 *               supportSubject:
 *                 type: string
 *                 example: Job / Internship
 *               querySummary:
 *                 type: string
 *                 example: I have a few questions about the application process.
 *               messageDescription:
 *                 type: string
 *                 example: Could you please provide more details about the eligibility criteria?
 *               program:
 *                 type: string
 *                 example: Premium Internship Program / General
 *     responses:
 *       201:
 *         description: Need help request submitted successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 statusCode:
 *                   type: integer
 *                   example: 201
 *                 message:
 *                   type: string
 *                   example: Need help request submitted successfully.
 *                 data:
 *                   type: object
 *                   properties:
 *                     ticketId:
 *                       type: string
 *                       example: "#TK-98748"
 *       400:
 *         description: Validation error.
 *       500:
 *         description: Internal server error.
 */


router.post(
  "/need-help",
  publicEnquiryRateLimiter,
  optionalAuthMiddleware,
  validate(createNeedHelpSchema),
  premiumController.createNeedHelpRequest,
);


/*                         GET PREMIUM APPLICATION                            */


/**
 * @swagger
 * /api/v1/premium/application:
 *   get:
 *     summary: Get Premium Internship Application
 *     description: >
 *       Retrieves the logged-in candidate's personal information and
 *       Premium Internship Application. If a draft exists, the complete
 *       draft application is returned. If no draft exists, application
 *       will be null and hasDraft will be false.
 *     tags:
 *       - Premium
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Premium application fetched successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 statusCode:
 *                   type: integer
 *                   example: 200
 *                 message:
 *                   type: string
 *                   example: Premium application fetched successfully.
 *                 data:
 *                   type: object
 *                   properties:
 *                     personalInformation:
 *                       type: object
 *                       properties:
 *                         firstName:
 *                           type: string
 *                           nullable: true
 *                           example: Aman
 *                         lastName:
 *                           type: string
 *                           nullable: true
 *                           example: Mishra
 *                         email:
 *                           type: string
 *                           nullable: true
 *                           example: aman@gmail.com
 *                         contactNumber:
 *                           type: string
 *                           nullable: true
 *                           example: "9876543210"
 *                         college:
 *                           type: string
 *                           nullable: true
 *                           example: ABC College
 *                         graduationYear:
 *                           type: integer
 *                           nullable: true
 *                           example: 2026
 *                         degree:
 *                           type: string
 *                           nullable: true
 *                           example: MCA
 *                         preferredLocation:
 *                           type: array
 *                           items:
 *                             type: string
 *                           example:
 *                             - Noida
 *                             - Bengaluru
 *                         resume:
 *                           type: object
 *                           nullable: true
 *                     hasDraft:
 *                       type: boolean
 *                       example: true
 *                     application:
 *                       type: object
 *                       nullable: true
 *                       properties:
 *                         candidateId:
 *                           type: string
 *                           example: 68b123456789abcdef123456
 *                         internshipProgramSelection:
 *                           type: object
 *                           nullable: true
 *                         roleReadiness:
 *                           type: object
 *                           nullable: true
 *                         declaration:
 *                           type: object
 *                           nullable: true
 *                         applicationStatus:
 *                           type: string
 *                           enum:
 *                             - DRAFT
 *                             - SUBMITTED
 *                           example: DRAFT
 *                         reviewStatus:
 *                           type: string
 *                           enum:
 *                             - UNDER_REVIEW
 *                             - ACCEPTED
 *                             - REJECTED
 *                           example: UNDER_REVIEW
 *                         submittedAt:
 *                           type: string
 *                           format: date-time
 *                           nullable: true
 *       401:
 *         description: Unauthorized. Invalid or missing access token.
 *       404:
 *         description: Candidate profile or user not found.
 *       500:
 *         description: Internal server error.
 */

router.post(
  "/application",
  authMiddleware,
  validate(premiumApplicationSchema),
  premiumController.updatePremiumApplication
);

/*
 * --------------------------------------------------------------------------
 * Internship Program Razorpay Payment
 * --------------------------------------------------------------------------
 */

router.get(
  "/internship-program/status",
  authMiddleware,
  internshipProgramPaymentController.getStatus
);

router.get(
  "/internship-program/payment/quote",
  authMiddleware,
  internshipProgramPaymentController.getQuote
);

router.post(
  "/internship-program/payment/order",
  authMiddleware,
  requireCompletedCandidateProfile,
  internshipProgramPaymentController.createOrder
);

router.post(
  "/internship-program/payment/verify",
  authMiddleware,
  internshipProgramPaymentController.verifyPayment
);

/*
 * --------------------------------------------------------------------------
 * Corporate Launchpad Razorpay Payment
 * --------------------------------------------------------------------------
 */

router.get(
  "/corporate-launchpad/payment/quote",
  authMiddleware,
  corporateLaunchpadPaymentController.getQuote
);

router.post(
  "/corporate-launchpad/payment/order",
  authMiddleware,
  requireCompletedCandidateProfile,
  corporateLaunchpadPaymentController.createOrder
);

router.post(
  "/corporate-launchpad/payment/verify",
  authMiddleware,
  corporateLaunchpadPaymentController.verifyPayment
);


/* -------------------------------------------------------------------------- */
/*                    SAVE DRAFT / SUBMIT APPLICATION                         */
/* -------------------------------------------------------------------------- */

/**
 * @swagger
 * /api/v1/premium/application:
 *   patch:
 *     summary: Save Draft or Submit Premium Internship Application
 *     description: >
 *       Creates or updates the logged-in candidate's Premium Internship
 *       Application. SAVE_DRAFT supports partial updates. SUBMIT validates
 *       all required sections before submitting the application.
 *     tags:
 *       - Premium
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
 *               - action
 *             properties:
 *               action:
 *                 type: string
 *                 enum:
 *                   - SAVE_DRAFT
 *                   - SUBMIT
 *                 example: SAVE_DRAFT
 *
 *               internshipProgramSelection:
 *                 type: object
 *                 properties:
 *                   internshipProgram:
 *                     type: string
 *                     example: PREMIUM_INTERNSHIP_PROGRAM
 *                   preferredDomain:
 *                     type: string
 *                     example: Web Development
 *                   preferredBatch:
 *                     type: string
 *                     example: JULY_2025
 *                   joiningAvailability:
 *                     type: string
 *                     example: IMMEDIATELY
 *                   preferredWorkMode:
 *                     type: string
 *                     example: REMOTE
 *
 *               roleReadiness:
 *                 type: object
 *                 properties:
 *                   skillProficiencies:
 *                     type: array
 *                     items:
 *                       type: object
 *                       properties:
 *                         skill:
 *                           type: string
 *                           example: Java
 *                         proficiency:
 *                           type: string
 *                           example: ADVANCED
 *
 *               declaration:
 *                 type: object
 *                 properties:
 *                   informationAccurate:
 *                     type: boolean
 *                     example: true
 *                   agreeToTermsAndConditions:
 *                     type: boolean
 *                     example: true
 *                   consentToPrivacyPolicy:
 *                     type: boolean
 *                     example: true
 *                   acknowledgeRefundPolicy:
 *                     type: boolean
 *                     example: true
 *
 *     responses:
 *       200:
 *         description: Application saved or submitted successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 statusCode:
 *                   type: integer
 *                   example: 200
 *                 message:
 *                   type: string
 *                   example: Premium application saved as draft successfully.
 *                 data:
 *                   type: object
 *
 *       400:
 *         description: >
 *           Invalid action, validation failed, or application has already
 *           been submitted.
 *
 *       401:
 *         description: Unauthorized. Invalid or missing access token.
 *
 *       404:
 *         description: Candidate not found.
 *
 *       500:
 *         description: Internal server error.
 */

router.patch(
  "/application",
  authMiddleware,
  validate(premiumApplicationSchema),
  premiumController.updatePremiumApplication,
);

// carier lunchpad application

/**
 * @swagger
 * /api/v1/premium/corporate-launchpad/application:
 *   get:
 *     summary: Get Corporate Launchpad application
 *     description: Fetches the logged-in candidate's personal information and Corporate Launchpad application details.
 *     tags:
 *       - Premium - Corporate Launchpad
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Corporate Launchpad application fetched successfully.
 *       401:
 *         description: Unauthorized.
 *       404:
 *         description: Candidate profile not found.
 */

router.get(
  "/corporate-launchpad/application",
  authMiddleware,
  corporateLaunchpadController.getCorporateLaunchpadApplication,
);

/**
 * @swagger
 * /api/v1/premium/corporate-launchpad/status:
 *   get:
 *     summary: Get the candidate's Corporate Launchpad status
 *     description: Returns whether the logged-in candidate has registered, the profile they chose, their enrollment status and the history of steps so far.
 *     tags:
 *       - Premium - Corporate Launchpad
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Status fetched successfully.
 *       401:
 *         description: Unauthorized.
 *       404:
 *         description: Candidate profile not found.
 */
router.get(
  "/corporate-launchpad/status",
  authMiddleware,
  corporateLaunchpadController.getCorporateLaunchpadStatus,
);

/**
 * @swagger
 * /api/v1/premium/corporate-launchpad/application/personal-information:
 *   patch:
 *     summary: Update Corporate Launchpad personal information
 *     description: Updates the candidate's personal information used in the Corporate Launchpad application.
 *     tags:
 *       - Premium - Corporate Launchpad
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               firstName:
 *                 type: string
 *                 minLength: 2
 *                 maxLength: 50
 *                 example: Aman
 *               lastName:
 *                 type: string
 *                 minLength: 2
 *                 maxLength: 50
 *                 example: Mishra
 *               email:
 *                 type: string
 *                 format: email
 *                 example: aman@example.com
 *               contactNumber:
 *                 type: string
 *                 example: "9876543210"
 *               college:
 *                 type: string
 *                 maxLength: 200
 *                 example: ABC College
 *     responses:
 *       200:
 *         description: Personal information updated successfully.
 *       400:
 *         description: Invalid request data.
 *       401:
 *         description: Unauthorized.
 *       404:
 *         description: Candidate profile not found.
 */

router.patch(
  "/corporate-launchpad/application/personal-information",
  authMiddleware,
  validate(updatePersonalInformationSchema),
  corporateLaunchpadController.updatePersonalInformation,
);

/**
 * @swagger
 * /api/v1/premium/corporate-launchpad/application:
 *   patch:
 *     summary: Save or submit Corporate Launchpad application
 *     description: Saves individual application sections as a draft or submits the completed Corporate Launchpad application.
 *     tags:
 *       - Premium - Corporate Launchpad
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             oneOf:
 *
 *               - type: object
 *                 required:
 *                   - action
 *                 properties:
 *                   action:
 *                     type: string
 *                     enum:
 *                       - SAVE_DRAFT
 *                   careerPreferences:
 *                     type: object
 *                     properties:
 *                       preferredCareerDomain:
 *                         type: string
 *                         example: Software Development
 *                       preferredJobRole:
 *                         type: string
 *                         example: Backend Engineer / SDE-1
 *                       preferredWorkLocation:
 *                         type: string
 *                         enum:
 *                           - ONSITE
 *                           - REMOTE
 *                           - HYBRID
 *                           - OPEN_TO_ALL
 *                         example: REMOTE
 *                       availabilityToJoin:
 *                         type: string
 *                         enum:
 *                           - IMMEDIATELY
 *                           - WITHIN_A_WEEK
 *                           - WITHIN_A_MONTH
 *                           - TWO_TO_THREE_MONTHS
 *                         example: IMMEDIATELY
 *                   skillsExperience:
 *                     type: object
 *                     properties:
 *                       technicalSkills:
 *                         type: array
 *                         items:
 *                           type: string
 *                         example:
 *                           - Java
 *                           - Spring Boot
 *                           - MongoDB
 *                       projects:
 *                         type: string
 *                         example: Built a job portal using Spring Boot and MongoDB.
 *                       internshipExperience:
 *                         type: string
 *                         example: Backend development internship.
 *                       linkedin:
 *                         type: string
 *                         format: uri
 *                         example: https://linkedin.com/in/username
 *                       github:
 *                         type: string
 *                         format: uri
 *                         example: https://github.com/username
 *                   declaration:
 *                     type: object
 *                     properties:
 *                       informationAccurate:
 *                         type: boolean
 *                         example: true
 *                       agreeToTermsAndConditions:
 *                         type: boolean
 *                         example: true
 *                       consentToPrivacyPolicy:
 *                         type: boolean
 *                         example: true
 *                       acknowledgeProgramPolicy:
 *                         type: boolean
 *                         example: true
 *
 *               - type: object
 *                 required:
 *                   - action
 *                 properties:
 *                   action:
 *                     type: string
 *                     enum:
 *                       - SUBMIT
 *
 *     responses:
 *       200:
 *         description: Corporate Launchpad application saved or submitted successfully.
 *       400:
 *         description: Validation failed, application incomplete, or application already submitted.
 *       401:
 *         description: Unauthorized.
 *       404:
 *         description: Candidate profile not found.
 */

router.patch(
  "/corporate-launchpad/application",
  authMiddleware,
  validate(corporateLaunchpadApplicationSchema),
  corporateLaunchpadController.updateCorporateLaunchpadApplication,
);


/**
 * @swagger
 * /api/v1/premium/internship-program/help-enquiries:
 *   post:
 *     summary: Submit a Help & Enquiry request
 *     description: Public API for submitting questions about the internship program
 *     tags: [Help & Enquiry]
 *
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *               - email
 *               - phoneNumber
 *               - whatsappNumber 
 *               - topic
 *               - question
 *             properties:
 *               name:
 *                 type: string
 *                 example: Sagarika Jaiswal
 *               email:
 *                 type: string
 *                 format: email
 *                 example: sagarika@example.com
 *               phoneNumber: 
*                  type: string
*                  example: "9876543210"
 *               topic:
 *                 type: string
 *                 description: Select a topic from the available options.
 *                 enum:
 *                   - Software Development
 *                   - Web Development
 *                   - Mobile App Development
 *                   - Data Analytics
 *                   - Artificial Intelligence / Machine Learning
 *                   - Digital Marketing
 *                   - Human Resources / Recruitment
 *                   - Graphic Design / UI/UX
 *                   - Business Development / Sales
 *                   - Finance / Accounting
 *                   - Content Writing
 *                   - Other / Need Guidance
 *                 example: Software Development
 *               question:
 *                 type: string
 *                 example: I would like to know more about the internship program.
 *           example:
 *             name: Sagarika Jaiswal
 *             email: sagarika@example.com
 *             phoneNumber: "9876543210"
 *             profile: Software Development
 *             question: I would like to know more about the internship program.
 *     responses:
 *       201:
 *         description: Query submitted successfully.
 *       400:
 *         description: Invalid request data.
 */
router.post(
  "/internship-program/help-enquiries",
  //authMiddleware,
  publicEnquiryRateLimiter,
  validate(internshipProgramQuerySchema),
  createInternshipProgramQuery,
);


/**
 * @swagger
 * /api/v1/corporate-launchpad/help-enquiries:
 *   post:
 *     summary: Submit a Help & Enquiry request
 *     description: Public API for submitting questions about program fees, deployment, eligibility, refunds, and other program details. Authentication is not required.
 *     tags: [Help & Enquiry]
 *
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - fullName
 *               - mobileNumber
 *               - email
 *               - topic
 *               - question
 *             properties:
 *               fullName:
 *                 type: string
 *                 minLength: 2
 *                 maxLength: 100
 *                 example: Kajal Kajal
 *                 description: Full name of the person submitting the enquiry
 *
 *               mobileNumber:
 *                 type: string
 *                 pattern: '^[6-9][0-9]{9}$'
 *                 example: "9876543210"
 *                 description: Valid 10-digit Indian mobile number
 *
 *               email:
 *                 type: string
 *                 format: email
 *                 maxLength: 254
 *                 example: callmemisskajal@gmail.com
 *                 description: Email address of the person submitting the enquiry
 *
 *               topic:
 *                 type: string
 *                 enum:
 *                   - REGISTRATION_FEE
 *                   - PROGRAM_FEE_AND_PAYMENT
 *                   - DEPLOYMENT_COMMITMENT
 *                   - REFUND_POLICY
 *                   - ELIGIBILITY_AND_PREFERRED_DOMAIN
 *                   - PROGRAM_DETAILS
 *                 example: PROGRAM_FEE_AND_PAYMENT
 *                 description: Topic selected from the enquiry dropdown
 *
 *               question:
 *                 type: string
 *                 minLength: 5
 *                 maxLength: 2000
 *                 example: Could you please explain the total program fee and available payment options?
 *                 description: Question or enquiry submitted by the user
 *
 *     responses:
 *       201:
 *         description: Enquiry submitted successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Your enquiry has been submitted successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: string
 *                       example: 68f000000000000000000001
 *                     fullName:
 *                       type: string
 *                       example: Kajal Kajal
 *                     email:
 *                       type: string
 *                       example: callmemisskajal@gmail.com
 *                     topic:
 *                       type: string
 *                       example: PROGRAM_FEE_AND_PAYMENT
 *                     question:
 *                       type: string
 *                       example: Could you please explain the total program fee and available payment options?
 *                     status:
 *                       type: string
 *                       example: NEW
 *                     createdAt:
 *                       type: string
 *                       format: date-time
 *
 *       400:
 *         description: Validation failed due to invalid or missing fields
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: Validation failed
 *                 errors:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       field:
 *                         type: string
 *                         example: mobileNumber
 *                       message:
 *                         type: string
 *                         example: Please enter a valid 10-digit Indian mobile number
 *
 *       500:
 *         description: Internal server error
 */
router.post(
  "/coupons/validate",
  authMiddleware,
  validate(validateCandidateCouponSchema),
  validateCandidateCouponController
);

router.post(
  "/refer-and-earn/validate",
  authMiddleware,
  validate(validateCandidateReferralCodeSchema),
  validateCandidateReferralCodeController
);

router.get(
  "/refer-and-earn/me",
  authMiddleware,
  getCandidateReferEarnOverviewController
);

router.put(
  "/refer-and-earn/me/bank",
  authMiddleware,
  validate(candidateUpdateBankDetailsSchema),
  updateCandidateReferralBankController
);

router.post(
  "/corporate-launchpad/help-enquiries",
  authMiddleware,
  publicEnquiryRateLimiter,
  validate(createHelpEnquirySchema),
  createHelpEnquiryController,
);
export default router;