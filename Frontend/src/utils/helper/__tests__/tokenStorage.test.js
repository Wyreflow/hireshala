import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tokenStorage } from "../tokenStorage";
import {
  clearAuthStorage,
  clearCandidateAuthStorage,
} from "../storageHelper";

const uniqueIdProfiles = [
  {
    role: "candidate",
    getter: "getCandidateUniqueId",
    storageKey: "candidate-unique-id",
    signupInfoKey: "candidate-signup-info",
    userIdFields: ["studentId", "candidateId"],
    fallback: "",
    formattedId: "HRS56789",
    errorMessage: "Failed to get candidate uniqueId:",
  },
  {
    role: "recruiter",
    getter: "getRecruiterUniqueId",
    storageKey: "recruiter-unique-id",
    signupInfoKey: "recruiter-signup-info",
    userIdFields: ["recruiterId"],
    fallback: "HSR-001",
    formattedId: "HSR-789",
    errorMessage: "Failed to get recruiter uniqueId:",
  },
];

const candidateNameParts = [
  {
    name: "first name",
    getter: "getCandidateFirstName",
    field: "firstName",
    storageKey: "candidate-firstName",
    userValue: "Asha",
    fullNameValue: "Asha",
    errorMessage: "Failed to get candidate firstName:",
  },
  {
    name: "last name",
    getter: "getCandidateLastName",
    field: "lastName",
    storageKey: "candidate-lastName",
    userValue: "Rao",
    fullNameValue: "Rao",
    errorMessage: "Failed to get candidate lastName:",
  },
];

describe("role-specific unique ID storage", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    tokenStorage.removeToken();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(uniqueIdProfiles)(
    "reads the explicit $role ID before cached user data",
    ({ getter, storageKey }) => {
      localStorage.setItem(storageKey, "EXPLICIT-ID");
      localStorage.setItem("user", JSON.stringify({ uniqueId: "USER-ID" }));

      expect(tokenStorage[getter]()).toBe("EXPLICIT-ID");
    }
  );

  it.each(uniqueIdProfiles)(
    "reads role-specific $role IDs from the user object",
    ({ getter, userIdFields, role }) => {
      for (const field of userIdFields) {
        const expectedId = `${role}-${field}`;
        localStorage.setItem("user", JSON.stringify({ [field]: expectedId }));

        expect(tokenStorage[getter]()).toBe(expectedId);
      }
    }
  );

  it.each(uniqueIdProfiles)(
    "formats derived $role object IDs with the correct prefix",
    ({ getter, formattedId }) => {
      localStorage.setItem("user", JSON.stringify({ id: "0123456789" }));

      expect(tokenStorage[getter]()).toBe(formattedId);
    }
  );

  it.each(uniqueIdProfiles)(
    "reads $role IDs from the matching signup data",
    ({ getter, signupInfoKey }) => {
      localStorage.setItem(signupInfoKey, JSON.stringify({ uniqueId: "SIGNUP-ID" }));

      expect(tokenStorage[getter]()).toBe("SIGNUP-ID");
    }
  );

  it.each(uniqueIdProfiles)(
    "reads uniqueId token claims for $role accounts",
    ({ getter }) => {
      tokenStorage.setToken(
        "eyJhbGciOiJIUzI1NiJ9.eyJ1bmlxdWVJZCI6IlRPS0VOLUlEIn0.signature"
      );

      expect(tokenStorage[getter]()).toBe("TOKEN-ID");
      expect(localStorage.getItem("token")).toBeNull();
    }
  );

  it.each(uniqueIdProfiles)(
    "reads $role IDs from token claims and formats subject IDs",
    ({ getter, formattedId }) => {
      tokenStorage.setToken(
        "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIwMTIzNDU2Nzg5In0.signature"
      );

      expect(tokenStorage[getter]()).toBe(formattedId);
      expect(localStorage.getItem("token")).toBeNull();
    }
  );

  it.each(uniqueIdProfiles)(
    "uses the $role fallback and reports malformed cached user data",
    ({ getter, fallback, errorMessage }) => {
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      expect(tokenStorage[getter]()).toBe(fallback);
      localStorage.setItem("user", "{");

      expect(tokenStorage[getter]()).toBe(fallback);
      expect(errorSpy).toHaveBeenCalledWith(
        errorMessage,
        expect.any(SyntaxError)
      );
    }
  );

  it.each(candidateNameParts)(
    "resolves candidate $name through the existing storage precedence",
    ({ getter, field, storageKey, userValue, fullNameValue }) => {
      localStorage.setItem(
        "candidate-signup-info",
        JSON.stringify({ [field]: "Signup value" })
      );
      expect(tokenStorage[getter]()).toBe("Signup value");

      localStorage.removeItem("candidate-signup-info");
      localStorage.setItem(storageKey, "Stored value");
      expect(tokenStorage[getter]()).toBe("Stored value");

      localStorage.removeItem(storageKey);
      localStorage.setItem("user", JSON.stringify({ [field]: userValue }));
      expect(tokenStorage[getter]()).toBe(userValue);

      localStorage.setItem("user", JSON.stringify({ name: "Asha Rao" }));
      expect(tokenStorage[getter]()).toBe(fullNameValue);
    }
  );

  it.each(candidateNameParts)(
    "reads candidate $name from token claims",
    ({ getter, fullNameValue }) => {
      tokenStorage.setToken(
        "eyJhbGciOiJIUzI1NiJ9.eyJuYW1lIjoiQXNoYSBSYW8ifQ.signature"
      );

      expect(tokenStorage[getter]()).toBe(fullNameValue);
      expect(localStorage.getItem("token")).toBeNull();
    }
  );

  it.each(candidateNameParts)(
    "reports malformed cached data when reading candidate $name",
    ({ getter, errorMessage }) => {
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      localStorage.setItem("candidate-signup-info", "{");

      expect(tokenStorage[getter]()).toBe("");
      expect(errorSpy).toHaveBeenCalledWith(
        errorMessage,
        expect.any(SyntaxError)
      );
    }
  );

  it("clears the candidate ID during auth cleanup while preserving unrelated storage", () => {
    localStorage.setItem("candidate-unique-id", "STU-123");
    localStorage.setItem("unrelated-preference", "dark");

    clearAuthStorage();

    expect(localStorage.getItem("candidate-unique-id")).toBeNull();
    expect(localStorage.getItem("unrelated-preference")).toBe("dark");
  });

  it("clears shared candidate session keys but preserves recruiter storage", () => {
    localStorage.setItem("token", "candidate-token");
    localStorage.setItem("candidate-unique-id", "STU-123");
    localStorage.setItem("recruiter-signup-info", "recruiter-data");
    localStorage.setItem("recruiterPortalMode", "true");
    sessionStorage.setItem("token", "candidate-token");
    sessionStorage.setItem("candidate-unique-id", "STU-123");
    sessionStorage.setItem("recruiterPortalMode", "true");

    clearCandidateAuthStorage();

    expect(localStorage.getItem("token")).toBeNull();
    expect(localStorage.getItem("candidate-unique-id")).toBeNull();
    expect(sessionStorage.getItem("token")).toBeNull();
    expect(sessionStorage.getItem("candidate-unique-id")).toBeNull();
    expect(localStorage.getItem("recruiter-signup-info")).toBe("recruiter-data");
    expect(localStorage.getItem("recruiterPortalMode")).toBe("true");
    expect(sessionStorage.getItem("recruiterPortalMode")).toBe("true");
  });

  it("reports storage removal errors and continues clearing remaining candidate keys", () => {
    const error = new Error("storage unavailable");
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const removeItem = Storage.prototype.removeItem;
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(function (key) {
      if (this === localStorage && key === "token") {
        throw error;
      }
      return removeItem.call(this, key);
    });
    localStorage.setItem("token", "candidate-token");
    localStorage.setItem("candidate-unique-id", "STU-123");

    clearCandidateAuthStorage();

    expect(errorSpy).toHaveBeenCalledWith("Error clearing token:", error);
    expect(localStorage.getItem("token")).toBe("candidate-token");
    expect(localStorage.getItem("candidate-unique-id")).toBeNull();
  });

  it("resolves authenticated email from profile, verified user, user storage, or JWT without using signup cache", () => {
    tokenStorage.clearVerifiedUser();
    localStorage.setItem("candidate-signup-info", JSON.stringify({ email: "stale@example.com" }));
    expect(tokenStorage.resolveAuthenticatedEmail({})).toBe("");

    localStorage.setItem("user", JSON.stringify({ email: "stored@example.com" }));
    expect(tokenStorage.resolveAuthenticatedEmail({})).toBe("stored@example.com");

    tokenStorage.setVerifiedUser({ email: "session@example.com" });
    expect(tokenStorage.resolveAuthenticatedEmail({})).toBe("session@example.com");
    expect(tokenStorage.resolveAuthenticatedEmail({ email: " profile@example.com " })).toBe("profile@example.com");
  });
});
