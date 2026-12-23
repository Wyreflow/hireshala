import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import EnquiryModule from "../EnquiryModule";

vi.mock("../../common/useRouteModalId", () => ({
  useRouteModalId: () => ({
    routeId: null,
    openRouteId: vi.fn(),
    closeRouteId: vi.fn(),
  }),
}));

vi.mock("react-hot-toast", () => ({
  default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}));

const makeEnquiry = (index, name, pendingDays, status) => ({
  id: `e${index}`,
  sNo: index,
  studentId: `HS10${index}`,
  uniqueId: `ENQ-${index}`,
  name,
  email: `${name.toLowerCase()}@test.com`,
  mobile: `999999999${index}`,
  subject: `Query ${index}`,
  enquiryDate: "10 Dec 2026",
  rawDate: "2026-12-10",
  pendingDays,
  status,
});

describe("EnquiryModule Pending Days column and sort filter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("places Pending Days immediately before Status and sorts Increasing and Decreasing", () => {
    render(
      <EnquiryModule
        initialData={[
          makeEnquiry(1, "Asha", 8, "Pending"),
          makeEnquiry(2, "Bala", 2, "Resolved"),
        ]}
        categoryColumn={{ key: "subject", label: "Subject" }}
      />
    );

    const headers = screen.getAllByRole("columnheader").map((th) => th.textContent.trim());
    expect(headers.indexOf("Status")).toBe(headers.indexOf("Pending Days") + 1);

    const rowOrder = () =>
      screen
        .getAllByRole("row")
        .slice(1)
        .map((row) => row.querySelectorAll("td")[3]?.textContent);

    expect(screen.queryByLabelText("Sort by Pending Days")).not.toBeInTheDocument();

    expect(rowOrder()).toEqual(["Asha", "Bala"]);
    const pendingHeader = screen.getByRole("columnheader", { name: /Pending Days/i });
    fireEvent.click(pendingHeader);
    expect(rowOrder()).toEqual(["Bala", "Asha"]);
    fireEvent.click(pendingHeader);
    expect(rowOrder()).toEqual(["Asha", "Bala"]);
  });
});
