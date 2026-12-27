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
});
