import express from "express";
import careerGuidanceController from "../controllers/career-guidance.controller.js";
import { authMiddleware } from "../../../middlewares/auth.middleware.js";
import { requireCompletedCandidateProfile } from "../../../middlewares/requireCompletedCandidateProfile.middleware.js";
import { requireAdminModulePermission } from "../../../middlewares/admin.middleware.js";
import { requireGuidanceCandidate } from "../permissions/career-guidance.permissions.js";
import {
  validateBookingStatus,
  validateConsultationId,
  validateCreateConsultation,
  validatePaymentOrder,
  validatePaymentVerification,
  validateCreateTicket,
} from "../validations/career-guidance.validation.js";

const router = express.Router();

/**
 * @swagger
 * tags:
 *   name: Career Guidance
 *   description: Career Guidance APIs
 */


/**
 * @swagger
 * /api/v1/career-guidance/consultation-details:
 *   post:
 *     summary: Create consultation details
 *     tags: [Career Guidance]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               fullName:
 *                 type: string
 *               mobileNumber:
 *                 type: string
 *               emailAddress:
 *                 type: string
 *               goalsAndChallenges:
 *                 type: string
 *     responses:
 *       201:
 *         description: Consultation created successfully
 */
router.post(
  "/consultation-details",
  authMiddleware,
  requireGuidanceCandidate,
  requireCompletedCandidateProfile,
  validateCreateConsultation,
  careerGuidanceController.createConsultationDetails
);


/**
 * @swagger
 * /api/v1/career-guidance/consultation-details/{id}:
 *   get:
 *     summary: Get consultation details by ID
 *     tags: [Career Guidance]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Consultation details fetched successfully
 */
router.get(
  "/consultation-details/:id",
  authMiddleware,
  requireGuidanceCandidate,
  validateConsultationId,
  careerGuidanceController.getConsultationDetailsById
);


/**
 * @swagger
 * /api/v1/career-guidance/plans:
 *   get:
 *     summary: Get career guidance plans
 *     tags: [Career Guidance]
 *     responses:
 *       200:
 *         description: Plans fetched successfully
 */
router.get(
  "/plans",
  careerGuidanceController.getCareerGuidancePlans
);


/**
 * @swagger
 * /api/v1/career-guidance/payment/order:
 *   post:
 *     summary: Create Razorpay payment order
 *     tags: [Career Guidance]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               consultationId:
 *                 type: string
 *               planId:
 *                 type: string
 *     responses:
 *       200:
 *         description: Payment order created successfully
 */
router.post(
  "/payment/order",
  authMiddleware,
  requireGuidanceCandidate,
  requireCompletedCandidateProfile,
  validatePaymentOrder,
  careerGuidanceController.createPaymentOrder
);


/**
 * @swagger
 * /api/v1/career-guidance/payment/verify:
 *   post:
 *     summary: Verify Razorpay payment
 *     tags: [Career Guidance]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               consultationId:
 *                 type: string
 *               razorpay_order_id:
 *                 type: string
 *               razorpay_payment_id:
 *                 type: string
 *               razorpay_signature:
 *                 type: string
 *     responses:
 *       200:
 *         description: Payment verified successfully
 */
router.post(
  "/payment/verify",
  authMiddleware,
  requireGuidanceCandidate,
  validatePaymentVerification,
  careerGuidanceController.verifyPayment
);


/**
 * @swagger
 * /api/v1/career-guidance/booking-status/{consultationId}:
 *   get:
 *     summary: Get booking status
 *     tags: [Career Guidance]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: consultationId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Booking status fetched successfully
 */
router.get(
  "/booking-status/:consultationId",
  authMiddleware,
  requireGuidanceCandidate,
  validateConsultationId,
  careerGuidanceController.getBookingStatus
);


/**
 * @swagger
 * /api/v1/career-guidance/booking-timeline/{consultationId}:
 *   get:
 *     summary: Get booking timeline
 *     tags: [Career Guidance]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: consultationId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Booking timeline fetched successfully
 */
router.get(
  "/my-booking",
  authMiddleware,
  requireGuidanceCandidate,
  careerGuidanceController.getMyBooking
);

router.get(
  "/dashboard-data",
  authMiddleware,
  requireGuidanceCandidate,
  careerGuidanceController.getCandidateDashboardData
);

router.post(
  "/tickets",
  authMiddleware,
  requireGuidanceCandidate,
  validateCreateTicket,
  careerGuidanceController.createTicket
);


router.get(
  "/booking-timeline/:consultationId",
  authMiddleware,
  requireGuidanceCandidate,
  validateConsultationId,
  careerGuidanceController.getBookingTimeline
);


/**
 * @swagger
 * /api/v1/career-guidance/booking-status/{consultationId}:
 *   patch:
 *     summary: Update booking status
 *     tags: [Career Guidance]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: consultationId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               bookingStatus:
 *                 type: string
 *     responses:
 *       200:
 *         description: Booking status updated successfully
 */
router.patch(
  "/booking-status/:consultationId",
  authMiddleware,
  requireAdminModulePermission("career-guidance"),
  validateConsultationId,
  validateBookingStatus,
  careerGuidanceController.updateBookingStatus
);


/**
 * @swagger
 * /api/v1/career-guidance/dashboard/statistics:
 *   get:
 *     summary: Get dashboard statistics
 *     tags: [Career Guidance]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Dashboard statistics fetched successfully
 */
router.get(
  "/dashboard/statistics",
  authMiddleware,
  requireAdminModulePermission("career-guidance"),
  careerGuidanceController.getDashboardStatistics
);


export default router;
