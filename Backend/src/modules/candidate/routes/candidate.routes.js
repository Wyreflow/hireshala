// TODO: Implement
import { Router } from "express";
import candidateController from "../controllers/candidate.controller.js";
import { authMiddleware } from "../../../middlewares/auth.middleware.js";
import { requireCandidate } from "../../application/permissions/application.permissions.js";
import { validate } from "../../../middlewares/validate.middleware.js";
import {
  candidateSignupSchema,
  personalUpdateSchema,
  academicsUpdateSchema,
  experienceUpdateSchema,
  preferencesUpdateSchema,
  skillsUpdateSchema,
} from "../validations/candidate.validation.js";
import { uploadSingle } from "../../../middlewares/upload.middleware.js";
import {
  signupRateLimiter,
  uploadRateLimiter,
} from "../../../middlewares/rateLimiter.middleware.js";
import { rejectNoSqlOperators } from "../../../middlewares/noSqlInjection.middleware.js";
const router = Router();
//router.use(authenticate, requireCandidate);

/**
 * @swagger
 * tags:
 *   name: Candidate
 *   description: Candidate authentication APIs
 */

/**
 * @swagger
 * /api/v1/candidate/signup:
 *   post:
 *     summary: Register a new candidate
 *     tags: [Candidate]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - firstName
 *               - lastName
 *               - email
 *               - password
 *               - confirmPassword
 *             properties:
 *               firstName:
 *                 type: string
 *                 example: John
 *               lastName:
 *                 type: string
 *                 example: Doe
 *               email:
 *                 type: string
 *                 example: john.doe@university.edu
 *               password:
 *                 type: string
 *                 example: password123
 *               confirmPassword:
 *                 type: string
 *                 example: password123
 *
 *     responses:
 *       201:
 *         description: Candidate registered successfully
 *
 *       409:
 *         description: Email already exists
 *
 *       400:
 *         description: Validation error
 */
router.post(
  "/signup",
  signupRateLimiter,
  validate(candidateSignupSchema),
  candidateController.signupCandidate,
);
/**
 * @swagger
 * /api/v1/candidate/profile:
 *   get:
 *     summary: Get candidate profile
 *     tags:
 *       - Candidate Profile
 *     security:
 *       - bearerAuth: []
 *
 *     responses:
 *       200:
 *         description: Profile fetched successfully
 */
// Get profile
router.get("/profile", authMiddleware, requireCandidate, candidateController.getProfile);
/**
 * @swagger
 * /api/v1/candidate/profile/personal:
 *   patch:
 *     summary: Update personal information
 *     tags: [Candidate Profile]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           example:
 *             firstName: Aman
 *             lastName: Mishra
 *             gender: Male
 *             dateOfBirth: "2002-05-15"
 *             contactNumber: "9876543210"
 *             whatsappNumber: "9876543210"
 *             currentAddress:
 *               addressLine1: Sector 62
 *               city: Noida
 *               state: Uttar Pradesh
 *               country: India
 *               pincode: "201301"
 *             permanentAddress:
 *               sameAsCurrent: true
 *     responses:
 *       200:
 *         description: Personal section updated successfully
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Candidate profile not found
 */

// Personal
router.patch(
  "/profile/personal",
  authMiddleware,
  requireCandidate,
  validate(personalUpdateSchema),
  (req, res, next) => {
    req.params.section = "personal";
    void candidateController.updateSection(req, res, next);
  },
);
/**
 * @swagger
 * /api/v1/candidate/profile/academics:
 *   patch:
 *     summary: Update academic details
 *     tags: [Candidate Profile]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           example:
 *             higherEducation:
 *               collegeName: ABC University
 *               collegeLocation: Noida
 *               degree: MCA
 *               branch: Computer Applications
 *               passingYear: 2026
 *             languages:
 *               - language: English
 *                 proficiency: Fluent
 *     responses:
 *       200:
 *         description: Academics updated successfully
 */
// Academics
router.patch(
  "/profile/academics",
  authMiddleware,
  requireCandidate,
  validate(academicsUpdateSchema),
  (req, res, next) => {
    req.params.section = "academics";
    void candidateController.updateSection(req, res, next);
  },
);
/**
 * @swagger
 * /api/v1/candidate/profile/experience:
 *   patch:
 *     summary: Update experience details
 *     tags: [Candidate Profile]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           examples:
 *             NoExperience:
 *               value:
 *                 hasExperience: false
 *             WithExperience:
 *               value:
 *                 hasExperience: true
 *                 experiences:
 *                   - companyName: Google
 *                     jobTitle: Backend Developer
 *                     employmentType: Full Time
 *                     currentlyWorking: true
 *                     startDate: "2025-01-01"
 *     responses:
 *       200:
 *         description: Experience updated successfully
 */
// Experience
router.patch(
  "/profile/experience",
  authMiddleware,
  requireCandidate,
  validate(experienceUpdateSchema),
  (req, res, next) => {
    req.params.section = "experience";
    void candidateController.updateSection(req, res, next);
  },
);
/**
 * @swagger
 * /api/v1/candidate/profile/preferences:
 *   patch:
 *     summary: Update candidate preferences
 *     description: Updates the logged-in candidate's job preferences, preferred domains, locations, skills, work mode, and availability.
 *     tags:
 *       - Candidate Profile
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               preferredJobTypes:
 *                 type: array
 *                 items:
 *                   type: string
 *                   enum:
 *                     - Full-time Job
 *                     - Internship
 *                     - Both
 *                 example:
 *                   - Internship
 *                   - Full-time Job
 *               preferredDomains:
 *                 type: array
 *                 items:
 *                   type: string
 *                 example:
 *                   - Full Stack Development
 *                   - Backend Development
 *               preferredLocations:
 *                 type: array
 *                 items:
 *                   type: string
 *                 example:
 *                   - Bengaluru
 *                   - Noida
 *               preferredRoles:
 *                 type: array
 *                 items:
 *                   type: string
 *                 example:
 *                   - Java Developer
 *                   - Backend Developer
 *               skills:
 *                 type: array
 *                 items:
 *                   type: string
 *                 example:
 *                   - Java
 *                   - Spring Boot
 *                   - MySQL
 *               workMode:
 *                 type: string
 *                 enum:
 *                   - On-site
 *                   - Remote
 *                   - Hybrid
 *                   - Open to all
 *                 example: Hybrid
 *               availabilityToJoin:
 *                 type: string
 *                 enum:
 *                   - Immediate
 *                   - Within 15 Days
 *                   - Within a Month
 *                   - 2-3 Months
 *                 example: Immediate
 *               willingToRelocate:
 *                 type: boolean
 *                 example: true
 *     responses:
 *       200:
 *         description: Preferences updated successfully.
 *       400:
 *         description: Validation failed.
 *       401:
 *         description: Unauthorized.
 *       404:
 *         description: Candidate profile not found.
 */
// Preferences
router.patch(
  "/profile/preferences",
  authMiddleware,
  requireCandidate,
  validate(preferencesUpdateSchema),
  (req, res, next) => {
    req.params.section = "preferences";
    void candidateController.updateSection(req, res, next);
  },
);
/**
 * @swagger
 * /api/v1/candidate/profile/skills:
 *   patch:
 *     summary: Update candidate skills
 *     description: Updates the logged-in candidate's skills array stored in preferences.skills.
 *     tags:
 *       - Candidate Profile
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - skills
 *             properties:
 *               skills:
 *                 type: array
 *                 items:
 *                   type: string
 *                 example:
 *                   - React
 *                   - Node.js
 *     responses:
 *       200:
 *         description: Candidate skills updated successfully.
 *       400:
 *         description: Validation failed.
 *       401:
 *         description: Unauthorized.
 *       404:
 *         description: Candidate profile not found.
 */
// Skills
router.patch(
  "/profile/skills",
  authMiddleware,
  requireCandidate,
  validate(skillsUpdateSchema),
  candidateController.updateSkills,
);
/**
 * @swagger
 * /api/v1/candidate/profile/resume:
 *   post:
 *     summary: Add candidate resume link
 *     tags: [Candidate Profile]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - resumeUrl
 *             properties:
 *               resumeUrl:
 *                 type: string
 *                 format: uri
 *                 example: https://drive.google.com/file/d/xxxxxxxx/view
 *     responses:
 *       200:
 *         description: Resume link updated successfully
 *       400:
 *         description: Resume link is required
 *       404:
 *         description: Candidate profile not found
 */
// Resume
const optionalResumeUpload = (req, res, next) => {
  if (req.is("multipart/form-data")) {
    return uploadSingle("resume")(req, res, (uploadErr) => {
      if (uploadErr) return next(uploadErr);
      return rejectNoSqlOperators(req, res, next);
    });
  }
  next();
};

router.get(
  "/profile/resume",
  authMiddleware,
  requireCandidate,
  candidateController.getResume,
);

router.post(
  "/profile/resume",
  authMiddleware,
  requireCandidate,
  uploadRateLimiter,
  optionalResumeUpload,
  candidateController.updateResume,
);

/**
 * @swagger
 * /api/v1/candidate/profile/resume:
 *   delete:
 *     summary: Delete candidate resume
 *     tags: [Candidate Profile]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Resume deleted successfully
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Candidate profile or resume not found
 */
router.delete(
  "/profile/resume",
  authMiddleware,
  requireCandidate,
  candidateController.deleteResume,
);
/**
 * @swagger
 * /api/v1/candidate/dashboard:
 *   get:
 *     summary: Get candidate dashboard data
 *     description: Fetch candidate profile completion status and completed/incomplete profile sections
 *     tags:
 *       - Candidate Dashboard
 *
 *     security:
 *       - bearerAuth: []
 *
 *     responses:
 *       200:
 *         description: Candidate dashboard fetched successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *
 *                 message:
 *                   type: string
 *                   example: Candidate dashboard fetched successfully
 *
 *                 data:
 *                   type: object
 *
 *                   properties:
 *
 *                     profileCompletionPercentage:
 *                       type: number
 *                       example: 75
 *
 *                     profileCompleted:
 *                       type: boolean
 *                       example: false
 *
 *                     sections:
 *                       type: object
 *
 *                       properties:
 *
 *                         completed:
 *                           type: array
 *                           items:
 *                             type: string
 *                           example:
 *                             - personal
 *                             - academics
 *
 *                         incomplete:
 *                           type: array
 *                           items:
 *                             type: string
 *                           example:
 *                             - experience
 *                             - resume
 *
 *       401:
 *         description: Unauthorized - Invalid or missing token
 *
 *       404:
 *         description: Candidate profile not found
 */
// Pincode Lookup
router.get("/pincode/:pincode", authMiddleware, candidateController.lookupPincode);

// Dashboard
router.get("/dashboard", authMiddleware, candidateController.getDashboard);
export default router;
