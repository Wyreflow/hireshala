import express from "express";

//=======================controllers=======================//
import {
  getPublicJobsController,
  getPublicJobByIdController,
  getPublicJobFiltersController,
  getPublicJobSuggestionsController,
  getSimilarPublicJobsController,
  createJobController,
  deleteJobController,
  updateJobController,
  getRecruiterPostedJobsController,
  getRecruiterPostedJobsByIdController,
  getDashboardStatsController,
} from "../controllers/job.controller.js";

//======================validations=======================//
import {
  validatePublicJobQuery,
  validateRecruiterJobQuery,
  validateJobSuggestionQuery,
  validateJobParams,
  validateUpdateJobBody,
  validateCreateJobBody,
} from "../validations/job.validation.js";
import { subscribeOpportunityEventsController } from "../events/opportunity.events.js";

//======================permissions=======================//
import { allowRecruiter , allowRecruiterOrAdmin } from "../permissions/job.permissions.js";
import { requireApprovedRecruiter } from "../../recruiter/permissions/recruiter.permissions.js";

//======================middlewares=======================//
import { authMiddleware, optionalAuthMiddleware } from "../../../middlewares/auth.middleware.js";
import { publicReadRateLimiter } from "../../../middlewares/rateLimiter.middleware.js";

const router = express.Router();

/**
 * @swagger
 * tags:
 *   name: Jobs
 *   description: Job Management APIs
 */

/**
 * @swagger
 * /api/v1/jobs:
 *   get:
 *     summary: Get public job opportunities before login
 *     tags: [Jobs]
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         description: Page number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 50
 *           default: 10
 *         description: Number of jobs per page
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *           maxLength: 100
 *         description: Search title, department, category, city, or state
 *       - in: query
 *         name: department
 *         schema:
 *           type: string
 *           maxLength: 100
 *         description: Filter by department
 *       - in: query
 *         name: category
 *         schema:
 *           type: string
 *           maxLength: 100
 *         description: Filter by category
 *       - in: query
 *         name: workMode
 *         schema:
 *           type: string
 *           enum: [REMOTE, HYBRID, WORK_FROM_OFFICE]
 *         description: Filter by work mode
 *       - in: query
 *         name: location
 *         schema:
 *           type: string
 *         description: Match a city, state, or country in the job location
 *       - in: query
 *         name: experience
 *         schema:
 *           type: string
 *         description: Match the stored experience label
 *       - in: query
 *         name: minSalary
 *         schema:
 *           type: number
 *           minimum: 0
 *         description: Minimum requested salary; matches jobs whose maxCTC reaches this value
 *       - in: query
 *         name: maxSalary
 *         schema:
 *           type: number
 *           minimum: 0
 *         description: Maximum requested salary; matches jobs whose minCTC is within this value
 *       - in: query
 *         name: sort
 *         schema:
 *           type: string
 *           enum: [newest, salary_high_to_low, salary_low_to_high, deadline, relevance]
 *         description: Sort order; relevance uses text score when search is provided
 *     responses:
 *       200:
 *         description: Job opportunities fetched successfully
 *       400:
 *         description: Validation error
 */

//=====================get public jobs=======================//
router.get("/", publicReadRateLimiter, validatePublicJobQuery, getPublicJobsController);

/**
 * @swagger
 * /api/v1/jobs/filters:
 *   get:
 *     summary: Get filter values from published jobs
 *     tags: [Jobs]
 *     responses:
 *       200:
 *         description: Public job filter options fetched successfully
 */
router.get("/filters", publicReadRateLimiter, getPublicJobFiltersController);
router.get("/events/stream", subscribeOpportunityEventsController);

/**
 * @swagger
 * /api/v1/jobs/suggestions:
 *   get:
 *     summary: Get public job search suggestions
 *     tags: [Jobs]
 *     parameters:
 *       - in: query
 *         name: q
 *         required: true
 *         schema:
 *           type: string
 *           minLength: 1
 *           maxLength: 100
 *     responses:
 *       200:
 *         description: Job suggestions fetched successfully
 *       400:
 *         description: Validation error
 */
router.get(
  "/suggestions",
  publicReadRateLimiter,
  validateJobSuggestionQuery,
  getPublicJobSuggestionsController,
);

/**
 * @swagger
 * /api/v1/jobs/{id}/similar:
 *   get:
 *     summary: Get similar published jobs
 *     tags: [Jobs]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: MongoDB job id
 *     responses:
 *       200:
 *         description: Similar jobs fetched successfully
 *       400:
 *         description: Invalid job id
 *       404:
 *         description: Public job not found
 */
router.get(
  "/:id/similar",
  publicReadRateLimiter,
  validateJobParams,
  getSimilarPublicJobsController,
);

/**
 * @swagger
 * /api/v1/jobs/recruiterPosted:
 *   get:
 *     summary: Get jobs posted by the authenticated recruiter
 *     description: Use Swagger Authorize or send an Authorization header as Bearer <JWT_TOKEN> to access this route.
 *     tags: [Jobs]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         description: Page number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 10
 *         description: Number of jobs per page
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search title, department, category, city, or state
 *       - in: query
 *         name: workMode
 *         schema:
 *           type: string
 *           enum: [REMOTE, HYBRID, WORK_FROM_OFFICE]
 *         description: Filter by work mode
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [PUBLISHED, ACTIVE, ACCEPTED, DRAFT, UNDER_REVIEW, ON_HOLD, CLOSED, EXPIRED, REJECTED, PENDING_PAYMENT]
 *         description: Filter by job status
 *     responses:
 *       200:
 *         description: Recruiter posted jobs fetched successfully
 *       401:
 *         description: Unauthorized
 */
router.get(
  "/recruiterPosted",
  authMiddleware,
  allowRecruiter,
  requireApprovedRecruiter,
  validateRecruiterJobQuery,
  getRecruiterPostedJobsController,
);

/**
 * @swagger
 * /api/v1/jobs/recruiterPosted/{id}:
 *   get:
 *     summary: Get a single job posted by the authenticated recruiter
 *     description: Use Swagger Authorize or send an Authorization header as Bearer <JWT_TOKEN> to access this route.
 *     tags: [Jobs]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: MongoDB job id
 *     responses:
 *       200:
 *         description: Recruiter posted job detail fetched successfully
 *       400:
 *         description: Invalid job id
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Job not found
 */
router.get(
  "/recruiterPosted/:id",
  authMiddleware,
  allowRecruiter,
  requireApprovedRecruiter,
  validateJobParams,
  getRecruiterPostedJobsByIdController,
);

/**
 * @swagger
 * /api/v1/jobs/recruiter/stats:
 *   get:
 *     summary: Get dashboard stats for the authenticated recruiter
 *     description: Use Swagger Authorize or send an Authorization header as Bearer <JWT_TOKEN> to access this route.
 *     tags: [Jobs]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Dashboard stats fetched successfully
 *       401:
 *         description: Unauthorized
 */
router.get(
  "/recruiter/stats",
  authMiddleware,
  allowRecruiter,
  requireApprovedRecruiter,
  getDashboardStatsController,
);

/**
 * @swagger
 * /api/v1/jobs/{id}:
 *   get:
 *     summary: Get public job opportunity detail before login
 *     tags: [Jobs]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: MongoDB job id
 *     responses:
 *       200:
 *         description: Job opportunity detail fetched successfully
 *       400:
 *         description: Invalid job id
 *       404:
 *         description: Job opportunity not found
 */

//=====================get public job by id=======================//
router.get("/:id", publicReadRateLimiter, optionalAuthMiddleware, validateJobParams, getPublicJobByIdController);

/**
 * @swagger
 * /api/v1/jobs:
 *   post:
 *     summary: Create a new job opportunity (Recruiter only)
 *     description: Use Swagger Authorize or send an Authorization header as Bearer <JWT_TOKEN> to access this route.
 *     tags: [Jobs]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           example:
 *             title: "MERN Stack Developer"
 *             employmentType: "FULL_TIME"
 *             numberOfOpenings: 5
 *             experience: "1-3 Years"
 *             category: "Software Development"
 *             department: "Engineering"
 *             location:
 *               city: "Bhopal"
 *               state: "Madhya Pradesh"
 *               country: "India"
 *             workMode: "REMOTE"
 *             aboutTheRole: "We are looking for a MERN Stack Developer."
 *             skills:
 *               - "React.js"
 *               - "Node.js"
 *               - "MongoDB"
 *             package:
 *               isNotDisclosed: false
 *               minCTC: 600000
 *               maxCTC: 1200000
 *
 *     responses:
 *       201:
 *         description: Job opportunity created successfully
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden (only recruiters can create jobs)
 */
router.post(
  "/",
  authMiddleware,
  allowRecruiter,
  requireApprovedRecruiter,
  validateCreateJobBody,
  createJobController,
);

/**
 * @swagger
 * /api/v1/jobs/{id}:
 *   patch:
 *     summary: Update an existing job opportunity
 *     description: Use Swagger Authorize or send an Authorization header as Bearer <JWT_TOKEN> to access this route.
 *     tags: [Jobs]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: MongoDB job id
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             description: Fields to update (partial)
 *     responses:
 *       200:
 *         description: Job opportunity updated successfully
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Job not found
 */
router.patch(
  "/:id",

  authMiddleware,
  allowRecruiterOrAdmin,
  requireApprovedRecruiter,
  validateJobParams,
  validateUpdateJobBody,
  updateJobController,
);

/**
 * @swagger
 * /api/v1/jobs/{id}:
 *   delete:
 *     summary: Delete a job opportunity
 *     description: Use Swagger Authorize or send an Authorization header as Bearer <JWT_TOKEN> to access this route.
 *     tags: [Jobs]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: MongoDB job id
 *     responses:
 *       200:
 *         description: Job opportunity deleted successfully
 *       400:
 *         description: Invalid job id
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Job not found
 */
router.delete(
  "/:id",

  authMiddleware,
  allowRecruiter,
  requireApprovedRecruiter,
  validateJobParams,
  deleteJobController,
);


export default router;
