import { describe, it, expect, vi } from "vitest";
import { render, screen, within, fireEvent } from "@testing-library/react";
import EnquiryManagementSection from "../EnquiryManagementSection";

vi.mock("../DashboardPrimitives", async () => {
  const actual = await vi.importActual("../DashboardPrimitives");
  const { withMockCard } = await import("./testUtils");
  return withMockCard(actual);
});

const enquiryPayload = {
  kpis: [
    { id: "total-enquiries", label: "Total Enquiries", value: "180" },
    { id: "new-pending-enquiries", label: "New / Pending Enquiries", value: "19" },
    { id: "resolved-enquiries", label: "Resolved Enquiries", value: "161" },
  ],
  sources: [
    { category: "Student Contact Us", today: "3", thisMonth: "18", total: "65", numericPending: 11, status: "Pending" },
    { category: "College & TPO", today: "2", thisMonth: "12", total: "40", numericPending: 0, status: "Active" },
    { category: "Company Enquiries", today: "1", thisMonth: "5", total: "15", pending: "7" },
    { category: "Recruiter Enquiries", today: "0", thisMonth: "2", total: "4" },
  ],
};

describe("EnquiryManagementSection", () => {
  it("renders empty-state table row cleanly when no enquiry data exists", () => {
    render(<EnquiryManagementSection />);
    expect(screen.getByText("02. Enquiry Management")).toBeTruthy();
    expect(screen.getByText("Pending Enquiries")).toBeTruthy();
    expect(screen.queryByText("Status")).toBeNull();
    expect(screen.getAllByText("No enquiry records found yet.").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Enquiry Source Chart")).toBeTruthy();
  });

  it("renders live Enquiry Management KPIs, table rows, and category donut chart", () => {
    render(<EnquiryManagementSection data={enquiryPayload} />);
    expect(screen.getByText("180")).toBeTruthy();
    expect(screen.getByRole("img", { name: "Enquiry source breakdown donut chart" })).toBeTruthy();
    expect(screen.getByText("124")).toBeTruthy();
    expect(screen.getByText("18 pending")).toBeTruthy();
    expect(screen.getByText(/· 11 pending/)).toBeTruthy();
    expect(screen.getByText(/· 7 pending/)).toBeTruthy();

    const studentRow = screen.getByRole("row", { name: /Student Contact Us/i });
    expect(within(studentRow).getByText("11").className).toContain("bg-amber-50");

    const collegeRow = screen.getByRole("row", { name: /College & TPO/i });
    expect(within(collegeRow).getByText("0").className).toContain("bg-emerald-50");

    const companyRow = screen.getByRole("row", { name: /Company Enquiries/i });
    expect(within(companyRow).getByText("7").className).toContain("bg-amber-50");

    const recruiterRow = screen.getByRole("row", { name: /Recruiter Enquiries/i });
    expect(within(recruiterRow).getAllByText("0").some((el) => el.className.includes("bg-emerald-50"))).toBe(true);

    expect(screen.queryByText("Pending")).toBeNull();
    expect(screen.queryByText("Active")).toBeNull();
  });

  it("sorts Enquiry Source Breakdown table columns in increasing, decreasing, and default order on click", () => {
    render(<EnquiryManagementSection data={enquiryPayload} />);

    const getCategoriesOrder = () =>
      screen
        .getAllByRole("row")
        .slice(1)
        .map((row) => row.querySelector("td")?.textContent);

    expect(getCategoriesOrder()).toEqual([
      "Student Contact Us",
      "College & TPO",
      "Company Enquiries",
      "Recruiter Enquiries",
    ]);

    const pendingHeader = screen.getByRole("columnheader", {
      name: /Pending Enquiries/i,
    });
    // 1st click: Increasing (0, 0, 7, 11)
    fireEvent.click(pendingHeader);
    expect(getCategoriesOrder()).toEqual([
      "College & TPO",
      "Recruiter Enquiries",
      "Company Enquiries",
      "Student Contact Us",
    ]);

    // 2nd click: Decreasing (11, 7, 0, 0)
    fireEvent.click(pendingHeader);
    expect(getCategoriesOrder()).toEqual([
      "Student Contact Us",
      "Company Enquiries",
      "College & TPO",
      "Recruiter Enquiries",
    ]);

    // 3rd click: back to default order
    fireEvent.click(pendingHeader);
    expect(getCategoriesOrder()).toEqual([
      "Student Contact Us",
      "College & TPO",
      "Company Enquiries",
      "Recruiter Enquiries",
    ]);
  });
});
