import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const mocks = vi.hoisted(() => ({
  getPublicJobs: vi.fn(),
  getPublicJobById: vi.fn(),
  getPublicInternships: vi.fn(),
  getPublicInternshipById: vi.fn(),
  getCandidateApplications: vi.fn().mockResolvedValue({ success: false }),
}));

vi.mock("../services/jobs/publicJobService", () => ({
  getPublicJobs: mocks.getPublicJobs,
  getPublicJobById: mocks.getPublicJobById,
}));

vi.mock("../services/internship/publicInternshipService", () => ({
  getPublicInternships: mocks.getPublicInternships,
  getPublicInternshipById: mocks.getPublicInternshipById,
}));

vi.mock("../services/candidate/applicationServices", () => ({
  getCandidateApplications: mocks.getCandidateApplications,
}));

vi.mock("../hooks/useSEO", () => ({
  useSEO: vi.fn(),
}));

vi.mock("../hooks/useIntersectionObserver", () => ({
  useIntersectionObserver: () => vi.fn(),
}));

vi.mock("../hooks/usePremiumOpportunityPrice", () => ({
  default: () => ({ formatted: "₹99", isActive: true }),
}));

import ManagedHiring from "../pages/Candidate/managedhiring/ManagedHiring";
import PremiumOpportunitiesBrowse from "../pages/Candidate/managedhiring/PremiumOpportunitiesBrowse";
import {
  isManagedOpportunity,
  isJobOpportunity,
} from "../utils/helper/opportunityFormatter";

const futureDeadline = new Date(Date.now() + 14 * 86400000).toISOString();

describe("Student Portal Premium Opportunities - All Internships filter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCandidateApplications.mockResolvedValue({ success: false });
    mocks.getPublicJobById.mockResolvedValue({ success: false });
    mocks.getPublicInternshipById.mockResolvedValue({ success: false });
  });

  afterEach(() => {
    cleanup();
  });

  it("identifies managed internships and non-job opportunities accurately", () => {
    expect(
      isManagedOpportunity({
        _id: "i-stale",
        postedByType: "MANAGED_BY_HIRESHALA",
        isManaged: true,
        badge: "Posted Directly by Company",
      }),
    ).toBe(true);

    expect(
      isJobOpportunity({
        opportunityType: "INTERNSHIP",
        type: "Internship",
        experience: "0-1 Years",
      }),
    ).toBe(false);

    expect(
      isJobOpportunity({
        opportunityType: "JOB",
        type: "Full-Time",
      }),
    ).toBe(true);
  });

  it("requests managed opportunities across pages and displays internships when All Internships is selected in ManagedHiring", async () => {
    mocks.getPublicJobs.mockResolvedValue({
      success: true,
      data: {
        data: {
          jobs: [
            {
              _id: "job-1",
              title: "Managed Cloud Engineer",
              companyName: "HireShala Tech",
              workMode: "REMOTE",
              location: { city: "Pune", state: "MH", country: "India" },
              package: { minCTC: 600000, maxCTC: 900000 },
              experience: "0-2 Years",
              postedByType: "MANAGED_BY_HIRESHALA",
              isManaged: true,
              badge: "Managed by Hireshala",
              status: "PUBLISHED",
              applicationEndDate: futureDeadline,
            },
          ],
          pagination: { page: 1, limit: 50, total: 1, totalPages: 1 },
        },
      },
    });

    mocks.getPublicInternships.mockImplementation(async ({ page = 1 } = {}) => {
      if (page === 1) {
        return {
          success: true,
          data: {
            data: {
              internships: [
                {
                  _id: "int-1",
                  title: "Managed Frontend Intern",
                  companyName: "HireShala Labs",
                  workMode: "HYBRID",
                  location: "Indore, MP",
                  internshipDuration: "3 Months",
                  internshipType: "Paid",
                  stipend: { min: 10000, max: 15000 },
                  postedByType: "MANAGED_BY_HIRESHALA",
                  isManaged: true,
                  badge: "Posted Directly by Company",
                  status: "PUBLISHED",
                  applicationDeadline: futureDeadline,
                },
              ],
              pagination: { page: 1, limit: 50, total: 2, totalPages: 2 },
            },
          },
        };
      }
      return {
        success: true,
        data: {
          data: {
            internships: [
              {
                _id: "int-2",
                title: "Managed Backend Intern",
                companyName: "HireShala Core",
                workMode: "REMOTE",
                location: "Bengaluru, KA",
                internshipDuration: "6 Months",
                internshipType: "Paid",
                stipend: { min: 15000, max: 20000 },
                postedByType: "MANAGED_BY_HIRESHALA",
                isManaged: true,
                badge: "Managed by Hireshala",
                status: "PUBLISHED",
                applicationDeadline: futureDeadline,
              },
            ],
            pagination: { page: 2, limit: 50, total: 2, totalPages: 2 },
          },
        },
      };
    });

    render(
      <MemoryRouter initialEntries={["/student/premium-opportunities"]}>
        <ManagedHiring />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getAllByText("Managed Frontend Intern").length).toBeGreaterThan(0);
    });

    expect(mocks.getPublicJobs).toHaveBeenCalledWith({ limit: 50, isManaged: true });
    expect(mocks.getPublicInternships).toHaveBeenCalledWith({ limit: 50, isManaged: true });
    expect(mocks.getPublicInternships).toHaveBeenCalledWith({ limit: 50, isManaged: true, page: 2 });

    expect(screen.getAllByText("Managed Cloud Engineer").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Managed Backend Intern").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "All Internships" }));

    expect(screen.getAllByText("Managed Frontend Intern").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Managed Backend Intern").length).toBeGreaterThan(0);
    expect(screen.queryByText("Managed Cloud Engineer")).not.toBeInTheDocument();
    expect(screen.queryByText("No managed opportunities found")).not.toBeInTheDocument();
  });

  it("displays managed internships when All Internships filter is clicked in PremiumOpportunitiesBrowse", async () => {
    mocks.getPublicJobs.mockResolvedValue({
      success: true,
      data: {
        data: {
          jobs: [
            {
              _id: "job-browse-1",
              title: "Premium Software Engineer",
              companyName: "HireShala Jobs",
              workMode: "REMOTE",
              location: { city: "Delhi", state: "DL", country: "India" },
              package: { minCTC: 700000, maxCTC: 1000000 },
              experience: "1-2 Years",
              postedByType: "MANAGED_BY_HIRESHALA",
              isManaged: true,
              badge: "Managed by Hireshala",
              status: "PUBLISHED",
              applicationEndDate: futureDeadline,
            },
          ],
          pagination: { page: 1, limit: 50, total: 1, totalPages: 1 },
        },
      },
    });

    mocks.getPublicInternships.mockResolvedValue({
      success: true,
      data: {
        data: {
          internships: [
            {
              _id: "int-browse-1",
              title: "Premium UI/UX Intern",
              companyName: "HireShala Design",
              workMode: "ONSITE",
              location: "Mumbai, MH",
              internshipDuration: "3 Months",
              internshipType: "Paid",
              stipend: { min: 12000, max: 18000 },
              experience: "Fresher",
              postedByType: "MANAGED_BY_HIRESHALA",
              isManaged: true,
              badge: "Managed by Hireshala",
              status: "PUBLISHED",
              applicationDeadline: futureDeadline,
            },
          ],
          pagination: { page: 1, limit: 50, total: 1, totalPages: 1 },
        },
      },
    });

    render(
      <MemoryRouter initialEntries={["/student/premium-opportunities/job/job-browse-1"]}>
        <Routes>
          <Route
            path="/student/premium-opportunities/:type/:id"
            element={<PremiumOpportunitiesBrowse />}
          />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getAllByText("Premium UI/UX Intern").length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole("button", { name: "All Internships" }));

    await waitFor(() => {
      expect(screen.getByText("Opportunities (1)")).toBeInTheDocument();
    });
    expect(screen.getAllByText("Premium UI/UX Intern").length).toBeGreaterThan(0);
    expect(screen.queryByText("No opportunities match your search.")).not.toBeInTheDocument();
  });
});
