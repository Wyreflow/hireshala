import { Router } from "express";
import {
   createCollegeEnquiryController , 
   getAllCollegeEnquiriesController , 
   updateCollegeEnquiryController ,
   deleteCollegeEnquiryController ,
 } from "../controllers/collegeEnquiry.controller.js";
import { validateCreateCollegeEnquiry, validateUpdateCollegeEnquiry } from "../validations/collegeEnquiry.validation.js";
import { authMiddleware } from "../../../middlewares/auth.middleware.js";
import { adminMiddleware } from "../../../middlewares/admin.middleware.js";
import { publicEnquiryRateLimiter } from "../../../middlewares/rateLimiter.middleware.js";

const router = Router();

// Public form submission for colleges and TPO/placement teams.
/**
 * @swagger
 * /api/v1/college-enquiries:
 *   post:
 *     summary: Submit a college partnership enquiry
 *     description: Allows a college, TPO, or placement team to submit partnership requirements.
 *     tags: [College Enquiry]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - collegeName
 *               - state
 *               - city
 *               - coursesOffered
 *               - collegeEmail
 *               - collegeContactNumber
 *               - tpoName
 *               - tpoEmail
 *               - tpoContactNumber
 *               - coordinatorName
 *               - coordinatorEmail
 *               - coordinatorContactNumber
 *               - studentsReadyForPlacement
 *               - studentsReadyForInternship
 *               - requirements
 *             properties:
 *               collegeName:
 *                 type: string
 *                 minLength: 2
 *                 maxLength: 200
 *                 example: Indian Institute of Technology
 *               state:
 *                 type: string
 *                 minLength: 2
 *                 maxLength: 100
 *                 example: Madhya Pradesh
 *               city:
 *                 type: string
 *                 minLength: 2
 *                 maxLength: 100
 *                 example: Bhopal
 *               coursesOffered:
 *                 type: array
 *                 minItems: 1
 *                 maxItems: 50
 *                 items:
 *                   type: string
 *                   minLength: 1
 *                   maxLength: 100
 *                 example: [B.Tech, MBA]
 *               collegeEmail:
 *                 type: string
 *                 format: email
 *                 maxLength: 254
 *                 example: info@college.edu
 *               collegeContactNumber:
 *                 type: string
 *                 pattern: '^[6-9][0-9]{9}$'
 *                 example: "9876543210"
 *               tpoName:
 *                 type: string
 *                 minLength: 2
 *                 maxLength: 150
 *                 example: Rajesh Kumar
 *               tpoEmail:
 *                 type: string
 *                 format: email
 *                 maxLength: 254
 *                 example: tpo@college.edu
 *               tpoContactNumber:
 *                 type: string
 *                 pattern: '^[6-9][0-9]{9}$'
 *                 example: "9876543210"
 *               coordinatorName:
 *                 type: string
 *                 minLength: 2
 *                 maxLength: 150
 *                 example: Anita Sharma
 *               coordinatorEmail:
 *                 type: string
 *                 format: email
 *                 maxLength: 254
 *                 example: coordinator@college.edu
 *               coordinatorContactNumber:
 *                 type: string
 *                 pattern: '^[6-9][0-9]{9}$'
 *                 example: "9876543210"
 *               studentsReadyForPlacement:
 *                 type: integer
 *                 minimum: 0
 *                 maximum: 1000000
 *                 example: 250
 *               studentsReadyForInternship:
 *                 type: integer
 *                 minimum: 0
 *                 maximum: 1000000
 *                 example: 180
 *               requirements:
 *                 type: array
 *                 minItems: 1
 *                 maxItems: 50
 *                 items:
 *                   type: string
 *                   minLength: 1
 *                   maxLength: 200
 *                 example: [Campus Placement, Internship]
 *               additionalRequirements:
 *                 type: string
 *                 maxLength: 500
 *                 example: We need a hiring drive for final-year engineering students.
 *     responses:
 *       201:
 *         description: College enquiry submitted successfully
 *       400:
 *         description: Validation failed
 */
router.post("/", publicEnquiryRateLimiter, validateCreateCollegeEnquiry, createCollegeEnquiryController);

// admin fetching enquiry lists of colleges and TPO/placement teams.
/**
 * @swagger
 * /api/v1/college-enquiries:
 *   get:
 *     summary: Fetch all college enquiries
 *     description: Allows authenticated admin users to retrieve all submitted college partnership enquiries.
 *     tags: [College Enquiry]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: College enquiries fetched successfully.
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
 *                   example: College enquiries fetched successfully.
 *                 data:
 *                   type: object
 *                   properties:
 *                     enquiries:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           _id:
 *                             type: string
 *                             example: 673a12345678901234567890
 *                           collegeName:
 *                             type: string
 *                             example: Indian Institute of Technology
 *                           state:
 *                             type: string
 *                             example: Madhya Pradesh
 *                           city:
 *                             type: string
 *                             example: Bhopal
 *                           coursesOffered:
 *                             type: array
 *                             items:
 *                               type: string
 *                             example: [B.Tech, MBA]
 *                           collegeEmail:
 *                             type: string
 *                             example: info@college.edu
 *                           collegeContactNumber:
 *                             type: string
 *                             example: "9876543210"
 *                           tpoName:
 *                             type: string
 *                             example: Rajesh Kumar
 *                           tpoEmail:
 *                             type: string
 *                             example: tpo@college.edu
 *                           tpoContactNumber:
 *                             type: string
 *                             example: "9876543210"
 *                           coordinatorName:
 *                             type: string
 *                             example: Anita Sharma
 *                           coordinatorEmail:
 *                             type: string
 *                             example: coordinator@college.edu
 *                           coordinatorContactNumber:
 *                             type: string
 *                             example: "9876543210"
 *                           studentsReadyForPlacement:
 *                             type: integer
 *                             example: 250
 *                           studentsReadyForInternship:
 *                             type: integer
 *                             example: 180
 *                           requirements:
 *                             type: array
 *                             items:
 *                               type: string
 *                             example: [Campus Placement, Internship]
 *                           additionalRequirements:
 *                             type: string
 *                             example: We need a hiring drive for final-year engineering students.
 *                           status:
 *                             type: string
 *                             enum:
 *                               - NEW
 *                               - CONTACTED
 *                               - IN_PROGRESS
 *                               - COMPLETED
 *                               - CLOSED
 *                             example: NEW
 *                           createdAt:
 *                             type: string
 *                             format: date-time
 *                           updatedAt:
 *                             type: string
 *                             format: date-time
 *                     total:
 *                       type: integer
 *                       example: 25
 *       401:
 *         description: Authentication token missing, invalid, or expired.
 *       403:
 *         description: Admin access required or account disabled.
 *       500:
 *         description: Internal server error.
 */

router.get(
  "/",
  authMiddleware,
  adminMiddleware,
  getAllCollegeEnquiriesController
);

// admin udates the status and internal notes of the college enquiry
/**
 * @swagger
 * /api/v1/college-enquiries/{id}:
 *   patch:
 *     summary: Update college enquiry status and internal notes
 *     description: Updates the status and/or internal notes of an existing college enquiry.
 *     tags: [College Enquiry]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           example: 6afa3d4db83671545a2d0f10
 *         description: MongoDB ObjectId of the college enquiry.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             minProperties: 1
 *             additionalProperties: false
 *             properties:
 *               status:
 *                 type: string
 *                 enum:
 *                   - NEW
 *                   - CONTACTED
 *                   - IN_PROGRESS
 *                   - COMPLETED
 *                   - CLOSED
 *                 example: IN_PROGRESS
 *                 description: Updated enquiry status.
 *               internalNotes:
 *                 type: string
 *                 maxLength: 2000
 *                 example: Interested in organizing an on-campus placement drive for CS and IT batch 2026.
 *                 description: Internal notes added by the admin team.
 *           examples:
 *             updateBoth:
 *               summary: Update status and internal notes
 *               value:
 *                 status: IN_PROGRESS
 *                 internalNotes: Interested in organizing an on-campus placement drive.
 *             updateStatus:
 *               summary: Update only status
 *               value:
 *                 status: CONTACTED
 *             updateNotes:
 *               summary: Update only internal notes
 *               value:
 *                 internalNotes: Follow-up scheduled for next week.
 *     responses:
 *       200:
 *         description: College enquiry updated successfully.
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
 *                   example: College enquiry updated successfully.
 *                 data:
 *                   type: object
 *                   properties:
 *                     enquiry:
 *                       type: object
 *                       properties:
 *                         _id:
 *                           type: string
 *                           example: 6afa3d4db83671545a2d0f10
 *                         collegeName:
 *                           type: string
 *                           example: Akgec
 *                         state:
 *                           type: string
 *                           example: Uttar Pradesh
 *                         city:
 *                           type: string
 *                           example: ghaziabad
 *                         coursesOffered:
 *                           type: array
 *                           items:
 *                             type: string
 *                           example: [B.Tech]
 *                         collegeEmail:
 *                           type: string
 *                           example: shrot23786@akgec.ac.in
 *                         collegeContactNumber:
 *                           type: string
 *                           example: "9876543456"
 *                         tpoName:
 *                           type: string
 *                           example: rahu
 *                         tpoEmail:
 *                           type: string
 *                           example: shrot23786@akgec.ac.in
 *                         tpoContactNumber:
 *                           type: string
 *                           example: "9876543213"
 *                         coordinatorName:
 *                           type: string
 *                           example: Anni
 *                         coordinatorEmail:
 *                           type: string
 *                           example: shrot23786@akgec.ac.in
 *                         coordinatorContactNumber:
 *                           type: string
 *                           example: "7687985467"
 *                         studentsReadyForPlacement:
 *                           type: integer
 *                           example: 300
 *                         studentsReadyForInternship:
 *                           type: integer
 *                           example: 600
 *                         requirements:
 *                           type: array
 *                           items:
 *                             type: string
 *                           example: [Campus Placement]
 *                         additionalRequirements:
 *                           type: string
 *                           example: no
 *                         status:
 *                           type: string
 *                           enum: [NEW, CONTACTED, IN_PROGRESS, COMPLETED, CLOSED]
 *                           example: IN_PROGRESS
 *                         internalNotes:
 *                           type: string
 *                           example: Interested in organizing an on-campus placement drive.
 *                         createdAt:
 *                           type: string
 *                           format: date-time
 *                         updatedAt:
 *                           type: string
 *                           format: date-time
 *       400:
 *         description: Invalid enquiry ID or request validation failed.
 *       401:
 *         description: Authentication token missing, invalid, or expired.
 *       403:
 *         description: Admin access required or account disabled.
 *       404:
 *         description: College enquiry not found.
 *       500:
 *         description: Internal server error.
 */

router.patch(
  "/:id",
  authMiddleware,
  adminMiddleware,
  validateUpdateCollegeEnquiry,
  updateCollegeEnquiryController
);

router.delete(
  "/:id",
  authMiddleware,
  adminMiddleware,
  deleteCollegeEnquiryController
);

export default router;
