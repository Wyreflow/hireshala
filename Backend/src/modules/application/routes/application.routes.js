import express from "express";
import applicationController from "../controllers/application.controller.js";
import { validate } from "../../../middlewares/validate.middleware.js";
import { authMiddleware } from "../../../middlewares/auth.middleware.js";
import {
  createApplicationSchema,
  validateCandidateApplicationsQuery,
  validateApplicationStatusBody,
  validateRecruiterApplicationStatsQuery,
  validateRecruiterApplicationsQuery,
} from "../validations/application.validation.js";
import { requireCandidate, requireRecruiter } from "../permissions/application.permissions.js";
import { requireApprovedRecruiter } from "../../recruiter/permissions/recruiter.permissions.js";
const router = express.Router();


/**
 * @swagger
 * /api/v1/applications:
 *   post:
 *     summary: Create a new application
 *     description: Candidate applies to a job or internship by creating an application. Only candidates can create applications.
 *     tags:
 *       - Candidate Applications
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               applicationType:
 *                 type: string
 *                 enum: [JOB, INTERNSHIP]
 *               jobId:
 *                 type: string
 *                 example: "65b2a1f8c1234567890abcde"
 *               internshipId:
 *                 type: string
 *                 example: "65b2a1f8c1234567890abcdf"
 *               resumeId:
 *                 type: string
 *                 example: "65b2a1f8c1234567890abcd0"
 *     responses:
 *       201:
 *         description: Application created successfully. The response includes a generated applicationCode in APP-YY-NN format; the sequence expands after 99.
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden (only candidate can create applications)
 */
router.post("/", 
  authMiddleware,
  requireCandidate,
  validate(createApplicationSchema),
  applicationController.createApplicationController);

/**
 * @swagger
 * /api/v1/applications/candidate:
 *   get:
 *     summary: Get candidate applications
 *     tags:
 *       - Candidate Applications
 *
 *     security:
 *       - bearerAuth: []
 *
 *     parameters:
 *
 *       - in: query
 *         name: type
 *         schema:
 *           type: string
 *           enum:
 *             - JOB
 *             - INTERNSHIP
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
 *
 *       200:
 *         description: Applications fetched successfully
 */
router.get(
  "/candidate",
  authMiddleware,
  requireCandidate,
  validateCandidateApplicationsQuery,
  applicationController.getCandidateApplicationsController,
);

/**
 * @swagger
 * /api/v1/applications/summary:
 *   get:
 *     summary: Get application dashboard summary
 *     tags:
 *       - Candidate Applications
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Application count summary
 *         content:
 *           application/json:
 *             example:
 *               success: true
 *               data:
 *                 totalApplications: 10
 *                 jobApplications: 5
 *                 internshipApplications: 3
 *                 managedHiringApplications: 2
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 */
router.get("/summary", authMiddleware, requireCandidate, applicationController.getApplicationSummaryController);

/**
 * @swagger
 * /api/v1/applications/candidate/{applicationId}:
 *   get:
 *     summary: Get application details
 *
 *     tags:
 *       - Candidate Applications
 *
 *     security:
 *       - bearerAuth: []
 *
 *     parameters:
 *
 *       - in: path
 *         name: applicationId
 *         required: true
 *         schema:
 *           type: string
 *
 *     responses:
 *
 *       200:
 *         description: Application details fetched
 *
 *       404:
 *         description: Application not found
 */
router.get(
  "/candidate/:applicationId",
  authMiddleware,
  requireCandidate,
  applicationController.getApplicationDetailsController,
);

router.get(
  "/:applicationId",
  authMiddleware,
  applicationController.getApplicationDetailsController,
);

router.get(
  "/candidate/profile/:applicationId",
  authMiddleware,
  requireRecruiter,
  requireApprovedRecruiter,
  applicationController.getCandidateProfileController,
);

//------------------------------------------------//
//          get recruiter application statistics  //
//------------------------------------------------//

/**
 * @swagger
 * /api/v1/applications/recruiter/stats:
 *   get:
 *     summary: Get recruiter application statistics
 *     description: Fetches aggregated metrics on applications for jobs and internships published by the logged-in recruiter.
 *     tags:
 *       - Recruiter Applications
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Recruiter application statistics fetched successfully
 *         content:
 *           application/json:
 *             example:
 *               success: true
 *               stats:
 *                 total: 25
 *                 pending: 10
 *                 shortlisted: 8
 *                 interview_scheduled: 5
 *                 rejected: 2
 *       400:
 *         description: Bad request
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden (only recruiter can access this endpoint)
 *       500:
 *         description: Internal server error
 */

router.get(
  "/recruiter/stats",
  authMiddleware,
  requireRecruiter,
  requireApprovedRecruiter,
  validateRecruiterApplicationStatsQuery,
  applicationController.getRecruiterApplicationStatsController,
);

// --------------------------------------------------- //
//         Recruiter Applications                      //
// --------------------------------------------------- //

/**
 * @swagger
 * /api/v1/applications/recruiter/applications:
 *   get:
 *     summary: Get recruiter applications
 *     description: Retrieve a paginated list of job and internship applications for posts published by the logged-in recruiter.
 *     tags:
 *       - Recruiter Applications
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: applicationType
 *         schema:
 *           type: string
 *           enum: [JOB, INTERNSHIP]
 *         description: Filter applications by JOB or INTERNSHIP
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *         description: Page number for pagination
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 10
 *         description: Number of items per page
 *     responses:
 *       200:
 *         description: Recruiter applications fetched successfully
 *         content:
 *           application/json:
 *             example:
 *               success: true
 *               applications:
 *                 - _id: "65b2a1f8c1234567890abcde"
 *                   applicationType: "JOB"
 *                   status: "PENDING"
 *                   candidateId:
 *                     firstName: "John"
 *                     lastName: "Doe"
 *                     email: "john@example.com"
 *               pagination:
 *                 page: 1
 *                 limit: 10
 *                 total: 1
 *                 totalPages: 1
 *       400:
 *         description: Bad request
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden (only recruiter can access this endpoint)
 *       500:
 *         description: Internal server error
 */
router.get(
  "/recruiter/applications",
  authMiddleware,
  requireRecruiter,
  requireApprovedRecruiter,
  validateRecruiterApplicationsQuery,
  applicationController.getRecruiterApplicationsController,
);

// --------------------------------------------------- //
//         Recruiter Shortlisted Candidates            //
// --------------------------------------------------- //
router.get(
  "/recruiter/shortlisted",
  authMiddleware,
  requireRecruiter,
  requireApprovedRecruiter,
  applicationController.getShortlistedCandidatesController,
);

// --------------------------------------------------- //
//         Recruiter Selected Candidates               //
// --------------------------------------------------- //
router.get(
  "/recruiter/selected",
  authMiddleware,
  requireRecruiter,
  requireApprovedRecruiter,
  validateRecruiterApplicationsQuery,
  applicationController.getSelectedCandidatesController,
);

// --------------------------------------------------- //
//         Update Application Status                   //
// --------------------------------------------------- //

/**
 * @swagger
 * /api/v1/applications/recruiter/applications/{id}/status:
 *   patch:
 *     summary: Update application status
 *     tags:
 *       - Recruiter Applications
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Application ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               status:
 *                 type: string
 *                 enum: [APPLIED, SHORTLISTED, INTERVIEW_SCHEDULED, SELECTED, REJECTED, WITHDRAWN]
 *                 description: New status for the application
 *               note:
 *                 type: string
 *                 description: Optional note for the application status update
 *     responses:
 *       200:
 *         description: Application status updated successfully
 *       400:
 *         description: Bad request (invalid status or missing fields)
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden (only recruiter can update application status)
 *       404:
 *         description: Application not found
 *       500:
 *         description: Internal server error
 */

router.patch(
  "/recruiter/applications/:applicationId/status",
  authMiddleware,
  requireRecruiter,
  requireApprovedRecruiter,
  validateApplicationStatusBody,
  applicationController.updateApplicationStatusController,
);


router.patch(
  "/recruiter/applications/:applicationId/shortlist",
  authMiddleware,
  requireRecruiter,
  requireApprovedRecruiter,
  applicationController.shortlistCandidateController,
);


export default router;
