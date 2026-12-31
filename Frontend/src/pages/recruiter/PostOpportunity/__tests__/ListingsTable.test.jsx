import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import ListingsTable from "../ListingsTable";

const navigate = vi.fn();
vi.mock("react-router-dom", () => ({
  useNavigate: () => navigate,
  useLocation: () => ({ pathname: "/recruiter/jobs" }),
}));

vi.mock("../../../../components/Common_ui/Loader/Loader", () => ({
  default: () => <div data-testid="loader" />,
}));

vi.mock("../../../../components/admin/common/CommonPagination", () => ({
  default: ({ currentPage, onPageChange }) => (
    <button type="button" onClick={() => onPageChange(currentPage + 1)}>
      next-page
    </button>
  ),
}));

vi.mock("../../Dashboard/component/ConfirmationModal", () => ({
  default: ({ isOpen, type, itemName, onConfirm, onClose }) =>
    isOpen ? (
      <div data-testid="confirm-modal">
        <span>{`${type}:${itemName}`}</span>
        <button type="button" onClick={onConfirm}>
          confirm
        </button>
        <button type="button" onClick={onClose}>
          cancel
        </button>
      </div>
    ) : null,
}));

const jobRow = {
  id: "job1",
  jobId: "HSPJ101",
  jobTitle: "Backend Developer",
  openings: 5,
  department: "Engineering",
  location: "Pune",
  mode: "REMOTE",
  applicationsCount: 3,
  status: "Active",
  rawStatus: "PUBLISHED",
  isInternship: false,
  views: 10,
  datePosted: "2026-05-01",
  applicationDeadline: "2026-06-15",
  rawJob: { _id: "job1", jobId: "HSPJ101", status: "PUBLISHED" },
};

const internshipRow = {
  id: "int1",
  internshipId: "HSPI202",
  jobTitle: "Design Intern",
  openings: null,
  department: "Design",
  location: "Delhi",
  mode: "HYBRID",
  applicationsCount: 0,
  status: "Closed",
  rawStatus: "EXPIRED",
  isInternship: true,
  views: 0,
  datePosted: "2026-04-01",
  rawJob: { _id: "int1", internshipId: "HSPI202", status: "EXPIRED" },
};

const inTable = () => within(screen.getByRole("table"));

const renderTable = (props = {}) =>
  render(<ListingsTable listings={[jobRow, internshipRow]} {...props} />);

describe("ListingsTable", () => {
  beforeEach(() => vi.clearAllMocks());

  describe("A. Rendering", () => {
    it("shows a loader while loading", () => {
      renderTable({ loading: true });
      expect(screen.getByTestId("loader")).toBeDefined();
    });

    it("shows the listing rows with JOB ID column right after S.NO. for both jobs and internships", () => {
      renderTable({
        listings: [
          jobRow,
          internshipRow,
          { ...jobRow, id: "missing-id", jobId: null, jobTitle: "Legacy Draft", rawJob: { _id: "missing-id", status: "DRAFT" } },
        ],
      });
      const headers = inTable().getAllByRole("columnheader").map((th) => th.textContent.trim());
      expect(headers.slice(0, 4)).toEqual(["S.NO.", "JOB ID", "POSITION", "TYPE"]);

      const rows = inTable().getAllByRole("row").slice(1);
      expect(within(rows[0]).getAllByRole("cell")[1]).toHaveTextContent("HSPJ101");
      expect(within(rows[1]).getAllByRole("cell")[1]).toHaveTextContent("HSPI202");
      expect(within(rows[2]).getAllByRole("cell")[1]).toHaveTextContent("—");

      expect(inTable().getByText("Backend Developer")).toBeDefined();
      expect(inTable().getByText("Design Intern")).toBeDefined();
      expect(screen.getByText("My Jobs & Internships")).toBeDefined();
    });

    it("shows real openings and a dash when openings are missing", () => {
      renderTable();
      expect(screen.getByText("5 Openings")).toBeDefined();
      expect(screen.getByText("Openings: —")).toBeDefined();
    });

    it("uses the singular for one opening", () => {
      renderTable({ listings: [{ ...jobRow, openings: 1 }] });
      expect(screen.getByText("1 Opening")).toBeDefined();
    });

    it("shows the application count for each row", () => {
      renderTable();
      expect(screen.getByText("3")).toBeDefined();
    });

    it("shows posted date and application deadline in DD/MM/YYYY format", () => {
      renderTable();
      expect(inTable().getByText("POSTED ON")).toBeDefined();
      expect(inTable().getByText("DEADLINE")).toBeDefined();
      expect(inTable().getByText("REMAINING DAYS")).toBeDefined();
      expect(inTable().getByText("01/05/2026")).toBeDefined();
      expect(inTable().getByText("15/06/2026")).toBeDefined();
      expect(inTable().getByText("01/04/2026")).toBeDefined();
      expect(inTable().getAllByText("—").length).toBeGreaterThanOrEqual(1);
    });
  });

  describe("B. Opening the applications of a listing", () => {
    it("goes to the Applications page from the Applications button", () => {
      renderTable({ listings: [jobRow] });
      fireEvent.click(screen.getByText("Applications"));
      expect(navigate).toHaveBeenCalledWith("/recruiter/applications?jobId=job1");
    });

    it("goes to the Applications page from the application count", () => {
      renderTable({ listings: [jobRow] });
      fireEvent.click(screen.getByText("3"));
      expect(navigate).toHaveBeenCalledWith("/recruiter/applications?jobId=job1");
    });

    it("goes to the Applications page from the position title", () => {
      renderTable({ listings: [jobRow] });
      fireEvent.click(inTable().getByText("Backend Developer"));
      expect(navigate).toHaveBeenCalledWith("/recruiter/applications?jobId=job1");
    });

    it("falls back to _id when id is missing", () => {
      renderTable({ listings: [{ ...jobRow, id: undefined, _id: "alt9" }] });
      fireEvent.click(screen.getByText("Applications"));
      expect(navigate).toHaveBeenCalledWith("/recruiter/applications?jobId=alt9");
    });

    it("works for internships too", () => {
      renderTable({ listings: [internshipRow] });
      fireEvent.click(screen.getByText("Applications"));
      expect(navigate).toHaveBeenCalledWith("/recruiter/applications?jobId=int1");
    });
  });

  describe("C. View details", () => {
    it("opens the job details page", () => {
      renderTable({ listings: [jobRow] });
      fireEvent.click(screen.getByTitle("View details"));
      expect(navigate.mock.calls[0][0]).toBe("/recruiter/jobs/details");
    });

    it("opens the internship details page", () => {
      renderTable({ listings: [internshipRow] });
      fireEvent.click(screen.getByTitle("View details"));
      expect(navigate.mock.calls[0][0]).toBe("/recruiter/internships/details");
    });
  });

  describe("D. Filtering", () => {
    it("filters by the search box", () => {
      renderTable();
      fireEvent.change(screen.getByPlaceholderText("Search job or internship..."), {
        target: { value: "design" },
      });
      expect(inTable().queryByText("Backend Developer")).toBeNull();
      expect(inTable().getByText("Design Intern")).toBeDefined();
    });

    it("filters with the Jobs stat card", () => {
      renderTable();
      fireEvent.click(screen.getByRole("button", { name: /^Jobs/ }));
      expect(inTable().getByText("Backend Developer")).toBeDefined();
      expect(inTable().queryByText("Design Intern")).toBeNull();
    });

    it("filters with the Internships stat card", () => {
      renderTable();
      fireEvent.click(screen.getByRole("button", { name: /^Internships/ }));
      expect(inTable().queryByText("Backend Developer")).toBeNull();
      expect(inTable().getByText("Design Intern")).toBeDefined();
    });
  });

  describe("E. Pagination", () => {
    it("reports page changes to the parent", () => {
      const onPageChange = vi.fn();
      renderTable({ currentPage: 1, totalPages: 3, onPageChange });
      fireEvent.click(screen.getByText("next-page"));
      expect(onPageChange).toHaveBeenCalledWith(2);
    });
  });

  describe("F. Row actions", () => {
    const openMenu = () => {
      fireEvent.click(screen.getByLabelText("More options"));
    };

    it("closes an active listing after confirmation", () => {
      const onToggleCloseJob = vi.fn();
      renderTable({ listings: [jobRow], onToggleCloseJob });
      openMenu();
      fireEvent.click(screen.getByText("Close"));
      const modal = screen.getByTestId("confirm-modal");
      expect(within(modal).getByText("close:Backend Developer")).toBeDefined();
      fireEvent.click(within(modal).getByText("confirm"));
      expect(onToggleCloseJob).toHaveBeenCalledWith("job1", false, "Active");
    });

    it("deletes a listing after confirmation", () => {
      const onDeleteJob = vi.fn();
      renderTable({ listings: [jobRow], onDeleteJob });
      openMenu();
      fireEvent.click(screen.getByText("Delete"));
      fireEvent.click(screen.getByText("confirm"));
      expect(onDeleteJob).toHaveBeenCalledWith("job1", false);
    });

    it("can cancel the confirmation", () => {
      const onDeleteJob = vi.fn();
      renderTable({ listings: [jobRow], onDeleteJob });
      openMenu();
      fireEvent.click(screen.getByText("Delete"));
      fireEvent.click(screen.getByText("cancel"));
      expect(screen.queryByTestId("confirm-modal")).toBeNull();
      expect(onDeleteJob).not.toHaveBeenCalled();
    });

    it("does not offer Close for a closed listing", () => {
      renderTable({ listings: [internshipRow] });
      openMenu();
      expect(screen.queryByText("Close")).toBeNull();
    });
  });

  describe("G. Editing", () => {
    const draftJob = { ...jobRow, id: "d1", status: "Draft", rawStatus: "DRAFT", rawJob: { _id: "d1", status: "DRAFT" } };
    const draftIntern = {
      ...internshipRow,
      id: "d2",
      status: "Draft",
      rawStatus: "DRAFT",
      rawJob: { _id: "d2", status: "DRAFT", stipend: 5000 },
    };

    it("edits a draft job", () => {
      renderTable({ listings: [draftJob] });
      fireEvent.click(screen.getByLabelText("More options"));
      fireEvent.click(screen.getByText("Edit"));
      fireEvent.click(screen.getByText("confirm"));
      expect(navigate).toHaveBeenCalledWith("/recruiter/post-job", {
        state: { editItem: draftJob.rawJob },
      });
    });

    it("edits a draft internship", () => {
      renderTable({ listings: [draftIntern] });
      fireEvent.click(screen.getByLabelText("More options"));
      fireEvent.click(screen.getByText("Edit"));
      fireEvent.click(screen.getByText("confirm"));
      expect(navigate).toHaveBeenCalledWith("/recruiter/post-internship", {
        state: { editItem: draftIntern.rawJob },
      });
    });

    it("does not offer Edit for active listings", () => {
      renderTable({ listings: [jobRow] });
      fireEvent.click(screen.getByLabelText("More options"));
      expect(screen.queryByText("Edit")).toBeNull();
    });

    it("toggles the menu and closes it on an outside click", () => {
      renderTable({ listings: [jobRow] });
      const button = screen.getByLabelText("More options");
      fireEvent.click(button);
      expect(screen.queryByText("Delete")).not.toBeNull();
      fireEvent.mouseDown(document.body);
      expect(screen.queryByText("Delete")).toBeNull();
      fireEvent.click(button);
      fireEvent.click(button);
      expect(screen.queryByText("Delete")).toBeNull();
    });
  });

  describe("H. Controls", () => {
    it("shows an empty state", () => {
      renderTable({ listings: [] });
      expect(screen.getByText("No posted opportunities found.")).toBeDefined();
    });

    it("opens the post job page", () => {
      renderTable();
      fireEvent.click(screen.getByText("Post Job / Internship"));
      expect(navigate).toHaveBeenCalledWith("/recruiter/post-job");
    });

    it("filters with the Active and Closed stat cards", () => {
      renderTable();
      fireEvent.click(screen.getAllByRole("button", { name: /^Active/ })[0]);
      expect(inTable().queryByText("Design Intern")).toBeNull();
      fireEvent.click(screen.getAllByRole("button", { name: /^Closed/ })[0]);
      expect(inTable().queryByText("Backend Developer")).toBeNull();
      expect(inTable().getByText("Design Intern")).toBeDefined();
    });

    it("renders All Opportunities (3 options) and All Status (8 options) in one horizontal row and notifies parent handlers independently", () => {
      const onStatusChange = vi.fn();
      const onOpportunityTypeChange = vi.fn();
      renderTable({ onStatusChange, onOpportunityTypeChange });

      const typeSelect = screen.getByLabelText("Filter by opportunity type");
      const statusSelect = screen.getByLabelText("Filter by status");
      const positionSelect = screen.getByLabelText("Filter by position");
      const searchInput = screen.getByPlaceholderText("Search job or internship...");

      // All four controls share the same horizontal filter bar container
      const dropdownGroup = typeSelect.closest("div")?.parentElement;
      const filterRow = dropdownGroup?.parentElement;
      expect(filterRow).toContainElement(searchInput);
      expect(filterRow).toContainElement(positionSelect);
      expect(filterRow).toContainElement(typeSelect);
      expect(filterRow).toContainElement(statusSelect);
      expect(filterRow.className).toContain("md:flex-row");

      const typeLabels = within(typeSelect)
        .getAllByRole("option")
        .map((opt) => opt.textContent);
      expect(typeLabels).toEqual(["All Opportunities", "Jobs", "Internships"]);

      const statusLabels = within(statusSelect)
        .getAllByRole("option")
        .map((opt) => opt.textContent);
      expect(statusLabels).toEqual([
        "All Status",
        "Active",
        "Closed",
        "Draft",
        "Deleted",
        "Deleted by Admin",
        "Rejected",
        "Recheck",
      ]);

      fireEvent.change(typeSelect, { target: { value: "Internships" } });
      expect(onOpportunityTypeChange).toHaveBeenCalledWith("Internships");
      expect(onStatusChange).not.toHaveBeenCalled();

      fireEvent.change(statusSelect, { target: { value: "Rejected" } });
      expect(onStatusChange).toHaveBeenCalledWith("Rejected");
      expect(inTable().queryByText("Backend Developer")).toBeNull();
    });

    it("filters all 8 statuses (including separate Deleted and Deleted by Admin) and all 3 opportunity types independently and together", () => {
      const extraRows = [
        jobRow, // Backend Developer, Job, Active (PUBLISHED)
        internshipRow, // Design Intern, Internship, Closed (EXPIRED)
        { ...jobRow, id: "d1", jobId: "HSPJ102", jobTitle: "Draft Engineer", status: "Draft", rawStatus: "DRAFT" },
        { ...internshipRow, id: "d2", internshipId: "HSPI203", jobTitle: "Draft Intern", status: "Draft", rawStatus: "DRAFT" },
        { ...jobRow, id: "del1", jobId: "HSPJ103", jobTitle: "Deleted Engineer", status: "Deleted", rawStatus: "DELETED", isDeletedByAdmin: false },
        { ...internshipRow, id: "del2", internshipId: "HSPI204", jobTitle: "Admin Deleted Intern", status: "Deleted by Admin", rawStatus: "DELETED", isDeletedByAdmin: true },
        { ...jobRow, id: "rec1", jobId: "HSPJ104", jobTitle: "Recheck Backend", status: "Recheck", rawStatus: "RECHECK" },
        { ...internshipRow, id: "rec2", internshipId: "HSPI205", jobTitle: "Recheck UX Intern", status: "Recheck", rawStatus: "RECHECK" },
        { ...jobRow, id: "rej1", jobId: "HSPJ105", jobTitle: "Rejected QA Role", status: "Rejected", rawStatus: "REJECTED" },
        { ...internshipRow, id: "rej2", internshipId: "HSPI206", jobTitle: "Rejected ML Intern", status: "Rejected", rawStatus: "REJECTED" },
      ];
      renderTable({ listings: extraRows });

      const typeSelect = screen.getByLabelText("Filter by opportunity type");
      const statusSelect = screen.getByLabelText("Filter by status");
      const positionSelect = screen.getByLabelText("Filter by position");
      const searchInput = screen.getByPlaceholderText("Search job or internship...");

      // 1. Opportunity Type: Jobs vs Internships
      fireEvent.change(typeSelect, { target: { value: "Jobs" } });
      expect(inTable().getByText("Backend Developer")).toBeDefined();
      expect(inTable().queryByText("Design Intern")).toBeNull();

      // 2. Combined Jobs + Recheck
      fireEvent.change(statusSelect, { target: { value: "Recheck" } });
      expect(inTable().getByText("Recheck Backend")).toBeDefined();
      expect(inTable().queryByText("Recheck UX Intern")).toBeNull();
      expect(inTable().queryByText("Backend Developer")).toBeNull();

      // 3. Resetting All Opportunities preserves Recheck status
      fireEvent.change(typeSelect, { target: { value: "All" } });
      expect(statusSelect.value).toBe("Recheck");
      expect(inTable().getByText("Recheck Backend")).toBeDefined();
      expect(inTable().getByText("Recheck UX Intern")).toBeDefined();

      // 4. Separate Deleted vs Deleted by Admin filters
      fireEvent.change(statusSelect, { target: { value: "Deleted" } });
      expect(inTable().getByText("Deleted Engineer")).toBeDefined();
      expect(inTable().queryByText("Admin Deleted Intern")).toBeNull();
      expect(inTable().queryByText("Backend Developer")).toBeNull();

      fireEvent.change(statusSelect, { target: { value: "Deleted by Admin" } });
      expect(inTable().getByText("Admin Deleted Intern")).toBeDefined();
      expect(inTable().queryByText("Deleted Engineer")).toBeNull();
      expect(inTable().queryByText("Backend Developer")).toBeNull();

      // 5. Draft & Rejected
      fireEvent.change(statusSelect, { target: { value: "Draft" } });
      expect(inTable().getByText("Draft Engineer")).toBeDefined();
      expect(inTable().getByText("Draft Intern")).toBeDefined();
      expect(inTable().queryByText("Backend Developer")).toBeNull();

      fireEvent.change(statusSelect, { target: { value: "Rejected" } });
      expect(inTable().getByText("Rejected QA Role")).toBeDefined();
      expect(inTable().getByText("Rejected ML Intern")).toBeDefined();

      // 6. Combined Internships + Rejected + Search + Position
      fireEvent.change(typeSelect, { target: { value: "Internships" } });
      expect(inTable().queryByText("Rejected QA Role")).toBeNull();
      expect(inTable().getByText("Rejected ML Intern")).toBeDefined();

      fireEvent.change(searchInput, { target: { value: "ML" } });
      expect(inTable().getByText("Rejected ML Intern")).toBeDefined();

      // Empty state when combined filters match nothing
      fireEvent.change(positionSelect, { target: { value: "Backend Developer" } });
      expect(screen.getByText("No posted opportunities found.")).toBeDefined();

      // Clear search & position; resetting All Status preserves Internships
      fireEvent.change(positionSelect, { target: { value: "All" } });
      fireEvent.change(searchInput, { target: { value: "" } });
      fireEvent.change(statusSelect, { target: { value: "All" } });
      expect(typeSelect.value).toBe("Internships");
      expect(inTable().getByText("Design Intern")).toBeDefined();
      expect(inTable().getByText("Rejected ML Intern")).toBeDefined();
      expect(inTable().queryByText("Backend Developer")).toBeNull();
    });

    it("hides Delete action for Deleted and Deleted by Admin opportunities", () => {
      renderTable({
        listings: [
          { ...jobRow, id: "del1", jobTitle: "Recruiter Deleted Role", status: "Deleted", rawStatus: "DELETED", isDeletedByAdmin: false },
          { ...jobRow, id: "del2", jobTitle: "Admin Deleted Role", status: "Deleted by Admin", rawStatus: "DELETED", isDeletedByAdmin: true },
        ],
      });
      expect(screen.queryByLabelText("More options")).toBeNull();
      expect(screen.queryByText("Delete")).toBeNull();
    });

    it("filters by position", () => {
      renderTable();
      fireEvent.change(screen.getByDisplayValue("All Positions"), {
        target: { value: "Design Intern" },
      });
      expect(inTable().queryByText("Backend Developer")).toBeNull();
      expect(inTable().getByText("Design Intern")).toBeDefined();
    });

    it("lets the parent control the position filter", () => {
      const onPositionChange = vi.fn();
      renderTable({
        position: "All",
        onPositionChange,
        positionOptions: ["Backend Developer"],
      });
      fireEvent.change(screen.getByDisplayValue("All Positions"), {
        target: { value: "Backend Developer" },
      });
      expect(onPositionChange).toHaveBeenCalledWith("Backend Developer");
    });

    it("pages locally when the parent does not", () => {
      const many = Array.from({ length: 12 }, (_, i) => ({
        ...jobRow,
        id: "j" + i,
        jobTitle: "Role " + String(i).padStart(2, "0"),
      }));
      renderTable({ listings: many });
      expect(inTable().queryByText("Role 11")).toBeNull();
      fireEvent.click(screen.getByText("next-page"));
      expect(inTable().getByText("Role 11")).toBeDefined();
    });
  });
});
