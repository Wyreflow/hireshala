import API from "../../../utils/api";
import { jwtDecode } from "jwt-decode";
import PrivateApi from "../../../utils/privateApi";
import { tokenStorage } from "../../../utils/helper/tokenStorage";
import {
  safeSetItem,
  safeSetStoredUser,
  clearAuthStorage,
  clearCandidateAuthStorage,
  clearFormPersistenceStorage,
} from "../../../utils/helper/storageHelper";
import ApiResponseMessage from "../../../utils/helper/apiResponseMessage";

function getResponseProfileCompletion(responseData) {
  return (
    responseData?.data?.user?.profileCompletionPercentage ??
    responseData?.data?.profileCompletionPercentage ??
    responseData?.profileCompletionPercentage
  );
}

async function resolveProfileData(responseData) {
  const profileObj =
    responseData?.data?.user || responseData?.data || responseData;
  const responsePercentage = getResponseProfileCompletion(responseData);
  if (responsePercentage !== undefined && responsePercentage !== null) {
    return { profileObj, percentage: responsePercentage };
  }

  const profileRes = await PrivateApi.get("/candidate/profile");
  const fetchedObj = profileRes.data?.data || profileRes.data;
  return {
    profileObj: fetchedObj || profileObj,
    percentage:
      fetchedObj?.profileCompletionPercentage ??
      fetchedObj?.completionPercentage ??
      fetchedObj?.percentage ??
      0,
  };
}

function storeProfileSignupInfo(profileObj) {
  if (!profileObj) return;

  const firstName = profileObj.firstName || profileObj.first || "";
  const lastName = profileObj.lastName || profileObj.last || "";
  if (firstName || lastName) {
    tokenStorage.setCandidateSignupInfo(
      firstName,
      lastName,
      profileObj.email || "",
    );
  }
}

function updateProfileCompletion(responseData, percentage) {
  if (!responseData || typeof responseData !== "object") return;

  responseData.profileCompletionPercentage = percentage;
  if (!responseData.data || typeof responseData.data !== "object") return;

  responseData.data.profileCompletionPercentage = percentage;
  if (
    responseData.data.user &&
    typeof responseData.data.user === "object"
  ) {
    responseData.data.user.profileCompletionPercentage = percentage;
  }
}

function syncStoredUserProfile(profileObj, percentage) {
  try {
    const storedUser = localStorage.getItem("user");
    if (!storedUser) return;

    const userObj = JSON.parse(storedUser);
    userObj.profileCompletionPercentage = percentage;
    if (profileObj?.firstName) userObj.firstName = profileObj.firstName;
    if (profileObj?.lastName) userObj.lastName = profileObj.lastName;
    if (profileObj?.firstName && profileObj?.lastName) {
      userObj.name = `${profileObj.firstName} ${profileObj.lastName}`.trim();
    }
    safeSetStoredUser(userObj);
  } catch {
    // Ignore storage sync errors
  }
}

async function attachProfilePercentage(responseData) {
  try {
    const { profileObj, percentage } = await resolveProfileData(responseData);
    storeProfileSignupInfo(profileObj);
    const numericPercentage = Number(percentage) || 0;
    updateProfileCompletion(responseData, numericPercentage);
    syncStoredUserProfile(profileObj, numericPercentage);
  } catch (error) {
    console.error(
      "Error attaching candidate profile percentage during login:",
      error,
    );
  }
}

function extractUserRole(responseData, token) {
  let role =
    responseData?.data?.user?.role ||
    responseData?.data?.user?.userRole ||
    responseData?.data?.user?.type ||
    responseData?.data?.user?.userType ||
    responseData?.data?.user?.roleName ||
    responseData?.data?.role ||
    responseData?.data?.userRole ||
    responseData?.data?.type ||
    responseData?.data?.userType ||
    responseData?.data?.roleName ||
    responseData?.user?.role ||
    responseData?.user?.userRole ||
    responseData?.role;

  if (!role && token) {
    try {
      const payloadObj = tokenStorage.getPayload(token);
      if (payloadObj?.valid && payloadObj?.payload) {
        const p = payloadObj.payload;
        role = p.role || p.userRole || p.type || p.userType || p.roleName;
      }
    } catch {
      // Ignore payload decode errors
    }
  }

  return role ? String(role).toLowerCase() : "";
}

function getStoredUserIdentity() {
  try {
    const raw = localStorage.getItem("user");
    if (!raw) return { id: "", email: "" };
    const parsed = JSON.parse(raw);
    return {
      id: String(parsed?._id || parsed?.id || parsed?.candidateId || ""),
      email: String(parsed?.email || "").trim().toLowerCase(),
    };
  } catch {
    return { id: "", email: "" };
  }
}

function validateCandidateLogin(
  responseData,
  token,
  preserveUnrelatedAuthStorage = false,
) {
  const detectedRole = extractUserRole(responseData, token);
  const isAllowedCandidateRole =
    detectedRole === "" ||
    detectedRole === "candidate" ||
    detectedRole === "student" ||
    detectedRole === "user";
  const hasRecruiterFields =
    Boolean(responseData?.data?.user?.companyName) ||
    Boolean(responseData?.data?.companyName) ||
    Boolean(responseData?.user?.companyName) ||
    Boolean(responseData?.data?.user?.corporateEmail);

  if (!isAllowedCandidateRole || hasRecruiterFields) {
    if (!preserveUnrelatedAuthStorage) {
      clearAuthStorage();
    }

    return {
      detectedRole,
      error: ApiResponseMessage.err({
        response: {
          data: {
            message:
              "Access denied. Candidate login is only for candidate/student accounts. Recruiter and Admin users cannot log in here.",
          },
        },
      }),
    };
  }

  return { detectedRole, error: null };
}

async function initializeCandidateSession(
  responseData,
  token,
  detectedRole,
  { preserveUnrelatedAuthStorage = false, fallbackEmail = "" } = {},
) {
  const previousIdentity = getStoredUserIdentity();
  const incomingUser = responseData?.data?.user;
  const incomingId = String(
    incomingUser?._id || incomingUser?.id || incomingUser?.candidateId || "",
  );
  const incomingEmail = String(incomingUser?.email || fallbackEmail || "")
    .trim()
    .toLowerCase();
  const isDifferentUser =
    (previousIdentity.id && incomingId && previousIdentity.id !== incomingId) ||
    (previousIdentity.email &&
      incomingEmail &&
      previousIdentity.email !== incomingEmail);

  if (preserveUnrelatedAuthStorage) {
    clearCandidateAuthStorage();
  } else {
    clearAuthStorage();
  }

  if (isDifferentUser) {
    clearFormPersistenceStorage();
  }

  tokenStorage.setToken(token);
  safeSetItem("userRole", detectedRole || "candidate");
  if (incomingUser) {
    incomingUser.role = incomingUser.role || detectedRole || "candidate";
    const provider =
      incomingUser.authProvider || incomingUser.provider || incomingUser.type;
    if (provider) {
      safeSetItem("userType", provider);
    }
    tokenStorage.setVerifiedUser(incomingUser);
    safeSetStoredUser(incomingUser);
    tokenStorage.setCandidateSignupInfo(
      incomingUser.firstName || incomingUser.name?.split(" ")[0] || "",
      incomingUser.lastName ||
        incomingUser.name?.split(" ").slice(1).join(" ") ||
        "",
      incomingUser.email || fallbackEmail || "",
    );
  } else {
    tokenStorage.setVerifiedUser({
      role: detectedRole || "candidate",
      email: fallbackEmail || "",
    });
  }
  await attachProfilePercentage(responseData);
}

async function candidateSignup({
  firstName,
  lastName,
  email,
  password,
  confirmPassword,
}) {
  try {
    const normalizedEmail =
      typeof email === "string" ? email.trim().toLowerCase() : email;
    const response = await API.post("/candidate/signup", {
      firstName,
      lastName,
      email: normalizedEmail,
      password,
      confirmPassword,
    }, { suppressErrorToast: true });
    // Signup does not return token - user must verify email via OTP first
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}

async function finalizeCandidateLoginResponse(
  response,
  normalizedEmail,
  preserveUnrelatedAuthStorage = false,
) {
  if (response.data?.data?.accessToken) {
    const token = response.data.data.accessToken;
    const { detectedRole, error } = validateCandidateLogin(
      response.data,
      token,
      preserveUnrelatedAuthStorage,
    );
    if (error) return error;

    await initializeCandidateSession(response.data, token, detectedRole, {
      preserveUnrelatedAuthStorage,
      fallbackEmail: normalizedEmail,
    });
  }
  return ApiResponseMessage.success(response.data);
}

async function candidateLogin({
  email,
  password,
  preserveUnrelatedAuthStorage = false,
}) {
  try {
    const normalizedEmail =
      typeof email === "string" ? email.trim().toLowerCase() : email;
    const response = await API.post(
      "/auth/login",
      {
        email: normalizedEmail,
        password,
      },
      { suppressErrorToast: true },
    );
    return await finalizeCandidateLoginResponse(
      response,
      normalizedEmail,
      preserveUnrelatedAuthStorage,
    );
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}

async function sendCandidateLoginOtp({ email }) {
  try {
    const normalizedEmail =
      typeof email === "string" ? email.trim().toLowerCase() : email;
    const response = await API.post(
      "/auth/candidate/login-otp/send",
      { email: normalizedEmail },
      { suppressErrorToast: true },
    );
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}

async function sendCandidateLoginOtp({ email }) {
  try {
    const normalizedEmail =
      typeof email === "string" ? email.trim().toLowerCase() : email;
    const response = await API.post(
      "/auth/candidate/login-otp/send",
      { email: normalizedEmail },
      { suppressErrorToast: true },
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

async function verifyCandidateLoginOtp({ email, otp }) {
  try {
    const normalizedEmail =
      typeof email === "string" ? email.trim().toLowerCase() : email;
    const response = await API.post(
      "/auth/candidate/login-otp/verify",
      { email: normalizedEmail, otp },
      { suppressErrorToast: true },
    );
    if (response.data?.data?.accessToken) {
      const token = response.data.data.accessToken;
      const { detectedRole, error } = validateCandidateLogin(
        response.data,
        token,
      );
      if (error) return error;

      await initializeCandidateSession(response.data, token, detectedRole, {
        fallbackEmail: normalizedEmail,
      });
    }
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

function extractTokenEmail(token) {
  if (!token || typeof token !== "string") return "";
  try {
    // Structural JWT decode only to compare third-party Google claim email before
    // storing a session; backend /auth/google remains authoritative for token verification.
    if (token.split(".").length !== 3) return "";
    const payload = jwtDecode(token);
    if (!payload || typeof payload !== "object" || !payload.email) return "";
    return String(payload.email).trim().toLowerCase();
  } catch {
    return "";
  }
}

// no bugs
async function googleLoginHandler(tokenInput) {
  try {
    // Google authentication libraries don't always return the token in the same property name.
    const tokenVal =
      typeof tokenInput === "string"
        ? tokenInput
        : tokenInput?.id_token ||
          tokenInput?.credential ||
          tokenInput?.access_token ||
          tokenInput?.token ||
          "";
    // api call to backend sending as 'body'
    const response = await API.post(
      "/auth/google",
      {
        token: tokenVal,
        idToken: tokenVal,
        credential: tokenVal,
        accessToken:
          typeof tokenInput === "object" ? tokenInput?.access_token : tokenVal,
      },
      { suppressErrorToast: true },
    );

    const tokenEmail = extractTokenEmail(tokenVal);
    const returnedEmail = String(
      response.data?.data?.user?.email || response.data?.user?.email || "",
    )
      .trim()
      .toLowerCase();

    if (tokenEmail && returnedEmail && tokenEmail !== returnedEmail) {
      clearAuthStorage();
      return ApiResponseMessage.err({
        response: {
          data: {
            code: "GOOGLE_EMAIL_MISMATCH",
            message: `This Google account (${tokenEmail}) is linked to ${returnedEmail}. Please log in using ${returnedEmail}.`,
          },
        },
      });
    }

    if (response.data?.data?.accessToken) {
      const token = response.data.data.accessToken;
      const { detectedRole, error } = validateCandidateLogin(
        response.data,
        token,
      );
      if (error) return error;

      await initializeCandidateSession(response.data, token, detectedRole);
    }
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export {
  candidateLogin,
  candidateSignup,
  googleLoginHandler,
  sendCandidateLoginOtp,
  verifyCandidateLoginOtp,
};
