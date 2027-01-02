import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent, within } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  getEnrollments: vi.fn(),
  exportToCsv: vi.fn(),
}));

vi.mock("../../../../services/admin/career-support-enrollments", () => ({
  getCareerSupportEnrollments: mocks.getEnrollments,
}));
vi.mock("../../../../components/admin/common", async (importOriginal) => ({
  ...(await importOriginal()),
  exportToCsv: mocks.exportToCsv,
}));

import CareerSupportEnrollments from "../CareerSupportEnrollments";
import { tokenStorage } from "../../../../utils/helper/tokenStorage";

const row = (over = {}) => ({
  id: "b1",
  uniqueId: "6b02d76841d84df9563e91ac",
  name: "Asha Rao",
  email: "asha@example.com",
  mobile: "9876543210",
  subscriptionPlan: "1 Month",
  planName: "1 month plan",
  planPrice: 60,
  enrollmentDate: "30 Nov 2026",
  enrolledAt: "2026-11-30T10:00:00.000Z",
  expiryDate: "30 Dec 2026",
  expiresAt: "2026-12-30T10:00:00.000Z",
  status: "Active",
  college: "ABC College of Engineering",
  sessionsTotal: 2,
  sessionsUsed: 1,
  ...over,
});

const four = () => [
  row(),
  row({ id: "b2", uniqueId: "u2", name: "Vikram Nair", email: "vikram@example.com", mobile: "9000000002", subscriptionPlan: "3 Months", planPrice: 299, enrolledAt: "2026-08-01T10:00:00.000Z", enrollmentDate: "01 Aug 2026", expiresAt: "2026-11-01T10:00:00.000Z", expiryDate: "01 Nov 2026", status: "Expired" }),
  row({ id: "b3", uniqueId: "u3", name: "Meera Iyer", email: "meera@example.com", mobile: "9000000003", subscriptionPlan: "1 Year", planPrice: 999, enrolledAt: "2026-02-10T10:00:00.000Z", enrollmentDate: "10 Feb 2026", expiresAt: "2027-02-10T10:00:00.000Z", expiryDate: "10 Feb 2027" }),
  row({ id: "b4", uniqueId: "u4", name: "Karan Shah", email: "karan@example.com", mobile: "9000000004", subscriptionPlan: "6 Months", planPrice: 599, enrolledAt: "2026-06-01T10:00:00.000Z", enrollmentDate: "01 Jun 2026", expiresAt: "2026-12-01T10:00:00.000Z", expiryDate: "01 Dec 2026", status: "Expired" }),
];

const stats = (over = {}) => ({ totalEnrollments: 4, today: 0, thisMonth: 1, thisYear: 4, ...over });

const reply = (enrollments, over) => ({ success: true, data: { data: { enrollments, stats: stats({ totalEnrollments: enrollments.length, ...over }) } } });

const renderPage = async () => {
  render(<CareerSupportEnrollments />);
  await waitFor(() => expect(screen.queryByText(/loading career support enrollments/i)).not.toBeInTheDocument());
};

const names = () => Array.from(document.querySelectorAll("tbody tr td:nth-child(3)")).map((td) => td.textContent);

describe("admin Career Support Enrollments page", () => {
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
    tokenStorage.setVerifiedUser({ role: "admin", canExportCsv: true });
    mocks.getEnrollments.mockResolvedValue(reply(four()));
  });

  afterEach(cleanup);

  it("shows a loading message first, then the real enrollments", async () => {
    render(<CareerSupportEnrollments />);
    expect(screen.getByText(/loading career support enrollments/i)).toBeInTheDocument();

    expect(await screen.findByText("Asha Rao")).toBeInTheDocument();
    expect(screen.getByText("Vikram Nair")).toBeInTheDocument();
    expect(screen.getByText("asha@example.com")).toBeInTheDocument();
    expect(mocks.getEnrollments).toHaveBeenCalledTimes(1);
  });

  it("populates Student ID from candidate/user references and generates SE-YYYY-NN Enrollment ID when omitted", async () => {
    mocks.getEnrollments.mockResolvedValueOnce(
      reply([
        row({ id: "b10", uniqueId: "HS-FALLBACK", userId: "67a1b2c3d4e5f678901234ef" }),
      ])
    );

    await renderPage();

    const cells = within(screen.getAllByRole("row")[1]).getAllByRole("cell");
    expect(cells[1]).toHaveTextContent("SE-2026-01");
    expect(cells[3]).toHaveTextContent("HS1234EF");

    fireEvent.click(within(screen.getAllByRole("row")[1]).getByRole("button", { name: "View" }));
    expect(screen.getByText("Student ID: HS1234EF")).toBeInTheDocument();
    expect(screen.getAllByText("SE-2026-01")).toHaveLength(2);
  });

  it("assigns sequential SE-YYYY-NN Enrollment IDs chronologically per year", async () => {
    await renderPage();

    const rows = screen.getAllByRole("row").slice(1);
    // four() order: Asha (Nov 2026), Vikram (Aug 2026), Meera (Feb 2026), Karan (Jun 2026)
    expect(within(rows[0]).getAllByRole("cell")[1]).toHaveTextContent("SE-2026-04");
    expect(within(rows[1]).getAllByRole("cell")[1]).toHaveTextContent("SE-2026-03");
    expect(within(rows[2]).getAllByRole("cell")[1]).toHaveTextContent("SE-2026-01");
    expect(within(rows[3]).getAllByRole("cell")[1]).toHaveTextContent("SE-2026-02");
  });

  it("never shows the old sample students or sample totals", async () => {
    await renderPage();

    for (const sample of ["Aditi Sharma", "Rohan Mehta", "Sneha Verma", "HR500123", "1,248", "(900)", "(820)"]) {
      expect(screen.queryByText(sample)).not.toBeInTheDocument();
    }
  });

  it("shows the four totals the server worked out", async () => {
    mocks.getEnrollments.mockResolvedValue(reply(four(), { totalEnrollments: 1248, today: 3, thisMonth: 40, thisYear: 892 }));

    await renderPage();

    const valueOf = (label) => screen.getByText(label).closest("div.rounded-2xl").textContent.replace(label, "");
    expect(valueOf("Total Enrollments")).toBe("1,248");
    expect(valueOf("Enrolled Today")).toBe("3");
    expect(valueOf("Enrolled This Month")).toBe("40");
    expect(valueOf("Enrolled This Year")).toBe("892");
  });

  it("counts each tab from the real enrollments", async () => {
    await renderPage();

    expect(screen.getByRole("button", { name: /^All \(4\)$/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^1 Month \(1\)$/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^3 Months \(1\)$/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^6 Months \(1\)$/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^1 Year \(1\)$/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Active \(2\)$/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Expired \(2\)$/ })).toBeInTheDocument();
  });

  it("shows zeros and an honest message when nobody has enrolled", async () => {
    mocks.getEnrollments.mockResolvedValue(reply([], { totalEnrollments: 0, thisMonth: 0, thisYear: 0 }));

    await renderPage();

    expect(screen.getByText("No student has enrolled in a Career Support plan yet.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^All \(0\)$/ })).toBeInTheDocument();
    expect(screen.queryByText("1,248")).not.toBeInTheDocument();
  });

  it("says plainly when the enrollments cannot be loaded, and recovers on Try again", async () => {
    mocks.getEnrollments.mockResolvedValueOnce({ success: false, message: "Network Error" });

    await renderPage();
    expect(screen.getByRole("alert")).toHaveTextContent("Network Error");

    mocks.getEnrollments.mockResolvedValue(reply(four()));
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("Asha Rao")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("narrows by plan tab and by Active or Expired", async () => {
    await renderPage();

    fireEvent.click(screen.getByRole("button", { name: /^3 Months/ }));
    expect(names()).toEqual(["Vikram Nair"]);

    fireEvent.click(screen.getByRole("button", { name: /^Expired/ }));
    expect(names().sort()).toEqual(["Karan Shah", "Vikram Nair"]);

    fireEvent.click(screen.getByRole("button", { name: /^Active/ }));
    expect(names().sort()).toEqual(["Asha Rao", "Meera Iyer"]);
  });

  it("filters with the status dropdown", async () => {
    await renderPage();

    fireEvent.click(screen.getByText("All Status"));
    fireEvent.click(screen.getByRole("button", { name: "Expired" }));

    expect(names().sort()).toEqual(["Karan Shah", "Vikram Nair"]);
  });

  it("searches by name, id, email or mobile", async () => {
    await renderPage();
    const box = screen.getByPlaceholderText(/search by name, unique id, email id or mobile/i);

    fireEvent.change(box, { target: { value: "meera" } });
    expect(names()).toEqual(["Meera Iyer"]);

    fireEvent.change(box, { target: { value: "9000000004" } });
    expect(names()).toEqual(["Karan Shah"]);

    fireEvent.change(box, { target: { value: "U2" } });
    expect(names()).toEqual(["Vikram Nair"]);
  });

  it("says nothing matches when a search finds nothing, instead of claiming nobody enrolled", async () => {
    await renderPage();

    fireEvent.change(screen.getByPlaceholderText(/search by name/i), { target: { value: "zzz-nobody" } });

    expect(screen.getByText("No enrollments found matching your criteria.")).toBeInTheDocument();
  });

  it("sorts by name, and by enrollment date using the real dates", async () => {
    await renderPage();

    const header = (text) => within(document.querySelector("thead")).getByText(text);

    fireEvent.click(header("Name"));
    expect(names()).toEqual(["Asha Rao", "Karan Shah", "Meera Iyer", "Vikram Nair"]);

    fireEvent.click(header("Name"));
    expect(names()).toEqual(["Vikram Nair", "Meera Iyer", "Karan Shah", "Asha Rao"]);

    fireEvent.click(header("Enrollment Date"));
    expect(names()).toEqual(["Meera Iyer", "Karan Shah", "Vikram Nair", "Asha Rao"]);
  });

  it("resets every filter", async () => {
    await renderPage();
    fireEvent.change(screen.getByPlaceholderText(/search by name/i), { target: { value: "asha" } });
    fireEvent.click(screen.getByRole("button", { name: /^Expired/ }));

    fireEvent.click(screen.getByRole("button", { name: /reset/i }));

    expect(names()).toHaveLength(4);
  });

  it("opens an enrollment's details with the real values, and no sample ones", async () => {
    await renderPage();

    fireEvent.click(within(screen.getByText("Asha Rao").closest("tr")).getByRole("button", { name: "View" }));

    expect(screen.getByText("₹60")).toBeInTheDocument();
    expect(screen.getByText(/ABC College of Engineering/)).toBeInTheDocument();
    expect(screen.getByText("1 of 2")).toBeInTheDocument();
    expect(screen.queryByText(/Delhi Technological University/)).not.toBeInTheDocument();
    expect(screen.queryByText("₹349")).not.toBeInTheDocument();
  });

  it("shows the status in the details but does not let it be changed by hand", async () => {
    await renderPage();

    fireEvent.click(within(screen.getByText("Vikram Nair").closest("tr")).getByRole("button", { name: "View" }));

    const dialog = screen.getByText("Current Status").closest("div");
    expect(within(dialog).getByText("Expired")).toBeInTheDocument();
    expect(within(dialog).queryByRole("button")).not.toBeInTheDocument();
  });

  it("exports exactly the enrollments that match", async () => {
    await renderPage();
    fireEvent.change(screen.getByPlaceholderText(/search by name/i), { target: { value: "karan" } });

    fireEvent.click(screen.getByRole("button", { name: /^export$/i }));

    expect(mocks.exportToCsv).toHaveBeenCalledTimes(1);
    const [fileName, headers, rows] = mocks.exportToCsv.mock.calls[0];
    expect(fileName).toMatch(/^career-support-enrollments-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(headers).toContain("Enrollment ID");
    expect(headers).toContain("Student ID");
    expect(headers).toContain("Subscription Plan");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toContain("Karan Shah");
    expect(rows[0]).toContain("6 Months");
  });

  it("reloads when the refresh button is pressed", async () => {
    await renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Refresh enrollments" }));

    await waitFor(() => expect(mocks.getEnrollments).toHaveBeenCalledTimes(2));
  });

  it("picks up new enrollments when the tab becomes visible again", async () => {
    await renderPage();

    document.dispatchEvent(new Event("visibilitychange"));

    await waitFor(() => expect(mocks.getEnrollments).toHaveBeenCalledTimes(2));
  });

  it("displays all form details inside the View modal", async () => {
    mocks.getEnrollments.mockResolvedValueOnce(
      reply([
        row({
          candidateType: "College Student",
          qualification: "B.Tech / B.E.",
          preferredDomain: "Software Development",
          careerStatus: "Looking for Internship",
          supportNeeded: "Resume Building",
          preferredContactMethod: "WhatsApp",
          goalsAndChallenges: "Prepare for campus placements.",
          termsAccepted: true,
        }),
      ])
    );
    await renderPage();

    fireEvent.click(within(screen.getByText("Asha Rao").closest("tr")).getByRole("button", { name: "View" }));

    expect(screen.getAllByText("College Student").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("B.Tech / B.E.")).toBeInTheDocument();
    expect(screen.getAllByText("Software Development").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Looking for Internship")).toBeInTheDocument();
    expect(screen.getAllByText("Resume Building").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("WhatsApp").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Prepare for campus placements.")).toBeInTheDocument();
    expect(screen.getByText("Accepted")).toBeInTheDocument();
  });
});
