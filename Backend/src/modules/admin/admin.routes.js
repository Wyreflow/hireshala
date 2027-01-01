import express from "express";
import recruiterRoutes from "./recruiter-acc-status/index.js";
import paymentManagementRoutes from "./payment-management/index.js";
import accessManagementRoutes from "./access-management/index.js";
import settingsRouter from "./settings/routes/settings.routes.js";
import profileRouter from "./settings/routes/profile.routes.js";
import recruiterManagementRoutes from "./recruiter-management/index.js";
import adminCreatedRecruitersRoutes from "./recruiter-management/routes/admin-created-recruiter.routes.js";
import enrollmentManagementRoutes from "./enrollment-management/index.js";

import { signupAdminController } from "./controllers/signup.controller.js";
import { adminSignupSchema } from "./validations/signup.validation.js";
import { validate } from "../../middlewares/validate.middleware.js";
import { signupRateLimiter } from "../../middlewares/rateLimiter.middleware.js";
import { ROLES } from "../../constants/roles.constant.js";
import {
  requireAdminModulePermission,
  requireAnyAdminModulePermission,
  adminMiddleware,
} from "../../middlewares/admin.middleware.js";
import CareerGuidanceManagementRouter from "./career-guidance-management/routes/career-guidance-management.routes.js";
import JobManagementRouter from "./job-management/routes/job-management.routes.js";
import ContentManagementRouter from "./content-management/routes/content-management.routes.js";
import InternshipProfilesRouter from "./internship-profiles/internship-profiles.routes.js";
import LaunchpadProfilesRouter from "./launchpad-profiles/launchpad-profiles.routes.js";
import internshipListRoutes from "./internship-list/index.js";
import premiumManagementRoutes from "./premium-management/index.js";
import candidateManagementRoutes from "./candidate-management/index.js";
import { authMiddleware } from "../../middlewares/auth.middleware.js";
import { passiveAdminAccountabilityMiddleware } from "../security/services/adminAccountability.service.js";
// import { autoAuditLogMiddleware } from "../../middlewares/audit-log.middleware.js";
import dashboardRouter from "./dashboard/routes/dashboard.routes.js";

// Newly implemented modules
import auditLogsRouter from "./audit-logs/index.js";
import securityDashboardRouter from "../security/routes/securityDashboard.routes.js";
import reportsRouter from "./reports/index.js";
import supportManagementRouter from "./support-management/index.js";
import interviewManagementRouter from "./interview-management/index.js";
import industryPartnerRouter from "./industry-partner-management/index.js";
import subscriptionManagementRouter from "./subscription-management/index.js";
import managerRoutes, { allowAdminOrManager } from "./hrmanager-management/routes/manager.routes.js";
import premiumOpportunitiesRoutes from "./premium-opportunities/premium-opportunities.routes.js";
import vacanciesRoutes from "./vacancies/routes/vacancies.routes.js";
import selectedStudentsRoutes from "./selected-students/selected-students.routes.js";
import couponManagementRoutes from "./coupon-management/coupon.routes.js";
import brokerVoucherRoutes from "./coupon-management/brokerVoucher.routes.js";
import affiliateVoucherRoutes from "./coupon-management/affiliateVoucher.routes.js";
import referEarnRoutes from "./refer-earn/referEarn.routes.js";

const router = express.Router();

/* =========================================================================
   PUBLIC ADMIN ROUTES
   ========================================================================= */

router.post("/signup", 
  signupRateLimiter,
  validate(adminSignupSchema), 
  signupAdminController
);

/* =========================================================================
   AUTHENTICATED & SECURED ADMIN ROUTES
   ========================================================================= */

// Auto-record audit logs for all successful mutating admin requests
// router.use(autoAuditLogMiddleware);

// Passive security accountability for sensitive administrative actions (preserves existing AuditLog)
router.use(passiveAdminAccountabilityMiddleware);

router.use("/profile", 
  authMiddleware, 
  profileRouter
);

router.use("/access-management", 
  authMiddleware, 
  requireAdminModulePermission("roles-and-permissions"), 
  accessManagementRoutes
);

router.use("/settings", 
  authMiddleware,
  requireAdminModulePermission("settings"), 
  settingsRouter
);

router.use("/dashboard", 
  authMiddleware,
  requireAdminModulePermission("dashboard"), 
  dashboardRouter
);

router.use("/jobs",
  authMiddleware,
  requireAnyAdminModulePermission(["job-posted-list", "under-review"]),
  JobManagementRouter
);

router.use(["/internship-list", "/internships"],
  authMiddleware,
  requireAdminModulePermission("internship-posted-list"),
  internshipListRoutes
);

router.use("/recruiters", 
  authMiddleware,
  requireAdminModulePermission("recruiter-account-status"),
  recruiterRoutes
);

router.use(
  "/admin-created-recruiters",
  authMiddleware,
  adminCreatedRecruitersRoutes
);

router.use(
  "/recruiter-management",
  authMiddleware,
  requireAnyAdminModulePermission([
    "recruiter-account-management",
    "managed-hiring-enquiry",
    "recruiter-plan-management",
  ]),
  recruiterManagementRoutes
);

router.use("/candidate-management", 
  authMiddleware, 
  requireAdminModulePermission("student-account-status"),
  candidateManagementRoutes
);

router.use("/payments", 
  authMiddleware,
  requireAdminModulePermission("payment-management"),
  paymentManagementRoutes
);

router.use("/career-guidance",
  authMiddleware,
  requireAdminModulePermission("career-guidance"),
  CareerGuidanceManagementRouter
);

router.use("/content-management",
  authMiddleware,
  requireAdminModulePermission("content-management"),
  ContentManagementRouter
);

router.use("/internship-profiles",
  authMiddleware,
  requireAdminModulePermission("internship-profiles"),
  InternshipProfilesRouter
);

router.use("/launchpad-profiles",
  authMiddleware,
  requireAdminModulePermission("launchpad-profiles"),
  LaunchpadProfilesRouter
);

router.use("/content",
  authMiddleware,
  requireAdminModulePermission("content-management"),
  ContentManagementRouter
);

router.use("/premium-management",
  authMiddleware,
  requireAnyAdminModulePermission([
    "premium-internship-program",
    "corporate-launchpad-enquiry",
    "student-contact-us-enquiry",
    "tpo-college-list",
  ]),
  premiumManagementRoutes
);

router.use("/enrollment-management",
  authMiddleware,
  requireAdminModulePermission("enroll-internship-program"),
  enrollmentManagementRoutes
);

/* =========================================================================
   NEWLY IMPLEMENTED ADMIN MODULES
   ========================================================================= */

router.use(
  ["/user-management", "/student-accounts", "/student-management"],
  authMiddleware,
  requireAdminModulePermission("student-account-status"),
  candidateManagementRoutes
);

router.use("/audit-logs",
  authMiddleware,
  requireAdminModulePermission("audit-logs"),
  auditLogsRouter
);

router.use("/security", securityDashboardRouter);

router.use("/reports",
  authMiddleware,
  requireAdminModulePermission("reports"),
  reportsRouter
);

router.use(["/support", "/support-management"],
  authMiddleware,
  requireAdminModulePermission("support-management"),
  supportManagementRouter
);

router.use(["/interviews", "/interview-management"],
  authMiddleware,
  requireAdminModulePermission("interview-management"),
  interviewManagementRouter
);

router.use(
  ["/industry-partners", "/industry-partner-management", "/partner-companies", "/company-logos"],
  authMiddleware,
  requireAdminModulePermission("industry-partner-management"),
  industryPartnerRouter
);

router.use(["/subscriptions", "/subscription-management"],
  authMiddleware,
  requireAdminModulePermission("subscription-management"),
  subscriptionManagementRouter
);

router.use(["/managers", "/manager-management", "/hrmanager-management"],
  authMiddleware,
  allowAdminOrManager,
  managerRoutes
);

router.use("/premium-opportunities",
  authMiddleware,
  requireAdminModulePermission("premium-opportunities"),
  premiumOpportunitiesRoutes
);

router.use("/vacancies",
  authMiddleware,
  adminMiddleware,
  vacanciesRoutes
);

router.use("/selected-students",
  authMiddleware,
  requireAdminModulePermission("selected-students"),
  selectedStudentsRoutes
);

router.use(["/coupons", "/coupon-management"],
  authMiddleware,
  couponManagementRoutes
);

router.use(["/broker-vouchers", "/coupon-management/broker-vouchers"],
  authMiddleware,
  brokerVoucherRoutes
);

router.use(
  [
    "/affiliate-vouchers",
    "/affiliate-marketing",
    "/coupon-management/affiliate-vouchers",
    "/coupon-management/affiliate-marketing",
  ],
  authMiddleware,
  affiliateVoucherRoutes
);

router.use("/refer-and-earn",
  authMiddleware,
  referEarnRoutes
);

export default router;
