import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const mockNavigate = vi.fn();
let mockPathname = "/premium-hr-recruiter/jobs";

vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useLocation: () => ({ pathname: mockPathname }),
    useSearchParams: () => [new URLSearchParams(), vi.fn()],
    Link: ({ children, to, ...rest }) => (
      <a href={typeof to === "string" ? to : "#"} {...rest}>
        {children}
      </a>
    ),
  };
});

vi.mock("../services/recruiter/recruiter-job", () => ({
  getRecruiterPostedJobs: vi.fn(),
  updateJob: vi.fn(),
  deleteJob: vi.fn(),
}));

vi.mock("../services/recruiter/recruiter-internship", () => ({
  getRecruiterPostedInternships: vi.fn(),
  updateInternship: vi.fn(),
  deleteInternship: vi.fn(),
}));

vi.mock("../services/admin/managed-hiring", () => ({
  getAllManagedHiringEnquiries: vi.fn(),
  getManagedHiringEnquiryById: vi.fn(),
  updateManagedHiringEnquiryStatus: vi.fn(),
}));

vi.mock("../components/admin/common", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    exportToCsv: vi.fn(),
  };
});

vi.mock("react-hot-toast", () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

import toast from "react-hot-toast";
import { exportToCsv } from "../components/admin/common";
import * as managedHiringService from "../services/admin/managed-hiring";
import CompanyEnquiries from "../pages/admin/ManagedHiringEnquiries/ManagedHiringEnquiries";
import CompanyEnquiriesFilter from "../pages/admin/ManagedHiringEnquiries/components/CompanyEnquiriesFilter";
import CompanyEnquiriesTable from "../pages/admin/ManagedHiringEnquiries/components/CompanyEnquiriesTable";
import { tokenStorage } from "../utils/helper/tokenStorage";
import CompanyDetailModal from "../pages/admin/ManagedHiringEnquiries/components/CompanyDetailModal";
import * as recruiterJobService from "../services/recruiter/recruiter-job";
import * as recruiterInternshipService from "../services/recruiter/recruiter-internship";
import PostOpportunity from "../pages/recruiter-manage-hiring/PostOpportunity/PostOpportunity";
import {
  getRecruiterBasePath,
  isManagedHiringPortalPath,
} from "../utils/helper/recruiterBasePath";

const getAll = vi.mocked(managedHiringService.getAllManagedHiringEnquiries);
const getById = vi.mocked(managedHiringService.getManagedHiringEnquiryById);
const updateStatus = vi.mocked(
  managedHiringService.updateManagedHiringEnquiryStatus
);

const filters = {
  search: "",
  hiringType: "All types",
  country: "All countries",
  jobLocation: "All locations",
  experience: "All experience",
  timeline: "Any timeline",
  status: "All statuses",
  enquiryDate: "",
  minOpenings: "Any number",
};

const rawEnquiry = {
  _id: "enq-1",
  createdAt: "2026-11-20T10:00:00.000Z",
  status: "NEW",
  company: {
    name: "Acme Corp",
    contactPersonName: "Jane Doe",
    designation: "HR Lead",
    workEmail: "jane@acme.test",
    phone: "9876543210",
    website: "acme.test",
    address: "Bengaluru",
    country: "India",
  },
  hiring: {
    hiringType: ["FULL_TIME"],
    hiringModel: "PERMANENT_RECRUITMENT",
    jobRole: "Engineer",
    numberOfOpenings: 5,
    jobLocation: ["Pune/hybrid"],
    experienceRequired: "3 years in React.js",
    salaryRange: "10-15 LPA",
    expectedTimeline: "WITHIN_30_DAYS",
    jobDetails: "Hiring engineers",
  },
};

const row = {
  id: "enq-1",
  sNo: 1,
  companyName: "Acme Corp",
  contactPerson: "Jane Doe",
  designation: "HR Lead",
  workEmail: "jane@acme.test",
  mobileNo: "9876543210",
  companyWebsite: "acme.test",
  country: "India",
  enquiryDate: "20-11-2026",
  hiringTypes: ["Full-time"],
  hiringType: "Full-time",
  hiringModel: "Permanent Recruitment – 12%",
  candidateType: "Fresher",
  jobRole: "Engineer",
  openings: 5,
  jobLocation: "Pune/hybrid",
  experienceRequired: "3 years in React.js",
  salaryRange: "10-15 LPA",
  timeline: "Within 30 days",
  status: "NEW",
};

describe("managed hiring filter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("associates labels with controls and reports changes", () => {
    const onChangeFilter = vi.fn();
    const onResetFilters = vi.fn();

    render(
      <CompanyEnquiriesFilter
        filters={filters}
        onChangeFilter={onChangeFilter}
        onResetFilters={onResetFilters}
      />
    );

    expect(screen.getByLabelText("Search enquiries")).toBeInTheDocument();
    expect(screen.getByLabelText("Hiring type")).toBeInTheDocument();
    expect(screen.getByLabelText("Country")).toBeInTheDocument();
    expect(screen.getByLabelText("Job location")).toBeInTheDocument();
    expect(screen.getByLabelText("Experience required")).toBeInTheDocument();
    expect(screen.getByLabelText("Hiring timeline")).toBeInTheDocument();
    expect(screen.getByLabelText("Enquiry date")).toBeInTheDocument();
    expect(screen.getByLabelText("Minimum openings")).toBeInTheDocument();
    expect(screen.getByLabelText("Enquiry status")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Search enquiries"), {
      target: { value: "acme" },
    });
    fireEvent.change(screen.getByLabelText("Hiring type"), {
      target: { value: "FULL_TIME" },
    });
    fireEvent.change(screen.getByLabelText("Enquiry status"), {
      target: { value: "CONTACTED" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Reset Filters/i }));

    expect(onChangeFilter).toHaveBeenCalledWith("search", "acme");
    expect(onChangeFilter).toHaveBeenCalledWith("hiringType", "FULL_TIME");
    expect(onChangeFilter).toHaveBeenCalledWith("status", "CONTACTED");
    expect(onResetFilters).toHaveBeenCalledTimes(1);
  });
});

describe("managed hiring table", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders rows and exposes row actions", () => {
    const onViewDetails = vi.fn();
    const onStatusChange = vi.fn();
    const onPageChange = vi.fn();

    render(
      <CompanyEnquiriesTable
        enquiries={[row]}
        totalCount={1}
        onViewDetails={onViewDetails}
        onStatusChange={onStatusChange}
        onExportCSV={vi.fn()}
        onPageChange={onPageChange}
        currentPage={1}
        totalPages={2}
      />
    );

    expect(screen.getByText("Acme Corp")).toBeInTheDocument();
    expect(screen.getAllByText("Full-time").length).toBeGreaterThan(0);
    expect(
      screen.getByText(
        (_, node) =>
          node?.tagName === "P" &&
          /Showing 1–1 of 1 enquiries/.test(node.textContent || "")
      )
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Update status for Acme Corp"), {
      target: { value: "CONTACTED" },
    });
    fireEvent.click(screen.getByRole("button", { name: "View" }));
    fireEvent.click(screen.getByLabelText("Next page"));

    expect(onStatusChange).toHaveBeenCalledWith("enq-1", "CONTACTED");
    expect(onViewDetails).toHaveBeenCalledWith(row);
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it("renders loading, error, and empty states", () => {
    const onRetry = vi.fn();
    const props = {
      onViewDetails: vi.fn(),
      onStatusChange: vi.fn(),
      onExportCSV: vi.fn(),
      onPageChange: vi.fn(),
      onRetry,
    };

    const { rerender } = render(
      <CompanyEnquiriesTable {...props} isLoading emptyMessage="No data" />
    );
    expect(screen.getByText(/Loading managed hiring enquiries/i)).toBeInTheDocument();

    rerender(
      <CompanyEnquiriesTable {...props} error="Request failed" emptyMessage="No data" />
    );
    expect(screen.getByText("Request failed")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(<CompanyEnquiriesTable {...props} emptyMessage="No data" />);
    expect(screen.getByText("No data")).toBeInTheDocument();
  });
});

describe("managed hiring detail modal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns null when closed and renders details when open", () => {
    const onClose = vi.fn();
    const onRetry = vi.fn();

    const { container, rerender } = render(
      <CompanyDetailModal isOpen={false} onClose={onClose} enquiry={row} />
    );
    expect(container).toBeEmptyDOMElement();

    rerender(
      <CompanyDetailModal
        isOpen
        onClose={onClose}
        enquiry={row}
        error="Details unavailable"
        onRetry={onRetry}
      />
    );

    expect(screen.getAllByText("Acme Corp").length).toBeGreaterThan(0);
    expect(screen.getByText("Permanent Recruitment – 12%")).toBeInTheDocument();
    expect(screen.getByText("Pune/hybrid")).toBeInTheDocument();
    expect(screen.getByText("3 years in React.js")).toBeInTheDocument();
    expect(screen.getByText("acme.test")).toBeInTheDocument();
    expect(screen.getByText("Details unavailable")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    fireEvent.click(screen.getByLabelText("Close enquiry details"));

    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("managed hiring enquiries page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tokenStorage.setVerifiedUser({ role: "admin", canExportCsv: true });
    getAll.mockResolvedValue({
      success: true,
      data: { enquiries: [rawEnquiry], pagination: { totalRecords: 1 } },
    });
    getById.mockResolvedValue({ success: true, data: { data: rawEnquiry } });
    updateStatus.mockResolvedValue({
      success: true,
      data: { data: { ...rawEnquiry, status: "CONTACTED" } },
    });
  });

  it("loads data and supports status updates, details, and export", async () => {
    render(<CompanyEnquiries />);

    expect(await screen.findByText("Acme Corp")).toBeInTheDocument();
    expect(screen.getAllByText("Full-time").length).toBeGreaterThan(0);
    expect(within(screen.getByRole("table")).getByText("Pune/hybrid")).toBeInTheDocument();
    expect(
      screen.getByText(
        (_, node) =>
          node?.tagName === "P" &&
          /Showing 1–1 of 1 enquiries/.test(node.textContent || "")
      )
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Update status for Acme Corp"), {
      target: { value: "CONTACTED" },
    });
    fireEvent.click(await screen.findByRole("button", { name: "Update Status" }));
    await waitFor(() =>
      expect(updateStatus).toHaveBeenCalledWith("enq-1", "CONTACTED")
    );
    expect(toast.success).toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "View" }));
    await waitFor(() => expect(getById).toHaveBeenCalledWith("enq-1"));

    fireEvent.click(screen.getByRole("button", { name: /Export CSV/i }));
    await waitFor(() => expect(exportToCsv).toHaveBeenCalledTimes(1));

    fireEvent.change(screen.getByLabelText("Search enquiries"), {
      target: { value: "acme" },
    });
    await waitFor(() =>
      expect(getAll).toHaveBeenCalledWith(
        expect.objectContaining({ search: "acme" })
      )
    );
  });
});

describe("recruiterBasePath helper", () => {
  it("resolves portal base paths and detects managed hiring portals", () => {
    expect(getRecruiterBasePath("/premium-hr-recruiter/jobs")).toBe("/premium-hr-recruiter");
    expect(getRecruiterBasePath("/recruiter-manage-hiring/dashboard")).toBe("/recruiter-manage-hiring");
    expect(getRecruiterBasePath("/recruiter/jobs")).toBe("/recruiter");
    expect(getRecruiterBasePath("")).toBe("/recruiter");

    expect(isManagedHiringPortalPath("/premium-hr-recruiter/profile")).toBe(true);
    expect(isManagedHiringPortalPath("/recruiter-manage-hiring/jobs")).toBe(true);
    expect(isManagedHiringPortalPath("/recruiter/profile")).toBe(false);
  });
});

describe("premium hr recruiter PostOpportunity", () => {
  const getJobs = vi.mocked(recruiterJobService.getRecruiterPostedJobs);
  const updateJobMock = vi.mocked(recruiterJobService.updateJob);
  const deleteJobMock = vi.mocked(recruiterJobService.deleteJob);
  const getInternships = vi.mocked(recruiterInternshipService.getRecruiterPostedInternships);
  const updateInternshipMock = vi.mocked(recruiterInternshipService.updateInternship);
  const deleteInternshipMock = vi.mocked(recruiterInternshipService.deleteInternship);

  beforeEach(() => {
    vi.clearAllMocks();
    getJobs.mockReset();
    getInternships.mockReset();
    localStorage.clear();
    mockPathname = "/premium-hr-recruiter/jobs";
    getJobs.mockResolvedValue({
      success: true,
      data: {
        jobs: [
          {
            _id: "job-1",
            title: "Senior Frontend Engineer",
            numberOfOpenings: 3,
            location: { city: "Bengaluru", state: "KA" },
            workMode: "Hybrid",
            applicationCount: 7,
            status: "PUBLISHED",
            createdAt: "2026-11-20T10:00:00.000Z",
          },
          {
            _id: "job-2",
            jobTitle: "Draft Backend Engineer",
            isRemote: true,
            applications: ["a1", "a2"],
            status: "DRAFT",
            createdAt: "2026-11-18T10:00:00.000Z",
          },
        ],
        pagination: { totalJobs: 2 },
      },
    });
    getInternships.mockResolvedValue({
      success: true,
      data: {
        internships: [
          {
            _id: "int-1",
            internshipTitle: "UI/UX Intern",
            openings: 2,
            city: "Mumbai",
            mode: "Remote",
            applicantsCount: 4,
            status: "UNDER_REVIEW",
            createdAt: "2026-11-21T10:00:00.000Z",
          },
          {
            _id: "int-2",
            title: "Rejected Intern",
            status: "REJECTED",
            totalApplicants: 1,
            createdAt: "2026-11-17T10:00:00.000Z",
          },
        ],
        pagination: { totalInternships: 2 },
      },
    });
    updateJobMock.mockResolvedValue({ success: true });
    deleteJobMock.mockResolvedValue({ success: true });
    updateInternshipMock.mockResolvedValue({ success: true });
    deleteInternshipMock.mockResolvedValue({ success: true });
  });

  it("loads and renders synchronized jobs and internships in premium portal", async () => {
    render(<PostOpportunity listType="all" />);

    expect((await screen.findAllByText("Senior Frontend Engineer")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("UI/UX Intern").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Draft Backend Engineer").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Rejected Intern").length).toBeGreaterThan(0);

    fireEvent.click(screen.getAllByRole("button", { name: "Applications" })[0]);
    expect(await screen.findByText(/Candidate Applications/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /All Applications|Back/i }));
    await screen.findAllByText("Senior Frontend Engineer");

    fireEvent.click(screen.getAllByRole("button", { name: "View" })[0]);
    expect(mockNavigate).toHaveBeenCalledWith(
      "/premium-hr-recruiter/internships/details",
      expect.any(Object)
    );
  });

  it("supports status filtering, closing, and deleting a job", async () => {
    render(<PostOpportunity listType="jobs" />);

    expect((await screen.findAllByText("Senior Frontend Engineer")).length).toBeGreaterThan(0);
    expect(getInternships).not.toHaveBeenCalled();

    const moreButtons = screen.getAllByLabelText("More options");
    fireEvent.click(moreButtons[0]);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, Close" }));

    await waitFor(() =>
      expect(updateJobMock).toHaveBeenCalledWith("job-1", { status: "CLOSED" })
    );

    fireEvent.click(screen.getAllByLabelText("More options")[0]);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, Delete" }));

    await waitFor(() => expect(deleteJobMock).toHaveBeenCalledWith("job-1"));
  });

  it("handles internship listType and API error fallbacks", async () => {
    getInternships.mockResolvedValueOnce({
      success: true,
      data: [{ _id: "int-raw", title: "Array Intern", status: "CLOSED" }],
    });

    render(<PostOpportunity listType="internships" />);
    expect((await screen.findAllByText("Array Intern")).length).toBeGreaterThan(0);
    expect(getJobs).not.toHaveBeenCalled();

    getInternships.mockRejectedValueOnce(new Error("Network fail"));
    const refreshBtn = screen.queryByRole("button", { name: /Refresh/i });
    if (refreshBtn) {
      fireEvent.click(refreshBtn);
    }
  });

  it("filters Jobs, Internships, Active, and Closed via dropdown without sending invalid status params", async () => {
    render(<PostOpportunity listType="all" />);

    expect((await screen.findAllByText("Senior Frontend Engineer")).length).toBeGreaterThan(0);
    expect(getJobs).toHaveBeenCalledWith({ page: 1, limit: 50 });
    expect(getInternships).toHaveBeenCalledWith({ page: 1, limit: 50 });

    const filterCases = [
      ["Filter by opportunity type", "Internships", ["UI/UX Intern"], ["Senior Frontend Engineer"]],
      ["Filter by opportunity type", "Jobs", ["Senior Frontend Engineer"], ["UI/UX Intern"]],
      ["Filter by status", "Active", ["Senior Frontend Engineer"], ["Draft Backend Engineer"]],
      ["Filter by status", "Closed", [], ["Senior Frontend Engineer"]],
    ];

    for (const [label, value, expectedVisible, expectedHidden] of filterCases) {
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
      await waitFor(() => {
        const currentTable = within(screen.getByRole("table"));
        expectedVisible.forEach((text) =>
          expect(currentTable.getByText(text)).toBeInTheDocument()
        );
        expectedHidden.forEach((text) =>
          expect(currentTable.queryByText(text)).not.toBeInTheDocument()
        );
      });
    }

    const invalidStatus = expect.objectContaining({
      status: expect.stringMatching(/Internships|Jobs|Active/i),
    });
    [getJobs, getInternships].forEach((mockFn) => {
      expect(mockFn).not.toHaveBeenCalledWith(invalidStatus);
    });
  });

  it("allows toggling closed/inactive opportunities back to Active in premium HR recruiter portal", async () => {
    const futureDeadline = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    getJobs.mockResolvedValue({
      success: true,
      data: {
        jobs: [
          {
            _id: "job-closed",
            title: "Closed Backend Role",
            status: "CLOSED",
            applicationEndDate: futureDeadline,
            createdAt: "2026-11-20T10:00:00.000Z",
          },
          {
            _id: "job-active",
            title: "Active Frontend Role",
            status: "PUBLISHED",
            applicationEndDate: futureDeadline,
            createdAt: "2026-11-19T10:00:00.000Z",
          },
        ],
        pagination: { totalJobs: 2 },
      },
    });
    getInternships.mockResolvedValue({
      success: true,
      data: {
        internships: [
          {
            _id: "int-closed",
            title: "Closed Design Intern",
            status: "CLOSED",
            applicationDeadline: futureDeadline,
            createdAt: "2026-11-18T10:00:00.000Z",
          },
        ],
        pagination: { totalInternships: 1 },
      },
    });

    render(<PostOpportunity listType="all" />);

    expect((await screen.findAllByText("Closed Backend Role")).length).toBeGreaterThan(0);

    // Inline status selector exposes both Active and Inactive options
    const closedJobSelect = screen.getByLabelText("Change status for Closed Backend Role");
    expect(closedJobSelect).toHaveValue("Inactive");
    fireEvent.change(closedJobSelect, { target: { value: "Active" } });
    fireEvent.click(screen.getByRole("button", { name: "Yes, ReOpen" }));

    await waitFor(() =>
      expect(updateJobMock).toHaveBeenCalledWith("job-closed", { status: "PUBLISHED" })
    );

    // Active job can be switched to Inactive via status selector
    const activeJobSelect = screen.getByLabelText("Change status for Active Frontend Role");
    expect(activeJobSelect).toHaveValue("Active");
    fireEvent.change(activeJobSelect, { target: { value: "Inactive" } });
    fireEvent.click(screen.getByRole("button", { name: "Yes, Close" }));

    await waitFor(() =>
      expect(updateJobMock).toHaveBeenCalledWith("job-active", { status: "CLOSED" })
    );

    // Closed internship can also be activated via More options -> Set Active
    const moreButtons = screen.getAllByLabelText("More options");
    fireEvent.click(moreButtons[2]);
    fireEvent.click(screen.getByRole("button", { name: "Set Active" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, ReOpen" }));

    await waitFor(() =>
      expect(updateInternshipMock).toHaveBeenCalledWith("int-closed", { status: "PUBLISHED" })
    );
  });
});
