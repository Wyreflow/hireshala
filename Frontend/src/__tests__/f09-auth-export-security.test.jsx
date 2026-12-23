import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, waitFor, fireEvent, cleanup } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import {
  isTokenValid,
  getUserRole,
  hasRequiredRole,
  getRoleDashboard,
} from "../routes/authUtils";
import { tokenStorage } from "../utils/helper/tokenStorage";
import { canCurrentUserExportCsv } from "../utils/helper/roleUtils";
import {
  canSubAdminAccessAdminPath,
  canCurrentUserEditModule,
} from "../utils/helper/subAdminAccess";
import ApiResponseMessage from "../utils/helper/apiResponseMessage";
import { sanitizeCsvCell, escapeCsvCell } from "../utils/helper/exportCsv";
import ProtectedRoute from "../routes/ProtectedRoute";
import PrivateApi from "../utils/privateApi";
import SubAdminManagement from "../pages/admin/SubAdminManagement/SubAdminManagement";
import StudentAccounts from "../pages/admin/StudentAccounts/StudentAccounts";
import * as subAdminService from "../services/admin/sub-admin.service";
import * as studentService from "../services/admin/candidate-management";
import toast from "react-hot-toast";

const makeJwt = (payloadObj) => {
  const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  const payload = btoa(JSON.stringify(payloadObj))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `${header}.${payload}.fakesig`;
};

describe("F-09: Authentication, Authorization & CSV Export Security", () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    sessionStorage.clear();
    tokenStorage.removeToken();
    tokenStorage.clearVerifiedUser();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
    tokenStorage.removeToken();
    tokenStorage.clearVerifiedUser();
    vi.restoreAllMocks();
  });

  describe("1. Strict JWT expiration and structure validation", () => {
    it("rejects missing, empty, null, malformed, expired, and no-exp tokens", () => {
      expect(isTokenValid()).toBe(false);
      expect(isTokenValid("")).toBe(false);
      expect(isTokenValid("null")).toBe(false);
      expect(isTokenValid("undefined")).toBe(false);
      expect(isTokenValid("not-a-jwt")).toBe(false);
      expect(isTokenValid("a.b")).toBe(false);
      expect(isTokenValid("a.!!!invalid-base64!!!.c")).toBe(false);

      const pastExp = Math.floor(Date.now() / 1000) - 60;
      expect(isTokenValid(makeJwt({ id: "u1", role: "admin", exp: pastExp }))).toBe(false);

      const expiredStudentToken = makeJwt({
        id: "student-1",
        role: "student",
        exp: pastExp,
      });
      tokenStorage.setToken(expiredStudentToken);
      expect(isTokenValid(expiredStudentToken)).toBe(false);
      expect(tokenStorage.getToken()).toBe(expiredStudentToken);

      // Missing exp claim must fail closed
      expect(isTokenValid(makeJwt({ id: "u1", role: "admin" }))).toBe(false);
      expect(isTokenValid(makeJwt({ id: "u1", role: "admin", exp: "not-a-number" }))).toBe(false);

      const futureExp = Math.floor(Date.now() / 1000) + 600;
      expect(isTokenValid(makeJwt({ id: "u1", role: "admin", exp: futureExp }))).toBe(true);
    });
  });

  describe("2. Zero trust in localStorage for role and permissions", () => {
    it("ignores manipulated localStorage userRole, user, and recruiterPortalMode", () => {
      localStorage.setItem("userRole", "admin");
      localStorage.setItem(
        "user",
        JSON.stringify({
          role: "admin",
          canExportCsv: true,
          permissions: [{ module: "roles-and-permissions", actions: ["view", "edit"] }],
        })
      );
      localStorage.setItem("recruiterPortalMode", "managed_hiring");

      expect(getUserRole()).toBeNull();
      expect(hasRequiredRole(["admin"])).toBe(false);
      expect(canCurrentUserExportCsv()).toBe(false);
      expect(getRoleDashboard("recruiter")).toBe("/recruiter/dashboard");
    });

    it("derives role and export permission only from in-memory verified user", () => {
      tokenStorage.setVerifiedUser({ role: "subadmin", canExportCsv: false, permissions: [] });
      localStorage.setItem("userRole", "admin");

      expect(getUserRole()).toBe("subadmin");
      expect(hasRequiredRole(["admin"])).toBe(false);
      expect(canCurrentUserExportCsv()).toBe(false);

      tokenStorage.setVerifiedUser({ role: "subadmin", canExportCsv: true, permissions: [] });
      expect(canCurrentUserExportCsv()).toBe(true);
    });
  });

  describe("3. Fail-closed ProtectedRoute & /auth/me verification", () => {
    it("fails closed when /auth/me fails even if localStorage claims admin", async () => {
      const futureExp = Math.floor(Date.now() / 1000) + 600;
      tokenStorage.setToken(makeJwt({ id: "u1", role: "admin", exp: futureExp }));
      localStorage.setItem("userRole", "admin");
      localStorage.setItem("user", JSON.stringify({ role: "admin" }));

      vi.spyOn(PrivateApi, "get").mockRejectedValueOnce(new Error("Unauthorized"));

      render(
        <MemoryRouter initialEntries={["/admin/dashboard"]}>
          <Routes>
            <Route
              path="/admin/dashboard"
              element={
                <ProtectedRoute allowedRoles={["admin"]}>
                  <div>Secret Admin Dashboard</div>
                </ProtectedRoute>
              }
            />
            <Route path="/candidate-login" element={<div>Candidate Login</div>} />
            <Route path="/hs-secure-root-9874/login" element={<div>Admin Login</div>} />
          </Routes>
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.queryByText("Secret Admin Dashboard")).not.toBeInTheDocument();
      });
    });

    it("denies unknown /admin/* routes and unauthorized sub-admin routes", async () => {
      const granted = new Set(["dashboard"]);
      expect(canSubAdminAccessAdminPath(granted, "/admin/unknown-secret-page")).toBe(false);
      expect(canSubAdminAccessAdminPath(granted, "/admin/profile")).toBe(true);

      const futureExp = Math.floor(Date.now() / 1000) + 600;
      tokenStorage.setToken(makeJwt({ id: "sa1", role: "subadmin", exp: futureExp }));
      tokenStorage.setVerifiedUser({
        id: "sa1",
        role: "subadmin",
        permissions: [{ module: "dashboard", actions: ["view"] }],
      });

      render(
        <MemoryRouter initialEntries={["/admin/sub-admin-management"]}>
          <Routes>
            <Route
              path="/admin/sub-admin-management"
              element={
                <ProtectedRoute allowedRoles={["admin", "subadmin"]}>
                  <div>SubAdmin Secret Page</div>
                </ProtectedRoute>
              }
            />
            <Route path="/admin/dashboard" element={<div>Allowed Dashboard</div>} />
          </Routes>
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText("Allowed Dashboard")).toBeInTheDocument();
      });
      expect(screen.queryByText("SubAdmin Secret Page")).not.toBeInTheDocument();
    });

    it("blocks sub-admin with missing permissions on /admin/dashboard", async () => {
      const futureExp = Math.floor(Date.now() / 1000) + 600;
      tokenStorage.setToken(makeJwt({ id: "sa2", role: "subadmin", exp: futureExp }));
      tokenStorage.setVerifiedUser({
        id: "sa2",
        role: "subadmin",
        // Missing permissions array must fail closed to /admin/profile
      });

      render(
        <MemoryRouter initialEntries={["/admin/dashboard"]}>
          <Routes>
            <Route
              path="/admin/dashboard"
              element={
                <ProtectedRoute allowedRoles={["admin", "subadmin"]}>
                  <div>Admin Dashboard</div>
                </ProtectedRoute>
              }
            />
            <Route path="/admin/profile" element={<div>SubAdmin Profile</div>} />
          </Routes>
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText("SubAdmin Profile")).toBeInTheDocument();
      });
      expect(screen.queryByText("Admin Dashboard")).not.toBeInTheDocument();
    });

    it("allows sub-admin with missing permissions to view /admin/profile without an infinite redirect loop", async () => {
      const futureExp = Math.floor(Date.now() / 1000) + 600;
      tokenStorage.setToken(makeJwt({ id: "sa3", role: "subadmin", exp: futureExp }));
      tokenStorage.setVerifiedUser({
        id: "sa3",
        role: "subadmin",
      });

      render(
        <MemoryRouter initialEntries={["/admin/profile"]}>
          <Routes>
            <Route
              path="/admin/profile"
              element={
                <ProtectedRoute allowedRoles={["admin", "subadmin"]}>
                  <div>Direct Profile Render</div>
                </ProtectedRoute>
              }
            />
          </Routes>
        </MemoryRouter>
      );

      expect(await screen.findByText("Direct Profile Render")).toBeInTheDocument();
    });

    it("fails closed in canCurrentUserEditModule when verified user is missing, invalid, or non-admin", () => {
      localStorage.setItem("userRole", "admin");
      expect(canCurrentUserEditModule("user_management")).toBe(false);
      expect(canCurrentUserEditModule("user_management", null)).toBe(false);
      expect(canCurrentUserEditModule("user_management", { role: "candidate" })).toBe(false);
      expect(canCurrentUserEditModule("user_management", { role: "recruiter" })).toBe(false);
      expect(canCurrentUserEditModule("user_management", { role: "admin" })).toBe(true);
      expect(canCurrentUserEditModule("user_management", { role: "superadmin" })).toBe(true);
      expect(
        canCurrentUserEditModule("user_management", {
          role: "subadmin",
          permissions: [{ module: "student-account-status", actions: ["view"] }],
        })
      ).toBe(false);
      expect(
        canCurrentUserEditModule("user_management", {
          role: "subadmin",
          permissions: [{ module: "student-account-status", actions: ["view", "edit"] }],
        })
      ).toBe(true);
    });
  });

  describe("4. Backend-enforced CSV exports (SubAdminManagement & StudentAccounts)", () => {
    it("SubAdminManagement unwraps ApiResponseMessage Blob, maps status filter, and aborts on 403/500 error", async () => {
      tokenStorage.setVerifiedUser({ role: "admin", canExportCsv: true });
      vi.spyOn(subAdminService, "getRoles").mockResolvedValue({ success: true, data: [] });
      vi.spyOn(subAdminService, "getSubAdminStats").mockResolvedValue({
        success: true,
        data: { total: 1, active: 1, inactive: 0 },
      });
      vi.spyOn(subAdminService, "listSubAdmins").mockResolvedValue({
        success: true,
        data: { admins: [], total: 0, totalPages: 1 },
      });
      const csvBlob = new Blob(["S.No,Name\n1,Alice\n"], { type: "text/csv" });
      const exportSpy = vi
        .spyOn(subAdminService, "exportSubAdminsCsv")
        .mockResolvedValueOnce(ApiResponseMessage.success(csvBlob))
        .mockResolvedValueOnce(ApiResponseMessage.success(csvBlob))
        .mockResolvedValueOnce(
          ApiResponseMessage.err({
            status: 403,
            response: { data: { message: "Forbidden CSV export" } },
          })
        );

      const createObjectUrlSpy = vi.fn(() => "blob:mock-csv");
      const revokeObjectUrlSpy = vi.fn();
      window.URL.createObjectURL = createObjectUrlSpy;
      window.URL.revokeObjectURL = revokeObjectUrlSpy;
      const toastSuccessSpy = vi.spyOn(toast, "success").mockImplementation(() => {});
      const toastErrorSpy = vi.spyOn(toast, "error").mockImplementation(() => {});

      render(
        <MemoryRouter>
          <SubAdminManagement />
        </MemoryRouter>
      );

      const exportBtn = await screen.findByRole("button", { name: /Export CSV/i });
      fireEvent.click(exportBtn);

      await waitFor(() => {
        expect(exportSpy).toHaveBeenCalledWith({ search: "", status: undefined });
        expect(createObjectUrlSpy).toHaveBeenCalledWith(csvBlob);
        expect(toastSuccessSpy).toHaveBeenCalledWith("Sub admin accounts exported successfully");
      });

      // Switch filter to Active -> status: true
      fireEvent.change(screen.getByLabelText("Filter by status"), {
        target: { value: "Active" },
      });
      fireEvent.click(exportBtn);

      await waitFor(() => {
        expect(exportSpy).toHaveBeenCalledWith({ search: "", status: true });
      });

      // Simulate 403 ApiResponseMessage.err -> must abort download & show error toast (no success toast, no Blob)
      toastSuccessSpy.mockClear();
      createObjectUrlSpy.mockClear();
      fireEvent.click(exportBtn);

      await waitFor(() => {
        expect(toastErrorSpy).toHaveBeenCalledWith("Forbidden CSV export");
      });
      expect(createObjectUrlSpy).not.toHaveBeenCalled();
      expect(toastSuccessSpy).not.toHaveBeenCalled();
    });

    it("StudentAccounts aborts and shows error when backend exportCandidatesData fails (no local fallback)", async () => {
      tokenStorage.setVerifiedUser({ role: "admin", canExportCsv: true });
      vi.spyOn(studentService, "getCandidatesList").mockResolvedValue({
        success: true,
        data: {
          students: [
            {
              id: "s1",
              uniqueId: "HS001",
              name: "Student One",
              email: "s1@example.com",
              phone: "9999999999",
              status: "Active",
              lastLogin: "Today",
              applicationsCount: 1,
            },
          ],
          total: 1,
          totalPages: 1,
        },
      });
      vi.spyOn(studentService, "getCandidateAccountStats").mockResolvedValue({
        success: true,
        data: { total: 1, active: 1, blocked: 0 },
      });
      vi.spyOn(studentService, "exportCandidatesData").mockResolvedValue({
        success: false,
        message: "Export permission denied",
      });
      const toastErrorSpy = vi.spyOn(toast, "error").mockImplementation(() => {});
      const createObjectUrlSpy = vi.fn();
      window.URL.createObjectURL = createObjectUrlSpy;

      render(
        <MemoryRouter>
          <StudentAccounts />
        </MemoryRouter>
      );

      const exportBtn = await screen.findByRole("button", { name: /Export/i });
      fireEvent.click(exportBtn);
      const csvOption = screen.queryByText(/Export CSV|CSV/i);
      if (csvOption && csvOption !== exportBtn) {
        fireEvent.click(csvOption);
      }

      await waitFor(() => {
        expect(toastErrorSpy).toHaveBeenCalledWith("Export permission denied");
      });
      expect(createObjectUrlSpy).not.toHaveBeenCalled();
    });
  });

  describe("5. CSV formula injection sanitization (sanitizeCsvCell / escapeCsvCell)", () => {
    it("neutralizes formula prefixes including leading whitespace and newlines while preserving legitimate values", () => {
      expect(sanitizeCsvCell("=1+1")).toBe("'=1+1");
      expect(sanitizeCsvCell("+SUM(1,1)")).toBe("'+SUM(1,1)");
      expect(sanitizeCsvCell("-1+1")).toBe("'-1+1");
      expect(sanitizeCsvCell("@SUM(1,1)")).toBe("'@SUM(1,1)");
      expect(sanitizeCsvCell(" =1+1")).toBe("' =1+1");
      expect(sanitizeCsvCell("\n=1+1")).toBe("'\n'=1+1");
      expect(sanitizeCsvCell("\r=1+1")).toBe("'\r'=1+1");
      expect(sanitizeCsvCell("\t=1+1")).toBe("'\t=1+1");
      expect(sanitizeCsvCell("safe\n=1+1")).toBe("safe\n'=1+1");

      // Preserves legitimate text, Unicode, emails, commas, quotes, and benign multiline
      expect(sanitizeCsvCell("José 🚀 日本語")).toBe("José 🚀 日本語");
      expect(sanitizeCsvCell("user@example.com")).toBe("user@example.com");
      expect(sanitizeCsvCell("line1\nline2")).toBe("line1\nline2");
      expect(escapeCsvCell('Alice, "Ops"')).toBe('"Alice, ""Ops"""');
    });
  });
});
