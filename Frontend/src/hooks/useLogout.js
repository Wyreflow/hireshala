import { useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";

import { clearAuthStorage } from "../utils/helper/storageHelper";
import {
  ADMIN_LOGIN_ROUTE,
  isManagedHiringPortalPath,
} from "../utils/helper/recruiterBasePath";
import { tokenStorage } from "../utils/helper/tokenStorage";
import { logoutHandler as recruiterLogoutHandler } from "../services/recruiter/recruiter-auth";
import { logoutHandler as candidateLogoutHandler } from "../services/constants/constantServices";
import { stopTokenExpirationWatcher } from "../utils/session/tokenExpirationHandler";

const LOGOUT_CONFIGS = {
  recruiter: {
    handler: recruiterLogoutHandler,
    redirect: "/recruiter-login",
    message: "Signed out successfully!",
  },
  candidate: {
    handler: candidateLogoutHandler,
    redirect: "/candidate-login",
    message: "Signed out successfully!",
  },
  admin: {
    handler: candidateLogoutHandler,
    redirect: "/",
    message: "Signed out successfully!",
  },
};

/**
 * Universal useLogout hook across Recruiter, Candidate, and Admin roles.
 * Handles API revocation, token & storage cleanup, toast notification, and route redirection.
 */
export function useLogout(role = "recruiter") {
  const navigate = useNavigate();
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);

  const openLogoutModal = useCallback(() => setIsLogoutModalOpen(true), []);
  const closeLogoutModal = useCallback(() => setIsLogoutModalOpen(false), []);

  const handleSignOut = useCallback(async () => {
    setIsLogoutModalOpen(false);
    const config = LOGOUT_CONFIGS[role] || LOGOUT_CONFIGS.recruiter;
    const isManagedPortalLogout =
      role === "recruiter" &&
      (isManagedHiringPortalPath(window.location.pathname) ||
        localStorage.getItem("recruiterPortalMode") === "managed_hiring");

    if (config.handler) {
      try {
        await config.handler();
      } catch (err) {
        console.error(`❌ [LOGOUT] Error during ${role} logout:`, err);
      }
    }

    stopTokenExpirationWatcher();
    tokenStorage.removeToken();
    clearAuthStorage();
    toast.success(config.message);
    navigate(isManagedPortalLogout ? ADMIN_LOGIN_ROUTE : config.redirect, {
      replace: true,
    });
  }, [role, navigate]);

  return {
    isLogoutModalOpen,
    openLogoutModal,
    closeLogoutModal,
    handleSignOut,
  };
}

export default useLogout;
