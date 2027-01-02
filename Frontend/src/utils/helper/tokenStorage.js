import { jwtDecode } from "jwt-decode";

let memoryAccessToken = null;
let memoryVerifiedUser = null;

if (typeof window !== "undefined") {
  window.addEventListener("hireshala:auth-cleared", () => {
    memoryAccessToken = null;
    memoryVerifiedUser = null;
  });
}

const isValidToken = (token) => {
  if (typeof token !== "string") {
    return false;
  }
  const jwtPattern = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
  return jwtPattern.test(token) && token.length < 10000;
};

const readUserUniqueId = (user, userIdFields, formatDerivedId) => {
  if (!user) return "";

  const parsed = JSON.parse(user);
  if (parsed.uniqueId) return parsed.uniqueId;
  for (const field of userIdFields) {
    if (parsed[field]) return parsed[field];
  }
  if (parsed.id || parsed._id) {
    return formatDerivedId(String(parsed.id || parsed._id));
  }
  return "";
};

const readSignupUniqueId = (signupInfoKey) => {
  const signupInfo = localStorage.getItem(signupInfoKey);
  if (!signupInfo) return "";
  return JSON.parse(signupInfo).uniqueId || "";
};

const readTokenUniqueId = (token, formatDerivedId) => {
  if (!token) return "";

  const { payload } = tokenStorage.getPayload(token);
  if (payload?.uniqueId) return payload.uniqueId;
  if (payload?.sub || payload?.id) {
    return formatDerivedId(String(payload.sub || payload.id));
  }
  return "";
};

const getUniqueId = ({
  storageKey,
  userIdFields,
  signupInfoKey,
  formatDerivedId,
  fallback,
  errorMessage,
}) => {
  try {
    const explicit = localStorage.getItem(storageKey);
    if (explicit) return explicit;

    const userUniqueId = readUserUniqueId(
      localStorage.getItem("user"),
      userIdFields,
      formatDerivedId
    );
    if (userUniqueId) return userUniqueId;

    const signupUniqueId = readSignupUniqueId(signupInfoKey);
    if (signupUniqueId) return signupUniqueId;

    const tokenUniqueId = readTokenUniqueId(
      tokenStorage.getToken(),
      formatDerivedId
    );
    return tokenUniqueId || fallback;
  } catch (error) {
    console.error(errorMessage, error);
    return fallback;
  }
};

const getCandidateFullNamePart = (name, part) =>
  part === "first"
    ? name.split(" ")[0]
    : name.split(" ").slice(1).join(" ");

const getCandidateNamePart = ({
  signupField,
  storageKey,
  userField,
  tokenField,
  fullNamePart,
  errorMessage,
}) => {
  try {
    const signupInfo = localStorage.getItem("candidate-signup-info");
    if (signupInfo) {
      const parsed = JSON.parse(signupInfo);
      if (parsed[signupField]) return parsed[signupField];
    }

    const storedName = localStorage.getItem(storageKey);
    if (storedName) return storedName;

    const user = localStorage.getItem("user");
    if (user) {
      const parsedUser = JSON.parse(user);
      if (parsedUser[userField]) return parsedUser[userField];
      if (parsedUser.name) {
        return getCandidateFullNamePart(parsedUser.name, fullNamePart);
      }
    }

    const token = tokenStorage.getToken();
    if (token) {
      const { payload } = tokenStorage.getPayload(token);
      if (payload?.[tokenField]) return payload[tokenField];
      if (payload?.name) {
        return getCandidateFullNamePart(payload.name, fullNamePart);
      }
    }

    return "";
  } catch (error) {
    console.error(errorMessage, error);
    return "";
  }
};

const tokenStorage = {
  setToken: (token) => {
    if (token && isValidToken(token)) {
      memoryAccessToken = token;
      try {
        localStorage.removeItem("token");
        localStorage.removeItem("accessToken");
        localStorage.removeItem("refreshToken");
      } catch {
        // Ignore storage cleanup errors
      }
      if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
        window.dispatchEvent(new Event("hireshala:auth-set"));
      }
    } else if (token) {
      console.warn("⚠️ [TOKEN STORAGE] Invalid token format - not storing");
    } else {
      console.warn("⚠️ [TOKEN STORAGE] No token provided");
    }
  },

  getPayload: (token) => {
    try {
      const payload = jwtDecode(token);
      if (!payload || typeof payload !== "object") {
        return { valid: false, expired: false, payload: null };
      }
      const hasExp = typeof payload.exp === "number" && Number.isFinite(payload.exp);
      return {
        valid: hasExp,
        expired: !hasExp || payload.exp * 1000 <= Date.now(),
        payload,
      };
    } catch {
      return {
        valid: false,
        expired: false,
        payload: null,
      };
    }
  },

  getToken: () => {
    return memoryAccessToken;
  },

  setVerifiedUser: (user) => {
    if (user && typeof user === "object") {
      memoryVerifiedUser = { ...user };
    } else {
      memoryVerifiedUser = null;
    }
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new Event("hireshala:auth-verified"));
    }
  },

  getVerifiedUser: () => {
    return memoryVerifiedUser;
  },

  clearVerifiedUser: () => {
    memoryVerifiedUser = null;
  },

  removeToken: () => {
    memoryAccessToken = null;
    memoryVerifiedUser = null;
    try {
      localStorage.removeItem("token");
      localStorage.removeItem("accessToken");
      localStorage.removeItem("refreshToken");
      // Also clear the token expired flag when removing token
      sessionStorage.removeItem("tokenExpiredFlag");
    } catch (err) {
      console.error("Failed to remove token:", err);
    }
  },

  hasToken: () => {
    return Boolean(memoryAccessToken);
  },

  userData: () => {
    return localStorage.getItem("user");
  },

  // Store candidate firstName from API response
  setCandidateFirstName: (firstName) => {
    try {
      if (firstName && typeof firstName === "string") {
        localStorage.setItem("candidate-firstName", firstName);
      }
    } catch (err) {
      console.error("Failed to store candidate firstName:", err);
    }
  },

  // Get candidate firstName from localStorage
  getCandidateFirstName: () =>
    getCandidateNamePart({
      signupField: "firstName",
      storageKey: "candidate-firstName",
      userField: "firstName",
      tokenField: "firstName",
      fullNamePart: "first",
      errorMessage: "Failed to get candidate firstName:",
    }),

  // Store candidate lastName from API response
  setCandidateLastName: (lastName) => {
    try {
      if (lastName && typeof lastName === "string") {
        localStorage.setItem("candidate-lastName", lastName);
      }
    } catch (err) {
      console.error("Failed to store candidate lastName:", err);
    }
  },

  // Get candidate lastName from localStorage
  getCandidateLastName: () =>
    getCandidateNamePart({
      signupField: "lastName",
      storageKey: "candidate-lastName",
      userField: "lastName",
      tokenField: "lastName",
      fullNamePart: "last",
      errorMessage: "Failed to get candidate lastName:",
    }),

  // Store candidate signup info (firstName, lastName and email)
  setCandidateSignupInfo: (firstName, lastName, email) => {
    try {
      const signupInfo = {
        firstName: firstName || "",
        lastName: lastName || "",
        email: email || "",
      };
      localStorage.setItem("candidate-signup-info", JSON.stringify(signupInfo));
      // Also store firstName separately for Header
      if (firstName) {
        localStorage.setItem("candidate-firstName", firstName);
      }
      // Store lastName separately if needed
      if (lastName) {
        localStorage.setItem("candidate-lastName", lastName);
      }
    } catch (err) {
      console.error("Failed to store candidate signup info:", err);
    }
  },

  // Get candidate signup info from localStorage
  getCandidateSignupInfo: () => {
    try {
      const signupInfo = localStorage.getItem("candidate-signup-info");
      if (signupInfo) {
        return JSON.parse(signupInfo);
      }
      return { firstName: "", lastName: "", email: "" };
    } catch (err) {
      console.error("Failed to get candidate signup info:", err);
      return { firstName: "", lastName: "", email: "" };
    }
  },

  // Get candidate email from localStorage
  getCandidateEmail: () => {
    try {
      const signupInfo = localStorage.getItem("candidate-signup-info");
      if (signupInfo) {
        const parsed = JSON.parse(signupInfo);
        if (parsed.email) return parsed.email;
      }
      const user = localStorage.getItem("user");
      if (user) {
        const parsed = JSON.parse(user);
        if (parsed.email) return parsed.email;
      }
      const token = tokenStorage.getToken();
      if (token) {
        const { payload } = tokenStorage.getPayload(token);
        if (payload?.email) return payload.email;
      }
      return "";
    } catch (err) {
      console.error("Failed to get candidate email:", err);
      return "";
    }
  },

  getUserName: () => {
    try {
      const first = tokenStorage.getCandidateFirstName();
      const last = tokenStorage.getCandidateLastName();
      if (first) {
        return `${first} ${last}`.trim();
      }
      const user = localStorage.getItem("user");
      if (user) {
        const parsedUser = JSON.parse(user);
        if (parsedUser.name) return parsedUser.name;
        if (parsedUser.firstName)
          return `${parsedUser.firstName} ${parsedUser.lastName || ""}`.trim();
      }
      return "";
    } catch (err) {
      console.error("Failed to get user name:", err);
      return "";
    }
  },

  getUserEmail: () => {
    try {
      return tokenStorage.getCandidateEmail();
    } catch (err) {
      console.error("Failed to get user email:", err);
      return "";
    }
  },

  getAuthenticatedUserEmail: () => {
    try {
      if (memoryVerifiedUser?.email) {
        return String(memoryVerifiedUser.email).trim();
      }
      const user = localStorage.getItem("user");
      if (user) {
        const parsed = JSON.parse(user);
        if (parsed?.email) return String(parsed.email).trim();
      }
      const token = tokenStorage.getToken();
      if (token) {
        const { payload } = tokenStorage.getPayload(token);
        if (payload?.email) return String(payload.email).trim();
      }
      return "";
    } catch (err) {
      console.error("Failed to get authenticated user email:", err);
      return "";
    }
  },

  resolveAuthenticatedEmail: (profile) => {
    const profileEmail = String(profile?.email || "").trim();
    if (profileEmail) return profileEmail;
    return tokenStorage.getAuthenticatedUserEmail();
  },

  // Store candidate uniqueId
  setCandidateUniqueId: (uniqueId) => {
    try {
      if (uniqueId && typeof uniqueId === "string") {
        localStorage.setItem("candidate-unique-id", uniqueId.trim());
      }
    } catch (err) {
      console.error("Failed to store candidate uniqueId:", err);
    }
  },

  getCandidateUniqueId: () =>
    getUniqueId({
      storageKey: "candidate-unique-id",
      userIdFields: ["studentId", "candidateId"],
      signupInfoKey: "candidate-signup-info",
      formatDerivedId: (id) => `HRS${id.slice(-5).toUpperCase()}`,
      fallback: "",
      errorMessage: "Failed to get candidate uniqueId:",
    }),

  // ========== RECRUITER METHODS ==========

  // Store recruiter signup info (firstName, lastName, email, and companyName)
  setRecruiterSignupInfo: (firstName, lastName, email, companyName) => {
    try {
      const signupInfo = {
        firstName: firstName || "",
        lastName: lastName || "",
        email: email || "",
        companyName: companyName || "",
      };
      localStorage.setItem("recruiter-signup-info", JSON.stringify(signupInfo));
      if (companyName) {
        localStorage.setItem("recruiterSelectedCompany", companyName);
        localStorage.setItem("recruiter-company", companyName);
      }
    } catch (err) {
      console.error("Failed to store recruiter signup info:", err);
    }
  },

  // Get recruiter signup info from localStorage
  getRecruiterSignupInfo: () => {
    try {
      const signupInfo = localStorage.getItem("recruiter-signup-info");
      if (signupInfo) {
        return JSON.parse(signupInfo);
      }
      const selectedCompany =
        localStorage.getItem("recruiterSelectedCompany") ||
        localStorage.getItem("recruiter-company") ||
        "";
      return { firstName: "", lastName: "", email: "", companyName: selectedCompany };
    } catch (err) {
      console.error("Failed to get recruiter signup info:", err);
      return { firstName: "", lastName: "", email: "", companyName: "" };
    }
  },

  // Get recruiter first name
  getRecruiterFirstName: () => {
    try {
      const signupInfo = localStorage.getItem("recruiter-signup-info");
      if (signupInfo) {
        const parsed = JSON.parse(signupInfo);
        if (parsed.firstName) return parsed.firstName;
      }
      const user = localStorage.getItem("user");
      if (user) {
        const parsedUser = JSON.parse(user);
        if (parsedUser.firstName) return parsedUser.firstName;
        if (parsedUser.name) return parsedUser.name.split(" ")[0];
      }
      return "";
    } catch (err) {
      console.error("Failed to get recruiter firstName:", err);
      return "";
    }
  },

  // Get recruiter last name
  getRecruiterLastName: () => {
    try {
      const signupInfo = localStorage.getItem("recruiter-signup-info");
      if (signupInfo) {
        const parsed = JSON.parse(signupInfo);
        if (parsed.lastName) return parsed.lastName;
      }
      const user = localStorage.getItem("user");
      if (user) {
        const parsedUser = JSON.parse(user);
        if (parsedUser.lastName) return parsedUser.lastName;
        if (parsedUser.name)
          return parsedUser.name.split(" ").slice(1).join(" ");
      }
      return "";
    } catch (err) {
      console.error("Failed to get recruiter lastName:", err);
      return "";
    }
  },

  // Get recruiter company name
  getRecruiterCompanyName: () => {
    try {
      const direct =
        localStorage.getItem("recruiterSelectedCompany") ||
        localStorage.getItem("recruiter-company");
      if (direct) return direct;

      const signupInfo = localStorage.getItem("recruiter-signup-info");
      if (signupInfo) {
        const parsed = JSON.parse(signupInfo);
        if (parsed.companyName) return parsed.companyName;
      }
      const user = localStorage.getItem("user");
      if (user) {
        const parsedUser = JSON.parse(user);
        if (parsedUser.companyName) return parsedUser.companyName;
        if (parsedUser.organizationName) return parsedUser.organizationName;
      }
      return "";
    } catch (err) {
      console.error("Failed to get recruiter companyName:", err);
      return "";
    }
  },

  // Clear recruiter signup info after successful verification
  clearRecruiterSignupInfo: () => {
    try {
      localStorage.removeItem("recruiter-signup-info");
    } catch (err) {
      console.error("Failed to clear recruiter signup info:", err);
    }
  },

  // Store recruiter uniqueId
  setRecruiterUniqueId: (uniqueId) => {
    try {
      if (uniqueId && typeof uniqueId === "string") {
        localStorage.setItem("recruiter-unique-id", uniqueId.trim());
      }
    } catch (err) {
      console.error("Failed to store recruiter uniqueId:", err);
    }
  },

  getRecruiterUniqueId: () =>
    getUniqueId({
      storageKey: "recruiter-unique-id",
      userIdFields: ["recruiterId"],
      signupInfoKey: "recruiter-signup-info",
      formatDerivedId: (id) => `HSR-${id.slice(-3).toUpperCase()}`,
      fallback: "HSR-001",
      errorMessage: "Failed to get recruiter uniqueId:",
    }),

  // Get authenticated recruiter login / corporate email
  getRecruiterLoginEmail: () => {
    try {
      const verifiedEmail =
        memoryVerifiedUser?.email ||
        memoryVerifiedUser?.corporateEmail ||
        memoryVerifiedUser?.companyEmail;
      if (verifiedEmail) return String(verifiedEmail).trim();

      const signupInfo = localStorage.getItem("recruiter-signup-info");
      if (signupInfo) {
        const parsed = JSON.parse(signupInfo);
        if (parsed.email) return String(parsed.email).trim();
      }

      const user = localStorage.getItem("user");
      if (user) {
        const parsedUser = JSON.parse(user);
        const userEmail =
          parsedUser.email || parsedUser.corporateEmail || parsedUser.companyEmail;
        if (userEmail) return String(userEmail).trim();
      }

      const token = tokenStorage.getToken();
      if (token) {
        const { payload } = tokenStorage.getPayload(token);
        if (payload?.email) return String(payload.email).trim();
      }
      return "";
    } catch (err) {
      console.error("Failed to get recruiter login email:", err);
      return "";
    }
  },
};

export { tokenStorage };