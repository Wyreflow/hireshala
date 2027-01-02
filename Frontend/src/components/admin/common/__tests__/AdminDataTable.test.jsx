import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import AdminDataTable from "../AdminDataTable";

vi.mock("../../../../utils/helper/roleUtils", () => ({
  canCurrentUserExportCsv: () => true,
}));

describe("AdminDataTable", () => {
  const columns = [
    { key: "name", label: "Name" },
    { key: "email", label: "Email" },
    {
      key: "action",
      label: "Action",
      stickyRight: true,
      render: (row) => (
        <button type="button" onClick={() => row.onView?.(row)}>
          View
        </button>
      ),
    },
  ];

  it("renders headers and rows dynamically", () => {
    const data = [
      { id: "1", name: "Aarav", email: "aarav@example.com" },
      { id: "2", name: "Meera", email: "meera@example.com" },
    ];

    render(<AdminDataTable columns={columns} data={data} />);

    expect(screen.getByText("Name")).toBeInTheDocument();
    expect(screen.getByText("Email")).toBeInTheDocument();
    expect(screen.getByText("Aarav")).toBeInTheDocument();
    expect(screen.getByText("meera@example.com")).toBeInTheDocument();
  });

  it("renders loading and empty states", () => {
    const { rerender } = render(
      <AdminDataTable
        columns={columns}
        data={[]}
        isLoading={true}
        loadingText="Loading items..."
        emptyText="No items"
      />
    );
    expect(screen.getByText("Loading items...")).toBeInTheDocument();

    rerender(
      <AdminDataTable
        columns={columns}
        data={[]}
        isLoading={false}
        loadingText="Loading items..."
        emptyText="No items"
      />
    );
    expect(screen.getByText("No items")).toBeInTheDocument();
  });

  it("calls onRowClick and renders headerSlot and pagination", () => {
    const onRowClick = vi.fn();
    const data = [{ id: "1", name: "Aarav", email: "aarav@example.com" }];

    render(
      <AdminDataTable
        columns={columns}
        data={data}
        onRowClick={onRowClick}
        headerSlot={<div>Toolbar</div>}
        pagination={<div>Pagination</div>}
      />
    );

    expect(screen.getByText("Toolbar")).toBeInTheDocument();
    expect(screen.getByText("Pagination")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Aarav"));
    expect(onRowClick).toHaveBeenCalledWith(data[0], 0);
  });

  it("supports title, onExport, variant, minWidth, and paginationProps", () => {
    const onExport = vi.fn();
    const onPageChange = vi.fn();
    const data = [{ id: "1", name: "Aarav", email: "aarav@example.com" }];

    const { container } = render(
      <AdminDataTable
        columns={columns}
        data={data}
        variant="card"
        minWidth="1200px"
        title="Records (1)"
        onExport={onExport}
        exportLabel="Export CSV"
        paginationProps={{
          currentPage: 1,
          totalPages: 2,
          totalItems: 15,
          rowsPerPage: 10,
          onPageChange,
          onRowsPerPageChange: vi.fn(),
        }}
      />
    );

    expect(screen.getByText("Records (1)")).toBeInTheDocument();
    expect(container.querySelector("table")).toHaveStyle({ minWidth: "1200px" });

    fireEvent.click(screen.getByRole("button", { name: /Export CSV/i }));
    expect(onExport).toHaveBeenCalledTimes(1);
  });
});
