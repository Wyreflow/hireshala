import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import HrAccountListTable from "../HrAccountListTable";
import { tokenStorage } from "../../../../../utils/helper/tokenStorage";

const SAMPLE_HRS = [
  {
    id: "1",
    hrId: "65f1234567890abcde001090",
    name: "Ananya Sharma",
    email: "ananya@hireshala.com",
    mobile: "+91 98765 43210",
    today: 3,
    thisMonth: 18,
    thisYear: 95,
    allTime: 1200,
    status: "Active",
  },
  {
    id: "2",
    hrId: "65f1234567890abcde002010",
    name: "Rohan Verma",
    email: "rohan@hireshala.com",
    mobile: "+91 91234 56789",
    today: 1,
    thisMonth: 7,
    thisYear: 42,
    allTime: 350,
    status: "Inactive",
  },
];

describe("HrAccountListTable", () => {
  beforeEach(() => {
    tokenStorage.setVerifiedUser({ role: "admin", canExportCsv: true });
  });

  afterEach(() => {
    cleanup();
  });

  it("renders ID and HR Name as separate columns in order with distinct cells", () => {
    render(<HrAccountListTable hrAccounts={SAMPLE_HRS} />);

    const headers = screen.getAllByRole("columnheader").map((th) => th.textContent.trim());
    expect(headers.slice(1, 5)).toEqual(["ID", "HR Name", "Email ID", "Mobile No."]);
    expect(screen.queryByRole("columnheader", { name: "HR Name / ID" })).toBeNull();
    expect(screen.getAllByText(/^HR-\d{4}$/)).toHaveLength(2);

    const firstRow = screen.getByText("HR-1090").closest("tr");
    const cells = within(firstRow).getAllByRole("cell");
    expect(cells[1]).toHaveTextContent("HR-1090");
    expect(cells[2]).toHaveTextContent("Ananya Sharma");
    expect(cells[1]).not.toHaveTextContent("Ananya Sharma");
    expect(cells[2]).not.toHaveTextContent("HSMR01");
  });

  it("shows empty state spanning all 11 columns when there are no matching HRs", () => {
    render(<HrAccountListTable hrAccounts={[]} />);

    const emptyCell = screen.getByText("No HR accounts found matching your search.");
    expect(emptyCell).toHaveAttribute("colspan", "11");
  });

  it("filters by search query (HR ID or HR Name) and status, and resets filters", () => {
    render(<HrAccountListTable hrAccounts={SAMPLE_HRS} />);

    const searchInput = screen.getByPlaceholderText(/Search name, HR ID/i);
    fireEvent.change(searchInput, { target: { value: "HR-2010" } });
    expect(screen.getByText("Rohan Verma")).toBeInTheDocument();
    expect(screen.queryByText("Ananya Sharma")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Reset/i }));
    expect(screen.getByText("Ananya Sharma")).toBeInTheDocument();
    expect(screen.getByText("Rohan Verma")).toBeInTheDocument();

    const statusSelect = screen.getByRole("option", { name: "Status: All" }).closest("select");
    fireEvent.change(statusSelect, { target: { value: "Inactive" } });
    expect(screen.getByText("Rohan Verma")).toBeInTheDocument();
    expect(screen.queryByText("Ananya Sharma")).toBeNull();
  });

  it("supports row selection, select-all, bulk delete, row actions, and CSV export", () => {
    const onView = vi.fn();
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    const onExport = vi.fn();

    render(
      <HrAccountListTable
        hrAccounts={SAMPLE_HRS}
        onView={onView}
        onEdit={onEdit}
        onDelete={onDelete}
        onExport={onExport}
      />
    );

    const rowCheckbox = screen.getByLabelText("Select Ananya Sharma");
    fireEvent.click(rowCheckbox);
    expect(screen.getByRole("button", { name: /Delete Selected \(1\)/i })).toBeInTheDocument();

    const selectAll = screen.getByLabelText("Select all HRs on this page");
    fireEvent.click(selectAll);
    fireEvent.click(screen.getByRole("button", { name: /Delete Selected \(2\)/i }));
    expect(onDelete).toHaveBeenCalledWith(SAMPLE_HRS);

    fireEvent.click(selectAll);
    expect(screen.queryByRole("button", { name: /Delete Selected/i })).toBeNull();

    fireEvent.click(screen.getAllByRole("button", { name: "View" })[0]);
    expect(onView).toHaveBeenCalledWith(SAMPLE_HRS[0]);

    fireEvent.click(screen.getAllByRole("button", { name: "Edit" })[0]);
    expect(onEdit).toHaveBeenCalledWith(SAMPLE_HRS[0]);

    fireEvent.click(screen.getAllByRole("button", { name: "Delete" })[0]);
    expect(onDelete).toHaveBeenCalledWith(SAMPLE_HRS[0]);

    fireEvent.click(screen.getByRole("button", { name: /Export Data/i }));
    expect(onExport).toHaveBeenCalledWith(SAMPLE_HRS);
  });
});
