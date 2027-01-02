import ApiError from "../utils/apiError.util.js";
import asyncHandler from "../utils/asyncHandler.util.js";
import { ROLES } from "../constants/roles.constant.js";
import {
  requireAccessPermission,
  requireAnyAccessPermission,
} from "./sub-admin-access.middleware.js";
import { detectRbacViolation } from "../modules/security/services/accessControlThreatDetection.service.js";
import { dispatchPassiveTelemetry } from "../modules/security/utils/passiveTelemetry.util.js";

export const MULTI_MODULE_ALIASES = Object.freeze({
  jobs: ["job-posted-list", "under-review"],
  "job-management": ["job-posted-list", "under-review"],
  "recruiter-management": [
    "recruiter-account-management",
    "managed-hiring-enquiry",
    "recruiter-plan-management",
  ],
  "premium-management": [
    "premium-internship-program",
    "corporate-launchpad-enquiry",
    "student-contact-us-enquiry",
    "tpo-college-list",
  ],
  "college-enquiries": ["tpo-college-list", "premium-internship-program"],
});

const MODULE_ALIASES = {
  // access-management is mounted through admin.routes.js which already applies
  // requireAdminModulePermission; map it as well so the inner adminMiddleware
  // does not reject sub-admins granted the roles-and-permissions module.
  "access-management": "roles-and-permissions",
  payments: "payment-management",
  recruiters: "recruiter-account-status",
  "admin-created-recruiters": "admin-created-recruiters",
  "recruiter-management": MULTI_MODULE_ALIASES["recruiter-management"],
  "content-management": "content-management",
  content: "content-management",
  "career-guidance": "career-guidance",
  "internship-list": "internship-posted-list",
  "job-management": MULTI_MODULE_ALIASES["job-management"],
  jobs: MULTI_MODULE_ALIASES.jobs,
  "selected-students": "selected-students",
  "premium-management": MULTI_MODULE_ALIASES["premium-management"],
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
  "college-enquiries": MULTI_MODULE_ALIASES["college-enquiries"],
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

export const viewOrEditForMethod = (method) =>
  String(method || "").toUpperCase() === "GET" ? "view" : "edit";

// Use this when a module is mounted directly from app.js and therefore does
// not already have adminMiddleware inside its router.
export const requireAdminModulePermission = (
  module,
  getAction = actionForMethod,
) =>
  asyncHandler(async (req, res, next) => {
    await requireAccessPermission(module, getAction(req.method))(req, res, next);
  });

export const requireAnyAdminModulePermission = (
  modules,
  getAction = actionForMethod,
) =>
  asyncHandler(async (req, res, next) => {
    await requireAnyAccessPermission(modules, getAction(req.method))(
      req,
      res,
      next,
    );
  });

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
      const action = actionForMethod(req.method);
      if (Array.isArray(module)) {
        return requireAnyAccessPermission(module, action)(req, res, next);
      }
      if (module) return requireAccessPermission(module, action)(req, res, next);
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
