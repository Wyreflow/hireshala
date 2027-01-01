import express from "express";
import premiumManagementController from "../controllers/premium-management.controller.js";
import {
  reviewPremiumApplicationSchema,
  updateCorporateLaunchpadEnquiryStatusSchema,
  updateEnquiryStatusSchema,
} from "../validations/premium-management.validation.js";
import { validate } from "../../../../middlewares/validate.middleware.js";
import { authMiddleware } from "../../../../middlewares/auth.middleware.js";
import { adminMiddleware } from "../../../../middlewares/admin.middleware.js";
import { requireExportCsvPermission } from "../../../../middlewares/sub-admin-access.middleware.js";


const router = express.Router();

router.use(authMiddleware, adminMiddleware);

/**
 * @swagger
 * /api/v1/admin/premium-management/applications/premium-internship:
 *   get:
 *     summary: List submitted Premium Internship applications
 *     tags:
 *       - Admin - Premium Management
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 10
 *       - in: query
 *         name: reviewStatus
 *         schema:
 *           type: string
 *           enum: [UNDER_REVIEW, ACCEPTED, REJECTED]
 *     responses:
 *       200:
 *         description: Submitted applications and pagination returned.
 *       400:
 *         description: Invalid query parameters.
 */
router.get(
  "/applications/premium-internship",
  premiumManagementController.getPremiumInternshipApplications
);

/**
 * @swagger
 * /api/v1/admin/premium-management/applications/premium-internship/{applicationId}:
 *   get:
 *     summary: Get a submitted Premium Internship application
 *     tags:
 *       - Admin - Premium Management
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: applicationId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Application fetched successfully.
 *       400:
 *         description: Invalid application ID.
 *       404:
 *         description: Submitted application not found.
 */
router.get(
  "/applications/premium-internship/:applicationId",
  premiumManagementController.getPremiumInternshipApplicationById
);

/**
 * @swagger
 * /api/v1/admin/premium-management/applications/premium-internship/{applicationId}/review:
 *   patch:
 *     summary: Accept or reject a submitted Premium Internship application
 *     tags:
 *       - Admin - Premium Management
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: applicationId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [reviewStatus]
 *             properties:
 *               reviewStatus:
 *                 type: string
 *                 enum: [ACCEPTED, REJECTED]
 *     responses:
 *       200:
 *         description: Application review status updated successfully.
 *       400:
 *         description: Invalid ID or review status.
 *       404:
 *         description: Submitted application not found.
 */
router.patch(
  "/applications/premium-internship/:applicationId/review",
  validate(reviewPremiumApplicationSchema),
  premiumManagementController.reviewPremiumInternshipApplication
);

/**
 * @swagger
 * /api/v1/admin/premium-management/enquiries/premium-internship/stats:
 *   get:
 *     summary: Get Premium Internship enquiry statistics
 *     description: Get total, pending, and resolved enquiry counts for the Premium Internship program. Resolved includes both RESOLVED and CLOSED enquiries.
 *     tags:
 *       - Admin - Premium Management
 *     responses:
 *       200:
 *         description: Premium Internship enquiry stats fetched successfully.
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
 *                   example: Premium internship enquiry stats fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     totalEnquiries:
 *                       type: integer
 *                       example: 7
 *                     pendingEnquiries:
 *                       type: integer
 *                       example: 2
 *                     resolvedEnquiries:
 *                       type: integer
 *                       example: 3
 *       500:
 *         description: Internal server error.
 */
router.get(
  "/enquiries/premium-internship/stats",
  premiumManagementController.getPremiumInternshipEnquiryStats
);



/**
 * @swagger
 * /api/v1/admin/premium-management/enquiries/premium-internship:
 *   get:
 *     summary: Get Premium Internship enquiries
 *     description: Fetch paginated Premium Internship enquiries for the Admin Portal.
 *     tags:
 *       - Admin - Premium Management
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         description: Page number.
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 10
 *         description: Number of enquiries per page.
 *     responses:
 *       200:
 *         description: Premium Internship enquiries fetched successfully.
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
 *                   example: Premium internship enquiries fetched successfully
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
 *                             example: 6a82c4d56e6ac73abdb8a1fd
 *                           enquiryId:
 *                             type: string
 *                             example: PIP-2026-0008
 *                           fullName:
 *                             type: string
 *                             example: Edge PIP 01
 *                           email:
 *                             type: string
 *                             format: email
 *                             example: pip.new01@example.com
 *                           whatsappNumber:
 *                             type: string
 *                             example: "9876511002"
 *                           status:
 *                             type: string
 *                             nullable: true
 *                             enum:
 *                               - PENDING
 *                               - IN_PROGRESS
 *                               - RESOLVED
 *                               - CLOSED
 *                             example: PENDING
 *                           createdAt:
 *                             type: string
 *                             format: date-time
 *                             example: 2026-08-17T08:22:45.330Z
 *                     pagination:
 *                       type: object
 *                       properties:
 *                         page:
 *                           type: integer
 *                           example: 1
 *                         limit:
 *                           type: integer
 *                           example: 10
 *                         totalRecords:
 *                           type: integer
 *                           example: 7
 *                         totalPages:
 *                           type: integer
 *                           example: 1
 *       500:
 *         description: Internal server error.
 */
router.get(
  "/enquiries/premium-internship",
  premiumManagementController.getPremiumInternshipEnquiries
);



/**
 * @swagger
 * /api/v1/admin/premium-management/enquiries/premium-internship/export:
 *   get:
 *     summary: Export Premium Internship enquiries as CSV
 *     description: Download all Premium Internship enquiries as a CSV file.
 *     tags:
 *       - Admin - Premium Management
 *     responses:
 *       200:
 *         description: CSV file containing Premium Internship enquiries.
 *         content:
 *           text/csv:
 *             schema:
 *               type: string
 *               format: binary
 *       500:
 *         description: Internal server error.
 */
router.get(
  "/enquiries/premium-internship/export",
  requireExportCsvPermission,
  premiumManagementController.exportPremiumInternshipEnquiries
);


/**
 * @swagger
 * /api/v1/admin/premium-management/enquiries/premium-internship/{ticketId}:
 *   get:
 *     summary: Get Premium Internship enquiry details
 *     description: Fetch a single Premium Internship enquiry by enquiry ID.
 *     tags:
 *       - Admin - Premium Management
 *     parameters:
 *       - in: path
 *         name: ticketId
 *         required: true
 *         schema:
 *           type: string
 *         example: PIP-2026-0008
 *     responses:
 *       200:
 *         description: Premium Internship enquiry fetched successfully.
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
 *                   example: Premium internship enquiry fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     _id:
 *                       type: string
 *                       example: 6a82c4d56e6ac73abdb8a1fd
 *                     enquiryId:
 *                       type: string
 *                       example: PIP-2026-0008
 *                     fullName:
 *                       type: string
 *                       example: Edge PIP 01
 *                     email:
 *                       type: string
 *                       format: email
 *                       example: pip.new01@example.com
 *                     whatsappNumber:
 *                       type: string
 *                       example: "9876511002"
 *                     interest:
 *                       type: string
 *                       example: I need information about the internship.
 *                     program:
 *                       type: string
 *                       enum:
 *                         - PREMIUM_INTERNSHIP
 *                         - CORPORATE_LAUNCHPAD
 *                         - GENERAL
 *                       example: PREMIUM_INTERNSHIP
 *                     status:
 *                       type: string
 *                       enum:
 *                         - PENDING
 *                         - IN_PROGRESS
 *                         - RESOLVED
 *                         - CLOSED
 *                       example: PENDING
 *                     createdAt:
 *                       type: string
 *                       format: date-time
 *                     updatedAt:
 *                       type: string
 *                       format: date-time
 *       404:
 *         description: Premium Internship enquiry not found.
 *       500:
 *         description: Internal server error.
 */
router.get(
  "/enquiries/premium-internship/:ticketId",
  premiumManagementController.getPremiumInternshipEnquiryById
);



/**
 * @swagger
 * /api/v1/admin/premium-management/enquiries/premium-internship/{ticketId}/status:
 *   patch:
 *     summary: Update Premium Internship enquiry status
 *     description: Update the status of a Premium Internship enquiry.
 *     tags:
 *       - Admin - Premium Management
 *     parameters:
 *       - in: path
 *         name: ticketId
 *         required: true
 *         schema:
 *           type: string
 *         example: PIP-2026-0008
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - status
 *             properties:
 *               status:
 *                 type: string
 *                 enum:
 *                   - PENDING
 *                   - IN_PROGRESS
 *                   - RESOLVED
 *                   - CLOSED
 *                 example: RESOLVED
 *     responses:
 *       200:
 *         description: Premium Internship enquiry status updated successfully.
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
 *                   example: Premium internship enquiry status updated successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     enquiryId:
 *                       type: string
 *                       example: PIP-2026-0008
 *                     status:
 *                       type: string
 *                       example: RESOLVED
 *       400:
 *         description: Invalid status.
 *       404:
 *         description: Premium Internship enquiry not found.
 *       500:
 *         description: Internal server error.
 */
router.patch(
  "/enquiries/premium-internship/:ticketId/status",
  premiumManagementController.updatePremiumInternshipEnquiryStatus
);

router.delete(
  "/enquiries/premium-internship/:ticketId",
  premiumManagementController.deletePremiumInternshipEnquiry
);

 // lunchpad 


/**
 * @swagger
 * /api/v1/admin/premium-management/enquiries/corporate-launchpad/stats:
 *   get:
 *     summary: Get Corporate Launchpad enquiry statistics
 *     description: Get total, pending, and resolved enquiry counts for the Corporate Launchpad program.
 *     tags:
 *       - Admin - Corporate Launchpad Management
 *     responses:
 *       200:
 *         description: Corporate Launchpad enquiry stats fetched successfully.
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
 *                   example: Corporate Launchpad enquiry stats fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     totalEnquiries:
 *                       type: integer
 *                       example: 10
 *                     pendingEnquiries:
 *                       type: integer
 *                       example: 4
 *                     resolvedEnquiries:
 *                       type: integer
 *                       example: 6
 *       500:
 *         description: Internal server error.
 */
router.get(
  "/enquiries/corporate-launchpad/stats",
  premiumManagementController.getCorporateLaunchpadEnquiryStats
);

/**
 * @swagger
 * /api/v1/admin/premium-management/enquiries/corporate-launchpad:
 *   get:
 *     summary: Get Corporate Launchpad enquiries
 *     description: Fetch paginated Corporate Launchpad enquiries for the Admin Portal.
 *     tags:
 *       - Admin - Corporate Launchpad Management
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         description: Page number.
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 10
 *         description: Number of enquiries per page.
 *     responses:
 *       200:
 *         description: Corporate Launchpad enquiries fetched successfully.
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
 *                   example: Corporate Launchpad enquiries fetched successfully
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
 *                           enquiryId:
 *                             type: string
 *                             example: CLP-2026-0001
 *                           fullName:
 *                             type: string
 *                             example: Aman Mishra
 *                           email:
 *                             type: string
 *                             format: email
 *                             example: aman@example.com
 *                           whatsappNumber:
 *                             type: string
 *                             example: "9876543210"
 *                           status:
 *                             type: string
 *                             enum:
 *                               - PENDING
 *                               - IN_PROGRESS
 *                               - RESOLVED
 *                               - CLOSED
 *                             example: PENDING
 *                           createdAt:
 *                             type: string
 *                             format: date-time
 *                     pagination:
 *                       type: object
 *                       properties:
 *                         page:
 *                           type: integer
 *                           example: 1
 *                         limit:
 *                           type: integer
 *                           example: 10
 *                         totalRecords:
 *                           type: integer
 *                           example: 10
 *                         totalPages:
 *                           type: integer
 *                           example: 1
 *       500:
 *         description: Internal server error.
 */
router.get(
  "/enquiries/corporate-launchpad",
  premiumManagementController.getCorporateLaunchpadEnquiries
);

/**
 * @swagger
 * /api/v1/admin/premium-management/enquiries/corporate-launchpad/export:
 *   get:
 *     summary: Export Corporate Launchpad enquiries as CSV
 *     description: Download all Corporate Launchpad enquiries as a CSV file.
 *     tags:
 *       - Admin - Corporate Launchpad Management
 *     responses:
 *       200:
 *         description: CSV file containing Corporate Launchpad enquiries.
 *         content:
 *           text/csv:
 *             schema:
 *               type: string
 *               format: binary
 *       500:
 *         description: Internal server error.
 */
router.get(
  "/enquiries/corporate-launchpad/export",
  requireExportCsvPermission,
  premiumManagementController.exportCorporateLaunchpadEnquiries
);

/**
 * @swagger
 * /api/v1/admin/premium-management/enquiries/corporate-launchpad/{ticketId}:
 *   get:
 *     summary: Get Corporate Launchpad enquiry details
 *     description: Fetch a single Corporate Launchpad enquiry by enquiry ID.
 *     tags:
 *       - Admin - Corporate Launchpad Management
 *     parameters:
 *       - in: path
 *         name: ticketId
 *         required: true
 *         schema:
 *           type: string
 *         example: CLP-2026-0001
 *     responses:
 *       200:
 *         description: Corporate Launchpad enquiry fetched successfully.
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
 *                   example: Corporate Launchpad enquiry fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     _id:
 *                       type: string
 *                     enquiryId:
 *                       type: string
 *                       example: CLP-2026-0001
 *                     fullName:
 *                       type: string
 *                       example: Aman Mishra
 *                     email:
 *                       type: string
 *                       format: email
 *                     whatsappNumber:
 *                       type: string
 *                       example: "9876543210"
 *                     interest:
 *                       type: string
 *                     program:
 *                       type: string
 *                       enum:
 *                         - CORPORATE_LAUNCHPAD
 *                       example: CORPORATE_LAUNCHPAD
 *                     status:
 *                       type: string
 *                       enum:
 *                         - PENDING
 *                         - IN_PROGRESS
 *                         - RESOLVED
 *                         - CLOSED
 *                       example: PENDING
 *                     createdAt:
 *                       type: string
 *                       format: date-time
 *                     updatedAt:
 *                       type: string
 *                       format: date-time
 *       404:
 *         description: Corporate Launchpad enquiry not found.
 *       500:
 *         description: Internal server error.
 */
router.get(
  "/enquiries/corporate-launchpad/:ticketId",
  premiumManagementController.getCorporateLaunchpadEnquiryById
);

/**
 * @swagger
 * /api/v1/admin/premium-management/enquiries/corporate-launchpad/{ticketId}/status:
 *   patch:
 *     summary: Update Corporate Launchpad enquiry status
 *     description: Update the status of a Corporate Launchpad enquiry.
 *     tags:
 *       - Admin - Corporate Launchpad Management
 *     parameters:
 *       - in: path
 *         name: ticketId
 *         required: true
 *         schema:
 *           type: string
 *         example: CLP-2026-0001
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - status
 *             properties:
 *               status:
 *                 type: string
 *                 enum:
 *                   - PENDING
 *                   - IN_PROGRESS
 *                   - RESOLVED
 *                   - CLOSED
 *                 example: RESOLVED
 *     responses:
 *       200:
 *         description: Corporate Launchpad enquiry status updated successfully.
 *       400:
 *         description: Invalid status.
 *       404:
 *         description: Corporate Launchpad enquiry not found.
 *       500:
 *         description: Internal server error.
 */
router.patch(
  "/enquiries/corporate-launchpad/:ticketId/status",
  validate(updateCorporateLaunchpadEnquiryStatusSchema),
  premiumManagementController.updateCorporateLaunchpadEnquiryStatus
);

router.delete(
  "/enquiries/corporate-launchpad/:ticketId",
  premiumManagementController.deleteCorporateLaunchpadEnquiry
);

/* =========================================================================
   CONTACT US (STUDENT ENQUIRIES - GENERAL PROGRAM)
   ========================================================================= */

/**
 * @swagger
 * /api/v1/admin/premium-management/enquiries/contact-us/stats:
 *   get:
 *     summary: Get Contact Us enquiry statistics
 *     description: Get total, pending, and resolved enquiry counts for general Contact Us student enquiries.
 *     tags:
 *       - Admin - Contact Us Management
 *     responses:
 *       200:
 *         description: Contact Us enquiry stats fetched successfully.
 */
router.get(
  "/enquiries/contact-us/stats",
  premiumManagementController.getContactUsEnquiryStats
);

/**
 * @swagger
 * /api/v1/admin/premium-management/enquiries/contact-us:
 *   get:
 *     summary: Get Contact Us enquiries
 *     description: Fetch paginated Contact Us enquiries for the Admin Portal.
 *     tags:
 *       - Admin - Contact Us Management
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 10
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Contact Us enquiries fetched successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   properties:
 *                     enquiries:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           ticketId:
 *                             type: string
 *                             nullable: true
 *                             description: Ticket ID generated when the enquiry was submitted. Older records may not have one.
 */
router.get(
  "/enquiries/contact-us",
  premiumManagementController.getContactUsEnquiries
);

/**
 * @swagger
 * /api/v1/admin/premium-management/enquiries/contact-us/export:
 *   get:
 *     summary: Export Contact Us enquiries as CSV
 *     description: Download all Contact Us enquiries as a CSV file.
 *     tags:
 *       - Admin - Contact Us Management
 *     responses:
 *       200:
 *         description: CSV file containing Contact Us enquiries.
 */
router.get(
  "/enquiries/contact-us/export",
  requireExportCsvPermission,
  premiumManagementController.exportContactUsEnquiries
);

/**
 * @swagger
 * /api/v1/admin/premium-management/enquiries/contact-us/{ticketId}:
 *   get:
 *     summary: Get Contact Us enquiry details
 *     tags:
 *       - Admin - Contact Us Management
 *     parameters:
 *       - in: path
 *         name: ticketId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Contact Us enquiry fetched successfully.
 *       404:
 *         description: Contact Us enquiry not found.
 */
router.get(
  "/enquiries/contact-us/:ticketId",
  premiumManagementController.getContactUsEnquiryById
);

/**
 * @swagger
 * /api/v1/admin/premium-management/enquiries/contact-us/{ticketId}/status:
 *   patch:
 *     summary: Update Contact Us enquiry status
 *     tags:
 *       - Admin - Contact Us Management
 *     parameters:
 *       - in: path
 *         name: ticketId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - status
 *             properties:
 *               status:
 *                 type: string
 *                 enum:
 *                   - PENDING
 *                   - IN_PROGRESS
 *                   - RESOLVED
 *                   - CLOSED
 *     responses:
 *       200:
 *         description: Contact Us enquiry status updated successfully.
 */
router.patch(
  "/enquiries/contact-us/:ticketId/status",
  validate(updateEnquiryStatusSchema),
  premiumManagementController.updateContactUsEnquiryStatus
);

router.delete(
  "/enquiries/contact-us/:ticketId",
  premiumManagementController.deleteContactUsEnquiry
);

export default router;