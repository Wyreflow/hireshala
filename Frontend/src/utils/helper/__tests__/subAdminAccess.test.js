import { describe, it, expect } from "vitest";
import {
  FRONTEND_TO_BACKEND_MODULE_MAP,
  canCurrentUserEditModule,
  canSubAdminAccessAdminPath,
  getFirstAllowedAdminPath,
  getFrontendModuleIdForAdminPath,
  getGrantedFrontendModuleIds,
} from "../subAdminAccess";
import { ADMIN_PORTAL_MODULES } from "../../../pages/admin/SubAdminManagement/subAdminModules";

describe("FRONTEND_TO_BACKEND_MODULE_MAP", () => {
  it("covers every sidebar module so no ticked permission is dropped", () => {
    ADMIN_PORTAL_MODULES.forEach((mod) => {
      expect(
        FRONTEND_TO_BACKEND_MODULE_MAP[mod.id],
        `missing mapping for ${mod.id}`
      ).toBeTruthy();
    });
  });
});

describe("getGrantedFrontendModuleIds", () => {
  it("keeps per-page backend modules independent across job and enquiry sections", () => {
    const granted = getGrantedFrontendModuleIds({
      permissions: [{ module: "job-posted-list", actions: ["view"] }],
    });
    expect(granted.has("jobs_posted_list")).toBe(true);
    expect(granted.has("under_review")).toBe(false);
    expect(granted.has("premium_opportunity")).toBe(false);
    expect(granted.has("selected_students_tracker")).toBe(false);
    expect(
      getGrantedFrontendModuleIds({
        permissions: [{ module: "premium-opportunities", actions: ["view"] }],
      }).has("premium_opportunity")
    ).toBe(true);
    expect(
      getGrantedFrontendModuleIds({
        permissions: [{ module: "under-review", actions: ["view"] }],
      }).has("under_review")
    ).toBe(true);
    expect(
      getGrantedFrontendModuleIds({
        permissions: [{ module: "selected-students", actions: ["view"] }],
      }).has("selected_students_tracker")
    ).toBe(true);
  });

  it("maps sections to their dedicated backend modules", () => {
    expect(
      getGrantedFrontendModuleIds({
        permissions: [{ module: "managed-hiring-enquiry", actions: ["view"] }],
      }).has("managed_hiring_enquiry")
    ).toBe(true);
    expect(
      getGrantedFrontendModuleIds({
        permissions: [{ module: "corporate-launchpad-enquiry", actions: ["view"] }],
      }).has("corporate_launchpad_enquiry")
    ).toBe(true);
  });

  it("ignores entries with no actions and maps the legacy industry-partners grant", () => {
    const granted = getGrantedFrontendModuleIds({
      permissions: [
        { module: "dashboard", actions: [] },
        { module: "industry-partners", actions: ["view"] },
      ],
    });
    expect(granted.has("dashboard")).toBe(false);
    expect(granted.has("company_list")).toBe(true);
  });

  it("accepts the UI-shaped permissions map", () => {
    const granted = getGrantedFrontendModuleIds({
      permissions: {
        dashboard: { page: true, view: true, edit: false },
        settings: { page: false, view: false, edit: false },
      },
    });
    expect(granted.has("dashboard")).toBe(true);
    expect(granted.has("settings")).toBe(false);
  });
});

describe("admin path access", () => {
  const granted = new Set(["dashboard", "payment_management"]);

  it("resolves legacy aliases to their module id", () => {
    expect(getFrontendModuleIdForAdminPath("/admin/total-sub-admin")).toBe(
      "sub_admin_control"
    );
    expect(getFrontendModuleIdForAdminPath("/admin/dashboard/refunds")).toBe(
      "dashboard"
    );
  });

  it("allows granted sections, unmapped pages, and blocks the rest", () => {
    expect(canSubAdminAccessAdminPath(granted, "/admin/dashboard")).toBe(true);
    expect(canSubAdminAccessAdminPath(granted, "/admin/payment-management")).toBe(true);
    expect(canSubAdminAccessAdminPath(granted, "/admin/profile")).toBe(true);
    expect(canSubAdminAccessAdminPath(granted, "/admin/sub-admin-management")).toBe(false);
    expect(canSubAdminAccessAdminPath(granted, "/admin/student-accounts")).toBe(false);
  });

  it("picks the first granted section, falling back to My Profile", () => {
    expect(getFirstAllowedAdminPath(granted)).toBe("/admin/dashboard");
    expect(getFirstAllowedAdminPath(new Set(["payment_management"]))).toBe(
      "/admin/payment-management"
    );
    expect(getFirstAllowedAdminPath(new Set())).toBe("/admin/profile");
  });
});

describe("canCurrentUserEditModule", () => {
  it("fails closed without a verified user, allows full admins, and checks edit action for sub-admins", () => {
    localStorage.clear();
    expect(canCurrentUserEditModule("user_management")).toBe(false);
    expect(canCurrentUserEditModule("user_management", { role: "admin" })).toBe(true);

    localStorage.setItem("userRole", "subadmin");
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

    expect(
      canCurrentUserEditModule("user_management", {
        role: "subadmin",
        permissions: { user_management: { page: true, view: true, edit: true } },
      })
    ).toBe(true);

    expect(
      canCurrentUserEditModule("user_management", {
        role: "subadmin",
      })
    ).toBe(false);

    localStorage.clear();
  });
});
