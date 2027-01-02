import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import PortalTrafficSection from "../PortalTrafficSection";

describe("PortalTrafficSection", () => {
  it("renders zeroed Section 01 compact cards and trend charts without Overall toggle", () => {
    render(<PortalTrafficSection />);

    expect(screen.getByText("01. Portal Logins & Website Traffic")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Today" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "This Month" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "This Year" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Overall|All[- ]Time/i })).toBeNull();

    expect(screen.getByText("Total Logins")).toBeTruthy();
    expect(screen.getByText("Unique Users")).toBeTruthy();
    expect(screen.getByText("Total Page Views")).toBeTruthy();
    expect(screen.getByText("Unique Visitors")).toBeTruthy();
    expect(screen.getByRole("img", { name: "Portal logins trend chart" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Website traffic trend chart" })).toBeTruthy();
  });

  it("switches between Today, This Month, This Year, and All/Student/Recruiter filters", () => {
    const onDateRangeChange = vi.fn();
    const onResetDates = vi.fn();

    render(
      <PortalTrafficSection
        startDate=""
        endDate=""
        onDateRangeChange={onDateRangeChange}
        onResetDates={onResetDates}
        data={{
          logins: {
            today: {
              student: { unique: 14, total: 19 },
              recruiter: { unique: 5, total: 8 },
              combined: { unique: 19, total: 27 },
            },
            thisMonth: {
              student: { unique: 120, total: 210 },
              recruiter: { unique: 34, total: 62 },
              combined: { unique: 154, total: 272 },
            },
            thisYear: {
              student: { unique: 840, total: 1950 },
              recruiter: { unique: 210, total: 540 },
              combined: { unique: 1050, total: 2490 },
            },
          },
          preLoginVisits: {
            today: { uniqueVisitors: 75, overallViews: 132 },
            thisMonth: { uniqueVisitors: 1240, overallViews: 2890 },
            thisYear: { uniqueVisitors: 9500, overallViews: 24300 },
          },
          trends: {
            today: [
              { label: "Morning", loginsTotal: 10, loginsUnique: 8, studentTotal: 7, studentUnique: 6, recruiterTotal: 3, recruiterUnique: 2, visitsTotal: 40, visitsUnique: 25 },
              { label: "Afternoon", loginsTotal: 17, loginsUnique: 11, studentTotal: 12, studentUnique: 8, recruiterTotal: 5, recruiterUnique: 3, visitsTotal: 92, visitsUnique: 50 },
            ],
            thisMonth: [
              { label: "Wk 1", loginsTotal: 80, loginsUnique: 50, studentTotal: 60, studentUnique: 40, recruiterTotal: 20, recruiterUnique: 10, visitsTotal: 900, visitsUnique: 420 },
              { label: "Wk 2", loginsTotal: 192, loginsUnique: 104, studentTotal: 150, studentUnique: 80, recruiterTotal: 42, recruiterUnique: 24, visitsTotal: 1990, visitsUnique: 820 },
            ],
            thisYear: [
              { label: "Dec", loginsTotal: 2490, loginsUnique: 1050, studentTotal: 1950, studentUnique: 840, recruiterTotal: 540, recruiterUnique: 210, visitsTotal: 24300, visitsUnique: 9500 },
            ],
          },
        }}
      />
    );

    // Default: Today + Combined
    expect(screen.getByText("27")).toBeTruthy();
    expect(screen.getByText("19")).toBeTruthy();
    expect(screen.getByText("132")).toBeTruthy();
    expect(screen.getByText("75")).toBeTruthy();

    // Switch portal filter to Recruiter
    fireEvent.click(screen.getByRole("button", { name: "Recruiter" }));
    expect(within(screen.getByText("Total Logins").parentElement).getByText("8")).toBeTruthy();
    expect(within(screen.getByText("Unique Users").parentElement).getByText("5")).toBeTruthy();

    // Switch period to This Month
    fireEvent.click(screen.getByRole("button", { name: "This Month" }));
    expect(screen.getByText("62")).toBeTruthy();
    expect(screen.getByText("34")).toBeTruthy();
    expect(screen.getByText("2,890")).toBeTruthy();
    expect(screen.getByText("1,240")).toBeTruthy();
    expect(screen.getAllByText("Wk 1")).toHaveLength(2);

    // Switch back to All + This Year
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    fireEvent.click(screen.getByRole("button", { name: "This Year" }));
    expect(screen.getByText("2,490")).toBeTruthy();
    expect(screen.getByText("1,050")).toBeTruthy();
    expect(screen.getByText("24,300")).toBeTruthy();
    expect(screen.getByText("9,500")).toBeTruthy();

    // Custom date change delegates callback and prevents manual typing while opening picker on click
    const startInput = screen.getByLabelText("Start date");
    const showPickerSpy = vi.fn();
    startInput.showPicker = showPickerSpy;
    fireEvent.click(startInput);
    expect(showPickerSpy).toHaveBeenCalledTimes(1);
    const keyEvent = new KeyboardEvent("keydown", { key: "1", bubbles: true, cancelable: true });
    startInput.dispatchEvent(keyEvent);
    expect(keyEvent.defaultPrevented).toBe(true);

    fireEvent.change(startInput, {
      target: { value: "2026-12-01" },
    });
    expect(onDateRangeChange).toHaveBeenCalledWith("2026-12-01", "");
  });
});
