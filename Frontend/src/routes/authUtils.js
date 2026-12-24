import { tokenStorage } from "../utils/helper/tokenStorage";
import { normalizeRole, isManagerRole } from "../utils/helper/roleUtils";

/**
 * Validates whether the token is a structurally valid JWT
 * and removes it if completely invalid/corrupted
 * @param {string} token - The token to validate
 * @returns {boolean} - True if token is valid, false otherwise
 */
export const isTokenValid = (token) => {
  if (!token || typeof token !== "string" || token.trim() === "" || token === "null" || token === "undefined") {
    return false;
  }

  try {
    const { valid, expired, payload } = tokenStorage.getPayload(token);
    if (!valid || !payload) {
      tokenStorage.removeToken();
      return false;
    }
    if (expired) {
      const role = String(payload.role || "").toLowerCase();
      if (!["student", "candidate"].includes(role)) {
        tokenStorage.removeToken();
      }
      return false;
    }
    return true;
  } catch (error_) {
    console.warn("Token payload decoding failed:", error_?.message);
    tokenStorage.removeToken();
    return false;
  }
};

/**
 * Helper to extract role from JWT token payload
 */
export const getRoleFromToken = (token) => {
  if (!token) return null;
  try {
    const { payload } = tokenStorage.getPayload(token);
    if (!payload) return null;
    return payload.role || payload.userRole || payload.type || payload.userType || payload.roleName || null;
  } catch (error_) {
    console.warn("Failed to get role from token payload:", error_?.message);
    return null;
  }
};

const extractRoleField = (obj) => {
  if (!obj || typeof obj !== "object") return null;
  const rawRole = obj.role || obj.userRole || obj.type || obj.userType || obj.roleName || null;
  if (rawRole && typeof rawRole === "object") {
    return rawRole.name || null;
  }
  return rawRole;
};

/**
 * Extracts user role strictly from verified in-memory /auth/me state or
 * a valid, non-expired JWT payload. Never trusts mutable localStorage keys.
 * @returns {string|null} - User role or null if not found
 */
export const getUserRole = () => {
  const verifiedUser = tokenStorage.getVerifiedUser();
  const verifiedRole = extractRoleField(verifiedUser);
  if (verifiedRole) return verifiedRole;

  const token = tokenStorage.getToken();
  if (!isTokenValid(token)) return null;
  return getRoleFromToken(token);
};

/**
 * Maps role name to corresponding dashboard route path
 */
export const getRoleDashboard = (role) => {
  const activeRole = String(role || "").toLowerCase();
  if (
    activeRole === "managed_hiring_recruiter" ||
    activeRole === "managed-hiring" ||
    activeRole === "managed_recruiter"
  ) {
    return "/premium-hr-recruiter/dashboard";
  }
  if (activeRole === "recruiter" || activeRole === "employer" || activeRole === "company") {
    const verifiedUser = tokenStorage.getVerifiedUser();
    if (
      verifiedUser?.isManagedHiring ||
      verifiedUser?.isManagedHiringHr ||
      verifiedUser?.isAdminManaged ||
      verifiedUser?.portalMode === "managed_hiring"
    ) {
      return "/premium-hr-recruiter/dashboard";
    }
    return "/recruiter/dashboard";
  }
  if (activeRole === "candidate" || activeRole === "student") {
    return "/student/dashboard";
  }
  if (activeRole === "admin" || normalizeRole(activeRole) === "subadmin") {
    return "/admin/dashboard";
  }
  if (isManagerRole(activeRole)) {
    return "/premium-job-manager";
  }
  return null;
};

/**
 * Checks if user has required role
 * @param {Array<string>|string|undefined} allowedRoles - Allowed roles
 * @returns {boolean} - True if user has required role or no role check needed
 */
export const hasRequiredRole = (allowedRoles) => {
  if (!allowedRoles) {
    return true;
  }

  const userRole = getUserRole();
  if (!userRole) {
    return false;
  }

  const rolesArray = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
  const normalizeForComparison = (value) => {
    if (normalizeRole(value) === "subadmin") return "subadmin";
    if (isManagerRole(value)) return "manager";
    return String(value).toLowerCase();
  };
  const userRoleLower = normalizeForComparison(userRole);
  const allowedLower = rolesArray.map(normalizeForComparison);

  return allowedLower.includes(userRoleLower);
};
