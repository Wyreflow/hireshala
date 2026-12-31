import API from "../../utils/api";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";
import {
  clearAuthStorage,
  safeSetItem,
  safeSetStoredUser,
} from "../../utils/helper/storageHelper";
import PrivateApi from "../../utils/privateApi";
import { tokenStorage } from "../../utils/helper/tokenStorage";
import {
  extractJwtUserRole,
  loginWithCredentials,
} from "../constants/constantServices";

async function recruiterSignup({
  firstName,
  lastName,
  companyName,
  companyId,
  email,
  password,
  confirmPassword,
}) {
  try {
    const normalizedEmail =
      typeof email === "string" ? email.trim().toLowerCase() : email;
    const response = await API.post(
      "/recruiter/signup",
      {
        firstName: typeof firstName === "string" ? firstName.trim() : firstName,
        lastName: typeof lastName === "string" ? lastName.trim() : lastName,
        companyName:
          typeof companyName === "string" ? companyName.trim() : companyName,
        ...(companyId ? { companyId } : {}),
        email: normalizedEmail,
        password,
        confirmPassword,
      },
      { suppressErrorToast: true },
    );

    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error("Recruiter signup failed:", err);
    return ApiResponseMessage.err(err);
  }
}

const denyRecruiterLogin = (message) => {
  clearAuthStorage();
  return ApiResponseMessage.err({ response: { data: { message } } });
};

// Login
async function recruiterLogin({ email, password, portalType = "recruiter" }) {
  try {
    let recruiterProfileCompleted = false;
    let companyProfileCompleted = true;
    let isManagedRecruiter = false;
    const response = await loginWithCredentials({ email, password });

    if (response.data?.data?.accessToken) {
      const token = response.data.data.accessToken;
      const detectedRole = extractJwtUserRole(response.data, token);

      const isAllowedRecruiterRole =
        detectedRole === "" ||
        detectedRole === "recruiter" ||
        detectedRole === "employer" ||
        detectedRole === "company" ||
        detectedRole === "managed_hiring_recruiter" ||
        detectedRole === "managed_recruiter";

      if (!isAllowedRecruiterRole) {
        clearAuthStorage();
        return ApiResponseMessage.err({
          response: {
            data: {
              message:
                "Access denied. Recruiter login is strictly for recruiter/employer accounts. Candidates cannot log in here.",
            },
          },
        });
      }

      clearAuthStorage();
      tokenStorage.setToken(token);
      safeSetItem("userRole", detectedRole || "recruiter");

      // Fetch recruiter profile data after token is set
      try {
        const profileResponse = await PrivateApi.get("/recruiter/profile");

        if (profileResponse.data?.data) {
          const recruiter = profileResponse.data.data;
          recruiter.role = recruiter.role || detectedRole || "recruiter";
          recruiterProfileCompleted = Boolean(recruiter.profileCompleted);
          isManagedRecruiter = Boolean(
            recruiter.isManagedHiringHr || recruiter.isAdminManaged || recruiter.isManagedHiring
          );
          companyProfileCompleted = isManagedRecruiter
            ? true
            : Boolean(recruiter.companyId || recruiter.companyCompletion?.completed);
          recruiter.companyProfileCompleted = companyProfileCompleted;

          // Store verified user data in memory and minimized metadata in storage
          tokenStorage.setVerifiedUser(recruiter);
          safeSetStoredUser(recruiter);

          // Store recruiter info
          const recruiterEmail = recruiter.email || recruiter.corporateEmail || email || "";

          tokenStorage.setRecruiterSignupInfo?.(
            recruiter.firstName || "",
            recruiter.lastName || "",
            recruiterEmail,
            recruiter.companyName || ""
          );

          if (recruiter.uniqueId || recruiter.recruiterId) {
            tokenStorage.setRecruiterUniqueId?.(recruiter.uniqueId || recruiter.recruiterId);
          }

          const isManagedAccount = Boolean(
            recruiter.isManagedHiring ||
            recruiter.isManagedHiringHr ||
            recruiter.isAdminManaged ||
            recruiter.managedHiringHrId ||
            recruiter.portalMode === "managed_hiring" ||
            response.data?.data?.user?.isManagedHiring ||
            detectedRole === "managed_hiring_recruiter" ||
            detectedRole === "managed_recruiter"
          );

          if (portalType === "managed" && !isManagedAccount) {
            return denyRecruiterLogin(
              "Access denied. This login is strictly restricted to admin-assigned recruiters."
            );
          }

          if (portalType !== "managed" && isManagedAccount) {
            return denyRecruiterLogin(
              "Please sign in using the dedicated Managed Hiring login portal."
            );
          }

          if (isManagedAccount) {
            tokenStorage.setVerifiedUser({
              ...recruiter,
              isManagedHiring: true,
              portalMode: "managed_hiring",
            });
            safeSetItem("recruiterPortalMode", "managed_hiring");
            return ApiResponseMessage.success({
              ...response.data,
              isManagedHiring: true,
              portalMode: "managed_hiring",
            });
          }
        } else {
          clearAuthStorage();
          return ApiResponseMessage.err({
            response: {
              data: {
                message:
                  "Access denied. Your account is not registered as a recruiter.",
              },
            },
          });
        }
      } catch (profileErr) {
        clearAuthStorage();
        return ApiResponseMessage.err(profileErr);
      }
    }

    const needsProfileCompletion = Boolean(
      !isManagedRecruiter && (!recruiterProfileCompleted || !companyProfileCompleted)
    );
    const nextOnboardingPath = !recruiterProfileCompleted
      ? "/recruiter/info"
      : "/recruiter/company-info";
    const isFirstLogin = Boolean(
      response.data?.data?.user?.isFirstLogin && !recruiterProfileCompleted
    );

    return ApiResponseMessage.success({
      ...response.data,
      isFirstLogin,
      needsProfileCompletion,
      nextOnboardingPath,
    });
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}

/**
 * Public directory of verified companies for the signup autocomplete.
 */
async function getCompanyDirectory(params = {}) {
  try {
    const response = await API.get("/companies/directory", { params });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export {
  changeEmailHandler,
  sendOtpHandler,
  changePasswordHandler,
  resetPasswordHandler,
  ForotPasswordHandler,
  logoutHandler,
  verifyOtpHandler,
  VerifyPasswordHandler,
} from "../constants/constantServices";

export { getCompanyDirectory, recruiterSignup, recruiterLogin };

export default recruiterSignup;
