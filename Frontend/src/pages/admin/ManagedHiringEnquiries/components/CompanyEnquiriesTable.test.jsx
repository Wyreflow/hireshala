import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import CompanyEnquiriesTable from "./CompanyEnquiriesTable";

const sampleEnquiries = [
  {
    id: "enq-1",
    sNo: 1,
    companyName: "Wyreflow Technologies",
    contactPerson: "Ananya Sharma",
    designation: "Talent Acquisition Lead",
    workEmail: "ananya@wyreflow.com",
    mobileNo: "9876543210",
    companyWebsite: "wyreflow.com",
    country: "India",
    enquiryDate: "02-12-2026",
    hiringTypes: ["Full-time", "Internship", "Part-time", "Contract", "Custom"],
    hiringModel: "Permanent Recruitment – 12%",
    candidateType: "Fresher",
    jobRole: "Node.js Developer",
    openings: 8,
    jobLocation: "Hybrid",
    experienceRequired: "0-1 Year",
    salaryRange: "6-9 LPA",
    timeline: "Immediate",
    status: "NEW",
  },
  {
    id: "enq-2",
    companyName: "Minimal Corp",
    contactPerson: "Rohan Verma",
    designation: "",
    workEmail: "—",
    mobileNo: "—",
    companyWebsite: "https://minimal.example.com",
    country: "India",
    enquiryDate: "01-12-2026",
    hiringType: "Internship",
    candidateType: "",
    jobRole: "Data Engineer",
    openings: 3,
    jobLocation: "Remote",
    experienceRequired: "Fresher",
    salaryRange: "25k/month",
    timeline: "Within 30 days",
    status: "CONTACTED",
  },
  {
    id: "enq-3",
    companyName: "Empty Badges Ltd",
    contactPerson: "Karan Mehta",
    designation: "HR",
    workEmail: "karan@emptybadges.com",
    mobileNo: "9123456780",
    companyWebsite: "",
    country: "USA",
    enquiryDate: "30-11-2026",
    hiringTypes: [],
    hiringType: "—",
    candidateType: "Experienced",
    jobRole: "Backend Engineer",
    openings: 2,
    jobLocation: "On-site",
    experienceRequired: "1-3 Years",
    salaryRange: "10-14 LPA",
    timeline: "Q1",
    status: "IN_PROGRESS",
  },
];

describe("CompanyEnquiriesTable", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders loading state", () => {
    render(<CompanyEnquiriesTable isLoading={true} enquiries={[]} />);
    const loadingText = screen.getByText(/Loading managed hiring enquiries/i);
    expect(loadingText).toBeInTheDocument();
    expect(loadingText.closest("td")).toHaveAttribute("colspan", "20");
  });

  it("renders error state and triggers retry callback", () => {
    const onRetry = vi.fn();
    render(
      <CompanyEnquiriesTable
        error="Failed to load enquiries"
        onRetry={onRetry}
        enquiries={[]}
      />
    );

    const errText = screen.getByText("Failed to load enquiries");
    expect(errText).toBeInTheDocument();
    expect(errText.closest("td")).toHaveAttribute("colspan", "20");
    fireEvent.click(screen.getByRole("button", { name: /retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("renders custom empty message when no enquiries are present", () => {
    render(
      <CompanyEnquiriesTable
        enquiries={[]}
        emptyMessage="No managed hiring enquiries match your current filters."
      />
    );

    const emptyText = screen.getByText(
      "No managed hiring enquiries match your current filters."
    );
    expect(emptyText).toBeInTheDocument();
    expect(emptyText.closest("td")).toHaveAttribute("colspan", "20");
  });

  it("renders enquiry rows, badges, fallback values, and handles actions", () => {
    const onViewDetails = vi.fn();
    const onStatusChange = vi.fn();
    const onExportCSV = vi.fn();

    render(
      <CompanyEnquiriesTable
        enquiries={sampleEnquiries}
        totalCount={19}
        currentPage={1}
        totalPages={4}
        rowsPerPage={5}
        onViewDetails={onViewDetails}
        onStatusChange={onStatusChange}
        onExportCSV={onExportCSV}
        onPageChange={vi.fn()}
        onRowsPerPageChange={vi.fn()}
      />
    );
    {/* Assertions for rendered content */}
    expect(screen.getByText("(19)")).toBeInTheDocument();
    expect(screen.getByText("Wyreflow Technologies")).toBeInTheDocument();
    expect(screen.getByText("Full-time")).toBeInTheDocument();
    expect(screen.getByText("Permanent Recruitment – 12%")).toBeInTheDocument();
    expect(screen.getByText("0-1 Year")).toBeInTheDocument();
    expect(screen.getByText("Part-time")).toBeInTheDocument();
    expect(screen.getByText("Contract")).toBeInTheDocument();
    expect(screen.getByText("Custom")).toBeInTheDocument();
    expect(screen.getByText("Minimal Corp")).toBeInTheDocument();
    expect(screen.getByText("Empty Badges Ltd")).toBeInTheDocument();

    const headers = screen
      .getAllByRole("columnheader")
      .map((cell) => cell.textContent?.trim());
    expect(headers.indexOf("Hiring Model")).toBe(headers.indexOf("Hiring Type") + 1);
    expect(headers.indexOf("Status")).toBe(headers.indexOf("Pending Days") + 1);
    expect(headers).toHaveLength(20);

    fireEvent.click(screen.getByRole("columnheader", { name: /Pending Days/i }));

    const statusSelect = screen.getByLabelText(
      "Update status for Wyreflow Technologies"
    );
    fireEvent.change(statusSelect, { target: { value: "CONTACTED" } });
    expect(onStatusChange).toHaveBeenCalledWith("enq-1", "CONTACTED");

    const viewButtons = screen.getAllByRole("button", { name: /^view$/i });
    fireEvent.click(viewButtons[0]);
    expect(onViewDetails).toHaveBeenCalledWith(sampleEnquiries[0]);

    fireEvent.click(screen.getByRole("button", { name: /export csv/i }));
    expect(onExportCSV).toHaveBeenCalledTimes(1);
  });

  it("disables status dropdown for the row currently updating and shows exporting state", () => {
    render(
      <CompanyEnquiriesTable
        enquiries={sampleEnquiries}
        totalCount={3}
        updatingStatusId="enq-1"
        isExporting={true}
      />
    );

    expect(
      screen.getByLabelText("Update status for Wyreflow Technologies")
    ).toBeDisabled();
    expect(
      screen.getByLabelText("Update status for Minimal Corp")
    ).not.toBeDisabled();
    expect(
      screen.getByRole("button", { name: /exporting/i })
    ).toBeDisabled();
  });

  it("renders pagination and triggers page and page-size changes", () => {
    const onPageChange = vi.fn();
    const onRowsPerPageChange = vi.fn();

    const { container } = render(
      <CompanyEnquiriesTable
        enquiries={sampleEnquiries}
        totalCount={19}
        currentPage={1}
        totalPages={4}
        rowsPerPage={5}
        onPageChange={onPageChange}
        onRowsPerPageChange={onRowsPerPageChange}
      />
    );

    expect(container.textContent).toMatch(/19/);

    const pageTwoButton = screen.getByRole("button", { name: /page 2/i });
    fireEvent.click(pageTwoButton);
    expect(onPageChange).toHaveBeenCalledWith(2);

    const pageSizeSelect = screen.getByRole("combobox", {
      name: /rows per page/i,
    });
    fireEvent.change(pageSizeSelect, { target: { value: "10" } });
    expect(onRowsPerPageChange).toHaveBeenCalled();
  });
});