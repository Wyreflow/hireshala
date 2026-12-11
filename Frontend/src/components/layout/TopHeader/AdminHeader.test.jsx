import { beforeEach, describe, expect, it, vi } from "vitest";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import PrivateApi from "../../../utils/privateApi";
import AdminHeader from "./AdminHeader";
import AdminLayout from "../../../layouts/AdminLayout";

vi.mock("../../../utils/privateApi", () => ({
    default: { get: vi.fn() },
}));

describe("AdminHeader role label", () => {
    beforeEach(() => {
        cleanup();
        localStorage.clear();
        vi.clearAllMocks();
    });

    it.each([
        ["subadmin", "Sub Admin"],
        ["sub_admin", "Sub Admin"],
        ["admin", "Admin"],
        ["super-admin", "Super Admin"],
    ])("shows %s as %s", (role, expectedLabel) => {
        localStorage.setItem("userRole", role);

        render(
            <MemoryRouter>
                <AdminHeader />
            </MemoryRouter>
        );

        expect(screen.getByText(expectedLabel)).toBeInTheDocument();
    });

    it("loads and stores the full name when the login response omitted it", async () => {
        localStorage.setItem("userRole", "subadmin");
        localStorage.setItem(
            "user",
            JSON.stringify({ email: "onkar@example.com", role: "subadmin" })
        );
        PrivateApi.get.mockResolvedValue({
            data: { data: { fullName: "Onkar Pawar" } },
        });

        render(
            <MemoryRouter>
                <AdminHeader />
            </MemoryRouter>
        );

        fireEvent.click(screen.getByText("Sub Admin"));
        await waitFor(() => {
            expect(screen.getByText("Onkar Pawar")).toBeInTheDocument();
        });
        expect(JSON.parse(localStorage.getItem("user")).fullName).toBe(
            "Onkar Pawar"
        );
    });

    it("does not render the notification button while keeping the profile trigger intact", () => {
        localStorage.setItem("userRole", "admin");

        render(
            <MemoryRouter>
                <AdminHeader />
            </MemoryRouter>
        );

        expect(
            screen.queryByRole("button", { name: /notifications/i })
        ).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: /admin/i })).toBeInTheDocument();
    });

    it("hides hamburger triggers on lg+ desktop while keeping mobile/tablet toggles functional", () => {
        localStorage.setItem("userRole", "admin");
        const toggleSidebar = vi.fn();

        render(
            <MemoryRouter>
                <AdminHeader toggleSidebar={toggleSidebar} />
            </MemoryRouter>
        );

        const mobileBtn = screen.getByRole("button", { name: /open sidebar/i });
        const tabletBtn = screen.getByRole("button", { name: /toggle sidebar/i });

        expect(mobileBtn.parentElement).toHaveClass("md:hidden");
        expect(tabletBtn).toHaveClass("hidden", "md:flex", "lg:hidden");

        fireEvent.click(mobileBtn);
        fireEvent.click(tabletBtn);
        expect(toggleSidebar).toHaveBeenCalledTimes(2);
    });

    it("opens and closes the mobile sidebar drawer in AdminLayout via the hamburger trigger", () => {
        localStorage.setItem("userRole", "admin");

        render(
            <MemoryRouter initialEntries={["/admin/dashboard"]}>
                <Routes>
                    <Route element={<AdminLayout />}>
                        <Route path="*" element={<div>Admin Body</div>} />
                    </Route>
                </Routes>
            </MemoryRouter>
        );

        expect(
            screen.queryByRole("button", { name: /close sidebar overlay/i })
        ).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: /open sidebar/i }));
        const closeOverlay = screen.getByRole("button", {
            name: /close sidebar overlay/i,
        });
        expect(closeOverlay).toBeInTheDocument();

        fireEvent.click(closeOverlay);
        expect(
            screen.queryByRole("button", { name: /close sidebar overlay/i })
        ).not.toBeInTheDocument();
    });
});
