import { Router } from "express";
import candidateManagementController from "../controllers/candidate-management.controller.js";
import { authMiddleware } from "../../../../middlewares/auth.middleware.js";
import { adminMiddleware } from "../../../../middlewares/admin.middleware.js";
import { requireExportCsvPermission } from "../../../../middlewares/sub-admin-access.middleware.js";
import {
  validateCandidateStatsQuery,
  validateCandidateStudentsQuery,
  validateCandidateStudentsExportQuery,
  validateCandidateFeedbackQuery,
  validateUpdateStudentParams,
  validateUpdateStudentBody,
  validateUpdateCandidateFeedbackBody,
} from "../validations/candidate-management.validation.js";


const router = Router();



/**
 * @swagger
 * tags:
 *   name: Candidate Management
 *   description: Admin APIs for candidate management
 */

/**
 * @swagger
 * /api/v1/admin/candidate-management/account-status/stats:
 *   get:
 *     summary: Get account statistics
 *     description: Returns candidate account statistics based on the selected period. New candidates always represent candidates registered today.
 *     tags:
 *       - Candidate Management
 *     parameters:
 *       - in: query
 *         name: period
 *         schema:
 *           type: string
 *           enum:
 *             - today
 *             - yesterday
 *             - this_week
 *             - this_month
 *             - this_year
 *             - custom
 *             - all
 *           default: today
 *         description: Date period for account statistics.
 *       - in: query
 *         name: startDate
 *         schema:
 *           type: string
 *           format: date
 *         description: Start date. Required when period is custom.
 *         example: 2026-08-01
 *       - in: query
 *         name: endDate
 *         schema:
 *           type: string
 *           format: date
 *         description: End date. Required when period is custom.
 *         example: 2026-08-31
 *     responses:
 *       200:
 *         description: Account statistics fetched successfully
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
 *                   example: Account statistics fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     totalAccounts:
 *                       type: integer
 *                       example: 150
 *                     internshipProgram:
 *                       type: integer
 *                       example: 45
 *                     corporateLaunchpad:
 *                       type: integer
 *                       example: 30
 *                     careerGuidance:
 *                       type: integer
 *                       example: 20
 *                     completeProfile:
 *                       type: integer
 *                       example: 100
 *                     incompleteProfile:
 *                       type: integer
 *                       example: 50
 *                     newCandidates:
 *                       type: integer
 *                       example: 8
 *       400:
 *         description: Invalid date range
 *       500:
 *         description: Internal server error
 */
router.get(
  "/account-status/stats",
  validateCandidateStatsQuery,
  candidateManagementController.getAccountStats,
);

/**
 * @swagger
 * /api/v1/admin/candidate-management/analytics:
 *   get:
 *     summary: Get candidate analytics and distribution metrics
 *     description: Returns aggregated candidate distribution metrics (monthly registrations, degrees, states, completion).
 *     tags:
 *       - Candidate Management
 *     responses:
 *       200:
 *         description: Student analytics fetched successfully
 *       500:
 *         description: Internal server error
 */
router.get(
  "/analytics",
  validateCandidateStatsQuery,
  candidateManagementController.getStudentAnalytics,
);

/**
 * @swagger
 * /api/v1/admin/candidate-management/students:
 *   get:
 *     summary: Get students
 *     description: Returns a paginated list of students with search, date, program and profile filters.
 *     tags:
 *       - Candidate Management
 *     parameters:
 *       - in: query
 *         name: period
 *         schema:
 *           type: string
 *           enum:
 *             - today
 *             - yesterday
 *             - this_week
 *             - this_month
 *             - this_year
 *             - custom
 *             - all
 *           default: today
 *       - in: query
 *         name: startDate
 *         schema:
 *           type: string
 *           format: date
 *         example: 2026-08-01
 *       - in: query
 *         name: endDate
 *         schema:
 *           type: string
 *           format: date
 *         example: 2026-08-31
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search by unique ID, first name or last name.
 *         example: AMN12345
 *       - in: query
 *         name: gender
 *         schema:
 *           type: string
 *         example: Male
 *       - in: query
 *         name: passingYear
 *         schema:
 *           type: integer
 *         example: 2026
 *       - in: query
 *         name: lookingFor
 *         schema:
 *           type: string
 *         description: Preferred job type.
 *         example: Job
 *       - in: query
 *         name: profileStatus
 *         schema:
 *           type: string
 *           enum:
 *             - complete
 *             - incomplete
 *         example: complete
 *       - in: query
 *         name: program
 *         schema:
 *           type: string
 *           enum:
 *             - internship
 *             - corporate_launchpad
 *             - career_guidance
 *         example: internship
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         example: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 1000
 *           default: 10
 *         example: 10
 *     responses:
 *       200:
 *         description: Students fetched successfully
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
 *                   example: Students fetched successfully
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       candidateId:
 *                         type: string
 *                         example: 66c123abc456def789012345
 *                       uniqueId:
 *                         type: string
 *                         example: HSCAND00001
 *                       firstName:
 *                         type: string
 *                         example: Aman
 *                       lastName:
 *                         type: string
 *                         example: Mishra
 *                       email:
 *                         type: string
 *                         example: aman@example.com
 *                       gender:
 *                         type: string
 *                         example: Male
 *                       contactNumber:
 *                         type: string
 *                         example: "9876543210"
 *                       tenthPercentage:
 *                         type: number
 *                         example: 88
 *                       twelfthPercentage:
 *                         type: number
 *                         example: 73.4
 *                       birthplace:
 *                         type: string
 *                         example: Prayagraj
 *                       course:
 *                         type: string
 *                         example: MCA
 *                       college:
 *                         type: string
 *                         example: XYZ University
 *                       collegeLocation:
 *                         type: string
 *                         example: Uttar Pradesh
 *                       passingYear:
 *                         type: integer
 *                         example: 2026
 *                       lookingFor:
 *                         type: array
 *                         items:
 *                           type: string
 *                         example:
 *                           - Job
 *                           - Internship
 *                       profileCompleted:
 *                         type: boolean
 *                         example: true
 *                       createdAt:
 *                         type: string
 *                         format: date-time
 *                 pagination:
 *                   type: object
 *                   properties:
 *                     page:
 *                       type: integer
 *                       example: 1
 *                     limit:
 *                       type: integer
 *                       example: 10
 *                     total:
 *                       type: integer
 *                       example: 45
 *                     totalPages:
 *                       type: integer
 *                       example: 5
 *                     hasNextPage:
 *                       type: boolean
 *                       example: true
 *                     hasPreviousPage:
 *                       type: boolean
 *                       example: false
 *       400:
 *         description: Invalid request parameters
 *       500:
 *         description: Internal server error
 */
router.get(
  "/students",
  validateCandidateStudentsQuery,
  candidateManagementController.getStudents,
);

/**
 * @swagger
 * /api/v1/admin/candidate-management/students/export:
 *   get:
 *     summary: Get students export data
 *     description: Returns student data for export using the same filters as the student listing API, without pagination.
 *     tags:
 *       - Candidate Management
 *     parameters:
 *       - in: query
 *         name: period
 *         schema:
 *           type: string
 *           enum:
 *             - today
 *             - yesterday
 *             - this_week
 *             - this_month
 *             - this_year
 *             - custom
 *             - all
 *           default: today
 *       - in: query
 *         name: startDate
 *         schema:
 *           type: string
 *           format: date
 *         example: 2026-08-01
 *       - in: query
 *         name: endDate
 *         schema:
 *           type: string
 *           format: date
 *         example: 2026-08-31
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         example: AMN12345
 *       - in: query
 *         name: gender
 *         schema:
 *           type: string
 *         example: Male
 *       - in: query
 *         name: passingYear
 *         schema:
 *           type: integer
 *         example: 2026
 *       - in: query
 *         name: lookingFor
 *         schema:
 *           type: string
 *         example: Job
 *       - in: query
 *         name: profileStatus
 *         schema:
 *           type: string
 *           enum:
 *             - complete
 *             - incomplete
 *       - in: query
 *         name: program
 *         schema:
 *           type: string
 *           enum:
 *             - internship
 *             - corporate_launchpad
 *             - career_guidance
 *     responses:
 *       200:
 *         description: Students export data fetched successfully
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
 *                   example: Students export data fetched successfully
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       candidateId:
 *                         type: string
 *                       uniqueId:
 *                         type: string
 *                       firstName:
 *                         type: string
 *                       lastName:
 *                         type: string
 *                       email:
 *                         type: string
 *                       gender:
 *                         type: string
 *                       contactNumber:
 *                         type: string
 *                       tenthPercentage:
 *                         type: number
 *                       twelfthPercentage:
 *                         type: number
 *                       birthplace:
 *                         type: string
 *                       course:
 *                         type: string
 *                       college:
 *                         type: string
 *                       collegeLocation:
 *                         type: string
 *                       passingYear:
 *                         type: integer
 *                       lookingFor:
 *                         type: array
 *                         items:
 *                           type: string
 *                       profileCompleted:
 *                         type: boolean
 *                       createdAt:
 *                         type: string
 *                         format: date-time
 *       400:
 *         description: Invalid request parameters
 *       500:
 *         description: Internal server error
 */
router.get(
  "/students/export",
  authMiddleware,
  adminMiddleware,
  requireExportCsvPermission,
  validateCandidateStudentsExportQuery,
  candidateManagementController.getStudentsForExport,
);

/**
 * @swagger
 * /api/v1/admin/candidate-management/students/{id}:
 *   get:
 *     summary: Get single candidate full profile dossier
 *     tags:
 *       - Candidate Management
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Candidate ID or User ID or Unique ID
 *     responses:
 *       200:
 *         description: Student profile fetched successfully, including job and internship applications, program enrollments, and successful payment services
 *       404:
 *         description: Student not found
 *       500:
 *         description: Internal server error
 */
router.get(
  "/students/:id",
  candidateManagementController.getStudentById,
);

router.get(
  "/students/:id/resume",
  candidateManagementController.getStudentResume,
);

/**
 * @swagger
 * /api/v1/admin/candidate-management/students/{id}/payments:
 *   get:
 *     summary: Get successful payment history for a candidate
 *     description: Returns only successful online payments belonging to the candidate, including payments referenced by the candidate for Corporate Launchpad and Internship Program.
 *     tags:
 *       - Candidate Management
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Candidate ID or User ID or Unique ID
 *     responses:
 *       200:
 *         description: Student payment history fetched successfully
 *       404:
 *         description: Student not found
 *       500:
 *         description: Internal server error
 */
router.get(
  "/students/:id/payments",
  candidateManagementController.getStudentPaymentHistory,
);

/**
 * @swagger
 * /api/v1/admin/candidate-management/students/{id}/program-enrollments:
 *   get:
 *     summary: Get program enrollments for a candidate
 *     tags:
 *       - Candidate Management
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Candidate ID or User ID or Unique ID
 *     responses:
 *       200:
 *         description: Student program enrollments fetched successfully
 *       404:
 *         description: Student not found
 *       500:
 *         description: Internal server error
 */
router.get(
  "/students/:id/program-enrollments",
  candidateManagementController.getStudentProgramEnrollments,
);

/**
 * @swagger
 * /api/v1/admin/candidate-management/students/{id}/paid-services:
 *   get:
 *     summary: Get paid services and activities for a candidate
 *     tags:
 *       - Candidate Management
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Candidate ID or User ID or Unique ID
 *     responses:
 *       200:
 *         description: Student paid services fetched successfully
 *       404:
 *         description: Student not found
 *       500:
 *         description: Internal server error
 */
router.get(
  "/students/:id/paid-services",
  candidateManagementController.getStudentPaidServices,
);

router.patch(
  "/students/:id",
  validateUpdateStudentParams,
  validateUpdateStudentBody,
  candidateManagementController.updateStudent,
);

/**
 * @swagger
 * /api/v1/admin/candidate-management/students/{id}/status:
 *   patch:
 *     summary: Block or unblock a candidate account
 *     tags:
 *       - Candidate Management
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Candidate ID or User ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - isBlocked
 *             properties:
 *               isBlocked:
 *                 type: boolean
 *                 example: true
 *               reason:
 *                 type: string
 *                 example: Violation of platform policy
 *     responses:
 *       200:
 *         description: Student account status updated successfully
 *       404:
 *         description: Student not found
 *       500:
 *         description: Internal server error
 */
router.patch(
  "/students/:id/status",
  candidateManagementController.toggleStudentStatus,
);

/**
 * @swagger
 * /api/v1/admin/candidate-management/students/{id}:
 *   delete:
 *     summary: Soft-delete or archive a student account
 *     tags:
 *       - Candidate Management
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Candidate ID or User ID
 *     responses:
 *       200:
 *         description: Student account deleted successfully
 *       404:
 *         description: Student not found
 *       500:
 *         description: Internal server error
 */
router.delete(
  "/students/:id",
  candidateManagementController.deleteStudent,
);

/**
 * @swagger
 * /api/v1/admin/candidate-management/students:
 *   post:
 *     summary: Manually create a new candidate account from admin portal
 *     tags:
 *       - Candidate Management
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - firstName
 *             properties:
 *               email:
 *                 type: string
 *                 example: student@example.com
 *               firstName:
 *                 type: string
 *                 example: John
 *               lastName:
 *                 type: string
 *                 example: Doe
 *               mobileNo:
 *                 type: string
 *                 example: "9876543210"
 *               gender:
 *                 type: string
 *                 example: Male
 *               passingYear:
 *                 type: integer
 *                 example: 2025
 *               college:
 *                 type: string
 *                 example: IIT Bombay
 *               degree:
 *                 type: string
 *                 example: B.Tech
 *     responses:
 *       201:
 *         description: Student account created successfully
 *       400:
 *         description: Email or mobile number already registered
 *       500:
 *         description: Internal server error
 */
router.get(
  "/feedback",
  validateCandidateFeedbackQuery,
  candidateManagementController.getCandidateFeedback,
);

router.patch(
  "/feedback",
  validateUpdateCandidateFeedbackBody,
  candidateManagementController.updateCandidateFeedback,
);

router.post(
  "/students",
  candidateManagementController.createStudent,
);

export default router;
