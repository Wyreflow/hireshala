import {
  ADMIN_DASHBOARD_NAV,
  ADMIN_MANAGEMENT_GROUPS,
  ADMIN_SETTINGS_NAV,
} from "../../constants/adminNavigation";
import { normalizeRole } from "./roleUtils";
import { tokenStorage } from "./tokenStorage";

/**
 * Single source of truth for which backend permission module unlocks each
 * admin sidebar section. Every ADMIN_PORTAL_MODULES / sidebar item id must
 * appear here; an unmapped item can be ticked in the create/edit modal but
 * would then be silently dropped before reaching the API.
 *
 * Several sidebar items intentionally share one backend module because the
 * backend mounts those APIs under a single gated router (for example all
 * contact-us enquiries live under premium-management). Visibility follows
 * the same mapping, so a shared grant shows/hides those items together.
 */
export const FRONTEND_TO_BACKEND_MODULE_MAP = {
  dashboard: "dashboard",
  user_management: "student-account-status",
  selected_students_tracker: "selected-students",
  career_support: "career-guidance",
  "Career Support Tickets": "career-guidance",
  student_contact_us_enquiry: "student-contact-us-enquiry",
  tpo_college_list: "tpo-college-list",
  managed_hiring_enquiry: "managed-hiring-enquiry",
  internship_program_enquiry: "premium-internship-program",
  internship_program_enrolls: "enroll-internship-program",
  internship_profiles: "internship-profiles",
  corporate_launchpad_enquiry: "corporate-launchpad-enquiry",
  corporate_launchpad_enrolls: "enroll-launchpad-program",
  corporate_launchpad_profiles: "launchpad-profiles",
  managed_hiring_control: "recruiter-account-management",
  manager_control: "manager-management",
  premium_opportunity: "premium-opportunities",
  recruiter_accounts_status: "recruiter-account-status",
  admin_created_recruiters: "admin-created-recruiters",
  recruiter_plan_management: "recruiter-plan-management",
  recruiter_enquiry: "support-management",
  total_vacancies: "total-vacancies",
  jobs_posted_list: "job-posted-list",
  internships_posted_list: "internship-posted-list",
  under_review: "under-review",
  company_list: "industry-partner-management",
  payment_management: "payment-management",
  pricing_control: "content-management",
  coupon_and_voucher: "coupon-management",
  broker_voucher: "coupon-management",
  affiliate_marketing: "coupon-management",
  refer_and_earn: "coupon-management",
  voucher_analytics: "coupon-management",
  sub_admin_control: "roles-and-permissions",
  security_logs: "audit-logs",
  security_logs_cleared: "audit-logs",
  bulk_emails: "bulk-emails",
  settings: "settings",
};

// Backend module key -> every frontend module id it unlocks (1-to-many,
// because several sidebar items share one backend module).
export const BACKEND_TO_FRONTEND_MODULES_MAP = Object.entries(
  FRONTEND_TO_BACKEND_MODULE_MAP
).reduce((acc, [frontendId, backendKey]) => {
  acc[backendKey] = [...(acc[backendKey] || []), frontendId];
  return acc;
}, {});

// Legacy role templates granted "industry-partners" before the partner APIs
// moved under "industry-partner-management"; keep those grants working.
if (BACKEND_TO_FRONTEND_MODULES_MAP["industry-partner-management"]) {
  BACKEND_TO_FRONTEND_MODULES_MAP["industry-partners"] = [
    ...BACKEND_TO_FRONTEND_MODULES_MAP["industry-partner-management"],
  ];
}

/** Ordered sidebar items (dashboard, management items, settings). */
export const ADMIN_MODULE_ITEMS = [
  ADMIN_DASHBOARD_NAV,
  ...ADMIN_MANAGEMENT_GROUPS.flatMap((group) => group.items),
  ADMIN_SETTINGS_NAV,
];

/** Admin URL path (and its legacy aliases) -> frontend module id. */
export const ADMIN_PATH_TO_FRONTEND_MODULE_ID = {
  ...ADMIN_MODULE_ITEMS.reduce((acc, item) => {
    const paths = item.matchPaths || [item.path];
    paths.forEach((path) => {
      acc[path] = item.id;
    });
    return acc;
  }, {}),
  "/admin/recruiter-account-management": "managed_hiring_control",
};

const ALWAYS_ALLOWED_ADMIN_PATHS = new Set(["/admin/profile"]);

export function getStoredAuthUser() {
  return tokenStorage.getVerifiedUser();
}

export function isStoredSubAdmin(user = getStoredAuthUser()) {
  if (!user || typeof user !== "object") return false;
  const role = typeof user.role === "object" ? user.role?.name : user.role;
  return normalizeRole(role) === "subadmin";
}

/** True when the stored user actually carries a permissions payload. */
export function hasKnownPermissions(user) {
  const permissions = user?.permissions;
  return Array.isArray(permissions) || Boolean(permissions && typeof permissions === "object");
}

/**
 * Frontend module ids granted to the given user, derived from the backend
 * permission entries stored on the user (`[{ module, actions }]`). Also
 * tolerates the UI-shaped permissions map (`{ id: { page, view, edit } }`).
 */
export function getGrantedFrontendModuleIds(user) {
  const granted = new Set();
  const permissions = user?.permissions;

  if (Array.isArray(permissions)) {
    permissions.forEach((entry) => {
      if (!entry?.module) return;
      if (Array.isArray(entry.actions) && entry.actions.length === 0) return;
      const frontendIds = BACKEND_TO_FRONTEND_MODULES_MAP[entry.module];
      if (frontendIds) {
        frontendIds.forEach((id) => granted.add(id));
      } else if (Object.hasOwn(FRONTEND_TO_BACKEND_MODULE_MAP, entry.module)) {
        granted.add(entry.module);
      }
    });
    return granted;
  }

  if (permissions && typeof permissions === "object") {
    Object.entries(permissions).forEach(([id, perm]) => {
      if (perm && (perm.page || perm.view || perm.edit)) {
        granted.add(id);
      }
    });
  }

  return granted;
}

/** Frontend module id responsible for a path, or null when unmapped. */
export function getFrontendModuleIdForAdminPath(pathname) {
  if (!pathname) return null;
  let bestMatch = null;
  Object.entries(ADMIN_PATH_TO_FRONTEND_MODULE_ID).forEach(([path, id]) => {
    if (pathname === path || pathname.startsWith(`${path}/`)) {
      if (!bestMatch || path.length > bestMatch.path.length) {
        bestMatch = { path, id };
      }
    }
  });
  return bestMatch?.id || null;
}

export function canSubAdminAccessAdminPath(grantedModuleIds, pathname) {
  if (!pathname) return false;
  if (
    ALWAYS_ALLOWED_ADMIN_PATHS.has(pathname) ||
    pathname.startsWith("/admin/profile/")
  ) {
    return true;
  }
  const moduleId = getFrontendModuleIdForAdminPath(pathname);
  if (!moduleId) return false;
  return grantedModuleIds?.has(moduleId) || false;
}

/** First sidebar path the sub-admin may open, falling back to My Profile. */
export function getFirstAllowedAdminPath(grantedModuleIds) {
  const item = ADMIN_MODULE_ITEMS.find((candidate) =>
    grantedModuleIds?.has(candidate.id)
  );
  return item?.path || "/admin/profile";
}

/**
 * Returns true if the current user can perform "edit" actions for the given
 * frontend module id (full admins always can; sub-admins require "edit").
 */
export function canCurrentUserEditModule(moduleId, user = getStoredAuthUser()) {
  if (!user || typeof user !== "object") return false;
  const rawRole = typeof user.role === "object" ? user.role?.name : user.role;
  const normalizedRole = normalizeRole(rawRole);
  if (!normalizedRole) return false;
  if (normalizedRole === "admin" || normalizedRole === "superadmin") return true;
  if (normalizedRole !== "subadmin") return false;
  if (!moduleId || !hasKnownPermissions(user)) return false;

  const permissions = user.permissions;
  if (Array.isArray(permissions)) {
    const backendModule = FRONTEND_TO_BACKEND_MODULE_MAP[moduleId] || moduleId;
    return permissions.some(
      (entry) =>
        (entry?.module === backendModule || entry?.module === moduleId) &&
        Array.isArray(entry.actions) &&
        entry.actions.includes("edit")
    );
  }

  return Boolean(permissions?.[moduleId]?.edit);
}

/**
 * Returns true if the current user can view the given frontend module id
 * (full admins/super-admins always can; sub-admins require "view" action).
 */
export function canCurrentUserViewModule(moduleId, user = getStoredAuthUser()) {
  if (!user || typeof user !== "object") return false;
  const rawRole = typeof user.role === "object" ? user.role?.name : user.role;
  const normalizedRole = normalizeRole(rawRole);
  if (!normalizedRole) return false;
  if (normalizedRole === "admin" || normalizedRole === "superadmin") return true;
  if (normalizedRole !== "subadmin") return false;
  if (!moduleId || !hasKnownPermissions(user)) return false;

  const permissions = user.permissions;
  if (Array.isArray(permissions)) {
    const backendModule = FRONTEND_TO_BACKEND_MODULE_MAP[moduleId] || moduleId;
    return permissions.some(
      (entry) =>
        (entry?.module === backendModule || entry?.module === moduleId) &&
        Array.isArray(entry.actions) &&
        entry.actions.includes("view")
    );
  }

  return Boolean(permissions?.[moduleId]?.view || permissions?.[moduleId]?.page);
}

/**
 * Returns true only for full Admin / Super Admin accounts (never Sub-Admins).
 */
export function isFullAdminUser(user = getStoredAuthUser()) {
  if (!user || typeof user !== "object") return false;
  const rawRole = typeof user.role === "object" ? user.role?.name : user.role;
  const normalizedRole = normalizeRole(rawRole);
  return normalizedRole === "admin" || normalizedRole === "superadmin";
}

/**
 * Returns true when user can export CSV data (full admins or sub-admins with canExportCsv).
 */
export function canCurrentUserExportSecurityCsv(user = getStoredAuthUser()) {
  if (isFullAdminUser(user)) return true;
  return (
    isStoredSubAdmin(user) &&
    canCurrentUserViewModule("security_logs", user) &&
    user?.canExportCsv === true
  );
}
