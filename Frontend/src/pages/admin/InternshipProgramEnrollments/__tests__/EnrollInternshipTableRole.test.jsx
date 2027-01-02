import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import EnrollInternshipTable from "../Components/EnrollInternshipTable";
import CandidateDetailModal from "../Components/CandidateDetailModal";

const rows = [
  {
    id: "1",
    sNo: 1,
    name: "Asha",
    email: "asha@example.com",
    mobile: "9000000001",
    enrollmentDate: "06 Dec 2026",
    timeCycle: "30 Days",
    internshipProfile: "PREMIUM_INTERNSHIP_PROGRAM",
    selectedProfile: "Cyber Security",
    status: "Pending",
  },
  {
    id: "2",
    sNo: 2,
    name: "Ravi",
    email: "ravi@example.com",
    mobile: "9000000002",
    enrollmentDate: "02 Dec 2026",
    timeCycle: "30 Days",
    internshipProfile: "Internship Program",
    selectedProfile: null,
    status: "Pending",
  },
];

const renderTable = (props = {}) =>
  render(
    <EnrollInternshipTable
      candidates={rows}
      onView={vi.fn()}
      onSort={vi.fn()}
      totalItems={2}
      rowsPerPage={10}
      onPageChange={vi.fn()}
      onRowsPerPageChange={vi.fn()}
      {...props}
    />
  );

describe("Internship enrollments Role column", () => {
  afterEach(cleanup);

  it("shows the profile each student picked, and a dash when none was picked", () => {
    renderTable();

    const [, first, second] = screen.getAllByRole("row");
    expect(within(first).getByText("Cyber Security")).toBeInTheDocument();
    expect(within(second).queryByText("Cyber Security")).not.toBeInTheDocument();
    // The second student made no choice, so that cell is a dash, never a made-up role.
    expect(within(second).getAllByText("—").length).toBeGreaterThan(0);
  });

  it("keeps Enrollment ID, Name, and Student ID in the requested column order without an internship profile column", () => {
    renderTable();

    const headers = screen.getAllByRole("columnheader").map((th) => th.textContent.trim());
    expect(headers.slice(0, 4)).toEqual(["S. No.", "Enrollment ID", "Name", "Student ID"]);
    expect(headers).not.toContain("Internship Profile");
    expect(screen.queryByText("PREMIUM_INTERNSHIP_PROGRAM")).not.toBeInTheDocument();
  });

  it("sorts by role when the Profile Name header is clicked", () => {
    const onSort = vi.fn();
    renderTable({ onSort });

    fireEvent.click(screen.getByText("Profile Name"));

    expect(onSort).toHaveBeenCalledWith("selectedProfile");
  });

  it("the loading and empty rows span every column", () => {
    const { container, rerender } = renderTable({ isLoading: true });
    const headerCount = container.querySelectorAll("thead th").length;
    expect(container.querySelector("tbody td").getAttribute("colspan")).toBe(String(headerCount));

    rerender(
      <EnrollInternshipTable candidates={[]} onView={vi.fn()} onSort={vi.fn()} totalItems={0} rowsPerPage={10} />
    );
    expect(container.querySelector("tbody td").getAttribute("colspan")).toBe(String(headerCount));
  });

  it("shows sequential S.No. based on page and row index even when row.sNo is out of order", () => {
    renderTable({
      candidates: [
        { ...rows[0], sNo: 9 },
        { ...rows[1], sNo: 4 },
      ],
      currentPage: 2,
      rowsPerPage: 5,
      totalItems: 7,
    });

    const [, first, second] = screen.getAllByRole("row");
    expect(within(first).getAllByRole("cell")[0]).toHaveTextContent("6");
    expect(within(second).getAllByRole("cell")[0]).toHaveTextContent("7");
  });

  it("shows the role in the candidate detail view", () => {
    render(<CandidateDetailModal isOpen candidate={rows[0]} onClose={vi.fn()} />);

    expect(screen.getByText("Internship profile")).toBeInTheDocument();
    expect(screen.getByText("Cyber Security")).toBeInTheDocument();
  });

  it("shows an Enrolled / Payment column with date and time in the table", () => {
    renderTable({
      candidates: [
        {
          ...rows[0],
          paymentCompletedDate: "06 Dec 2026",
          paymentDate: "2026-12-06T09:00:00.000Z",
        },
        rows[1],
      ],
    });

    const headers = screen.getAllByRole("columnheader").map((th) => th.textContent.trim());
    expect(headers).toContain("Enrolled / Payment");
    expect(headers).not.toContain("Enrollment Date");

    const [, first, second] = screen.getAllByRole("row");
    expect(within(first).getByText(/06 Dec 2026,\s*02:30\s*pm/i)).toBeInTheDocument();
    expect(within(second).getByText("02 Dec 2026")).toBeInTheDocument();
  });

  it("combines Enrolled and Payment into a single block under Important dates & activity history", () => {
    render(
      <CandidateDetailModal
        isOpen
        candidate={{
          ...rows[0],
          paymentCompletedDate: "06 Dec 2026",
          paymentDate: "2026-12-06T09:00:00.000Z",
        }}
        onClose={vi.fn()}
      />
    );

    const historyHeading = screen.getByText("Important dates & activity history");
    const historySection = historyHeading.closest("div").parentElement;

    expect(within(historySection).getByText("Enrolled / Payment")).toBeInTheDocument();
    expect(within(historySection).getByText("06 Dec 2026")).toBeInTheDocument();
    expect(within(historySection).getByText(/02:30\s*pm/i)).toBeInTheDocument();
    expect(within(historySection).queryByText("Enrolled")).not.toBeInTheDocument();
    expect(within(historySection).queryByText("Payment")).not.toBeInTheDocument();

    // Section 1 keeps its separate detail fields
    expect(screen.getByText("Enrollment date")).toBeInTheDocument();
    expect(screen.getByText("Payment completed date")).toBeInTheDocument();
  });

  it("keeps Joining Date as onboarding date and renders Internship Start Date column from onboarding details", () => {
    const onSort = vi.fn();
    renderTable({
      onSort,
      candidates: [
        {
          ...rows[0],
          startedAt: "2026-12-28T08:50:00.000Z",
          internshipStartDate: "2027-01-15",
          internshipEndDate: "2027-03-15",
        },
        {
          ...rows[1],
          internshipStartDate: "2027-02-01",
        },
      ],
    });

    const headers = screen.getAllByRole("columnheader").map((th) => th.textContent.trim());
    const joiningIdx = headers.indexOf("Joining Date");
    const startIdx = headers.indexOf("Internship Start Date");
    expect(joiningIdx).toBeGreaterThan(-1);
    expect(startIdx).toBe(joiningIdx + 1);

    const [, first, second] = screen.getAllByRole("row");
    expect(within(first).getAllByRole("cell")[joiningIdx]).toHaveTextContent("28 Dec 2026");
    expect(within(first).getAllByRole("cell")[startIdx]).toHaveTextContent("15 Jan 2027");
    expect(within(second).getAllByRole("cell")[joiningIdx]).toHaveTextContent("—");
    expect(within(second).getAllByRole("cell")[startIdx]).toHaveTextContent("01 Feb 2027");

    fireEvent.click(screen.getByText("Internship Start Date"));
    expect(onSort).toHaveBeenCalledWith("internshipStartDate");
  });

  it("restricts onboarding internship end date to be on or after internship start date", () => {
    render(
      <CandidateDetailModal
        isOpen
        candidate={{ ...rows[0], status: "Selected", rawStatus: "SELECTED" }}
        onClose={vi.fn()}
        onUpdateStatus={vi.fn()}
      />
    );

    const startInput = screen.getByLabelText("Internship start date");
    const endInput = screen.getByLabelText("Internship end date");
    expect(endInput).not.toHaveAttribute("min");

    fireEvent.change(startInput, { target: { value: "2027-01-15" } });
    expect(endInput).toHaveAttribute("min", "2027-01-15");

    // End date before start date is rejected
    fireEvent.change(endInput, { target: { value: "2027-01-10" } });
    expect(endInput.value).toBe("");

    // Valid end date on or after start date is accepted
    fireEvent.change(endInput, { target: { value: "2027-02-15" } });
    expect(endInput.value).toBe("2027-02-15");

    // Moving start date past current end date clears end date
    fireEvent.change(startInput, { target: { value: "2027-03-01" } });
    expect(endInput).toHaveAttribute("min", "2027-03-01");
    expect(endInput.value).toBe("");
  });
});
