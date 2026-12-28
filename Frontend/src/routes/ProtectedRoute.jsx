import { useEffect, useReducer, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { tokenStorage } from "../utils/helper/tokenStorage";
import {
  ensureVerifiedAuthUser,
  hydrateSessionFromCookie,
} from "../utils/helper/getTokenForPrivateApi";
import { subscribeSessionRevocation } from "../utils/sessionEvents";
import Loader from "../components/Common_ui/Loader/Loader";
import {
  isTokenValid,
  getUserRole,
  getRoleDashboard,
  hasRequiredRole,
} from "./authUtils";
import {
  canSubAdminAccessAdminPath,
  getFirstAllowedAdminPath,
  getGrantedFrontendModuleIds,
  getStoredAuthUser,
  hasKnownPermissions,
  isStoredSubAdmin,
} from "../utils/helper/subAdminAccess";
import { isManagedHiringPortalPath } from "../utils/helper/recruiterBasePath";

const MANAGED_RECRUITER_ROLES = new Set([
  "managed_hiring_recruiter",
  "managed-hiring",
  "managed_recruiter",
]);

const isManagedRecruiterSession = (userRole, verifiedUser) => {
  const roleLower = String(userRole || "").toLowerCase();
  if (MANAGED_RECRUITER_ROLES.has(roleLower)) {
    return true;
  }
  return Boolean(
    verifiedUser?.isManagedHiring ||
      verifiedUser?.isManagedHiringHr ||
      verifiedUser?.isAdminManaged ||
      verifiedUser?.portalMode === "managed_hiring"
  );
};

/**
 * ProtectedRoute Component
 * Guards routes by checking if an authentication token exists and is structurally valid.
 * Redirects unauthenticated users to the specified login route.
 * If logged in with an unauthorized role, redirects to that user's appropriate dashboard.
 *
 * @param {Object} props
 * @param {string} [props.redirectTo="/candidate-login"] - Fallback URL when token is missing/invalid
 * @param {Array<string>|string} [props.allowedRoles] - Optional roles required to access the route
 * @param {React.ReactNode} [props.children] - Children components (if not using Outlet)
 */
export default function ProtectedRoute({
  redirectTo = "/candidate-login",
  allowedRoles,
  children,
}) {
  const location = useLocation();
  const [, forceAuthCheck] = useReducer((count) => count + 1, 0);
  const token = tokenStorage.getToken();
  const tokenState = token ? tokenStorage.getPayload(token) : null;
  const isStudentTokenRole = ["student", "candidate"].includes(
    String(tokenState?.payload?.role || "").toLowerCase(),
  );
  const expiredStudentToken = Boolean(
    tokenState?.valid &&
      tokenState.expired &&
      isStudentTokenRole,
  );
  const validToken =
    token && !expiredStudentToken && isTokenValid(token) ? token : null;
  const verifiedUser = getStoredAuthUser();
  const [authVerificationFailed, setAuthVerificationFailed] = useState(false);
  const [studentSessionRefreshStatus, setStudentSessionRefreshStatus] =
    useState("idle");
  const [studentSessionRetry, setStudentSessionRetry] = useState(0);
  const isWaitingForVerification = Boolean(
    validToken && !verifiedUser && !authVerificationFailed
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.addEventListener !== "function") {
      return undefined;
    }
    window.addEventListener("hireshala:auth-cleared", forceAuthCheck);
    window.addEventListener("hireshala:auth-set", forceAuthCheck);
    window.addEventListener("hireshala:auth-verified", forceAuthCheck);
    return () => {
      window.removeEventListener("hireshala:auth-cleared", forceAuthCheck);
      window.removeEventListener("hireshala:auth-set", forceAuthCheck);
      window.removeEventListener("hireshala:auth-verified", forceAuthCheck);
    };
  }, []);

  useEffect(() => {
    if (!expiredStudentToken) {
      return undefined;
    }

    let active = true;
    void hydrateSessionFromCookie().then((result) => {
      if (!active) return;
      if (result?.success) {
        setAuthVerificationFailed(false);
        setStudentSessionRefreshStatus("idle");
      } else if (result?.error?.code === "REFRESH_FAILED") {
        setStudentSessionRefreshStatus("transient");
      } else {
        setAuthVerificationFailed(true);
        setStudentSessionRefreshStatus("idle");
      }
      forceAuthCheck();
    });

    return () => {
      active = false;
    };
  }, [expiredStudentToken, studentSessionRetry]);

  useEffect(() => {
    if (!validToken || getStoredAuthUser()) {
      return undefined;
    }

    let active = true;
    let isTransient = false;
    void ensureVerifiedAuthUser({
      onTransientError: () => {
        isTransient = true;
      },
    }).then((user) => {
      if (!active) return;
      if (!user) {
        if (isStudentTokenRole && isTransient) {
          setStudentSessionRefreshStatus("transient");
        } else {
          setAuthVerificationFailed(true);
        }
      }
    });

    return () => {
      active = false;
    };
  }, [validToken, isStudentTokenRole, studentSessionRetry]);

  useEffect(() => {
    if (!validToken) return undefined;
    return subscribeSessionRevocation(validToken, redirectTo);
  }, [validToken, redirectTo]);

  // 1. Check if token exists
  if (!token) {
    return <Navigate to={redirectTo} state={{ from: location }} replace />;
  }

  if (isStudentTokenRole && studentSessionRefreshStatus === "transient") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFD] px-4">
        <div
          role="alert"
          className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-2xs space-y-4"
        >
          <h2 className="text-lg font-bold text-slate-900">
            Reconnecting to server
          </h2>
          <p className="text-sm text-slate-600">
            Your session is being restored. Retry when the server is available.
          </p>
          <button
            type="button"
            onClick={() => {
              setStudentSessionRefreshStatus("idle");
              setStudentSessionRetry((retry) => retry + 1);
            }}
            className="inline-flex items-center justify-center rounded-xl bg-[#0052CC] hover:bg-[#0041a8] px-5 py-2.5 text-sm font-semibold text-white cursor-pointer transition-colors"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (expiredStudentToken) {
    return <Loader fullscreen />;
  }

  // 2. Check token validity (structure + non-expired exp claim)
  if (!validToken) {
    return <Navigate to={redirectTo} state={{ from: location }} replace />;
  }

  // 2b. Wait for verified /auth/me state; fail closed if verification fails
  if (isWaitingForVerification) {
    return <Loader fullscreen />;
  }

  if (authVerificationFailed || !verifiedUser) {
    return <Navigate to={redirectTo} state={{ from: location }} replace />;
  }

  // 3. Optional Role-based check (derived from verified in-memory /auth/me user)
  if (!hasRequiredRole(allowedRoles)) {
    const userRole = getUserRole();
    const targetDashboard = getRoleDashboard(userRole);
    return <Navigate to={targetDashboard || redirectTo} replace />;
  }

  // 4. Isolate normal recruiter (/recruiter/*) and managed recruiter (/premium-hr-recruiter/*) portals
  const isStandardRecruiterPath =
    location.pathname === "/recruiter" || location.pathname.startsWith("/recruiter/");
  const isManagedPortalPath = isManagedHiringPortalPath(location.pathname);
  if (isStandardRecruiterPath || isManagedPortalPath) {
    const isManagedSession = isManagedRecruiterSession(getUserRole(), verifiedUser);
    if (isStandardRecruiterPath && isManagedSession) {
      return <Navigate to="/premium-hr-recruiter/dashboard" replace />;
    }
    if (isManagedPortalPath && !isManagedSession) {
      return <Navigate to="/recruiter/dashboard" replace />;
    }
    if (isStandardRecruiterPath && !isManagedSession) {
      const needsRecruiterInfo = verifiedUser?.profileCompleted === false;
      const needsCompanyInfo =
        !needsRecruiterInfo &&
        (verifiedUser?.companyProfileCompleted === false ||
          verifiedUser?.companyCompletion?.completed === false);

      if (needsRecruiterInfo && location.pathname !== "/recruiter/info") {
        return <Navigate to="/recruiter/info" replace />;
      }
      if (
        needsCompanyInfo &&
        location.pathname !== "/recruiter/company-info" &&
        location.pathname !== "/recruiter/info"
      ) {
        return <Navigate to="/recruiter/company-info" replace />;
      }

      const rawAccountStatus = verifiedUser?.accountStatus
        ? String(verifiedUser.accountStatus).toLowerCase()
        : null;
      const isAccountRejected = rawAccountStatus === "rejected";
      const allowedRejectedPaths = new Set([
        "/recruiter/dashboard",
        "/recruiter/info",
        "/recruiter/company-info",
        "/recruiter/profile",
        "/recruiter/help-support",
      ]);
      if (
        isAccountRejected &&
        !allowedRejectedPaths.has(location.pathname)
      ) {
        return <Navigate to="/recruiter/dashboard" replace />;
      }
    }
  }

  // 5. Sub-admins may only open mapped, explicitly granted admin sections.
  // Missing permissions or unknown /admin/* routes fail closed.
  if (location.pathname.startsWith("/admin")) {
    if (isStoredSubAdmin(verifiedUser)) {
      const isProfilePath =
        location.pathname === "/admin/profile" ||
        location.pathname.startsWith("/admin/profile/");
      if (!hasKnownPermissions(verifiedUser)) {
        if (!isProfilePath) {
          return <Navigate to="/admin/profile" replace />;
        }
      } else {
        const grantedModuleIds = getGrantedFrontendModuleIds(verifiedUser);
        if (!canSubAdminAccessAdminPath(grantedModuleIds, location.pathname)) {
          return <Navigate to={getFirstAllowedAdminPath(grantedModuleIds)} replace />;
        }
      }
    }
  }

  return children || <Outlet />;
}

/**
 * GuestRoute Component
 * Prevents already authenticated users from viewing login/signup pages.
 * Automatically redirects logged-in users to their respective portal dashboard.
 */
export function GuestRoute({ children }) {
  const token = tokenStorage.getToken();

  if (token && isTokenValid(token)) {
    const userRole = getUserRole();
    const targetDashboard = getRoleDashboard(userRole);
    if (targetDashboard) {
      return <Navigate to={targetDashboard} replace />;
    }
  }

  return children || <Outlet />;
}
