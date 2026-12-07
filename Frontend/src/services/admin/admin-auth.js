import ApiResponseMessage from "../../utils/helper/apiResponseMessage";
import {
  clearAuthStorage,
  safeSetItem,
} from "../../utils/helper/storageHelper";
import { tokenStorage } from "../../utils/helper/tokenStorage";
import { normalizeRole, isManagerRole } from "../../utils/helper/roleUtils";
import {
  extractJwtUserRole,
  loginWithCredentials,
} from "../constants/constantServices";

/**
 * Admin Login Service
 * Authenticates admin / sub-admin accounts
 */
export async function adminLogin({ email, password }) {
  try {
    const response = await loginWithCredentials({ email, password });

    if (response.data?.data?.accessToken) {
      const token = response.data.data.accessToken;
      const detectedRole = extractJwtUserRole(response.data, token);

      const isAllowedAdminRole =
        detectedRole === "" ||
        detectedRole === "admin" ||
        normalizeRole(detectedRole) === "subadmin" ||
        detectedRole === "super-admin" ||
        isManagerRole(detectedRole);

      if (!isAllowedAdminRole) {
        clearAuthStorage();
        return ApiResponseMessage.err({
          response: {
            data: {
              message:
                "Access denied. Admin portal is strictly restricted to administrator accounts.",
            },
          },
        });
      }

      clearAuthStorage();
      tokenStorage.setToken(token);
      safeSetItem("userRole", detectedRole || "admin");

      const userData = response.data?.data?.user || {
        email,
        role: detectedRole || "admin",
      };
      safeSetItem("user", JSON.stringify(userData));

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
  stopTokenExpirationWatcher();
  clearAuthStorage();
  tokenStorage.removeToken();
}
