import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import PostOpportunity from "../PostOpportunity";
import {
  getRecruiterPostedJobs,
  updateJob,
  deleteJob,
} from "../../../../services/recuriter/recruiter-job";
import {
  getRecruiterPostedInternships,
  updateInternship,
  deleteInternship,
} from "../../../../services/recuriter/recruiter-internship";
import toast from "react-hot-toast";

vi.mock("../../../../services/recuriter/recruiter-job", () => ({
  getRecruiterPostedJobs: vi.fn(),
  updateJob: vi.fn(),
  deleteJob: vi.fn(),
}));

vi.mock("../../../../services/recuriter/recruiter-internship", () => ({
  getRecruiterPostedInternships: vi.fn(),
  updateInternship: vi.fn(),
  deleteInternship: vi.fn(),
}));

vi.mock("react-hot-toast", () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));

// Capture the props the page gives to the table instead of rendering it.
let tableProps;
vi.mock("../ListingsTable", () => ({
  default: (props) => {
    tableProps = props;
    return <div data-testid="listings-table" />;
  },
}));

const ok = (data) => ({ success: true, data });

const job = (overrides = {}) => ({
  _id: "job1",
  title: "Backend Developer",
  status: "PUBLISHED",
  workMode: "REMOTE",
  location: { city: "Pune", state: "MH" },
  numberOfOpenings: 5,
  applicationCount: 7,
  views: 12,
  createdAt: "2026-05-01T00:00:00.000Z",
  ...overrides,
});

const internship = (overrides = {}) => ({
  _id: "int1",
  title: "Design Intern",
  status: "UNDER_REVIEW",
  numberOfOpenings: 2,
  applicationCount: 3,
  department: "Design",
  location: "Delhi",
  ...overrides,
});

const renderPage = async (props = {}) => {
  await act(async () => {
    render(
      <MemoryRouter>
        <PostOpportunity {...props} />
      </MemoryRouter>
    );
  });
  await waitFor(() => expect(tableProps.loading).toBe(false));
};

describe("PostOpportunity (recruiter listings)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tableProps = undefined;
    getRecruiterPostedJobs.mockResolvedValue(
      ok({ data: { jobs: [job()], pagination: { totalJobs: 1, totalPages: 1 } } })
    );
    getRecruiterPostedInternships.mockResolvedValue(
      ok({ data: { internships: [internship()], pagination: { totalInternships: 1, totalPages: 1 } } })
    );
  });

  describe("A. Data mapping", () => {
    it("uses real openings and application counts", async () => {
      await renderPage();
      const row = tableProps.listings.find((l) => !l.isInternship);
      expect(row.openings).toBe(5);
      expect(row.applicationsCount).toBe(7);
      expect(row.views).toBe(12);
      expect(row.location).toBe("Pune, MH");
      expect(row.status).toBe("Active");
      expect(row.datePosted).toBe("2026-05-01");
    });

    it("maps internships and their review status", async () => {
      await renderPage();
      const row = tableProps.listings.find((l) => l.isInternship);
      expect(row.jobTitle).toBe("Design Intern");
      expect(row.applicationsCount).toBe(3);
      expect(row.status).toBe("Under Review");
      expect(row.department).toBe("Design");
    });

    it("does not invent values when the API leaves fields out", async () => {
      getRecruiterPostedJobs.mockResolvedValue(
        ok({ data: { jobs: [{ _id: "bare", status: "DRAFT" }] } })
      );
      await renderPage({ listType: "jobs" });
      const row = tableProps.listings[0];
      expect(row.openings).toBeNull();
      expect(row.applicationsCount).toBe(0);
      expect(row.location).toBe("—");
      expect(row.department).toBe("—");
      expect(row.datePosted).toBe("N/A");
      expect(row.jobTitle).toBe("Untitled Opportunity");
      expect(row.status).toBe("Draft");
    });

    it("shows past-deadline listings as Closed", async () => {
      getRecruiterPostedJobs.mockResolvedValue(
        ok({ data: { jobs: [job({ applicationDeadline: "2020-01-01" })] } })
      );
      await renderPage({ listType: "jobs" });
      expect(tableProps.listings[0].status).toBe("Closed");
    });

    it("maps the Rejected status", async () => {
      getRecruiterPostedJobs.mockResolvedValue(
        ok({ data: { jobs: [job({ status: "REJECTED" })] } })
      );
      await renderPage({ listType: "jobs" });
      expect(tableProps.listings[0].status).toBe("Rejected");
    });

    it("maps DELETED records by recruiter vs admin without showing Active", async () => {
      getRecruiterPostedJobs.mockResolvedValue(
        ok({
          data: {
            jobs: [
              job({ _id: "del-rec", status: "DELETED", deletedBy: { role: "recruiter" } }),
              job({
                _id: "del-adm",
                status: "DELETED",
                deletedBy: { role: "admin" },
                deletionReason: "Policy violation",
              }),
            ],
          },
        })
      );
      await renderPage({ listType: "jobs" });
      expect(tableProps.listings[0].status).toBe("Deleted");
      expect(tableProps.listings[0].isDeletedByAdmin).toBe(false);
      expect(tableProps.listings[1].status).toBe("Deleted by Admin");
      expect(tableProps.listings[1].isDeletedByAdmin).toBe(true);
      expect(tableProps.listings[1].deletionReason).toBe("Policy violation");
    });

    it("reads a plain array response", async () => {
      getRecruiterPostedJobs.mockResolvedValue(ok([job()]));
      await renderPage({ listType: "jobs" });
      expect(tableProps.listings).toHaveLength(1);
    });
  });

  describe("B. Fetching", () => {
    it("loads only jobs for the jobs list", async () => {
      await renderPage({ listType: "jobs" });
      expect(getRecruiterPostedJobs).toHaveBeenCalledWith({ page: 1, limit: 50 });
      expect(getRecruiterPostedInternships).not.toHaveBeenCalled();
    });

    it("loads only internships for the internships list", async () => {
      await renderPage({ listType: "internships" });
      expect(getRecruiterPostedInternships).toHaveBeenCalled();
      expect(getRecruiterPostedJobs).not.toHaveBeenCalled();
      expect(tableProps.newOpportunityPath).toBe("/recruiter/post-internship");
    });

    it("combines both lists and totals them", async () => {
      await renderPage();
      expect(tableProps.listings).toHaveLength(2);
      expect(tableProps.totalListings).toBe(2);
      expect(tableProps.newOpportunityPath).toBe("/recruiter/post-job");
    });

    it("sends a mapped status filter to the API", async () => {
      await renderPage();
      await act(async () => {
        tableProps.onStatusChange("Under Review");
      });
      await waitFor(() =>
        expect(getRecruiterPostedJobs).toHaveBeenLastCalledWith({
          page: 1,
          limit: 50,
          status: "UNDER_REVIEW",
        })
      );
    });

    it("maps all 8 dropdown filters to the right backend API queries", async () => {
      await renderPage();

      await act(async () => { tableProps.onStatusChange("Active"); });
      await waitFor(() =>
        expect(getRecruiterPostedJobs).toHaveBeenLastCalledWith({ page: 1, limit: 50, status: "PUBLISHED" })
      );

      await act(async () => { tableProps.onStatusChange("Closed"); });
      await waitFor(() =>
        expect(getRecruiterPostedJobs).toHaveBeenLastCalledWith({ page: 1, limit: 50, status: "CLOSED" })
      );

      await act(async () => { tableProps.onStatusChange("Draft"); });
      await waitFor(() =>
        expect(getRecruiterPostedJobs).toHaveBeenLastCalledWith({ page: 1, limit: 50, status: "DRAFT" })
      );

      await act(async () => { tableProps.onStatusChange("Deleted"); });
      await waitFor(() =>
        expect(getRecruiterPostedJobs).toHaveBeenLastCalledWith({ page: 1, limit: 50, status: "DELETED_BY_RECRUITER" })
      );

      await act(async () => { tableProps.onStatusChange("Deleted by Admin"); });
      await waitFor(() =>
        expect(getRecruiterPostedJobs).toHaveBeenLastCalledWith({ page: 1, limit: 50, status: "DELETED_BY_ADMIN" })
      );

      const intCallsBeforeJobs = getRecruiterPostedInternships.mock.calls.length;
      await act(async () => { tableProps.onStatusChange("Jobs"); });
      await waitFor(() => expect(getRecruiterPostedJobs).toHaveBeenLastCalledWith({ page: 1, limit: 50 }));
      expect(getRecruiterPostedInternships).toHaveBeenCalledTimes(intCallsBeforeJobs);

      const jobCallsBeforeInts = getRecruiterPostedJobs.mock.calls.length;
      await act(async () => { tableProps.onStatusChange("Internships"); });
      await waitFor(() => expect(getRecruiterPostedInternships).toHaveBeenLastCalledWith({ page: 1, limit: 50 }));
      expect(getRecruiterPostedJobs).toHaveBeenCalledTimes(jobCallsBeforeInts);
    });

    it("shows an error toast and an empty list when loading fails", async () => {
      getRecruiterPostedJobs.mockRejectedValue(new Error("boom"));
      await renderPage();
      expect(tableProps.listings).toEqual([]);
      expect(toast.error).toHaveBeenCalledWith(
        "Failed to load your listings. Please try again."
      );
    });
  });

  describe("C. Banner", () => {
    it("shows the real under-review count", async () => {
      await renderPage();
      expect(screen.getByText(/1 opportunity awaiting review/)).toBeDefined();
    });

    it("hides the banner when nothing is under review", async () => {
      getRecruiterPostedInternships.mockResolvedValue(ok({ data: { internships: [] } }));
      await renderPage();
      expect(screen.queryByText("Your Jobs Are Under Review")).toBeNull();
    });
  });

  describe("D. Close, reopen and delete", () => {
    it("closes a job", async () => {
      updateJob.mockResolvedValue({ success: true });
      await renderPage();
      await act(async () => {
        await tableProps.onToggleCloseJob("job1", false, "Active");
      });
      expect(updateJob).toHaveBeenCalledWith("job1", { status: "CLOSED" });
      expect(toast.success).toHaveBeenCalledWith("Opportunity closed successfully!");
    });

    it("reopens a closed internship", async () => {
      updateInternship.mockResolvedValue({ success: true });
      await renderPage();
      await act(async () => {
        await tableProps.onToggleCloseJob("int1", true, "Closed");
      });
      expect(updateInternship).toHaveBeenCalledWith("int1", { status: "PUBLISHED" });
      expect(toast.success).toHaveBeenCalledWith("Opportunity reopened successfully!");
    });

    it("reports a failed status update", async () => {
      updateJob.mockResolvedValue({ success: false, message: "nope" });
      updateInternship.mockResolvedValue({ success: false, message: "nope" });
      await renderPage();
      await act(async () => {
        await tableProps.onToggleCloseJob("job1", false, "Active");
      });
      expect(toast.error).toHaveBeenCalledWith("nope");
    });

    it("deletes a job and refreshes", async () => {
      deleteJob.mockResolvedValue({ success: true });
      await renderPage();
      await act(async () => {
        await tableProps.onDeleteJob("job1", false);
      });
      expect(deleteJob).toHaveBeenCalledWith("job1");
      expect(toast.success).toHaveBeenCalledWith("Opportunity deleted successfully!");
      await waitFor(() => expect(getRecruiterPostedJobs).toHaveBeenCalledTimes(2));
    });

    it("deletes an internship", async () => {
      deleteInternship.mockResolvedValue({ success: true });
      await renderPage();
      await act(async () => {
        await tableProps.onDeleteJob("int1", true);
      });
      expect(deleteInternship).toHaveBeenCalledWith("int1");
    });

    it("reports a failed delete", async () => {
      deleteJob.mockResolvedValue({ success: false });
      deleteInternship.mockResolvedValue({ success: false });
      await renderPage();
      await act(async () => {
        await tableProps.onDeleteJob("job1", false);
      });
      expect(toast.error).toHaveBeenCalledWith("Failed to delete item.");
    });
  });
});
