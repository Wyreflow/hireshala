import ApiResponseMessage from "../../utils/helper/apiResponseMessage";
import {
  clearAuthStorage,
  safeSetItem,
  safeSetStoredUser,
} from "../../utils/helper/storageHelper";
import PrivateApi from "../../utils/privateApi";
import API from "../../utils/api";
import { tokenStorage } from "../../utils/helper/tokenStorage";
import { normalizeRole, isManagerRole } from "../../utils/helper/roleUtils";
import {
  extractJwtUserRole,
  loginWithCredentials,
} from "../constants/constantServices";

const RECRUITER_ROLES = new Set([
  "recruiter",
  "employer",
  "company",
  "managed_hiring_recruiter",
  "managed_recruiter",
]);

const denyAdminLogin = (message) => {
  clearAuthStorage();
  return ApiResponseMessage.err({ response: { data: { message } } });
};

async function authenticateManagedRecruiter({ response, token, detectedRole, email }) {
  clearAuthStorage();
  tokenStorage.setToken(token);
  safeSetItem("userRole", detectedRole || "recruiter");

  try {
    const profileResponse = await PrivateApi.get("/recruiter/profile");
    const recruiter = profileResponse.data?.data;

    if (!recruiter) {
      return denyAdminLogin("Access denied. Your account is not registered as a recruiter.");
    }

    const isManagedAccount = Boolean(
      recruiter.isManagedHiring ||
        recruiter.isManagedHiringHr ||
        recruiter.isAdminManaged ||
        recruiter.managedHiringHrId ||
        recruiter.portalMode === "managed_hiring" ||
        response.data?.data?.user?.isManagedHiring ||
        response.data?.data?.user?.portalMode === "managed_hiring" ||
        detectedRole === "managed_hiring_recruiter" ||
        detectedRole === "managed_recruiter"
    );

    if (!isManagedAccount) {
      return denyAdminLogin(
        "Access denied. Regular recruiters must sign in via the Recruiter Login portal."
      );
    }

    recruiter.role = recruiter.role || detectedRole || "recruiter";
    recruiter.isManagedHiring = true;
    recruiter.portalMode = "managed_hiring";

    tokenStorage.setVerifiedUser({
      ...recruiter,
      role: recruiter.role,
      isManagedHiring: true,
      portalMode: "managed_hiring",
    });
    safeSetStoredUser(recruiter);
    safeSetItem("recruiterPortalMode", "managed_hiring");

    tokenStorage.setRecruiterSignupInfo?.(
      recruiter.firstName || "",
      recruiter.lastName || "",
      recruiter.email || recruiter.corporateEmail || email || "",
      recruiter.companyName || ""
    );

    if (recruiter.uniqueId || recruiter.recruiterId) {
      tokenStorage.setRecruiterUniqueId?.(recruiter.uniqueId || recruiter.recruiterId);
    }

    return ApiResponseMessage.success({
      ...response.data,
      isManagedHiring: true,
      portalMode: "managed_hiring",
    });
  } catch (profileErr) {
    clearAuthStorage();
    return ApiResponseMessage.err(profileErr);
  }
}

/**
 * Admin Login Service
 * Authenticates admin, sub-admin, manager, and managed/premium recruiter accounts.
 */
export async function adminLogin({ email, password }) {
  try {
    const response = await loginWithCredentials({
      email,
      password,
      portal: "admin",
    });

    if (response.data?.data?.accessToken) {
      const token = response.data.data.accessToken;
      const detectedRole = extractJwtUserRole(response.data, token);

      if (RECRUITER_ROLES.has(detectedRole)) {
        return authenticateManagedRecruiter({
          response,
          token,
          detectedRole,
          email,
        });
      }

      const isAllowedAdminRole =
        detectedRole === "" ||
        detectedRole === "admin" ||
        normalizeRole(detectedRole) === "subadmin" ||
        detectedRole === "super-admin" ||
        isManagerRole(detectedRole);

      if (!isAllowedAdminRole) {
        return denyAdminLogin(
          "Access denied. This portal is restricted to administrator, manager, and premium recruiter accounts."
        );
      }

      clearAuthStorage();
      tokenStorage.setToken(token);
      safeSetItem("userRole", detectedRole || "admin");

      const userData = response.data?.data?.user || {
        email,
        role: detectedRole || "admin",
      };
      tokenStorage.setVerifiedUser(userData);
      safeSetStoredUser(userData);

      return ApiResponseMessage.success(response.data);
    }

    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error("Admin login failed:", err);
    return ApiResponseMessage.err(err);
  }
}

import { stopTokenExpirationWatcher } from "../../utils/session/tokenExpirationHandler";

/**
 * Admin Logout Service
 */
export function adminLogout() {
  const currentToken = tokenStorage.getToken();
  stopTokenExpirationWatcher();
  clearAuthStorage();
  tokenStorage.removeToken();
  if (currentToken) {
    void Promise.resolve(
      API.post("/auth/logout", null, {
        withCredentials: true,
        suppressErrorToast: true,
        headers: { Authorization: `Bearer ${currentToken}` },
      })
    ).catch(() => {});
  }
}
