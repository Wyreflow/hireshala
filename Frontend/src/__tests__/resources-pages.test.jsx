import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MemoryRouter, Outlet } from "react-router-dom";

vi.mock("../layouts/PublicLayout", () => ({
  default: () => <Outlet />,
}));

vi.mock("../routes/ProtectedRoute", () => ({
  default: () => <Outlet />,
  GuestRoute: () => <Outlet />,
}));

import GrievanceRedressal from "../pages/landing_page/GrievanceRedressal/GrievanceRedressal";
import PrivacyPolicy from "../pages/landing_page/PrivacyPolicy/PrivacyPolicy";
import TermsAndServices from "../pages/landing_page/TermsAndServices/TermsAndServices";
import Footer from "../components/layout/Footer/Footer";
import PublicRoute from "../routes/PublicRoute";

describe("Resources policy pages", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders Grievance Redressal page with contact and escalation details", () => {
    render(<GrievanceRedressal />);

    expect(
      screen.getByRole("heading", { name: /grievance redressal/i })
    ).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /grievance@hireshala\.com/i }).length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: /hello@hireshala\.com/i })).toHaveAttribute(
      "href",
      "mailto:hello@hireshala.com"
    );
  });

  it("renders Privacy Policy page with sections and contact email", () => {
    render(<PrivacyPolicy />);

    expect(
      screen.getByRole("heading", { name: /privacy policy/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/1\. information we collect/i)).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /privacy@hireshala\.com/i }).length).toBeGreaterThan(0);
  });

  it("renders Terms of Services page with terms sections and contact email", () => {
    render(<TermsAndServices />);

    expect(
      screen.getByRole("heading", { name: /terms and conditions/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/1\. introduction/i)).toBeInTheDocument();
    const supportLinks = screen.getAllByRole("link", { name: /support@hireshala\.com/i });
    expect(supportLinks.length).toBeGreaterThan(0);
    expect(supportLinks[0]).toHaveAttribute("href", "mailto:support@hireshala.com");
  });

  it("renders Resources links as underlined links in Footer mobile and desktop views", () => {
    render(
      <MemoryRouter>
        <Footer />
      </MemoryRouter>
    );

    const desktopGrievanceLink = screen.getByRole("link", {
      name: "Grievance Redressal",
    });
    expect(desktopGrievanceLink).toHaveAttribute("href", "/grievance-redressal");
    expect(desktopGrievanceLink.className).toContain("underline");

    // Open mobile Resources accordion and verify mobile links are underlined too
    fireEvent.click(screen.getByRole("button", { name: "Resources" }));
    const grievanceLinks = screen.getAllByRole("link", {
      name: "Grievance Redressal",
    });
    expect(grievanceLinks).toHaveLength(2);
    grievanceLinks.forEach((link) => {
      expect(link.className).toContain("underline");
    });

    // Close mobile Resources accordion
    fireEvent.click(screen.getByRole("button", { name: "Resources" }));
    expect(
      screen.getAllByRole("link", { name: "Grievance Redressal" })
    ).toHaveLength(1);
  });

  it("renders policy pages via PublicRoute for each Resources path", async () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={["/grievance-redressal"]}>
        <PublicRoute />
      </MemoryRouter>
    );
    expect(
      await screen.findByRole("heading", { name: /grievance redressal/i })
    ).toBeInTheDocument();
    unmount();

    const privacyRender = render(
      <MemoryRouter initialEntries={["/privacy-policy"]}>
        <PublicRoute />
      </MemoryRouter>
    );
    expect(
      await screen.findByRole("heading", { name: /privacy policy/i })
    ).toBeInTheDocument();
    privacyRender.unmount();

    render(
      <MemoryRouter initialEntries={["/terms&services"]}>
        <PublicRoute />
      </MemoryRouter>
    );
    expect(
      await screen.findByRole("heading", { name: /terms and conditions/i })
    ).toBeInTheDocument();
  });
});
