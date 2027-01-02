import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import PrivateApi from "../../../../utils/privateApi";
import { formatLastLogin } from "../profileUtils";
import AccountSecurityCard from "./AccountSecurityCard";
import MyProfile from "../MyProfile";

vi.mock("../../../../utils/privateApi", () => ({
    default: {
        get: vi.fn(),
        patch: vi.fn(),
    },
}));

vi.mock("../../../../components/admin/common", () => ({
    AdminPageHeader: ({ title }) => <h1>{title}</h1>,
}));

describe("AccountSecurityCard and formatLastLogin", () => {
    beforeEach(() => {
        cleanup();
        localStorage.clear();
        vi.clearAllMocks();
    });

    it("formats Today, Yesterday, and historical timestamps without fabricated IP", () => {
        const now = new Date(2026, 11, 15, 14, 0, 0);
        const todayLogin = new Date(2026, 11, 15, 11, 5, 0);
        const yesterdayLogin = new Date(2026, 11, 14, 9, 30, 0);
        const olderLogin = new Date(2026, 10, 2, 16, 15, 0);

        expect(formatLastLogin(todayLogin.toISOString(), "10.0.0.5", now)).toMatch(
            /^Today, .* from 10\.0\.0\.5$/
        );
        expect(formatLastLogin(yesterdayLogin.toISOString(), "Unknown", now)).toMatch(
            /^Yesterday, /
        );
        expect(formatLastLogin(yesterdayLogin.toISOString(), "Unknown", now)).not.toContain(
            "Unknown"
        );
        expect(formatLastLogin(olderLogin.toISOString(), null, now)).toMatch(
            /^02 Nov 2026, /
        );
        expect(formatLastLogin(null, "192.168.1.1", now)).toBe("Not recorded");
        expect(formatLastLogin("invalid-date", null, now)).toBe("Not recorded");
    });

    it("renders Email Verification status from profile prop and never uses hardcoded sample values", () => {
        const { rerender } = render(<AccountSecurityCard profile={{ isEmailVerified: true }} />);
        expect(screen.getByText("Verified")).toBeInTheDocument();
        expect(screen.queryByText(/192\.168\.1\.1/)).not.toBeInTheDocument();
        expect(screen.queryByText(/08:45 AM/)).not.toBeInTheDocument();

        rerender(<AccountSecurityCard profile={{ isEmailVerified: false }} />);
        expect(screen.getByText("Not verified")).toBeInTheDocument();

        rerender(<AccountSecurityCard profile={{}} />);
        expect(screen.getByText("Not available")).toBeInTheDocument();
    });

    it("syncs fresh /auth/me email verification and personal info inside MyProfile", async () => {
        localStorage.setItem(
            "user",
            JSON.stringify({
                fullName: "Sub Admin Old",
                email: "sub@hireshala.com",
                role: "subadmin",
            })
        );
        PrivateApi.get.mockResolvedValue({
            data: {
                data: {
                    fullName: "Sub Admin Fresh",
                    email: "sub@hireshala.com",
                    role: "subadmin",
                    isEmailVerified: true,
                },
            },
        });

        render(<MyProfile />);

        await waitFor(() => {
            expect(screen.getByText("Sub Admin Fresh")).toBeInTheDocument();
        });
        expect(screen.getByText("Verified")).toBeInTheDocument();
    });
});
