import React from "react";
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
  rawJob: { _id: "job1", status: "PUBLISHED" },
};

const internshipRow = {
  id: "int1",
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
  rawJob: { _id: "int1", status: "EXPIRED" },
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

    it("shows the listing rows", () => {
      renderTable();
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
      fireEvent.click(screen.getByText("Jobs").closest("button"));
      expect(inTable().getByText("Backend Developer")).toBeDefined();
      expect(inTable().queryByText("Design Intern")).toBeNull();
    });

    it("filters with the Internships stat card", () => {
      renderTable();
      fireEvent.click(screen.getByText("Internships").closest("button"));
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

    it("filters with the dropdown and tells the parent", () => {
      const onStatusChange = vi.fn();
      renderTable({ onStatusChange });
      fireEvent.click(screen.getByText("All Opportunities"));
      fireEvent.click(screen.getByText("Internships", { selector: "button" }));
      expect(onStatusChange).toHaveBeenCalledWith("Internships");
      expect(inTable().queryByText("Backend Developer")).toBeNull();
    });

    it("renders all 8 dropdown options and filters Draft, Deleted, and Deleted by Admin", () => {
      const extraRows = [
        jobRow,
        internshipRow,
        { ...jobRow, id: "d1", jobTitle: "Draft Role", status: "Draft", rawStatus: "DRAFT" },
        { ...jobRow, id: "del1", jobTitle: "Recruiter Deleted Role", status: "Deleted", rawStatus: "DELETED", isDeletedByAdmin: false },
        { ...jobRow, id: "del2", jobTitle: "Admin Deleted Role", status: "Deleted by Admin", rawStatus: "DELETED", isDeletedByAdmin: true },
      ];
      renderTable({ listings: extraRows });

      fireEvent.click(screen.getByText("All Opportunities"));
      for (const label of ["All Opportunities", "Jobs", "Internships", "Active", "Closed", "Draft", "Deleted", "Deleted by Admin"]) {
        expect(screen.getAllByText(label, { selector: "button" }).length).toBeGreaterThanOrEqual(1);
      }

      fireEvent.click(screen.getByText("Deleted by Admin", { selector: "button" }));
      expect(inTable().getByText("Admin Deleted Role")).toBeDefined();
      expect(inTable().queryByText("Recruiter Deleted Role")).toBeNull();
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
