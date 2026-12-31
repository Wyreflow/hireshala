import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, act, fireEvent } from "@testing-library/react";

// ---------------------------------------------------------------------------
// Shared mock state (hoisted so vi.mock factories can use it)
// ---------------------------------------------------------------------------
const h = vi.hoisted(() => ({
  captured: {},
  getAll: vi.fn(),
  getById: vi.fn(),
  updateStatus: vi.fn(),
  exportToCsv: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));

// NOTE: these paths assume this file lives in
//   src/pages/admin/ManagedHiringEnquiries/__tests__/
// If you put it somewhere else, adjust the relative paths below + the import.
vi.mock("../../../../components/admin/common", () => ({
  exportToCsv: (...args) => h.exportToCsv(...args),
}));

vi.mock("../../../../services/admin/managed-hiring", () => ({
  getAllManagedHiringEnquiries: (...args) => h.getAll(...args),
  getManagedHiringEnquiryById: (...args) => h.getById(...args),
  updateManagedHiringEnquiryStatus: (...args) => h.updateStatus(...args),
}));

vi.mock("react-hot-toast", () => ({ default: h.toast }));

vi.mock("../constants", () => ({
  CANDIDATE_TYPE_LABELS: { FRESHER: "Fresher", EXPERIENCED: "Experienced" },
  EXPERIENCE_LABELS: { FRESHER: "Fresher", ONE_TO_THREE: "1-3 years" },
  HIRING_MODEL_LABELS: {
    PERMANENT_RECRUITMENT: "Permanent Recruitment – 12%",
    BULK_HIRING: "Bulk Hiring – ₹6,000 per joining",
    EXECUTIVE_SEARCH: "Executive Search – 20%",
    RPO: "RPO – Custom Pricing",
  },
  HIRING_TYPE_LABELS: { FULL_TIME: "Full Time", INTERNSHIP: "Internship" },
  STATUS_LABELS: { NEW: "New", CONTACTED: "Contacted", CLOSED: "Closed" },
  TIMELINE_LABELS: { IMMEDIATE: "Immediate", ONE_MONTH: "Within 1 month" },
  WORK_LOCATION_LABELS: { REMOTE: "Remote", ONSITE: "On-site" },
}));

// Child components are replaced by stubs that just capture their props.
vi.mock("../components/CompanyStatsCards", () => ({
  default: (props) => {
    h.captured.stats = props;
    return <div data-testid="stats" />;
  },
}));
vi.mock("../components/CompanyEnquiriesFilter", () => ({
  default: (props) => {
    h.captured.filter = props;
    return <div data-testid="filter" />;
  },
}));
vi.mock("../components/CompanyEnquiriesTable", () => ({
  default: (props) => {
    h.captured.table = props;
    return <div data-testid="table" />;
  },
}));
vi.mock("../components/CompanyDetailModal", () => ({
  default: (props) => {
    h.captured.modal = props;
    return <div data-testid="modal" />;
  },
}));

import CompanyEnquiries from "../ManagedHiringEnquiries";
import { tokenStorage } from "../../../../utils/helper/tokenStorage";

// ---------------------------------------------------------------------------
// Helpers / fixtures
// ---------------------------------------------------------------------------
const { captured } = h;

const raw = (id, { company = {}, hiring = {}, ...rest } = {}) => ({
  _id: id,
  createdAt: new Date(2026, 5, 15, 10).toISOString(),
  updatedAt: "2026-06-16T00:00:00.000Z",
  status: "NEW",
  company: {
    name: `Co ${id}`,
    contactPersonName: "Person",
    designation: "HR",
    workEmail: `${id}@x.com`,
    phone: "999",
    website: "x.com",
    address: "Addr",
    country: "India",
    ...company,
  },
  hiring: {
    hiringType: ["FULL_TIME"],
    jobLocation: ["REMOTE"],
    candidateType: ["FRESHER"],
    jobRole: "Dev",
    numberOfOpenings: 3,
    experienceRequired: "FRESHER",
    salaryRange: "5-6 LPA",
    expectedTimeline: "IMMEDIATE",
    jobDetails: "Notes",
    ...hiring,
  },
  ...rest,
});

// "Today" is faked as 15 Jun 2026.
const A = raw("a"); // today, India, FULL_TIME, REMOTE, FRESHER, IMMEDIATE, 3 openings
const B = raw("b", {
  createdAt: new Date(2026, 5, 2, 10).toISOString(), // this month
  company: { country: "USA" },
  hiring: {
    hiringType: ["INTERNSHIP"],
    jobLocation: ["ONSITE"],
    experienceRequired: "ONE_TO_THREE",
    expectedTimeline: "ONE_MONTH",
    numberOfOpenings: 10,
  },
});
const C = raw("c", {
  createdAt: new Date(2026, 0, 10, 10).toISOString(), // this year only
  hiring: { numberOfOpenings: undefined },
});

const ok = (records) => ({ success: true, data: { data: { enquiries: records } } });

const loadWith = async (records = [A, B, C]) => {
  h.getAll.mockResolvedValue(ok(records));
  render(<CompanyEnquiries />);
  await waitFor(() => expect(captured.table.isLoading).toBe(false));
  await waitFor(() => expect(h.getAll).toHaveBeenCalledTimes(2));
  await act(async () => {});
};

const setFilter = (field, value) =>
  act(() => {
    captured.filter.onChangeFilter(field, value);
  });

const ids = () => captured.table.enquiries.map((e) => e.id);

let visibility = "visible";

beforeEach(() => {
  Object.values(h).forEach((v) => {
    if (typeof v?.mockReset === "function") v.mockReset();
  });
  tokenStorage.setVerifiedUser({ role: "admin", canExportCsv: true });
  h.toast.success.mockReset();
  h.toast.error.mockReset();
  Object.keys(captured).forEach((k) => delete captured[k]);

  visibility = "visible";
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => visibility,
  });

  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 5, 15, 12, 0, 0));
});

afterEach(() => {
  vi.useRealTimers();
  delete document.visibilityState;
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe("CompanyEnquiries (Managed Hiring)", () => {
  describe("initial load & mapping", () => {
    it("maps free-text experienceRequired and custom jobLocation verbatim while preserving legacy location labels", async () => {
      const custom = raw("custom", {
        hiring: {
          hiringType: ["FULL_TIME"],
          hiringModel: "EXECUTIVE_SEARCH",
          jobLocation: ["Pune/hybrid", "Pune_hybrid", "REMOTE"],
          experienceRequired: "3 years in React.js",
        },
      });
      await loadWith([custom]);

      expect(captured.table.enquiries[0]).toMatchObject({
        hiringType: "Full Time",
        hiringModelEnum: "EXECUTIVE_SEARCH",
        hiringModel: "Executive Search – 20%",
        jobLocation: "Pune/hybrid, Pune_hybrid, Remote",
        experienceRequired: "3 years in React.js",
      });

      expect(captured.filter.jobLocationOptions).toContainEqual(["Pune/hybrid", "Pune/hybrid"]);
    });

    it("shows loading first, then maps and displays enquiries", async () => {
      h.getAll.mockResolvedValue(ok([A]));
      render(<CompanyEnquiries />);
      expect(captured.table.isLoading).toBe(true);

      await waitFor(() => expect(captured.table.isLoading).toBe(false));

      const e = captured.table.enquiries[0];
      expect(e).toMatchObject({
        id: "a",
        sNo: 1,
        companyName: "Co a",
        contactPerson: "Person",
        designation: "HR",
        workEmail: "a@x.com",
        mobileNo: "999",
        companyWebsite: "x.com",
        companyAddress: "Addr",
        country: "India",
        enquiryDate: "15-06-2026",
        isoDate: "2026-06-15",
        hiringType: "Full Time",
        hiringTypes: ["Full Time"],
        jobRole: "Dev",
        openings: 3,
        jobLocation: "Remote",
        experienceRequired: "Fresher",
        salaryRange: "5-6 LPA",
        timeline: "Immediate",
        notes: "Notes",
        candidateType: "Fresher",
        status: "NEW",
        statusLabel: "New",
      });
      expect(captured.table.totalCount).toBe(1);
      expect(captured.table.totalPages).toBe(1);
    });

    it("applies fallbacks for missing / unknown values", async () => {
      const weird = {
        id: "x1", // no _id -> uses id
        createdAt: "not-a-date",
        hiring: {
          hiringType: "CUSTOM_TYPE", // string, not array; no label
          jobLocation: null,
          candidateType: ["FRESHER", "OTHER_TYPE"],
          expectedHiringTimeline: "IMMEDIATE",
          hiringRequirement: "Req",
        },
      };
      await loadWith([weird, {}]);

      expect(captured.table.enquiries[0]).toMatchObject({
        id: "x1",
        companyName: "—",
        contactPerson: "—",
        designation: "",
        workEmail: "—",
        mobileNo: "—",
        companyWebsite: "",
        companyAddress: "—",
        country: "—",
        enquiryDate: "—",
        isoDate: "",
        hiringType: "CUSTOM TYPE",
        jobRole: "—",
        openings: "—",
        jobLocation: "—",
        experienceRequired: "—",
        salaryRange: "—",
        timeline: "Immediate",
        notes: "Req",
        candidateType: "Fresher, OTHER TYPE",
        status: "NEW",
        statusLabel: "New",
        createdAt: "not-a-date",
        updatedAt: "",
      });
      expect(captured.table.enquiries[1]).toMatchObject({
        enquiryDate: "—",
        timeline: "—",
        notes: "",
        candidateType: "—",
        createdAt: "",
      });
    });

    it("accepts payloads shaped as result.data.enquiries", async () => {
      h.getAll.mockResolvedValue({ success: true, data: { enquiries: [A] } });
      render(<CompanyEnquiries />);
      await waitFor(() => expect(ids()).toEqual(["a"]));
    });

    it("treats a missing or non-array enquiries payload as empty", async () => {
      h.getAll.mockResolvedValue({ success: true });
      render(<CompanyEnquiries />);
      await waitFor(() => expect(captured.table.isLoading).toBe(false));
      expect(captured.table.enquiries).toEqual([]);
      expect(captured.table.emptyMessage).toBe(
        "No managed hiring enquiries have been submitted yet."
      );
    });
  });

  describe("stats cards", () => {
    it("computes total / today / month / year counts", async () => {
      await loadWith([A, B, C]);
      await waitFor(() => expect(captured.stats.stats[0].value).toBe(3));
      const byId = Object.fromEntries(captured.stats.stats.map((s) => [s.id, s.value]));
      expect(byId).toEqual({ total: 3, today: 1, month: 2, year: 3 });
    });

    it("shows the default stats error when the summary fails without a message", async () => {
      h.getAll.mockResolvedValue({ success: false });
      render(<CompanyEnquiries />);
      expect(
        await screen.findByText("Unable to load managed hiring enquiry summary.")
      ).toBeInTheDocument();
    });

    it("shows the server message when the summary fails", async () => {
      h.getAll.mockResolvedValue({ success: false, message: "Stats boom" });
      render(<CompanyEnquiries />);
      expect(await screen.findByText("Stats boom")).toBeInTheDocument();
    });

    it("shows the error message when the summary request throws", async () => {
      h.getAll.mockRejectedValue(new Error("Network down"));
      render(<CompanyEnquiries />);
      expect(await screen.findByText("Network down")).toBeInTheDocument();
    });

    it("falls back to the default message when the thrown error has none", async () => {
      h.getAll.mockRejectedValue({});
      render(<CompanyEnquiries />);
      expect(
        await screen.findByText("Unable to load managed hiring enquiry summary.")
      ).toBeInTheDocument();
    });
  });

  describe("fetch errors", () => {
    it("sets the server message when the list fails", async () => {
      h.getAll.mockResolvedValue({ success: false, message: "Boom" });
      render(<CompanyEnquiries />);
      await waitFor(() => expect(captured.table.error).toBe("Boom"));
      expect(captured.table.enquiries).toEqual([]);
      expect(captured.table.isLoading).toBe(false);
    });

    it("uses a default message when the list fails without one", async () => {
      h.getAll.mockResolvedValue({ success: false });
      render(<CompanyEnquiries />);
      await waitFor(() =>
        expect(captured.table.error).toBe("Unable to load managed hiring enquiries.")
      );
    });

    it("handles a thrown error with a message", async () => {
      h.getAll.mockRejectedValue(new Error("Network down"));
      render(<CompanyEnquiries />);
      await waitFor(() => expect(captured.table.error).toBe("Network down"));
    });

    it("handles a thrown error without a message", async () => {
      h.getAll.mockRejectedValue({});
      render(<CompanyEnquiries />);
      await waitFor(() =>
        expect(captured.table.error).toBe("Unable to load managed hiring enquiries.")
      );
    });

    it("onRetry refetches the list", async () => {
      h.getAll.mockResolvedValue({ success: false, message: "Boom" });
      render(<CompanyEnquiries />);
      await waitFor(() => expect(captured.table.error).toBe("Boom"));

      h.getAll.mockResolvedValue(ok([A]));
      await act(async () => {
        captured.table.onRetry();
      });
      await waitFor(() => expect(ids()).toEqual(["a"]));
      expect(captured.table.error).toBe("");
    });
  });

  describe("experienceRequired bucket filtering", () => {
    it("filters numeric and free-text experienceRequired values across experience buckets", async () => {
      const zero = raw("zero", { hiring: { experienceRequired: "0" } });
      const two = raw("two", { hiring: { experienceRequired: "2" } });
      const reactThree = raw("react3", { hiring: { experienceRequired: "3 years in React.js" } });
      const thirtyTwo = raw("thirtyTwo", { hiring: { experienceRequired: "32" } });
      await loadWith([zero, two, reactThree, thirtyTwo]);

      await setFilter("experience", "FRESHER");
      await waitFor(() => expect(ids()).toEqual(["zero"]));

      await setFilter("experience", "1-2_YEARS");
      await waitFor(() => expect(ids()).toEqual(["two"]));

      await setFilter("experience", "2-5_YEARS");
      await waitFor(() => expect(ids()).toEqual(["two", "react3"]));

      await setFilter("experience", "5_PLUS_YEARS");
      await waitFor(() => expect(ids()).toEqual(["thirtyTwo"]));
    });
  });

  describe("server-side filters (search & status)", () => {
    it("debounces the search and sends the trimmed term to the API", async () => {
      await loadWith();
      await setFilter("search", "  Acme ");
      expect(captured.filter.filters.search).toBe("  Acme ");

      await waitFor(() => expect(h.getAll).toHaveBeenCalledWith({ search: "Acme" }), {
        timeout: 2000,
      });
      expect(captured.table.emptyMessage).toBe(
        "No managed hiring enquiries match your current filters."
      );
    });

    it("sends the status filter to the API", async () => {
      await loadWith();
      await setFilter("status", "NEW");
      await waitFor(() => expect(h.getAll).toHaveBeenCalledWith({ status: "NEW" }));
    });
  });

  describe("client-side filters", () => {
    beforeEach(async () => {
      await loadWith([A, B, C]);
    });

    it("starts with no filters applied", () => {
      expect(ids()).toEqual(["a", "b", "c"]);
      expect(captured.table.emptyMessage).toBe(
        "No managed hiring enquiries have been submitted yet."
      );
    });

    it.each([
      ["hiringType", "INTERNSHIP", ["b"]],
      ["country", "USA", ["b"]],
      ["jobLocation", "ONSITE", ["b"]],
      ["experience", "ONE_TO_THREE", ["b"]],
      ["timeline", "ONE_MONTH", ["b"]],
    ])("filters by %s", async (field, value, expected) => {
      await setFilter(field, value);
      await waitFor(() => expect(ids()).toEqual(expected));
      expect(captured.table.totalCount).toBe(expected.length);
      expect(captured.table.emptyMessage).toBe(
        "No managed hiring enquiries match your current filters."
      );
    });

    it.each([
      ["2026-06-15", ["a"]], // ISO match
      ["15-06-2026", ["a"]], // display-format match
      ["2026-06-20", []], // valid format, no match
      ["1-2-2026", []], // first part not 4 digits
      ["foo", []], // not 3 parts
    ])("filters by enquiry date %s", async (value, expected) => {
      await setFilter("enquiryDate", value);
      await waitFor(() => expect(ids()).toEqual(expected));
    });

    it("filters by minimum openings (and drops rows with unknown openings)", async () => {
      await setFilter("minOpenings", "5+");
      await waitFor(() => expect(ids()).toEqual(["b"]));
    });

    it("ignores a non-numeric minimum openings value", async () => {
      await setFilter("minOpenings", "abc");
      await waitFor(() => expect(captured.filter.filters.minOpenings).toBe("abc"));
      expect(ids()).toEqual(["a", "b", "c"]);
    });

    it("handleResetFilters restores filters, page size and page", async () => {
      await setFilter("country", "USA");
      await act(async () => {
        captured.table.onRowsPerPageChange("10");
      });
      expect(captured.table.rowsPerPage).toBe(10);

      await act(async () => {
        captured.filter.onResetFilters();
      });
      expect(captured.filter.filters.country).toBe("All countries");
      expect(captured.table.rowsPerPage).toBe(5);
      expect(captured.table.currentPage).toBe(1);
      expect(ids()).toEqual(["a", "b", "c"]);
    });
  });

  describe("pagination", () => {
    const seven = ["1", "2", "3", "4", "5", "6", "7"].map((n) => raw(n));

    beforeEach(async () => {
      await loadWith(seven);
    });

    it("shows the first page with serial numbers", () => {
      expect(ids()).toEqual(["1", "2", "3", "4", "5"]);
      expect(captured.table.enquiries.map((e) => e.sNo)).toEqual([1, 2, 3, 4, 5]);
      expect(captured.table.totalPages).toBe(2);
      expect(captured.table.totalCount).toBe(7);
    });

    it("moves to page 2", async () => {
      await act(async () => captured.table.onPageChange(2));
      expect(ids()).toEqual(["6", "7"]);
      expect(captured.table.enquiries.map((e) => e.sNo)).toEqual([6, 7]);
      expect(captured.table.currentPage).toBe(2);
    });

    it("clamps an out-of-range page to the last page", async () => {
      await act(async () => captured.table.onPageChange(99));
      expect(captured.table.currentPage).toBe(2);
    });

    it("clamps a page below 1 to the first page", async () => {
      await act(async () => captured.table.onPageChange(0));
      expect(captured.table.currentPage).toBe(1);
    });

    it("changing rows per page updates size and returns to page 1", async () => {
      await act(async () => captured.table.onPageChange(2));
      await act(async () => captured.table.onRowsPerPageChange("10"));
      expect(captured.table.rowsPerPage).toBe(10);
      expect(captured.table.currentPage).toBe(1);
      expect(captured.table.totalPages).toBe(1);
      expect(ids()).toHaveLength(7);
    });

    it("changing a filter returns to page 1", async () => {
      await act(async () => captured.table.onPageChange(2));
      await setFilter("country", "India");
      expect(captured.table.currentPage).toBe(1);
    });
  });

  describe("view details modal", () => {
    beforeEach(async () => {
      await loadWith([A, B]);
    });

    const open = (enquiry) =>
      act(async () => {
        await captured.table.onViewDetails(enquiry);
      });

    it("opens the modal and loads fresh details", async () => {
      h.getById.mockResolvedValue({
        success: true,
        data: { data: raw("a", { company: { name: "Fresh Name" } }) },
      });
      await open(captured.table.enquiries[0]);

      expect(h.getById).toHaveBeenCalledWith("a");
      expect(captured.modal.isOpen).toBe(true);
      expect(captured.modal.enquiry.companyName).toBe("Fresh Name");
      expect(captured.modal.isLoading).toBe(false);
      expect(captured.modal.error).toBe("");
    });

    it("accepts a details payload without the extra data wrapper", async () => {
      h.getById.mockResolvedValue({
        success: true,
        data: raw("a", { company: { name: "Flat Payload" } }),
      });
      await open(captured.table.enquiries[0]);
      expect(captured.modal.enquiry.companyName).toBe("Flat Payload");
    });

    it("keeps the list item when the details payload is empty", async () => {
      h.getById.mockResolvedValue({ success: true });
      await open(captured.table.enquiries[0]);
      expect(captured.modal.enquiry.companyName).toBe("Co a");
      expect(captured.modal.error).toBe("");
    });

    it("shows the server message when loading fails", async () => {
      h.getById.mockResolvedValue({ success: false, message: "Denied" });
      await open(captured.table.enquiries[0]);
      expect(captured.modal.error).toBe("Denied");
    });

    it("shows a default message when loading fails without one", async () => {
      h.getById.mockResolvedValue({ success: false });
      await open(captured.table.enquiries[0]);
      expect(captured.modal.error).toBe("Unable to load managed hiring enquiry details.");
    });

    it("handles a thrown error with a message", async () => {
      h.getById.mockRejectedValue(new Error("Oops"));
      await open(captured.table.enquiries[0]);
      expect(captured.modal.error).toBe("Oops");
      expect(captured.modal.isLoading).toBe(false);
    });

    it("handles a thrown error without a message", async () => {
      h.getById.mockRejectedValue({});
      await open(captured.table.enquiries[0]);
      expect(captured.modal.error).toBe("Unable to load managed hiring enquiry details.");
    });

    it("does not call the API when the enquiry has no id", async () => {
      await open({ companyName: "No Id" });
      expect(h.getById).not.toHaveBeenCalled();
      expect(captured.modal.isOpen).toBe(true);
      expect(captured.modal.isLoading).toBe(false);
      expect(captured.modal.enquiry.companyName).toBe("No Id");
    });

    it("onRetry reloads the selected enquiry", async () => {
      h.getById.mockResolvedValueOnce({ success: false, message: "Denied" });
      await open(captured.table.enquiries[0]);
      expect(captured.modal.error).toBe("Denied");

      h.getById.mockResolvedValueOnce({ success: true, data: { data: raw("a") } });
      await act(async () => {
        captured.modal.onRetry();
      });
      await waitFor(() => expect(captured.modal.error).toBe(""));
      expect(h.getById).toHaveBeenCalledTimes(2);
    });

    it("onRetry does nothing when no enquiry is selected", async () => {
      await act(async () => {
        captured.modal.onRetry();
      });
      expect(h.getById).not.toHaveBeenCalled();
    });

    it("onClose closes the modal", async () => {
      h.getById.mockResolvedValue({ success: true });
      await open(captured.table.enquiries[0]);
      expect(captured.modal.isOpen).toBe(true);
      act(() => captured.modal.onClose());
      expect(captured.modal.isOpen).toBe(false);
    });
  });

  describe("status change", () => {
    beforeEach(async () => {
      await loadWith([A, B]);
    });

    const change = async (id, status) => {
      await act(async () => {
        captured.table.onStatusChange(id, status);
      });
      const confirmBtn = screen.queryByRole("button", { name: "Update Status" });
      if (confirmBtn) {
        await act(async () => {
          fireEvent.click(confirmBtn);
        });
      }
    };

    it.each([
      ["missing id", undefined, "CLOSED"],
      ["missing status", "a", undefined],
      ["unknown id", "zzz", "CLOSED"],
      ["unchanged status", "a", "NEW"],
    ])("does nothing for %s", async (_label, id, status) => {
      await change(id, status);
      expect(h.updateStatus).not.toHaveBeenCalled();
    });

    it("updates the row from the API response and shows a success toast", async () => {
      h.updateStatus.mockResolvedValue({
        success: true,
        data: { data: raw("a", { status: "CONTACTED" }) },
      });
      await change("a", "CONTACTED");

      expect(h.updateStatus).toHaveBeenCalledWith("a", "CONTACTED");
      expect(captured.table.enquiries[0]).toMatchObject({
        status: "CONTACTED",
        statusLabel: "Contacted",
      });
      expect(h.toast.success).toHaveBeenCalledWith("Enquiry status updated successfully");
      expect(captured.table.updatingStatusId).toBeNull();
    });

    it("keeps the optimistic update when the API returns no payload", async () => {
      h.updateStatus.mockResolvedValue({ success: true });
      await change("a", "CLOSED");
      expect(captured.table.enquiries[0]).toMatchObject({
        status: "CLOSED",
        statusLabel: "Closed",
      });
      expect(h.toast.success).toHaveBeenCalled();
    });

    it("compares ids as strings (numeric id from the table)", async () => {
      h.updateStatus.mockResolvedValue({ success: true });
      const numeric = raw("42");
      await act(async () => {
        h.getAll.mockResolvedValue(ok([numeric]));
        captured.table.onRetry();
      });
      await waitFor(() => expect(ids()).toEqual(["42"]));
      await change(42, "CLOSED");
      expect(captured.table.enquiries[0].status).toBe("CLOSED");
    });

    it("rolls back and shows the server error on failure", async () => {
      h.updateStatus.mockResolvedValue({ success: false, message: "Nope" });
      await change("a", "CLOSED");
      expect(h.toast.error).toHaveBeenCalledWith("Nope");
      expect(captured.table.enquiries[0].status).toBe("NEW");
      expect(captured.table.updatingStatusId).toBeNull();
    });

    it("uses a default error message when the API gives none", async () => {
      h.updateStatus.mockResolvedValue({ success: false });
      await change("a", "CLOSED");
      expect(h.toast.error).toHaveBeenCalledWith(
        "Unable to update managed hiring enquiry status."
      );
    });

    it("applies the change optimistically while the request is pending", async () => {
      let resolve;
      h.updateStatus.mockReturnValue(new Promise((r) => (resolve = r)));

      act(() => {
        captured.table.onStatusChange("a", "CLOSED");
      });
      act(() => {
        fireEvent.click(screen.getByRole("button", { name: "Update Status" }));
      });
      expect(captured.table.updatingStatusId).toBe("a");
      expect(captured.table.enquiries[0]).toMatchObject({
        status: "CLOSED",
        statusLabel: "Closed",
      });

      await act(async () => {
        resolve({ success: false, message: "Nope" });
      });
      expect(captured.table.enquiries[0].status).toBe("NEW");
    });

    it("keeps the open modal in sync on success", async () => {
      h.getById.mockResolvedValue({ success: true });
      await act(async () => {
        await captured.table.onViewDetails(captured.table.enquiries[0]);
      });
      h.updateStatus.mockResolvedValue({
        success: true,
        data: { data: raw("a", { status: "CONTACTED" }) },
      });
      await change("a", "CONTACTED");
      expect(captured.modal.enquiry.status).toBe("CONTACTED");
    });

    it("rolls back the open modal on failure", async () => {
      h.getById.mockResolvedValue({ success: true });
      await act(async () => {
        await captured.table.onViewDetails(captured.table.enquiries[0]);
      });
      h.updateStatus.mockResolvedValue({ success: false });
      await change("a", "CLOSED");
      expect(captured.modal.enquiry.status).toBe("NEW");
    });

    it("leaves a different open modal untouched", async () => {
      h.getById.mockResolvedValue({ success: true });
      await act(async () => {
        await captured.table.onViewDetails(captured.table.enquiries[1]); // "b"
      });

      h.updateStatus.mockResolvedValue({
        success: true,
        data: { data: raw("a", { status: "CONTACTED" }) },
      });
      await change("a", "CONTACTED");
      expect(captured.modal.enquiry.id).toBe("b");

      h.updateStatus.mockResolvedValue({ success: false });
      await change("a", "CLOSED");
      expect(captured.modal.enquiry.id).toBe("b");
    });

    it("refetches the list when a status filter is active", async () => {
      await setFilter("status", "NEW");
      await waitFor(() => expect(h.getAll).toHaveBeenCalledWith({ status: "NEW" }));

      h.getAll.mockClear();
      h.updateStatus.mockResolvedValue({ success: true });
      await change("a", "CLOSED");
      await waitFor(() => expect(h.getAll).toHaveBeenCalledWith({ status: "NEW" }));
      expect(captured.table.currentPage).toBe(1);
    });
  });

  describe("CSV export", () => {
    beforeEach(async () => {
      await loadWith([A, B, C]);
    });

    const exportCsv = async () => {
      await act(async () => {
        captured.table.onExportCSV();
      });
    };

    it("exports all enquiries with headers and rows", async () => {
      await exportCsv();
      await waitFor(() => expect(h.exportToCsv).toHaveBeenCalledTimes(1));

      const [filename, headers, rows] = h.exportToCsv.mock.calls[0];
      expect(filename).toBe("managed-hiring-enquiries-2026-06-15.csv");
      expect(headers).toHaveLength(22);
      expect(headers[11]).toBe("Hiring Model");
      expect(headers[19]).toBe("Pending Days");
      expect(rows).toHaveLength(3);
      expect(rows[0][0]).toBe(1);
      expect(rows[0][1]).toBe("Co a");
      expect(rows[0][11]).toBe("—");
      expect(rows[0][20]).toBe("New");
      expect(rows[0][21]).toBe("Notes");
      expect(h.toast.success).toHaveBeenCalledWith(
        "Managed hiring enquiries exported successfully"
      );
      await waitFor(() => expect(captured.table.isExporting).toBe(false));
    });

    it("preserves custom jobLocation values in CSV export", async () => {
      h.getAll.mockResolvedValueOnce(
        ok([raw("custom-loc", { hiring: { jobLocation: ["Pune/hybrid"] } })])
      );
      await exportCsv();
      await waitFor(() => expect(h.exportToCsv).toHaveBeenCalled());
      const exportedRow = h.exportToCsv.mock.calls[0][2][0];
      expect(exportedRow[15]).toBe("Pune/hybrid");
    });

    it("falls back to the raw status and empty notes", async () => {
      h.getAll.mockResolvedValueOnce(
        ok([raw("z", { status: "WEIRD", hiring: { jobDetails: undefined } })])
      );
      await exportCsv();
      await waitFor(() => expect(h.exportToCsv).toHaveBeenCalled());
      const row = h.exportToCsv.mock.calls[0][2][0];
      expect(row[20]).toBe("WEIRD");
      expect(row[21]).toBe("");
    });

    it("sends the active status filter to the API", async () => {
      await setFilter("status", "NEW");
      await waitFor(() => expect(h.getAll).toHaveBeenLastCalledWith({ status: "NEW" }));
      h.getAll.mockClear();
      await exportCsv();
      await waitFor(() => expect(h.exportToCsv).toHaveBeenCalled());
      expect(h.getAll).toHaveBeenCalledWith({ status: "NEW" });
    });

    it("applies client-side filters to the exported rows", async () => {
      await setFilter("country", "USA");
      await exportCsv();
      await waitFor(() => expect(h.exportToCsv).toHaveBeenCalled());
      expect(h.exportToCsv.mock.calls[0][2]).toHaveLength(1);
    });

    it("shows an error when nothing matches the filters", async () => {
      await setFilter("country", "Nowhere");
      await exportCsv();
      await waitFor(() =>
        expect(h.toast.error).toHaveBeenCalledWith("No enquiries available to export.")
      );
      expect(h.exportToCsv).not.toHaveBeenCalled();
    });

    it("shows the server message when the request fails", async () => {
      h.getAll.mockResolvedValueOnce({ success: false, message: "Export fail" });
      await exportCsv();
      await waitFor(() => expect(h.toast.error).toHaveBeenCalledWith("Export fail"));
      expect(h.exportToCsv).not.toHaveBeenCalled();
    });

    it("shows a default message when the request fails without one", async () => {
      h.getAll.mockResolvedValueOnce({ success: false });
      await exportCsv();
      await waitFor(() =>
        expect(h.toast.error).toHaveBeenCalledWith(
          "Unable to load managed hiring enquiries for export."
        )
      );
    });

    it("handles a thrown error with a message", async () => {
      h.getAll.mockRejectedValueOnce(new Error("Kaboom"));
      await exportCsv();
      await waitFor(() => expect(h.toast.error).toHaveBeenCalledWith("Kaboom"));
      await waitFor(() => expect(captured.table.isExporting).toBe(false));
    });

    it("handles a thrown error without a message", async () => {
      h.getAll.mockRejectedValueOnce({});
      await exportCsv();
      await waitFor(() =>
        expect(h.toast.error).toHaveBeenCalledWith(
          "Unable to export managed hiring enquiries."
        )
      );
    });

    it("sets isExporting while the request is running", async () => {
      let resolve;
      h.getAll.mockReturnValueOnce(new Promise((r) => (resolve = r)));
      await exportCsv();
      expect(captured.table.isExporting).toBe(true);

      await act(async () => {
        resolve(ok([A]));
      });
      await waitFor(() => expect(captured.table.isExporting).toBe(false));
    });
  });

  describe("polling & visibility refresh", () => {
    const flush = (ms = 50) =>
      act(async () => {
        await vi.advanceTimersByTimeAsync(ms);
      });

    beforeEach(async () => {
      vi.useRealTimers();
      vi.useFakeTimers({ shouldAdvanceTime: true });
      vi.setSystemTime(new Date(2026, 5, 15, 12, 0, 0));
      h.getAll.mockResolvedValue(ok([A]));
      render(<CompanyEnquiries />);
      await flush();
      h.getAll.mockClear();
    });

    it("refreshes the list and stats every 10 seconds", async () => {
      await flush(10000);
      expect(h.getAll).toHaveBeenCalledTimes(2);
    });

    it("skips a refresh while one is still in flight", async () => {
      h.getAll.mockImplementation(() => new Promise(() => {}));
      await flush(10000);
      expect(h.getAll).toHaveBeenCalledTimes(2);
      await flush(10000);
      expect(h.getAll).toHaveBeenCalledTimes(2);
    });

    it("skips refreshes while the tab is hidden", async () => {
      visibility = "hidden";
      await flush(10000);
      expect(h.getAll).not.toHaveBeenCalled();
    });

    it("refreshes when the tab becomes visible again", async () => {
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await flush(10);
      expect(h.getAll).toHaveBeenCalledTimes(2);
    });

    it("ignores visibilitychange while hidden", async () => {
      visibility = "hidden";
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await flush(10);
      expect(h.getAll).not.toHaveBeenCalled();
    });

    it("skips refreshes while a status update is running", async () => {
      h.updateStatus.mockReturnValue(new Promise(() => {}));
      act(() => {
        captured.table.onStatusChange("a", "CLOSED");
      });
      act(() => {
        fireEvent.click(screen.getByRole("button", { name: "Update Status" }));
      });
      expect(captured.table.updatingStatusId).toBe("a");

      await flush(10000);
      expect(h.getAll).not.toHaveBeenCalled();
    });

    it("keeps existing data and shows no list error when a silent refresh fails", async () => {
      h.getAll.mockResolvedValue({ success: false, message: "Silent fail" });
      await flush(10000);
      expect(ids()).toEqual(["a"]);
      expect(captured.table.error).toBe("");

      h.getAll.mockRejectedValue(new Error("Silent throw"));
      await flush(10000);
      expect(ids()).toEqual(["a"]);
      expect(captured.table.error).toBe("");
    });

    it("picks up new data from a silent refresh", async () => {
      h.getAll.mockResolvedValue(ok([A, B]));
      await flush(10000);
      expect(ids()).toEqual(["a", "b"]);
    });

    it("stops polling after unmount", async () => {
      cleanup();
      await flush(10000);
      expect(h.getAll).not.toHaveBeenCalled();
    });
  });
});

// RTL auto-cleans between tests; this lets the last test unmount explicitly.
import { cleanup } from "@testing-library/react";