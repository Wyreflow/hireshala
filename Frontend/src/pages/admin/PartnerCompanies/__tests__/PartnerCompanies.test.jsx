import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import toast from "react-hot-toast";
import PartnerCompanies from "../PartnerCompanies";

const h = vi.hoisted(() => ({
  getDirectoryCompanies: vi.fn(),
  getNotListedCompanies: vi.fn(),
  promoteCompany: vi.fn(),
  createDirectoryCompany: vi.fn(),
  updateCompanyDirectoryVisibility: vi.fn(),
  deleteCompany: vi.fn(),
  getWebsiteLogos: vi.fn(),
  createWebsiteLogo: vi.fn(),
  updateWebsiteLogo: vi.fn(),
  deleteWebsiteLogo: vi.fn(),
  updateWebsiteLogoVisibility: vi.fn(),
}));

vi.mock("react-hot-toast", () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("../../../../services/admin/admin-company", () => ({
  getDirectoryCompanies: h.getDirectoryCompanies,
  getNotListedCompanies: h.getNotListedCompanies,
  promoteCompany: h.promoteCompany,
  createDirectoryCompany: h.createDirectoryCompany,
  updateCompanyDirectoryVisibility: h.updateCompanyDirectoryVisibility,
  deleteCompany: h.deleteCompany,
  getWebsiteLogos: h.getWebsiteLogos,
  createWebsiteLogo: h.createWebsiteLogo,
  updateWebsiteLogo: h.updateWebsiteLogo,
  deleteWebsiteLogo: h.deleteWebsiteLogo,
  updateWebsiteLogoVisibility: h.updateWebsiteLogoVisibility,
}));

vi.mock("../../../../components/admin/common", () => ({
  exportToCsv: vi.fn(),
}));

describe("PartnerCompanies list removal workflow", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    h.getWebsiteLogos.mockResolvedValue({
      success: true,
      data: { data: [] },
    });

    h.getDirectoryCompanies.mockResolvedValue({
      success: true,
      data: {
        data: {
          companies: [
            {
              _id: "507f1f77bcf86cd799439011",
              organizationName: "Verified Partner Corp",
              companyName: "Verified Partner Corp",
              companyIcon: "https://verifiedpartner.com/icon.png",
              website: "https://verifiedpartner.com",
              companyType: "MNC",
              totalRecruiters: 2,
              totalPost: 6,
              totalSelections: 1,
            },
          ],
        },
      },
    });

    h.getNotListedCompanies.mockResolvedValue({
      success: true,
      data: {
        data: {
          companies: [
            {
              _id: "507f1f77bcf86cd799439022",
              organizationName: "Pending Hiring Labs",
              companyName: "Pending Hiring Labs",
              recruiterName: "Asha Rao",
              website: "https://pendinglabs.io",
              totalRecruiters: 1,
              totalPost: 6,
            },
          ],
        },
      },
    });

    h.updateCompanyDirectoryVisibility.mockResolvedValue({
      success: true,
      data: { success: true },
    });
  });

  it("removes a Not Listed company from the list via directory-visibility instead of hard-deleting", async () => {
    render(<PartnerCompanies />);

    await waitFor(() => {
      expect(h.getDirectoryCompanies).toHaveBeenCalled();
    });

    fireEvent.click(screen.getByRole("button", { name: "Not List" }));

    expect(await screen.findByText("Pending Hiring Labs")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() => {
      expect(h.updateCompanyDirectoryVisibility).toHaveBeenCalledWith(
        "507f1f77bcf86cd799439022",
        false,
      );
    });
    expect(h.deleteCompany).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith("Company removed from list successfully");
  });

  it("removes a verified Company List entry from the view modal via directory-visibility", async () => {
    render(<PartnerCompanies />);

    fireEvent.click(screen.getByRole("button", { name: "Company List" }));

    expect(await screen.findByText("Verified Partner Corp")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /view/i }));
    fireEvent.click(await screen.findByRole("button", { name: /remove from list/i }));
    fireEvent.click(screen.getByRole("button", { name: /^remove$/i }));

    await waitFor(() => {
      expect(h.updateCompanyDirectoryVisibility).toHaveBeenCalledWith(
        "507f1f77bcf86cd799439011",
        false,
      );
    });
    expect(h.deleteCompany).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith("Company removed from list successfully");
  });

  it("creates a new directory company from Company List Add Company modal", async () => {
    h.createDirectoryCompany.mockResolvedValue({
      success: true,
      data: { data: { _id: "507f1f77bcf86cd799439099" } },
    });

    const originalFileReader = globalThis.FileReader;
    globalThis.FileReader = class {
      readAsDataURL() {
        this.result = "data:image/png;base64,ZmFrZQ==";
        this.onload?.();
      }
    };

    try {
      render(<PartnerCompanies />);

      fireEvent.click(screen.getByRole("button", { name: "Company List" }));
      expect(await screen.findByText("Verified Partner Corp")).toBeTruthy();

      fireEvent.click(screen.getByRole("button", { name: /add company/i }));
      expect(await screen.findByText("Add New Company to Directory")).toBeTruthy();

      const fileInput = document.querySelector('input[type="file"]');
      fireEvent.change(fileInput, {
        target: { files: [new File(["img"], "logo.png", { type: "image/png" })] },
      });

      fireEvent.change(screen.getByLabelText(/company name/i), {
        target: { value: "Acme Tech" },
      });
      fireEvent.change(screen.getByLabelText(/company website/i), {
        target: { value: "acme.dev" },
      });

      const submitButtons = screen.getAllByRole("button", { name: /add company/i });
      fireEvent.click(submitButtons[submitButtons.length - 1]);

      await waitFor(() => {
        expect(h.createDirectoryCompany).toHaveBeenCalledWith(
          expect.objectContaining({
            organizationName: "Acme Tech",
            website: "https://acme.dev",
            companyIcon: "data:image/png;base64,ZmFrZQ==",
            companyType: "MNC",
            verificationStatus: "VERIFIED",
            showInDirectory: true,
          }),
        );
      });
      expect(toast.success).toHaveBeenCalledWith("Company added to directory successfully!");
    } finally {
      globalThis.FileReader = originalFileReader;
    }
  });

  it("persists directory company edits via promoteCompany API", async () => {
    h.promoteCompany.mockResolvedValue({
      success: true,
      data: { data: { _id: "507f1f77bcf86cd799439011" } },
    });

    render(<PartnerCompanies />);

    fireEvent.click(screen.getByRole("button", { name: "Company List" }));
    expect(await screen.findByText("Verified Partner Corp")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /view/i }));
    fireEvent.click(await screen.findByRole("button", { name: /^edit$/i }));
    fireEvent.click(await screen.findByRole("button", { name: /yes, edit/i }));

    expect(await screen.findByText("Edit Directory Company")).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/company name/i), {
      target: { value: "Verified Partner Corp Updated" },
    });
    fireEvent.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() => {
      expect(h.promoteCompany).toHaveBeenCalledWith(
        "507f1f77bcf86cd799439011",
        expect.objectContaining({
          organizationName: "Verified Partner Corp Updated",
          website: "https://verifiedpartner.com",
          companyIcon: "https://verifiedpartner.com/icon.png",
          companyType: "MNC",
        }),
      );
    });
    expect(toast.success).toHaveBeenCalledWith("Company updated successfully!");
  });

  it("allows saving edits in Company List even when the company has no icon", async () => {
    h.getDirectoryCompanies.mockResolvedValue({
      success: true,
      data: {
        data: {
          companies: [
            {
              _id: "507f1f77bcf86cd799439033",
              organizationName: "No Icon Corp",
              companyName: "No Icon Corp",
              companyIcon: "",
              website: "",
              companyType: "Startup",
              totalRecruiters: 1,
              totalPost: 0,
              totalSelections: 0,
            },
          ],
        },
      },
    });
    h.promoteCompany.mockResolvedValue({
      success: true,
      data: { data: { _id: "507f1f77bcf86cd799439033" } },
    });

    render(<PartnerCompanies />);

    fireEvent.click(screen.getByRole("button", { name: "Company List" }));
    expect(await screen.findByText("No Icon Corp")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /view/i }));
    fireEvent.click(await screen.findByRole("button", { name: /^edit$/i }));
    fireEvent.click(await screen.findByRole("button", { name: /yes, edit/i }));

    expect(await screen.findByText("Edit Directory Company")).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/company name/i), {
      target: { value: "No Icon Corp Renamed" },
    });
    fireEvent.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() => {
      expect(h.promoteCompany).toHaveBeenCalledWith(
        "507f1f77bcf86cd799439033",
        expect.objectContaining({
          organizationName: "No Icon Corp Renamed",
          companyType: "Startup",
        }),
      );
    });
    expect(toast.success).toHaveBeenCalledWith("Company updated successfully!");
  });

  it("shows default grey company icon instead of HireShala logo when a company has no uploaded icon", async () => {
    h.getDirectoryCompanies.mockResolvedValue({
      success: true,
      data: {
        data: {
          companies: [
            {
              _id: "507f1f77bcf86cd799439033",
              organizationName: "HireShala Managed Hiring",
              companyName: "HireShala Managed Hiring",
              companyIcon: "/assets/hireshala_logo.svg",
              website: "",
              companyType: "MNC",
              totalRecruiters: 2,
              totalPost: 4,
              totalSelections: 0,
            },
            {
              _id: "507f1f77bcf86cd799439034",
              organizationName: "Acme Custom Logo Ltd",
              companyName: "Acme Custom Logo Ltd",
              companyIcon: "https://cloudinary.com",
              website: "https://acme.com",
              companyType: "Startup",
              totalRecruiters: 1,
              totalPost: 2,
              totalSelections: 1,
            },
          ],
        },
      },
    });

    render(<PartnerCompanies />);

    fireEvent.click(screen.getByRole("button", { name: "Company List" }));

    expect(await screen.findByText("HireShala Managed Hiring")).toBeTruthy();
    expect(screen.getByLabelText("HireShala Managed Hiring default icon")).toBeTruthy();
    expect(screen.getByAltText("Acme Custom Logo Ltd")).toBeTruthy();
  });
});
