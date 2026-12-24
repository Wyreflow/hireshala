import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import API from "../../../../utils/api";
import PrivateApi from "../../../../utils/privateApi";
import { tokenStorage } from "../../../../utils/helper/tokenStorage";
import { clearAuthStorage } from "../../../../utils/helper/storageHelper";
import {
  candidateLogin,
  candidateSignup,
  googleLoginHandler,
} from "../candidate-authentication";

vi.mock("../../../../utils/api", () => ({
  default: { post: vi.fn() },
}));

vi.mock("../../../../utils/privateApi", () => ({
  default: { get: vi.fn() },
}));

afterEach(() => {
  vi.restoreAllMocks();
});

describe("candidate signup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem("recruiter-unique-id", "keep-existing-session");
    localStorage.setItem("recruiterPortalMode", "true");
    localStorage.setItem("unrelated-preference", "dark");
    API.post.mockResolvedValue({ data: { message: "Signup created" } });
  });

  it("preserves unrelated auth and application storage and normalizes email", async () => {
    const response = await candidateSignup({
      firstName: "Asha",
      lastName: "Rao",
      email: "  Asha@Example.com ",
      password: "Strong@123",
      confirmPassword: "Strong@123",
    });

    expect(response.success).toBe(true);
    expect(API.post).toHaveBeenCalledWith(
      "/candidate/signup",
      {
        firstName: "Asha",
        lastName: "Rao",
        email: "asha@example.com",
        password: "Strong@123",
        confirmPassword: "Strong@123",
      },
      { suppressErrorToast: true }
    );
    expect(localStorage.getItem("recruiter-unique-id")).toBe("keep-existing-session");
    expect(localStorage.getItem("recruiterPortalMode")).toBe("true");
    expect(localStorage.getItem("unrelated-preference")).toBe("dark");
  });

  it("preserves unrelated auth storage during signup auto-login", async () => {
    localStorage.setItem("recruiter-signup-info", JSON.stringify({ companyName: "Acme" }));
    localStorage.setItem(
      "candidate-signup-info",
      JSON.stringify({ firstName: "Asha", lastName: "Rao", email: "asha@example.com" })
    );
    sessionStorage.setItem("recruiterPortalMode", "true");
    sessionStorage.setItem("candidate-unique-id", "OLD-CANDIDATE-ID");
    API.post.mockResolvedValueOnce({
      data: {
        data: {
          accessToken: "header.payload.signature",
          profileCompletionPercentage: 80,
          user: {
            firstName: "Asha",
            lastName: "Rao",
            email: "asha@example.com",
            role: "candidate",
            profileCompletionPercentage: 80,
          },
        },
      },
    });

    const response = await candidateLogin({
      email: "asha@example.com",
      password: "Strong@123",
      preserveUnrelatedAuthStorage: true,
    });

    expect(response.success).toBe(true);
    expect(localStorage.getItem("recruiter-unique-id")).toBe("keep-existing-session");
    expect(localStorage.getItem("recruiterPortalMode")).toBe("true");
    expect(localStorage.getItem("recruiter-signup-info")).toBe(
      JSON.stringify({ companyName: "Acme" })
    );
    expect(localStorage.getItem("candidate-signup-info")).toBe(
      JSON.stringify({ firstName: "Asha", lastName: "Rao", email: "asha@example.com" })
    );
    expect(sessionStorage.getItem("recruiterPortalMode")).toBe("true");
    expect(sessionStorage.getItem("candidate-unique-id")).toBeNull();
  });

  it("uses full auth cleanup for a normal candidate login", async () => {
    localStorage.setItem("candidate-unique-id", "OLD-CANDIDATE-ID");
    localStorage.setItem("recruiter-signup-info", JSON.stringify({ companyName: "Acme" }));
    sessionStorage.setItem("recruiterPortalMode", "true");
    API.post.mockResolvedValueOnce({
      data: {
        data: {
          accessToken: "header.payload.signature",
          profileCompletionPercentage: 80,
          user: {
            firstName: "Asha",
            lastName: "Rao",
            email: "asha@example.com",
            role: "candidate",
            profileCompletionPercentage: 80,
          },
        },
      },
    });

    const response = await candidateLogin({
      email: "asha@example.com",
      password: "Strong@123",
    });

    expect(response.success).toBe(true);
    expect(localStorage.getItem("recruiterPortalMode")).toBeNull();
    expect(localStorage.getItem("recruiter-signup-info")).toBeNull();
    expect(localStorage.getItem("candidate-unique-id")).toBeNull();
    expect(sessionStorage.getItem("recruiterPortalMode")).toBeNull();
  });

  it("clears all candidate identity keys in clearAuthStorage", () => {
    localStorage.setItem("candidate-firstName", "Old");
    localStorage.setItem("candidate-lastName", "User");
    localStorage.setItem("candidate-unique-id", "HRS999");
    localStorage.setItem("profileCompletedAt", "123");
    sessionStorage.setItem("pendingCandidateSignup", "{}");

    clearAuthStorage();

    expect(localStorage.getItem("candidate-firstName")).toBeNull();
    expect(localStorage.getItem("candidate-lastName")).toBeNull();
    expect(localStorage.getItem("candidate-unique-id")).toBeNull();
    expect(localStorage.getItem("profileCompletedAt")).toBeNull();
    expect(sessionStorage.getItem("pendingCandidateSignup")).toBeNull();
  });

  it("clears previous account onboarding draft when logging in as a different user", async () => {
    localStorage.setItem(
      "user",
      JSON.stringify({ _id: "user-1", email: "newmail@gmail.com" }),
    );
    localStorage.setItem(
      "candidate_personal_info",
      JSON.stringify({ data: { email: "newmail@gmail.com", firstName: "Old" } }),
    );

    API.post.mockResolvedValueOnce({
      data: {
        data: {
          accessToken: "header.payload.sig",
          profileCompletionPercentage: 20,
          user: {
            _id: "user-2",
            role: "candidate",
            firstName: "Fresh",
            lastName: "Profile",
            email: "oldmail@gmail.com",
            profileCompletionPercentage: 20,
          },
        },
      },
    });

    const result = await candidateLogin({
      email: "oldmail@gmail.com",
      password: "Password@123",
    });

    expect(result.success).toBe(true);
    expect(localStorage.getItem("candidate_personal_info")).toBeNull();
    expect(JSON.parse(localStorage.getItem("user")).email).toBe(
      "oldmail@gmail.com",
    );
  });

  it.each([
    ["normal login", false, null],
    ["signup auto-login", true, "true"],
  ])(
    "handles a rejected role response without inappropriate cleanup (%s)",
    async (_flow, preserveUnrelatedAuthStorage, expectedRecruiterMode) => {
      localStorage.setItem("candidate-unique-id", "OLD-CANDIDATE-ID");
      sessionStorage.setItem("recruiterPortalMode", "true");
      API.post.mockResolvedValueOnce({
        data: {
          data: {
            accessToken: "header.payload.signature",
            user: {
              role: "recruiter",
              companyName: "Acme",
            },
          },
        },
      });

      const response = await candidateLogin({
        email: "asha@example.com",
        password: "Strong@123",
        preserveUnrelatedAuthStorage,
      });

      expect(response.success).toBe(false);
      expect(localStorage.getItem("recruiterPortalMode")).toBe(
        expectedRecruiterMode
      );
      expect(sessionStorage.getItem("recruiterPortalMode")).toBe(
        expectedRecruiterMode
      );
      expect(localStorage.getItem("candidate-unique-id")).toBe(
        preserveUnrelatedAuthStorage ? "OLD-CANDIDATE-ID" : null
      );
    }
  );

  it("uses the candidate login email when initializing a user without an email", async () => {
    API.post.mockResolvedValueOnce({
      data: {
        data: {
          accessToken: "header.payload.signature",
          profileCompletionPercentage: 80,
          user: {
            firstName: "Asha",
            lastName: "Rao",
            role: "candidate",
          },
        },
      },
    });
    const setSignupInfo = vi.spyOn(tokenStorage, "setCandidateSignupInfo");

    const response = await candidateLogin({
      email: "asha@example.com",
      password: "Strong@123",
    });

    expect(response.success).toBe(true);
    expect(setSignupInfo).toHaveBeenNthCalledWith(
      1,
      "Asha",
      "Rao",
      "asha@example.com"
    );
  });

  it("loads and synchronizes profile completion when the login response omits it", async () => {
    API.post.mockResolvedValueOnce({
      data: {
        data: {
          accessToken: "header.payload.signature",
          user: { role: "candidate" },
        },
      },
    });
    PrivateApi.get.mockResolvedValueOnce({
      data: {
        data: {
          firstName: "Asha",
          lastName: "Rao",
          email: "asha@example.com",
          profileCompletionPercentage: 65,
        },
      },
    });

    const response = await candidateLogin({
      email: "asha@example.com",
      password: "Strong@123",
    });

    expect(response.success).toBe(true);
    expect(PrivateApi.get).toHaveBeenCalledWith("/candidate/profile");
    expect(response.data.profileCompletionPercentage).toBe(65);
    expect(response.data.data.profileCompletionPercentage).toBe(65);
    expect(response.data.data.user.profileCompletionPercentage).toBe(65);
    expect(JSON.parse(localStorage.getItem("user"))).toMatchObject({
      firstName: "Asha",
      lastName: "Rao",
      name: "Asha Rao",
      profileCompletionPercentage: 65,
    });
  });

  it("keeps login successful and reports profile lookup failures", async () => {
    const profileError = new Error("profile unavailable");
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    API.post.mockResolvedValueOnce({
      data: {
        data: {
          accessToken: "header.payload.signature",
          user: { role: "candidate" },
        },
      },
    });
    PrivateApi.get.mockRejectedValueOnce(profileError);

    const response = await candidateLogin({
      email: "asha@example.com",
      password: "Strong@123",
    });

    expect(response.success).toBe(true);
    expect(errorSpy).toHaveBeenCalledWith(
      "Error attaching candidate profile percentage during login:",
      profileError
    );
    expect(response.data.profileCompletionPercentage).toBeUndefined();
  });

  it("initializes Google candidate sessions with full cleanup and no email fallback", async () => {
    localStorage.setItem("recruiter-unique-id", "keep-existing-session");
    localStorage.setItem("recruiter-signup-info", JSON.stringify({ companyName: "Acme" }));
    sessionStorage.setItem("recruiterPortalMode", "true");
    API.post.mockResolvedValueOnce({
      data: {
        data: {
          accessToken: "header.payload.signature",
          profileCompletionPercentage: 80,
          user: {
            firstName: "Asha",
            lastName: "Rao",
            role: "candidate",
          },
        },
      },
    });
    const setSignupInfo = vi.spyOn(tokenStorage, "setCandidateSignupInfo");

    const response = await googleLoginHandler("google-token");

    expect(response.success).toBe(true);
    expect(API.post).toHaveBeenCalledWith(
      "/auth/google",
      {
        token: "google-token",
        idToken: "google-token",
        credential: "google-token",
        accessToken: "google-token",
      },
      { suppressErrorToast: true },
    );
    expect(setSignupInfo).toHaveBeenNthCalledWith(1, "Asha", "Rao", "");
    expect(localStorage.getItem("recruiter-unique-id")).toBeNull();
    expect(localStorage.getItem("recruiter-signup-info")).toBeNull();
    expect(sessionStorage.getItem("recruiterPortalMode")).toBeNull();
    expect(JSON.parse(localStorage.getItem("user")).role).toBe("candidate");
  });

  it("blocks Google login and clears storage when Google token email differs from returned user email", async () => {
    const makeJwt = (payload) => {
      const encode = (obj) =>
        btoa(JSON.stringify(obj))
          .replaceAll("+", "-")
          .replaceAll("/", "_")
          .replace(/=+$/, "");
      return `${encode({ alg: "RS256" })}.${encode(payload)}.sig`;
    };

    const googleJwt = makeJwt({ email: "studentgoogle@gmail.com" });
    localStorage.setItem("token", "stale.token.val");

    API.post.mockResolvedValueOnce({
      data: {
        data: {
          accessToken: "header.payload.sig",
          user: {
            _id: "user-1",
            role: "candidate",
            email: "studentmail@gmail.com",
          },
        },
      },
    });

    const result = await googleLoginHandler(googleJwt);

    expect(result.success).toBe(false);
    expect(result.error?.code).toBe("GOOGLE_EMAIL_MISMATCH");
    expect(result.message).toContain("studentgoogle@gmail.com");
    expect(result.message).toContain("studentmail@gmail.com");
    expect(localStorage.getItem("token")).toBeNull();
  });

  it("succeeds and stores userType when Google token email matches returned user email", async () => {
    const makeJwt = (payload) => {
      const encode = (obj) =>
        btoa(JSON.stringify(obj))
          .replaceAll("+", "-")
          .replaceAll("/", "_")
          .replace(/=+$/, "");
      return `${encode({ alg: "RS256" })}.${encode(payload)}.sig`;
    };

    const googleJwt = makeJwt({ email: "studentmail@gmail.com" });
    API.post.mockResolvedValueOnce({
      data: {
        data: {
          accessToken: "header.payload.sig",
          profileCompletionPercentage: 50,
          user: {
            _id: "user-2",
            role: "candidate",
            authProvider: "google",
            hasPassword: false,
            firstName: "Asha",
            lastName: "Rao",
            email: "studentmail@gmail.com",
            profileCompletionPercentage: 50,
          },
        },
      },
    });

    const result = await googleLoginHandler(googleJwt);

    expect(result.success).toBe(true);
    expect(localStorage.getItem("userType")).toBe("google");
    expect(JSON.parse(localStorage.getItem("user")).hasPassword).toBe(false);
  });

  it("rejects Google recruiter login and performs full auth cleanup", async () => {
    localStorage.setItem("candidate-unique-id", "OLD-CANDIDATE-ID");
    sessionStorage.setItem("recruiterPortalMode", "true");
    API.post.mockResolvedValueOnce({
      data: {
        data: {
          accessToken: "header.payload.signature",
          user: {
            role: "recruiter",
            companyName: "Acme",
          },
        },
      },
    });

    const response = await googleLoginHandler("google-token");

    expect(response.success).toBe(false);
    expect(response.message).toBe(
      "Access denied. Candidate login is only for candidate/student accounts. Recruiter and Admin users cannot log in here."
    );
    expect(localStorage.getItem("candidate-unique-id")).toBeNull();
    expect(sessionStorage.getItem("recruiterPortalMode")).toBeNull();
  });

  it("strips sensitive PII from localStorage user while retaining full object in tokenStorage", async () => {
    API.post.mockResolvedValueOnce({
      data: {
        data: {
          accessToken: "header.payload.signature",
          profileCompletionPercentage: 75,
          user: {
            _id: "cand-pii-1",
            role: "candidate",
            firstName: "Asha",
            lastName: "Rao",
            email: "asha@example.com",
            phone: "9876543210",
            idNumber: "ABCDE1234F",
            personal: {
              currentAddress: "123 Secret Lane",
              dob: "2000-01-01",
            },
          },
        },
      },
    });

    const response = await candidateLogin({
      email: "asha@example.com",
      password: "Strong@123",
    });

    expect(response.success).toBe(true);
    const stored = JSON.parse(localStorage.getItem("user"));
    expect(stored._id).toBe("cand-pii-1");
    expect(stored.email).toBe("asha@example.com");
    expect(stored.phone).toBeUndefined();
    expect(stored.idNumber).toBeUndefined();
    expect(stored.personal).toBeUndefined();
    expect(tokenStorage.getVerifiedUser().phone).toBe("9876543210");
    expect(tokenStorage.getVerifiedUser().personal.currentAddress).toBe("123 Secret Lane");
  });
});
