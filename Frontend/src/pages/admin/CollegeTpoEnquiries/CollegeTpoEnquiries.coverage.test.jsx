import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act, waitFor } from "@testing-library/react";

const h = vi.hoisted(() => ({
  getAll: vi.fn(),
  update: vi.fn(),
  exportToCsv: vi.fn(),
  stats: [],
  table: {},
  detail: {},
}));

vi.mock("../../../services/college/collegeEnquiry", () => ({
  getAllCollegeEnquiries: (...args) => h.getAll(...args),
  updateCollegeEnquiry: (...args) => h.update(...args),
}));

vi.mock("../../../components/admin/common", () => ({
  exportToCsv: (...args) => h.exportToCsv(...args),
}));

vi.mock("./components/CollegeStatsCards", () => ({
  default: (props) => {
    h.stats = props.stats;
    return <div data-testid="stats" />;
  },
}));

vi.mock("./components/CollegeEnquiriesTable", () => ({
  default: (props) => {
    h.table = props;
    return (
      <div data-testid="table">
        {props.enquiries.map((e) => e.collegeName).join("|")}
      </div>
    );
  },
}));

vi.mock("./components/CollegeDetailModal", () => ({
  default: (props) => {
    h.detail = props;
    return (
      <div data-testid="detail" data-open={String(props.isOpen)}>
        {props.enquiry?.collegeName ?? ""}
      </div>
    );
  },
}));

// vi.mock("./components/CollegeEnquiryModal", () => ({
//   default: ({ isOpen, onClose, onSuccess }) =>
//     isOpen ? (
//       <div data-testid="add-modal">
//         <button onClick={onClose}>close-add</button>
//         <button onClick={onSuccess}>success-add</button>
//       </div>
//     ) : null,
// }));

import CollegeEnquiries from "./CollegeTpoEnquiries";
import { tokenStorage } from "../../../utils/helper/tokenStorage";

const now = new Date();
const otherDay = now.getDate() === 1 ? 2 : 1;
const otherMonth = now.getMonth() === 0 ? 1 : 0;

const ALPHA = {
  _id: "a1",
  collegeName: "Alpha College",
  tpoName: "Rahul",
  collegeEmail: "alpha@x.com",
  tpoEmail: "rahul@t.com",
  coordinatorEmail: "coordinator@x.com",
  city: "Indore",
  state: "Madhya Pradesh",
  status: "Pending",
  notes: "old note",
  requirements: ["Hiring", "Internship"],
  collegeContactNumber: "111",
  tpoContactNumber: "222",
  coordinatorContactNumber: "333",
  studentsReadyForPlacement: 50,
  studentsReadyForInternship: 30,
  createdAt: now.toISOString(),
};
const BETA = {
  id: "b2",
  collegeName: "Beta Institute",
  tpoName: "Sneha",
  collegeEmail: "beta@x.com",
  tpoEmail: "sneha@t.com",
  city: "Pune",
  state: "Maharashtra",
  status: "Resolved",
  requirements: ["Training"],
  collegeContact: "999",
  tpoContact: "888",
  coordinatorContact: "777",
  placementStrength: 10,
  internshipStrength: 5,
  createdAt: new Date(now.getFullYear(), now.getMonth(), otherDay, 12).toISOString(),
};
const GAMMA = {
  collegeName: "Gamma Sparse",
  status: "Pending",
  requirements: "not-an-array",
  createdAt: new Date(now.getFullYear(), otherMonth, 15, 12).toISOString(),
};
const DELTA = {
  id: "d4",
  collegeName: "Delta Old",
  status: "Pending",
  requirements: [],
  createdAt: new Date(now.getFullYear() - 1, 5, 1).toISOString(),
};
const EPOCH_BAD = {
  id: "e5",
  collegeName: "Echo Invalid",
  status: "Pending",
  requirements: [],
  createdAt: "garbage",
};

const ALL = [ALPHA, BETA, GAMMA, DELTA, EPOCH_BAD];

const names = () =>
  screen.getByTestId("table").textContent.split("|").filter(Boolean);

async function renderLoaded(response = { data: { enquiries: ALL, total: 42 } }) {
  h.getAll.mockResolvedValue(response);
  const utils = render(<CollegeEnquiries />);
  await waitFor(() => expect(h.table.enquiries?.length).toBeGreaterThan(0));
  return utils;
}

describe("CollegeTpoEnquiries (coverage)", () => {
  let errSpy;
  beforeEach(() => {
    vi.clearAllMocks();
    tokenStorage.setVerifiedUser({ role: "admin", canExportCsv: true });
    h.table = {};
    h.detail = {};
    h.stats = [];
    errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => errSpy.mockRestore());

  describe("loading and normalising", () => {
    it("maps backend field names to table field names", async () => {
      await renderLoaded();
      const a = h.table.enquiries.find((e) => e.id === "a1");
      expect(a.collegeContact).toBe("111");
      expect(a.tpoContact).toBe("222");
      expect(a.coordinatorContact).toBe("333");
      expect(a.placementStrength).toBe(50);
      expect(a.internshipStrength).toBe(30);
    });

    it("falls back to already-normalised field names", async () => {
      await renderLoaded();
      const b = h.table.enquiries.find((e) => e.id === "b2");
      expect(b.collegeContact).toBe("999");
      expect(b.tpoContact).toBe("888");
      expect(b.coordinatorContact).toBe("777");
      expect(b.placementStrength).toBe(10);
      expect(b.internshipStrength).toBe(5);
    });

    it("uses empty defaults and an empty requirements array when data is missing", async () => {
      await renderLoaded();
      const g = h.table.enquiries.find((e) => e.collegeName === "Gamma Sparse");
      expect(g.collegeContact).toBe("");
      expect(g.tpoContact).toBe("");
      expect(g.coordinatorContact).toBe("");
      expect(g.placementStrength).toBe("");
      expect(g.internshipStrength).toBe("");
      expect(g.requirements).toEqual([]);
    });

    it("reads the list from data.enquiries", async () => {
      await renderLoaded({ enquiries: [BETA] });
      expect(names()).toEqual(["Beta Institute"]);
    });

    it("reads the list from data.data when it is an array", async () => {
      await renderLoaded({ data: [BETA] });
      expect(names()).toEqual(["Beta Institute"]);
    });

    it("shows nothing when the response is not an array", async () => {
      h.getAll.mockResolvedValue({ data: { enquiries: "oops" } });
      render(<CollegeEnquiries />);
      await waitFor(() => expect(h.getAll).toHaveBeenCalled());
      await waitFor(() => expect(h.stats.length).toBe(4));
      expect(names()).toEqual([]);
    });

    it("logs an error when loading fails", async () => {
      const err = new Error("boom");
      h.getAll.mockRejectedValue(err);
      render(<CollegeEnquiries />);
      await waitFor(() =>
        expect(errSpy).toHaveBeenCalledWith("Failed to load enquiries", err)
      );
    });

    it("does not update state or log if unmounted before the request resolves", async () => {
      let resolve;
      h.getAll.mockReturnValue(new Promise((r) => (resolve = r)));
      const { unmount } = render(<CollegeEnquiries />);
      unmount();
      await act(async () => resolve({ data: { enquiries: [BETA] } }));
      expect(errSpy).not.toHaveBeenCalled();
    });

    it("does not log if unmounted before the request fails", async () => {
      let reject;
      h.getAll.mockReturnValue(new Promise((_, r) => (reject = r)));
      const { unmount } = render(<CollegeEnquiries />);
      unmount();
      await act(async () => reject(new Error("late")));
      expect(errSpy).not.toHaveBeenCalled();
    });
  });

  describe("stats", () => {
    it("counts today, this month and this year and ignores invalid dates", async () => {
      await renderLoaded({ data: { enquiries: ALL, total: 42 } });
      const byId = Object.fromEntries(h.stats.map((s) => [s.id, s.value]));
      expect(byId.total_enquiries).toBe(42);
      expect(byId.received_today).toBe(1);
      expect(byId.received_month).toBe(2);
      expect(byId.received_year).toBe(3);
    });

    it("uses the list length when the backend sends no total", async () => {
      await renderLoaded({ enquiries: [ALPHA, BETA] });
      const total = h.stats.find((s) => s.id === "total_enquiries");
      expect(total.value).toBe(2);
    });

    it("uses data.total when present at the top level", async () => {
      await renderLoaded({ enquiries: [ALPHA], total: 7 });
      const total = h.stats.find((s) => s.id === "total_enquiries");
      expect(total.value).toBe(7);
    });
  });

  describe("filters", () => {
    beforeEach(async () => {
      await renderLoaded();
    });

    it.each([
      ["college name", "alpha college", ["Alpha College"]],
      ["tpo name", "sneha", ["Beta Institute"]],
      ["college email", "alpha@x", ["Alpha College"]],
      ["tpo email", "sneha@t", ["Beta Institute"]],
      ["coordinator email", "coordinator@x", ["Alpha College"]],
      ["college contact number", "111", ["Alpha College"]],
      ["TPO contact number", "222", ["Alpha College"]],
      ["coordinator contact number", "333", ["Alpha College"]],
      ["city", "indore", ["Alpha College"]],
      ["city with surrounding spaces", "  INDORE  ", ["Alpha College"]],
      ["state", "maharashtra", ["Beta Institute"]],
      ["id", "d4", ["Delta Old"]],
    ])("searches by %s", (_label, query, expected) => {
      act(() => h.table.onSearchChange(query));
      expect(names()).toEqual(expected);
    });

    it("returns no rows when search matches nothing", () => {
      act(() => h.table.onSearchChange("zzzzz"));
      expect(names()).toEqual([]);
    });

    it("ignores whitespace-only search", () => {
      act(() => h.table.onSearchChange("   "));
      expect(names()).toHaveLength(5);
    });

    it("filters by status", () => {
      act(() => h.table.onStatusFilterChange("Resolved"));
      expect(names()).toEqual(["Beta Institute"]);
    });

    it("filters by requirement (case-insensitive partial match)", () => {
      act(() => h.table.onRequirementFilterChange("intern"));
      expect(names()).toEqual(["Alpha College"]);
    });

    it("filters by state", () => {
      act(() => h.table.onStateFilterChange("Maharashtra"));
      expect(names()).toEqual(["Beta Institute"]);
    });

    it("combines filters", () => {
      act(() => {
        h.table.onStatusFilterChange("Pending");
        h.table.onStateFilterChange("Maharashtra");
      });
      expect(names()).toEqual([]);
    });

    it("derives state and requirement options from loaded enquiries", () => {
      expect(h.table.states).toContain("Madhya Pradesh");
      expect(h.table.states).toContain("Maharashtra");
      expect(h.table.states).toHaveLength(36);
      expect(h.table.requirements).toEqual(["Hiring", "Internship", "Training"]);
    });
  });

  describe("detail modal and status update", () => {
    beforeEach(async () => {
      await renderLoaded();
    });

    it("opens and closes the detail modal", () => {
      expect(screen.getByTestId("detail").dataset.open).toBe("false");
      act(() => h.table.onViewDetails(h.table.enquiries[0]));
      expect(screen.getByTestId("detail").dataset.open).toBe("true");
      expect(screen.getByTestId("detail").textContent).toBe("Alpha College");
      act(() => h.detail.onClose());
      expect(screen.getByTestId("detail").dataset.open).toBe("false");
      expect(screen.getByTestId("detail").textContent).toBe("");
    });

    it("persists status and notes, then updates only the matching enquiry", async () => {
      h.update.mockResolvedValue({
        data: {
          enquiry: {
            _id: "a1",
            status: "CONTACTED",
            internalNotes: "new note",
          },
        },
      });

      await act(async () => {
        await h.detail.onUpdateStatus("a1", "Contacted", "new note");
      });

      expect(h.update).toHaveBeenCalledWith("a1", {
        status: "CONTACTED",
        internalNotes: "new note",
      });
      const a = h.table.enquiries.find((e) => e.id === "a1");
      const b = h.table.enquiries.find((e) => e.id === "b2");
      expect(a.status).toBe("Contacted");
      expect(a.notes).toBe("new note");
      expect(b.status).toBe("Resolved");
      expect(b.notes).toBe("");
    });

    it("omits notes from the update when no new notes are given", async () => {
      h.update.mockResolvedValue({
        data: {
          enquiry: {
            _id: "a1",
            status: "IN_PROGRESS",
            internalNotes: "old note",
          },
        },
      });

      await act(async () => {
        await h.detail.onUpdateStatus("a1", "In Progress", undefined);
      });

      expect(h.update).toHaveBeenCalledWith("a1", { status: "IN_PROGRESS" });
      const a = h.table.enquiries.find((e) => e.id === "a1");
      expect(a.status).toBe("In Progress");
      expect(a.notes).toBe("old note");
    });
  });

  describe("CSV export", () => {
    it("does nothing when there are no rows", async () => {
      await renderLoaded();
      act(() => h.table.onSearchChange("zzzzz"));
      act(() => h.table.onExportCSV());
      expect(h.exportToCsv).not.toHaveBeenCalled();
    });

    it("exports the filtered rows with headers", async () => {
      await renderLoaded();
      act(() => h.table.onExportCSV());
      expect(h.exportToCsv).toHaveBeenCalledTimes(1);
      const [filename, headers, rows] = h.exportToCsv.mock.calls[0];
      expect(filename).toMatch(/^college-enquiries-\d{4}-\d{2}-\d{2}\.csv$/);
      expect(headers).toHaveLength(16);
      expect(headers[13]).toBe("Pending Days");
      expect(rows).toHaveLength(5);
      expect(rows[0][0]).toBe(1);
      expect(rows[0][1]).toBe("Alpha College");
      expect(rows[0][11]).toBe("Hiring, Internship");
      expect(rows[0][15]).toBe("old note");
      expect(rows[1][15]).toBe("");
    });
  });

  // describe("add enquiry modal", () => {
  //   it("opens and closes the add modal", async () => {
  //     await renderLoaded();
  //     expect(screen.queryByTestId("add-modal")).toBeNull();
  //     fireEvent.click(screen.getByText("+Add College Enquiry"));
  //     expect(screen.getByTestId("add-modal")).toBeInTheDocument();
  //     fireEvent.click(screen.getByText("close-add"));
  //     expect(screen.queryByTestId("add-modal")).toBeNull();
  //   });

  //   it("closes the modal and reloads the list on success", async () => {
  //     await renderLoaded();
  //     expect(h.getAll).toHaveBeenCalledTimes(1);
  //     fireEvent.click(screen.getByText("+Add College Enquiry"));
  //     h.getAll.mockResolvedValue({ data: { enquiries: [BETA], total: 1 } });
  //     fireEvent.click(screen.getByText("success-add"));
  //     await waitFor(() => expect(h.getAll).toHaveBeenCalledTimes(2));
  //     await waitFor(() => expect(names()).toEqual(["Beta Institute"]));
  //     expect(screen.queryByTestId("add-modal")).toBeNull();
  //   });

  //   it("logs an error if reloading after success fails", async () => {
  //     await renderLoaded();
  //     fireEvent.click(screen.getByText("+Add College Enquiry"));
  //     const err = new Error("reload failed");
  //     h.getAll.mockRejectedValue(err);
  //     fireEvent.click(screen.getByText("success-add"));
  //     await waitFor(() =>
  //       expect(errSpy).toHaveBeenCalledWith("Failed to load enquiries", err)
  //     );
  //   });
  // });
});