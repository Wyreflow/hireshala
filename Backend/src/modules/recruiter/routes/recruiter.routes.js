 import { Router } from "express";

import {
  signupRecruiter,
  getProfile,
  updateProfile,
  createTicket,
  getTickets,
  getTicket,
  getTicketStats,
  getDashboardStats,
  getPlans,
  getQuota,
} from "../controllers/recruiter.controller.js";

import {
  getPaymentQuoteController,
  createPaymentOrderController,
  verifyPaymentController,
} from "../controllers/recruiterPayment.controller.js";

import {
  recruiterSignupSchema,
} from "../validations/signup.valdiation.js";

import {
  updateRecruiterProfileSchema,
} from "../validations/profile.validation.js";

import {
  createTicketSchema,
  validateRecruiterTicketsQuery,
} from "../validations/ticket.validation.js";

import { validate } from "../../../middlewares/validate.middleware.js";
import { authMiddleware } from "../../../middlewares/auth.middleware.js";
import { signupRateLimiter } from "../../../middlewares/rateLimiter.middleware.js";
import { requireRecruiter, requireApprovedRecruiter } from "../permissions/recruiter.permissions.js";
import {
  validateCreateCompany,
  validateUpdateCompany,
} from "../../company/validations/company.validation.js";
import {
  getMyCompanyController,
  createCompanyController,
  updateMyCompanyController,
} from "../../company/controllers/company.controller.js";
import {
  getShortlistedCandidatesController,
  getSelectedCandidatesController,
} from "../../application/controllers/application.controller.js";

const router = Router();

/**
 * @swagger
 * tags:
 *   name: Recruiter
 *   description: Recruiter management APIs
 */

/**
 * @swagger
 * components:
 *   schemas:
 *
 *     RecruiterSignupRequest:
 *       type: object
 *       required:
 *         - firstName
 *         - lastName
 *         - companyName
 *         - email
 *         - password
 *         - confirmPassword
 *       properties:
 *         firstName:
 *           type: string
 *           example: Naman
 *
 *         lastName:
 *           type: string
 *           example: Chourey
 *
 *         companyName:
 *           type: string
 *           example: HireShala
 *
 *         email:
 *           type: string
 *           format: email
 *           example: hr@hireshala.com
 *
 *         password:
 *           type: string
 *           format: password
 *           example: Password@123
 *
 *         confirmPassword:
 *           type: string
 *           format: password
 *           example: Password@123
 *
 *
 *     UpdateRecruiterProfileRequest:
 *       type: object
 *       properties:
 *
 *         personalEmail:
 *           type: string
 *           format: email
 *           example: naman@gmail.com
 *
 *         contactNumber:
 *           type: string
 *           example: "9876543210"
 *
 *         whatsappNumber:
 *           type: string
 *           example: "9876543210"
 *
 *         linkedinUrl:
 *           type: string
 *           format: uri
 *           example: https://www.linkedin.com/in/naman-chourey
 *
 *         designation:
 *           type: string
 *           example: HR Manager
 *
 *         employeeId:
 *           type: string
 *           example: EMP-1024
 *
 *         joiningDate:
 *           type: string
 *           format: date
 *           example: 2026-07-07
 *
 *         accountType:
 *           type: string
 *           enum:
 *             - corporate
 *             - individual
 *           example: corporate
 *
 *         industry:
 *           type: string
 *           example: Information Technology
 *
 *         companySize:
 *           type: string
 *           example: 51-200
 *
 *         website:
 *           type: string
 *           format: uri
 *           example: https://hireshala.com
 *
 *         location:
 *           type: string
 *           example: Bhopal, Madhya Pradesh
 *
 *         enquiryDate:
 *           type: string
 *           format: date
 *           example: 2026-08-22
 *
 *
 *     CreateTicketRequest:
 *       type: object
 *       required:
 *         - category
 *         - subject
 *         - description
 *       properties:
 *
 *         category:
 *           type: string
 *           enum:
 *             - JOB_POSTING
 *             - CANDIDATE_SCREENING
 *             - PROFILE_VERIFICATION
 *             - OTHER
 *           example: JOB_POSTING
 *
 *         subject:
 *           type: string
 *           example: Unable to post job
 *
 *         description:
 *           type: string
 *           example: Facing issue while creating job post
 *
 *
 *     TicketResponse:
 *       type: object
 *       properties:
 *
 *         ticketNumber:
 *           type: string
 *           example: TKT-9204
 *
 *         category:
 *           type: string
 *           example: JOB_POSTING
 *
 *         subject:
 *           type: string
 *           example: Unable to post job
 *
 *         status:
 *           type: string
 *           enum:
 *             - OPEN
 *             - PENDING
 *             - RESOLVED
 *             - CLOSED
 */


/**
 * @swagger
 * /api/v1/recruiter/signup:
 *   post:
 *     summary: Register new recruiter
 *     tags:
 *       - Recruiter
 *
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/RecruiterSignupRequest'
 *
 *     responses:
 *       201:
 *         description: Recruiter registered successfully
 *
 *       400:
 *         description: Validation error
 *
 *       409:
 *         description: Email already exists
 */

router.post(
  "/signup",
  signupRateLimiter,
  validate(recruiterSignupSchema),
  signupRecruiter
);


/**
 * @swagger
 * /api/v1/recruiter/profile:
 *   get:
 *     summary: Get recruiter profile
 *     tags:
 *       - Recruiter
 *
 *     security:
 *       - bearerAuth: []
 *
 *     responses:
 *       200:
 *         description: Profile fetched successfully
 *
 *       401:
 *         description: Unauthorized
 */

router.get(
  "/profile",
  authMiddleware,
  requireRecruiter,
  getProfile
);


/**
 * @swagger
 * /api/v1/recruiter/profile:
 *   patch:
 *     summary: Update recruiter profile
 *     tags:
 *       - Recruiter
 *
 *     security:
 *       - bearerAuth: []
 *
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdateRecruiterProfileRequest'
 *
 *     responses:
 *       200:
 *         description: Profile updated successfully
 *
 *       400:
 *         description: Validation failed
 *
 *       401:
 *         description: Unauthorized
 *
 *       404:
 *         description: Recruiter not found
 */

router.patch(
  "/profile",
  authMiddleware,
  requireRecruiter,
  validate(updateRecruiterProfileSchema),
  updateProfile
);


/**
 * @swagger
 * /api/v1/recruiter/dashboard/stats:
 *   get:
 *     summary: Get recruiter dashboard statistics
 *     tags:
 *       - Recruiter Dashboard
 *
 *     security:
 *       - bearerAuth: []
 *
 *     responses:
 *       200:
 *         description: Recruiter dashboard statistics fetched successfully
 *
 *       401:
 *         description: Unauthorized
 */

router.get(
  "/dashboard/stats",
  authMiddleware,
  requireRecruiter,
  requireApprovedRecruiter,
  getDashboardStats
);

router.get(
  "/plans",
  authMiddleware,
  requireRecruiter,
  getPlans
);

router.get(
  "/quota",
  authMiddleware,
  requireRecruiter,
  getQuota
);

router.get(
  "/payment/quote",
  authMiddleware,
  requireRecruiter,
  requireApprovedRecruiter,
  getPaymentQuoteController
);

router.post(
  "/payment/order",
  authMiddleware,
  requireRecruiter,
  requireApprovedRecruiter,
  createPaymentOrderController
);

router.post(
  "/payment/verify",
  authMiddleware,
  requireRecruiter,
  requireApprovedRecruiter,
  verifyPaymentController
);

router.get(
  "/company-info",
  authMiddleware,
  requireRecruiter,
  getMyCompanyController
);

router.post(
  "/company-info",
  authMiddleware,
  requireRecruiter,
  validateCreateCompany,
  createCompanyController
);

router.patch(
  "/company-info",
  authMiddleware,
  requireRecruiter,
  validateUpdateCompany,
  updateMyCompanyController
);

router.get(
  "/shortlisted",
  authMiddleware,
  requireRecruiter,
  requireApprovedRecruiter,
  getShortlistedCandidatesController
);

router.get(
  "/selected",
  authMiddleware,
  requireRecruiter,
  requireApprovedRecruiter,
  getSelectedCandidatesController
);







/**
 * @swagger
 * /api/v1/recruiter/tickets:
 *   post:
 *     summary: Create recruiter support ticket
 *     tags:
 *       - Recruiter Tickets
 *
 *     security:
 *       - bearerAuth: []
 *
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateTicketRequest'
 *
 *     responses:
 *       201:
 *         description: Ticket created successfully
 *
 *       400:
 *         description: Validation failed
 *
 *       401:
 *         description: Unauthorized
 */

router.post(
  "/tickets",
  authMiddleware,
  requireRecruiter,
  validate(createTicketSchema),
  createTicket
);


/**
 * @swagger
 * /api/v1/recruiter/tickets:
 *   get:
 *     summary: Get recruiter tickets
 *     tags:
 *       - Recruiter Tickets
 *
 *     security:
 *       - bearerAuth: []
 *
 *     parameters:
 *
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         example: TKT-9204
 *
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum:
 *             - OPEN
 *             - PENDING
 *             - RESOLVED
 *             - CLOSED
 *
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           example: 1
 *
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           example: 10
 *
 *     responses:
 *       200:
 *         description: Tickets fetched successfully
 *
 *       401:
 *         description: Unauthorized
 */

router.get(
  "/tickets",
  authMiddleware,
  requireRecruiter,
  validateRecruiterTicketsQuery,
  getTickets
);


/**
 * @swagger
 * /api/v1/recruiter/tickets/stats:
 *   get:
 *     summary: Get recruiter ticket statistics
 *     tags:
 *       - Recruiter Tickets
 *
 *     security:
 *       - bearerAuth: []
 *
 *     responses:
 *       200:
 *         description: Ticket statistics fetched successfully
 *
 *       401:
 *         description: Unauthorized
 */

router.get(
  "/tickets/stats",
  authMiddleware,
  requireRecruiter,
  getTicketStats
);


/**
 * @swagger
 * /api/v1/recruiter/tickets/{ticketNumber}:
 *   get:
 *     summary: Get recruiter ticket by ticket number
 *     tags:
 *       - Recruiter Tickets
 *
 *     security:
 *       - bearerAuth: []
 *
 *     parameters:
 *       - in: path
 *         name: ticketNumber
 *         required: true
 *         schema:
 *           type: string
 *         example: TKT-657237-620
 *
 *     responses:
 *       200:
 *         description: Ticket fetched successfully
 *
 *       401:
 *         description: Unauthorized
 *
 *       404:
 *         description: Ticket not found
 */

router.get(
  "/tickets/:ticketNumber",
  authMiddleware,
  requireRecruiter,
  getTicket
);

export default router;