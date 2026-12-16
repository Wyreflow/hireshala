import express from "express";
import managedPaymentController from "../controllers/managed-payment.controller.js";
import { authMiddleware } from "../../../middlewares/auth.middleware.js";
import { requireCompletedCandidateProfile } from "../../../middlewares/requireCompletedCandidateProfile.middleware.js";
import { requireCandidate } from "../../application/permissions/application.permissions.js";

const router = express.Router();

/**
 * @swagger
 * tags:
 *   name: Managed Opportunity Payments
 *   description: Application fee payment (Razorpay) for Managed by Hireshala jobs and internships
 */

router.use(authMiddleware, requireCandidate);

/**
 * @swagger
 * /api/v1/managed-opportunities/payment/quote:
 *   get:
 *     summary: Get the application fee for a managed opportunity
 *     tags: [Managed Opportunity Payments]
 *     parameters:
 *       - in: query
 *         name: opportunityType
 *         required: true
 *         schema: { type: string, enum: [JOB, INTERNSHIP] }
 *       - in: query
 *         name: opportunityId
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Quote returned (paymentRequired, amount, currency, alreadyPaid, alreadyApplied)
 */
router.get("/quote", managedPaymentController.getQuote);

/**
 * @swagger
 * /api/v1/managed-opportunities/payment/order:
 *   post:
 *     summary: Create a Razorpay order for a managed opportunity application
 *     tags: [Managed Opportunity Payments]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [opportunityType, opportunityId]
 *             properties:
 *               opportunityType: { type: string, enum: [JOB, INTERNSHIP] }
 *               opportunityId: { type: string }
 *     responses:
 *       201:
 *         description: Order created (id, amount in paise, currency)
 */
router.post("/order", requireCompletedCandidateProfile, managedPaymentController.createOrder);

/**
 * @swagger
 * /api/v1/managed-opportunities/payment/verify:
 *   post:
 *     summary: Verify the Razorpay payment signature
 *     tags: [Managed Opportunity Payments]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [razorpay_order_id, razorpay_payment_id, razorpay_signature]
 *             properties:
 *               razorpay_order_id: { type: string }
 *               razorpay_payment_id: { type: string }
 *               razorpay_signature: { type: string }
 *     responses:
 *       200:
 *         description: Payment verified
 */
router.post("/verify", managedPaymentController.verifyPayment);

export default router;