import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AdminSidebar from "./AdminSidebar";
import { tokenStorage } from "../../../utils/helper/tokenStorage";

vi.mock("../../../utils/privateApi", () => ({
  default: { get: vi.fn() },
}));

const renderSidebar = () =>
  render(
    <MemoryRouter initialEntries={["/admin/dashboard"]}>
      <AdminSidebar />
    </MemoryRouter>
  );

describe("AdminSidebar sub-admin visibility", () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    tokenStorage.clearVerifiedUser();
    vi.clearAllMocks();
  });

  it("shows every section to an admin", () => {
    tokenStorage.setVerifiedUser({ email: "admin@example.com", role: "admin" });

    renderSidebar();

    expect(screen.getByText("Dashboard")).toBeInTheDocument();
    expect(screen.getByText("Student Accounts")).toBeInTheDocument();
    expect(screen.getByText("Payment Management")).toBeInTheDocument();
    expect(screen.getByText("Coupon Management")).toBeInTheDocument();
    expect(screen.getByText("Coupon & Voucher")).toBeInTheDocument();
    expect(screen.getByText("Broker Vouchers")).toBeInTheDocument();
    expect(screen.getByText("Affiliate Marketing")).toBeInTheDocument();
    expect(screen.getByText("Refer & Earn")).toBeInTheDocument();
    expect(screen.getByText("Voucher Analytics")).toBeInTheDocument();
    expect(screen.getByText("Settings")).toBeInTheDocument();
  });

  it("shows only granted sections to a sub-admin", () => {
    tokenStorage.setVerifiedUser({
      email: "sub@example.com",
      role: "subadmin",
      permissions: [
        { module: "dashboard", actions: ["view"] },
        { module: "payment-management", actions: ["view", "edit"] },
      ],
    });

    renderSidebar();

    expect(screen.getByText("Dashboard")).toBeInTheDocument();
    expect(screen.getByText("Payment Management")).toBeInTheDocument();
    expect(screen.queryByText("Student Accounts")).not.toBeInTheDocument();
    expect(screen.queryByText("Sub-admin Management")).not.toBeInTheDocument();
    expect(screen.queryByText("Settings")).not.toBeInTheDocument();
  });

  it("hides everything for a sub-admin with no grants", () => {
    tokenStorage.setVerifiedUser({
      email: "sub@example.com",
      role: "subadmin",
      permissions: [],
    });

    renderSidebar();

    expect(screen.queryByText("Dashboard")).not.toBeInTheDocument();
    expect(screen.queryByText("Payment Management")).not.toBeInTheDocument();
  });

  const setSubAdminPermissions = (permissions) => {
    tokenStorage.setVerifiedUser({
      email: "sub@example.com",
      role: "subadmin",
      permissions,
    });
  };

  it("shows only Student Management and Career Support without leaking Premium Jobs Controls or Job Management", () => {
    setSubAdminPermissions([
      { module: "student-account-status", actions: ["view"] },
      { module: "selected-students", actions: ["view"] },
      { module: "career-guidance", actions: ["view", "edit"] },
    ]);

    renderSidebar();

    expect(screen.getByText("Student Management")).toBeInTheDocument();
    expect(screen.getByText("Student Accounts")).toBeInTheDocument();
    expect(screen.getByText("Selected Students")).toBeInTheDocument();
    expect(screen.getByText("Career Support")).toBeInTheDocument();
    expect(screen.queryByText("Premium Jobs Controls")).not.toBeInTheDocument();
    expect(screen.queryByText("Job Management")).not.toBeInTheDocument();
  });

  it("shows Job Management when job-posted-list is granted without leaking Premium Jobs Controls", () => {
    setSubAdminPermissions([{ module: "job-posted-list", actions: ["view"] }]);

    renderSidebar();

    expect(screen.getByText("Job Management")).toBeInTheDocument();
    expect(screen.queryByText("Premium Jobs Controls")).not.toBeInTheDocument();
    expect(screen.queryByText("Selected Students")).not.toBeInTheDocument();
  });

  it("shows Premium Jobs Controls when premium-opportunities is granted", () => {
    setSubAdminPermissions([{ module: "premium-opportunities", actions: ["view"] }]);

    renderSidebar();

    expect(screen.getByText("Premium Jobs Controls")).toBeInTheDocument();
  });

  it("shows Coupon Management only when coupon-management is granted", () => {
    setSubAdminPermissions([{ module: "coupon-management", actions: ["view"] }]);

    renderSidebar();

    expect(screen.getByText("Coupon Management")).toBeInTheDocument();
    expect(screen.getByText("Coupon & Voucher")).toBeInTheDocument();
    expect(screen.getByText("Broker Vouchers")).toBeInTheDocument();
    expect(screen.getByText("Affiliate Marketing")).toBeInTheDocument();
    expect(screen.getByText("Refer & Earn")).toBeInTheDocument();
    expect(screen.getByText("Voucher Analytics")).toBeInTheDocument();
    expect(screen.queryByText("Payment Management")).not.toBeInTheDocument();
  });
});
