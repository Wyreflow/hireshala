import ApiError from "../utils/apiError.util.js";
import asyncHandler from "../utils/asyncHandler.util.js";
import { ROLES } from "../constants/roles.constant.js";
import {
  requireAccessPermission,
  requireAnyAccessPermission,
} from "./sub-admin-access.middleware.js";
import { detectRbacViolation } from "../modules/security/services/accessControlThreatDetection.service.js";
import { dispatchPassiveTelemetry } from "../modules/security/utils/passiveTelemetry.util.js";

const MODULE_ALIASES = {
  // access-management is mounted through admin.routes.js which already applies
  // requireAdminModulePermission; map it as well so the inner adminMiddleware
  // does not reject sub-admins granted the roles-and-permissions module.
  "access-management": "roles-and-permissions",
  payments: "payment-management",
  recruiters: "recruiter-account-status",
  "admin-created-recruiters": "admin-created-recruiters",
  "recruiter-management": "recruiter-account-management",
  "content-management": "content-management",
  content: "content-management",
  "career-guidance": "career-guidance",
  "internship-list": "internship-posted-list",
  "job-management": "job-posted-list",
  jobs: "job-posted-list",
  "selected-students": "selected-students",
  "premium-management": "premium-internship-program",
  "enrollment-management": "enroll-internship-program",
  "candidate-management": "student-account-status",
  "user-management": "student-account-status",
  "student-accounts": "student-account-status",
  "student-management": "student-account-status",
  "audit-logs": "audit-logs",
  reports: "reports",
  support: "support-management",
  "support-management": "support-management",
  interviews: "interview-management",
  "interview-management": "interview-management",
  "industry-partners": "industry-partner-management",
  "industry-partner-management": "industry-partner-management",
  "partner-companies": "industry-partner-management",
  "company-logos": "industry-partner-management",
  subscriptions: "subscription-management",
  "subscription-management": "subscription-management",
  managers: "manager-management",
  "manager-management": "manager-management",
  "hrmanager-management": "manager-management",
  vacancies: "total-vacancies",
  "total-vacancies": "total-vacancies",
  "premium-opportunities": "premium-opportunities",
  "managed-hiring": "recruiter-account-management",
  "managed-hr": "recruiter-account-management",
  "college-enquiries": "premium-internship-program",
  "internship-profiles": "internship-profiles",
  "launchpad-profiles": "launchpad-profiles",
  coupons: "coupon-management",
  "coupon-management": "coupon-management",
  employers: "dashboard",
};

export const actionForMethod = (method) => ({
  GET: "view",
  POST: "create",
  PUT: "edit",
  PATCH: "edit",
  DELETE: "delete",
}[String(method || "").toUpperCase()] || "view");

// Use this when a module is mounted directly from app.js and therefore does
// not already have adminMiddleware inside its router.
export const requireAdminModulePermission = (module) => asyncHandler(
  async (req, res, next) => {
    await requireAccessPermission(module, actionForMethod(req.method))(req, res, next);
  },
);

export const requireAnyAdminModulePermission = (modules) => asyncHandler(
  async (req, res, next) => {
    await requireAnyAccessPermission(modules, actionForMethod(req.method))(req, res, next);
  },
);

export const adminMiddleware = asyncHandler(
  async (req, res, next) => {
    if (!req.user) {
      throw new ApiError(
        401,
        "Authentication required"
      );
    }

    const normalizedRole = String(req.user.role || "").toLowerCase().replace(/[-_]/g, "");

    if (normalizedRole === "subadmin") {
      const segment = req.baseUrl.split("/").findLast(Boolean);
      const module = MODULE_ALIASES[segment];
      if (module) return requireAccessPermission(module, actionForMethod(req.method))(req, res, next);
    }

    if (normalizedRole !== "admin" && normalizedRole !== "superadmin") {
      dispatchPassiveTelemetry(
        () =>
          detectRbacViolation({
            user: req.user,
            requiredRole: "admin",
            decisionSource: "adminMiddleware",
            reason: normalizedRole === "subadmin" ? "SUBADMIN_UNMAPPED_ROUTE" : "NON_ADMIN_ROLE",
            req,
          }),
        "adminMiddleware",
      );
      throw new ApiError(
        403,
        "Admin access required. Please log in with an administrator account."
      );
    }

    next();
  }
);

// export const adminMiddleware = asyncHandler(
//   async (req, res, next) => {
//     console.log("🔥 ADMIN MIDDLEWARE HIT");
//     console.log("ROLE:", req.user?.role);

//     if (!req.user) {
//       throw new ApiError(
//         401,
//         "Authentication required"
//       );
//     }

//     // TEMPORARILY DISABLED ADMIN ROLE CHECK
//     next();
//   }
// );
