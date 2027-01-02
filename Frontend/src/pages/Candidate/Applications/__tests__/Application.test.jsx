import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act, cleanup, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const h = vi.hoisted(() => ({
  getCandidateApplications: vi.fn(),
  getApplicationSummary: vi.fn(),
  getPublicJobs: vi.fn(),
  getPublicInternships: vi.fn(),
}));

vi.mock("../../../../services/candidate/applicationServices", () => ({
  getCandidateApplications: h.getCandidateApplications,
  getApplicationSummary: h.getApplicationSummary,
}));

vi.mock("../../../../services/jobs/publicJobService", () => ({
  getPublicJobs: h.getPublicJobs,
}));

vi.mock("../../../../services/internship/publicInternshipService", () => ({
  getPublicInternships: h.getPublicInternships,
}));

vi.mock("../../../../features/internships/components/CompanyLogo", () => ({
  default: ({ company }) => <div>{company}</div>,
}));

vi.mock("../components/HireShalaServices", () => ({
  default: () => <div data-testid="hireshala-services" />,
}));

import Application from "../Application";
import ApplicationTabs from "../components/ApplicationTabs";

const sseListeners = new Map();
const origEventSource = globalThis.EventSource;

class MockEventSource {
  addEventListener(event, cb) {
    sseListeners.set(event, cb);
  }
  removeEventListener(event) {
    sseListeners.delete(event);
  }
  close() {}
}

const appsPayload = (applications) => ({
  success: true,
  data: { data: { applications } },
});

const jobApp = (id, jobId) => ({ _id: id, applicationType: "JOB", status: "APPLIED", jobId });

const triggerTabReturn = () => {
  Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
};

describe("Candidate Application realtime updates", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sseListeners.clear();
    globalThis.EventSource = MockEventSource;
    h.getApplicationSummary.mockResolvedValue({
      success: true,
      data: { data: { totalApplications: 1, jobApplications: 1, internshipApplications: 0, managedHiringApplications: 0 } },
    });
    h.getPublicJobs.mockResolvedValue({ success: true, data: { data: { jobs: [] } } });
    h.getPublicInternships.mockResolvedValue({ success: true, data: { data: { internships: [] } } });
  });

  afterEach(() => {
    cleanup();
    globalThis.EventSource = origEventSource;
  });

  it("updates application status in real time on SSE events and visibility change without refresh", async () => {
    h.getCandidateApplications
      .mockResolvedValueOnce(appsPayload([jobApp("app-1", { _id: "job-1", title: "Platform Engineer", status: "PUBLISHED" })]))
      .mockResolvedValueOnce(appsPayload([jobApp("app-1", { _id: "job-1", title: "Platform Engineer", status: "REJECTED" })]))
      .mockResolvedValueOnce(appsPayload([jobApp("app-1", { _id: "job-1", title: "Platform Engineer", status: "PUBLISHED" })]));

    render(
      <MemoryRouter>
        <Application />
      </MemoryRouter>
    );

    expect(await screen.findByText("Platform Engineer")).toBeDefined();
    expect(screen.getAllByText("Applied").length).toBeGreaterThan(0);

    act(() => {
      sseListeners.get("opportunity-removed")({
        data: JSON.stringify({ id: "job-1", opportunityType: "JOB", status: "REJECTED" }),
      });
    });

    expect((await screen.findAllByText("Job Deleted")).length).toBeGreaterThan(0);
    triggerTabReturn();

    await waitFor(() => expect(screen.queryByText("Job Deleted")).toBeNull());
    expect(screen.getAllByText("Applied").length).toBeGreaterThan(0);
  });

  it("keeps the original job title (never changes to Deleted Job Opening) when recruiter deletes a job", async () => {
    h.getCandidateApplications
      .mockResolvedValueOnce(appsPayload([jobApp("app-rec-del", { _id: "job-rec-1", title: "Senior Frontend Engineer", status: "PUBLISHED" })]))
      .mockResolvedValueOnce(appsPayload([jobApp("app-rec-del", null)]));

    render(
      <MemoryRouter>
        <Application />
      </MemoryRouter>
    );

    expect(await screen.findByText("Senior Frontend Engineer")).toBeDefined();
    triggerTabReturn();

    expect((await screen.findAllByText("Job Deleted")).length).toBeGreaterThan(0);
    expect(screen.getByText("Senior Frontend Engineer")).toBeDefined();
    expect(screen.queryByText("Deleted Job Opening")).toBeNull();
  });
});

describe("Student Portal Application Tracker - Premium Opportunities", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    h.getPublicJobs.mockResolvedValue({ success: true, data: { data: { jobs: [] } } });
    h.getPublicInternships.mockResolvedValue({ success: true, data: { data: { internships: [] } } });
  });

  afterEach(() => {
    cleanup();
  });

  it("shows application category choices and filters Premium Opportunities", async () => {
    h.getApplicationSummary.mockResolvedValue({
      success: true,
      data: {
        data: {
          totalApplications: 3,
          jobApplications: 1,
          internshipApplications: 0,
          managedHiringApplications: 2,
        },
      },
    });

    h.getCandidateApplications.mockResolvedValue({
      success: true,
      data: {
        data: {
          applications: [
            {
              _id: "app-direct-job",
              applicationType: "JOB",
              status: "APPLIED",
              createdAt: "2026-12-10T10:00:00.000Z",
              jobId: {
                _id: "job-direct",
                title: "Direct Software Engineer",
                postedByType: "POSTED_DIRECTLY_BY_COMPANY",
                isManaged: false,
                companyId: { organizationName: "Acme Corp" },
              },
            },
            {
              _id: "app-prem-job",
              applicationType: "JOB",
              status: "SHORTLISTED",
              createdAt: "2026-12-11T10:00:00.000Z",
              jobId: {
                _id: "job-prem",
                title: "Premium Backend Role",
                postedByType: "MANAGED_BY_HIRESHALA",
                isManaged: true,
                badge: "Managed by Hireshala",
                companyId: { organizationName: "HireShala Partner" },
              },
            },
            {
              _id: "app-prem-intern",
              applicationType: "INTERNSHIP",
              status: "APPLIED",
              createdAt: "2026-12-12T10:00:00.000Z",
              internshipId: {
                _id: "int-prem",
                title: "Premium Product Intern",
                postedByType: "MANAGED_BY_HIRESHALA",
                isManaged: true,
                companyId: { organizationName: "HireShala Labs" },
              },
            },
          ],
          pagination: { page: 1, limit: 100, total: 3, totalPages: 1 },
        },
      },
    });

    render(
      <MemoryRouter>
        <Application />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("3 TOTAL")).toBeInTheDocument();
    });

    expect(h.getCandidateApplications).toHaveBeenCalledWith({ page: 1, limit: 100 });
    const headerSection = screen.getByText("My Applications Tracker").closest("section");
    expect(within(headerSection).getByText("3")).toBeInTheDocument();
    expect(within(headerSection).getByText("1")).toBeInTheDocument();
    expect(within(headerSection).getByText("0")).toBeInTheDocument();
    expect(within(headerSection).getByText("2")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Application type"), {
      target: { value: "managed" },
    });
    expect(screen.getByText("2 TOTAL")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getByText("Premium Backend Role")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getByText("Premium Product Intern")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).queryByText("Direct Software Engineer")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Application type"), {
      target: { value: "job" },
    });
    expect(screen.getByText("1 TOTAL")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getByText("Direct Software Engineer")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).queryByText("Premium Backend Role")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Application type"), {
      target: { value: "internship" },
    });
    expect(screen.getByText("0 TOTAL")).toBeInTheDocument();
    expect(screen.getByText("No Internship Applications")).toBeInTheDocument();
  });

  it("loads additional pages of candidate applications so older premium applications are not dropped", async () => {
    h.getApplicationSummary.mockResolvedValue({
      success: true,
      data: {
        data: {
          totalApplications: 2,
          jobApplications: 1,
          internshipApplications: 0,
          managedHiringApplications: 1,
        },
      },
    });

    h.getCandidateApplications
      .mockResolvedValueOnce({
        success: true,
        data: {
          data: {
            applications: [
              {
                _id: "app-p1",
                applicationType: "JOB",
                status: "APPLIED",
                jobId: { _id: "j1", title: "Page One Job", isManaged: false },
              },
            ],
            pagination: { page: 1, limit: 100, total: 2, totalPages: 2 },
          },
        },
      })
      .mockResolvedValueOnce({
        success: true,
        data: {
          data: {
            applications: [
              {
                _id: "app-p2",
                applicationType: "INTERNSHIP",
                status: "APPLIED",
                internshipId: {
                  _id: "i2",
                  title: "Page Two Premium Intern",
                  postedByType: "MANAGED_BY_HIRESHALA",
                  isManaged: true,
                },
              },
            ],
            pagination: { page: 2, limit: 100, total: 2, totalPages: 2 },
          },
        },
      });

    render(
      <MemoryRouter>
        <Application />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("2 TOTAL")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText("Application type"), {
      target: { value: "managed" },
    });
    expect(screen.getByText("1 TOTAL")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getByText("Page Two Premium Intern")).toBeInTheDocument();
  });

  it("filters applications by search and status in the filter bar", async () => {
    h.getApplicationSummary.mockResolvedValue({
      success: true,
      data: { data: { totalApplications: 2, jobApplications: 2, internshipApplications: 0 } },
    });
    h.getCandidateApplications.mockResolvedValue({
      success: true,
      data: {
        data: {
          applications: [
            {
              _id: "app-frontend",
              applicationType: "JOB",
              status: "APPLIED",
              jobId: { _id: "job-frontend", title: "Frontend Engineer" },
            },
            {
              _id: "app-data",
              applicationType: "JOB",
              status: "REJECTED",
              jobId: { _id: "job-data", title: "Data Analyst" },
            },
          ],
          pagination: { page: 1, limit: 100, total: 2, totalPages: 1 },
        },
      },
    });

    render(
      <MemoryRouter>
        <Application />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("2 TOTAL")).toBeInTheDocument();
    });

    const searchInput = screen.getByRole("textbox", { name: "Search applications" });
    const applicationsHeading = screen.getByText("POSITIONS APPLIED");
    const categorySelect = screen.getByLabelText("Application type");
    const statusSelect = screen.getByLabelText("Application status");
    expect(
      within(statusSelect)
        .getAllByRole("option")
        .map((option) => option.textContent)
    ).toEqual([
      "All Status",
      "Applied",
      "Shortlisted",
      "Selected",
      "Joining Pending",
      "Offer Accepted",
      "Joined",
      "Not Joined",
      "Offer Declined",
      "Under Review",
      "Not Shortlisted",
      "Rejected",
    ]);
    expect(screen.queryByLabelText("Position")).not.toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Job Applications" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Internships" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Premium Opportunities" })).toBeInTheDocument();
    expect(applicationsHeading.compareDocumentPosition(searchInput)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(searchInput.compareDocumentPosition(categorySelect)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(categorySelect.compareDocumentPosition(statusSelect)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(within(screen.getByRole("table")).getByText("Frontend Engineer")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getByText("Data Analyst")).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "data" } });

    expect(within(screen.getByRole("table")).getByText("Data Analyst")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).queryByText("Frontend Engineer")).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Application status"), {
      target: { value: "Rejected" },
    });
    expect(within(screen.getByRole("table")).getByText("Data Analyst")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).queryByText("Frontend Engineer")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Application status"), {
      target: { value: "All" },
    });
    expect(within(screen.getByRole("table")).getByText("Frontend Engineer")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getByText("Data Analyst")).toBeInTheDocument();
  });

  it("matches case-insensitive Premium Opportunities filter ids in ApplicationTabs", () => {
    render(
      <MemoryRouter>
        <ApplicationTabs
          activeTab="managed"
          searchValue=""
          onSearchChange={() => {}}
          applications={[
            {
              _id: "prem-1",
              jobTitle: "Managed Role",
              companyName: "HireShala",
              type: "job",
              isManaged: true,
              status: "applied",
            },
          ]}
        />
      </MemoryRouter>
    );

    expect(screen.getByText("1 TOTAL")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getByText("Managed Role")).toBeInTheDocument();
  });
});
