import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import TotalVacancies from "../TotalVacancies";
import {
  getAdminVacancies,
  getAdminVacanciesSummary,
} from "../../../../services/admin/admin-vacancies";

vi.mock("../../../../services/admin/admin-vacancies", () => ({
  getAdminVacanciesSummary: vi.fn(),
  getAdminVacancies: vi.fn(),
}));

vi.mock("../../../../components/admin/common", () => ({
  exportToCsv: vi.fn(),
  CommonPagination: () => null,
  ExportButton: ({ onClick, label }) => (
    <button type="button" onClick={onClick}>
      {label}
    </button>
  ),
}));

const LIVE_ROWS = [
  {
    id: "job-1",
    sNo: 1,
    opportunityKind: "JOB",
    jobId: "JOB-LIVE-101",
    companyName: "Real Corp",
    companyType: "Startup",
    recruiterName: "Asha Rao",
    recruiterId: "507f1f77bcf86cd799439011",
    profile: "Platform Engineer",
    freshersOrExperienced: "Only experienced",
    minExperience: "2-4 Years",
    minExpNum: 2,
    maxExpNum: 4,
    ctc: "10 LPA",
    ctcVal: 10,
    category: "Job",
    numberOfOpenings: 5,
    totalApplications: 12,
    postedDate: "04 Dec 2026",
    rawPostedDate: "2026-12-04",
    closingDate: "20 Dec 2026",
    location: "Pune",
    workMode: "Hybrid",
    jobUrl: "",
    description: "Real live backend role",
    qualification: "-",
    skills: "Node.js",
    recruiterEmail: "asha@realcorp.example",
    recruiterMobile: "-",
    recruiterWhatsApp: "-",
    recruiterDesignation: "HR Lead",
    employeeId: "EMP-10",
    recruiterLocation: "Pune",
    companyEmail: "-",
    companyContact: "-",
    companyWebsite: "",
    companyLinkedIn: "",
    companyInstagram: "",
    yearFounded: "-",
    headquarters: "Pune",
    companyAddress: "-",
  },
  {
    id: "prem-1",
    sNo: 2,
    opportunityKind: "JOB",
    jobId: "JOB-LIVE-102",
    companyName: "Managed Co",
    companyType: "Enterprise",
    recruiterName: "Vikram Sen",
    recruiterId: "HSR439022",
    managedHiringHrId: "HR-9022",
    profile: "Solutions Architect",
    freshersOrExperienced: "Only experienced",
    minExperience: "5+ Years",
    minExpNum: 5,
    maxExpNum: 30,
    ctc: "22 LPA",
    ctcVal: 22,
    category: "Premium Opportunity",
    numberOfOpenings: 3,
    totalApplications: 7,
    postedDate: "05 Dec 2026",
    rawPostedDate: "2026-12-05",
    closingDate: "Open",
    location: "Bengaluru",
    workMode: "Remote",
    jobUrl: "",
    description: "Managed premium role",
    qualification: "-",
    skills: "System Design",
    recruiterEmail: "-",
    recruiterMobile: "-",
    recruiterWhatsApp: "-",
    recruiterDesignation: "-",
    employeeId: "EMP-CHANGED",
    recruiterLocation: "Remote",
    companyEmail: "-",
    companyContact: "-",
    companyWebsite: "",
    companyLinkedIn: "",
    companyInstagram: "",
    yearFounded: "-",
    headquarters: "Bengaluru",
    companyAddress: "-",
  },
];

describe("TotalVacancies live integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAdminVacanciesSummary.mockResolvedValue({
      success: true,
      data: { data: { totalOpenings: 8, totalVacancies: 2 } },
    });
  });

  it("renders live vacancies without mock companies, supports category card filtering and clean modal fallbacks", async () => {
    getAdminVacancies.mockResolvedValue({
      success: true,
      data: {
        data: {
          stats: {
            totalOpenings: 8,
            totalVacancies: 2,
            jobOpenings: 5,
            internshipOpenings: 0,
            premiumOpenings: 3,
            activeJobs: 1,
            activeInternships: 0,
            activePremium: 1,
          },
          vacancies: LIVE_ROWS,
        },
      },
    });

    render(<TotalVacancies />);

    expect(await screen.findByText("JOB-LIVE-101")).toBeInTheDocument();
    expect(screen.getByText("JOB-LIVE-102")).toBeInTheDocument();
    expect(screen.getByText("HSR439011")).toBeInTheDocument();
    expect(screen.getByText("HSR439022")).toBeInTheDocument();
    expect(screen.queryByText("507f1f77bcf86cd799439011")).not.toBeInTheDocument();
    expect(screen.queryByText("Tech Mahindra")).not.toBeInTheDocument();
    expect(screen.queryByText("Infosys")).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByText("Active Premium Opportunities").closest('[role="button"]')
    );

    expect(screen.queryByText("JOB-LIVE-101")).not.toBeInTheDocument();
    expect(screen.getByText("JOB-LIVE-102")).toBeInTheDocument();
    expect(screen.getByText("HSR439022")).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("Job ID, company, recruiter..."), {
      target: { value: "HSR439022" },
    });
    expect(screen.getByText("JOB-LIVE-102")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "View Details" }));

    expect(
      screen.getByText("1. Basic Vacancy Information")
    ).toBeInTheDocument();
    expect(screen.getByText("Managed premium role")).toBeInTheDocument();
    expect(screen.getAllByText("HSR439022").length).toBeGreaterThan(1);
    expect(screen.getAllByText("EMP-CHANGED").length).toBeGreaterThan(0);
    expect(screen.queryByText("1986")).not.toBeInTheDocument();
    expect(screen.queryByText("+91 98765 21001")).not.toBeInTheDocument();
  });

  it("shows empty zero counts when backend returns no active vacancies", async () => {
    getAdminVacanciesSummary.mockResolvedValue({
      success: true,
      data: { data: { totalOpenings: 0, totalVacancies: 0 } },
    });
    getAdminVacancies.mockResolvedValue({
      success: true,
      data: { data: { stats: null, vacancies: [] } },
    });

    render(<TotalVacancies />);

    expect(
      await screen.findByText("No vacancies found matching your filters.")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Active Job Vacancies").closest('[role="button"]')
    ).toHaveTextContent("0");
    expect(
      screen.getByText("Active Internship Vacancies").closest('[role="button"]')
    ).toHaveTextContent("0");
    expect(
      screen.getByText("Active Premium Opportunities").closest('[role="button"]')
    ).toHaveTextContent("0");
  });

  it("displays table error state and reloads active vacancies on retry", async () => {
    getAdminVacancies
      .mockResolvedValueOnce({
        success: false,
        message: "Vacancies list unavailable",
      })
      .mockResolvedValueOnce({
        success: true,
        data: { data: { stats: null, vacancies: LIVE_ROWS } },
      });

    render(<TotalVacancies />);

    expect(
      await screen.findByText("Vacancies list unavailable")
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() => {
      expect(screen.getByText("JOB-LIVE-101")).toBeInTheDocument();
    });
    expect(getAdminVacancies).toHaveBeenCalledTimes(2);
  });

  it("renders public Share URLs for Normal/Premium Jobs and Internships without redirecting to external companyWebsite", async () => {
    getAdminVacancies.mockResolvedValueOnce({
      success: true,
      data: {
        vacancies: [
          {
            id: "j1",
            slug: "normal-job-slug",
            jobId: "JOB-1",
            profile: "Normal Job",
            opportunityKind: "JOB",
            isManaged: false,
            jobUrl: "https://external.example.com",
          },
          {
            id: "i1",
            slug: "normal-intern-slug",
            jobId: "INT-1",
            profile: "Normal Intern",
            opportunityKind: "INTERNSHIP",
            isManaged: false,
            jobUrl: "",
          },
          {
            id: "pj1",
            jobId: "JOB-2",
            profile: "Premium Job",
            opportunityKind: "JOB",
            isManaged: true,
            jobUrl: "/premium-opportunities/job/pj1",
          },
          {
            id: "pi1",
            slug: "prem-intern-slug",
            jobId: "INT-2",
            profile: "Premium Intern",
            opportunityKind: "INTERNSHIP",
            isManaged: true,
            jobUrl: "https://another-external.example.com",
          },
        ],
        totalCount: 4,
      },
    });

    render(<TotalVacancies />);

    const links = await screen.findAllByRole("link", { name: /View Job/i });
    expect(links.map((l) => l.getAttribute("href"))).toEqual([
      "/jobs/normal-job-slug",
      "/internships/normal-intern-slug",
      "/premium-opportunities/job/pj1",
      "/premium-opportunities/internship/prem-intern-slug",
    ]);
  });

  it("rejects protocol-relative URLs and omits link when both slug and id are missing", async () => {
    getAdminVacancies.mockResolvedValueOnce({
      success: true,
      data: {
        vacancies: [
          {
            id: "j-proto",
            jobId: "JOB-PROTO",
            profile: "Protocol Relative",
            opportunityKind: "JOB",
            isManaged: false,
            jobUrl: "//evil.example.com/phish",
          },
          {
            jobId: "JOB-NOID",
            profile: "Missing ID",
            opportunityKind: "JOB",
            isManaged: false,
            jobUrl: "",
          },
        ],
        totalCount: 2,
      },
    });

    render(<TotalVacancies />);

    const links = await screen.findAllByRole("link", { name: /View Job/i });
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute("href")).toBe("/jobs/j-proto");
  });
});
