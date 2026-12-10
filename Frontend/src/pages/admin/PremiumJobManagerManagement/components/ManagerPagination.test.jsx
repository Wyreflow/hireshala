import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

const h = vi.hoisted(() => ({ props: null }));

// Same path ManagerPagination.jsx uses to import CommonPagination
// (this test sits next to ManagerPagination.jsx).
vi.mock("../../../../components/admin/common", () => ({
  CommonPagination: (props) => {
    h.props = props;
    return <div data-testid="common-pagination" />;
  },
}));

import ManagerPagination from "./ManagerPagination";

describe("ManagerPagination", () => {
  beforeEach(() => {
    h.props = null;
  });

  it("renders CommonPagination", () => {
    render(<ManagerPagination />);
    expect(screen.getByTestId("common-pagination")).toBeInTheDocument();
  });

  it("passes the default values", () => {
    render(<ManagerPagination />);
    expect(h.props).toMatchObject({
      currentPage: 1,
      totalPages: 1,
      totalItems: 0,
      rowsPerPage: 5,
      pageSizeOptions: [5, 10, 25, 50],
      itemLabel: "managers",
    });
  });

  it("maps pageSize to rowsPerPage and forwards the other props", () => {
    const onPageChange = vi.fn();
    render(
      <ManagerPagination
        currentPage={3}
        totalPages={8}
        totalItems={78}
        pageSize={10}
        onPageChange={onPageChange}
      />
    );
    expect(h.props).toMatchObject({
      currentPage: 3,
      totalPages: 8,
      totalItems: 78,
      rowsPerPage: 10,
    });
    expect(h.props.onPageChange).toBe(onPageChange);
  });

  it("uses onPageSizeChange for rows-per-page changes", () => {
    const onPageSizeChange = vi.fn();
    render(<ManagerPagination onPageSizeChange={onPageSizeChange} />);
    expect(h.props.onRowsPerPageChange).toBe(onPageSizeChange);
  });

  it("falls back to onRowsPerPageChange when onPageSizeChange is missing", () => {
    const onRowsPerPageChange = vi.fn();
    render(<ManagerPagination onRowsPerPageChange={onRowsPerPageChange} />);
    expect(h.props.onRowsPerPageChange).toBe(onRowsPerPageChange);
  });

  it("prefers onPageSizeChange when both handlers are given", () => {
    const onPageSizeChange = vi.fn();
    const onRowsPerPageChange = vi.fn();
    render(
      <ManagerPagination
        onPageSizeChange={onPageSizeChange}
        onRowsPerPageChange={onRowsPerPageChange}
      />
    );
    expect(h.props.onRowsPerPageChange).toBe(onPageSizeChange);
  });

  it("passes no rows-per-page handler when neither is given", () => {
    render(<ManagerPagination />);
    expect(h.props.onRowsPerPageChange).toBeUndefined();
  });
});