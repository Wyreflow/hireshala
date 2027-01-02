import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, waitFor, act } from "@testing-library/react";
import RecruiterDashboard from "../RecruiterDashboard";
import {
  getRecruiterPostedJobs,
  updateJob,
  deleteJob,
  RecruiterDashboardStats,
} from "../../../../../services/recruiter/recruiter-job";
import {
  getRecruiterPostedInternships,
  updateInternship,
  deleteInternship,
} from "../../../../../services/recruiter/recruiter-internship";
import { getRecruiterApplicationStats } from "../../../../../services/recruiter/recruiter-candidate&interview";
import toast from "react-hot-toast";

const navigate = vi.fn();
vi.mock("react-router-dom", () => ({
  useNavigate: () => navigate,
  useLocation: () => ({ pathname: "/recruiter/dashboard" }),
}));

vi.mock("react-hot-toast", () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("../../../../../services/recruiter/recruiter-job", () => ({
  getRecruiterPostedJobs: vi.fn(),
  updateJob: vi.fn(),
  deleteJob: vi.fn(),
  RecruiterDashboardStats: vi.fn(),
}));

vi.mock("../../../../../services/recruiter/recruiter-internship", () => ({
  getRecruiterPostedInternships: vi.fn(),
  updateInternship: vi.fn(),
  deleteInternship: vi.fn(),
}));

vi.mock("../../../../../services/recruiter/recruiter-candidate&interview", () => ({
  getRecruiterApplicationStats: vi.fn(),
}));

vi.mock("../../../../../hooks/usePostingQuota", () => ({
  default: () => ({ used: 1, total: 5, paidPrice: null }),
}));

// Children are replaced so the tests can read the props the dashboard passes.
let header;
let stats;
let recent;
let modal;
let freePlanUsage;
vi.mock("../DashboardHeader", () => ({
  default: (props) => {
    header = props;
    return null;
  },
}));
vi.mock("../VerificationBanner", () => ({ default: () => null }));
vi.mock("../FreePlanUsageCard", () => ({
  default: (props) => {
    freePlanUsage = props;
    return null;
  },
}));
vi.mock("../DashboardStats", () => ({
  default: (props) => {
    stats = props;
    return null;
  },
}));
vi.mock("../RecentOpportunities", () => ({
  default: (props) => {
    recent = props;
    return null;
  },
}));
vi.mock("../ConfirmationModal", () => ({
  default: (props) => {
    modal = props;
    return null;
  },
}));

const ok = (data) => ({ success: true, data });

const job = (overrides = {}) => ({
  _id: "job1",
  title: "Backend Developer",
  status: "PUBLISHED",
  department: { name: "Engineering" },
  location: { city: "Pune", state: "MH" },
  workMode: "REMOTE",
  applicationCount: 4,
  createdAt: "2026-05-02T00:00:00.000Z",
  ...overrides,
});

const internship = (overrides = {}) => ({
  _id: "int1",
  roleTitle: "Design Intern",
  status: "UNDER_REVIEW",
  applicationCount: 1,
  createdAt: "2026-05-01T00:00:00.000Z",
  ...overrides,
});

const renderDashboard = async () => {
  await act(async () => {
    render(<RecruiterDashboard />);
  });
  await waitFor(() => expect(recent.loading).toBe(false));
};

describe("RecruiterDashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getRecruiterPostedJobs.mockResolvedValue(ok({ data: { jobs: [job()] } }));
    getRecruiterPostedInternships.mockResolvedValue(
      ok({ data: { internships: [internship()] } })
    );
    getRecruiterApplicationStats.mockResolvedValue(
      ok({ totalApplicants: 9, shortlisted: 2, selected: 1 })
    );
    RecruiterDashboardStats.mockResolvedValue(
      ok({ deletedOpportunities: 2 })
    );
  });

  describe("A. Loading and mapping", () => {
    it("maps jobs and internships into one list, newest first", async () => {
      await renderDashboard();
      expect(recent.opportunities.map((o) => o.id)).toEqual(["job1", "int1"]);

      const [j, i] = recent.opportunities;
      expect(j.type).toBe("Job");
      expect(j.isInternship).toBe(false);
      expect(j.department).toBe("Engineering");
      expect(j.location).toBe("Pune, MH");
      expect(j.workMode).toBe("REMOTE");
      expect(j.status).toBe("Active");
      expect(i.type).toBe("Internship");
      expect(i.title).toBe("Design Intern");
      expect(i.isInternship).toBe(true);
      expect(i.status).toBe("Under Review");
    });

    it("uses the real application count", async () => {
      await renderDashboard();
      expect(recent.opportunities[0].applicationsCount).toBe(4);
      expect(recent.opportunities[1].applicationsCount).toBe(1);
    });

    it("falls back to 0 applications and default work modes", async () => {
      getRecruiterPostedJobs.mockResolvedValue(
        ok({ data: { jobs: [{ _id: "bare", status: "DRAFT" }] } })
      );
      getRecruiterPostedInternships.mockResolvedValue(
        ok({ data: { internships: [{ _id: "bare2", status: "CLOSED" }] } })
      );
      await renderDashboard();
      const byId = Object.fromEntries(recent.opportunities.map((o) => [o.id, o]));
      expect(byId.bare.applicationsCount).toBe(0);
      expect(byId.bare.title).toBe("Untitled Opportunity");
      expect(byId.bare.workMode).toBe("Hybrid");
      expect(byId.bare.status).toBe("Draft");
      expect(byId.bare2.workMode).toBe("Remote");
      expect(byId.bare2.status).toBe("Closed");
    });

    it("maps the Rejected status", async () => {
      getRecruiterPostedJobs.mockResolvedValue(
        ok({ data: { jobs: [job({ status: "REJECTED" })] } })
      );
      await renderDashboard();
      expect(recent.opportunities.find((o) => o.id === "job1").status).toBe("Rejected");
    });

    it("computes the stat cards", async () => {
      await renderDashboard();
      expect(stats.stats).toEqual({
        activeOpportunities: 1,
        totalApplications: 9,
        shortlisted: 2,
        selected: 1,
        deletedOpportunities: 2,
      });
    });

    it("defaults deleted count when dashboard stats call fails", async () => {
      RecruiterDashboardStats.mockRejectedValue(new Error("offline"));
      await renderDashboard();
      expect(stats.stats.deletedOpportunities).toBe(0);
    });

    it("sums listing counts when the stats call fails", async () => {
      getRecruiterApplicationStats.mockResolvedValue({ success: false });
      await renderDashboard();
      expect(stats.stats.totalApplications).toBe(5);
      expect(stats.stats.shortlisted).toBe(0);
    });

    it("handles plain array responses", async () => {
      getRecruiterPostedJobs.mockResolvedValue(ok([job()]));
      getRecruiterPostedInternships.mockResolvedValue(ok([internship()]));
      await renderDashboard();
      expect(recent.opportunities).toHaveLength(2);
    });

    it("shows empty data when every request fails", async () => {
      getRecruiterPostedJobs.mockRejectedValue(new Error("x"));
      getRecruiterPostedInternships.mockRejectedValue(new Error("x"));
      getRecruiterApplicationStats.mockRejectedValue(new Error("x"));
      await renderDashboard();
      expect(recent.opportunities).toEqual([]);
      expect(stats.stats.activeOpportunities).toBe(0);
    });

    it("refreshes on demand", async () => {
      await renderDashboard();
      await act(async () => {
        await header.onRefresh();
      });
      expect(getRecruiterPostedJobs).toHaveBeenCalledTimes(2);
      expect(toast.success).toHaveBeenCalledWith("Dashboard data updated");
    });

    it("tells the user when a refresh fails", async () => {
      await renderDashboard();
      getRecruiterPostedJobs.mockImplementation(() => {
        throw new Error("sync failure");
      });
      await act(async () => {
        await header.onRefresh();
      });
      expect(toast.error).toHaveBeenCalledWith("Failed to refresh data");
    });
  });

  describe("B. Applications link", () => {
    it("filters the Applications page by listing id", async () => {
      await renderDashboard();
      recent.onApplications({ id: "job1", title: "Backend Developer" });
      expect(navigate).toHaveBeenCalledWith("/recruiter/applications?jobId=job1");
    });

    it("opens the Applications page unfiltered without an id", async () => {
      await renderDashboard();
      recent.onApplications({ title: "No id" });
      expect(navigate).toHaveBeenCalledWith("/recruiter/applications");
    });

    it("navigates to post-job with starter plan when paid post clicked in FreePlanUsageCard", async () => {
      await renderDashboard();
      freePlanUsage.onPaidPostClick();
      expect(navigate).toHaveBeenCalledWith("/recruiter/post-job", {
        state: { plan: "starter" },
      });
    });
  });

  describe("C. Close and delete", () => {
    const open = async (type, item) => {
      await act(async () => {
        (type === "close" ? recent.onClose : recent.onDelete)(item);
      });
    };

    it("closes a job", async () => {
      updateJob.mockResolvedValue({ success: true });
      await renderDashboard();
      await open("close", recent.opportunities[0]);
      expect(modal.type).toBe("close");
      await act(async () => {
        await modal.onConfirm();
      });
      expect(updateJob).toHaveBeenCalledWith("job1", { status: "CLOSED" });
      expect(recent.opportunities[0].status).toBe("Closed");
      expect(stats.stats.activeOpportunities).toBe(0);
      expect(toast.success).toHaveBeenCalledWith("Opportunity closed successfully");
    });

    it("closes an internship", async () => {
      updateInternship.mockResolvedValue({ success: true });
      await renderDashboard();
      await open("close", recent.opportunities[1]);
      await act(async () => {
        await modal.onConfirm();
      });
      expect(updateInternship).toHaveBeenCalledWith("int1", { status: "CLOSED" });
    });

    it("reports a failed close", async () => {
      updateJob.mockResolvedValue({ success: false, message: "nope" });
      await renderDashboard();
      await open("close", recent.opportunities[0]);
      await act(async () => {
        await modal.onConfirm();
      });
      expect(toast.error).toHaveBeenCalledWith("nope");
    });

    it("deletes a job", async () => {
      deleteJob.mockResolvedValue({ success: true });
      await renderDashboard();
      await open("delete", recent.opportunities[0]);
      await act(async () => {
        await modal.onConfirm();
      });
      expect(deleteJob).toHaveBeenCalledWith("job1");
      expect(recent.opportunities.map((o) => o.id)).toEqual(["int1"]);
      expect(stats.stats.activeOpportunities).toBe(0);
      expect(stats.stats.deletedOpportunities).toBe(3);
      expect(toast.success).toHaveBeenCalledWith("Opportunity deleted successfully");
    });

    it("deletes an internship", async () => {
      deleteInternship.mockResolvedValue({ success: true });
      await renderDashboard();
      await open("delete", recent.opportunities[1]);
      await act(async () => {
        await modal.onConfirm();
      });
      expect(deleteInternship).toHaveBeenCalledWith("int1");
    });

    it("reports a failed delete", async () => {
      deleteJob.mockResolvedValue({ success: false, message: "denied" });
      deleteInternship.mockResolvedValue({ success: false, message: "denied" });
      await renderDashboard();
      await open("delete", recent.opportunities[0]);
      await act(async () => {
        await modal.onConfirm();
      });
      expect(toast.error).toHaveBeenCalledWith("denied");
      expect(recent.opportunities).toHaveLength(2);
    });

    it("refuses to act without a listing id", async () => {
      await renderDashboard();
      await open("delete", { title: "no id", rawItem: {} });
      await act(async () => {
        await modal.onConfirm();
      });
      expect(toast.error).toHaveBeenCalledWith(
        "Cannot delete this opportunity: missing listing ID."
      );
      expect(deleteJob).not.toHaveBeenCalled();
    });

    it("shows an error toast when the request throws", async () => {
      updateJob.mockRejectedValue(new Error("network"));
      await renderDashboard();
      await open("close", recent.opportunities[0]);
      await act(async () => {
        await modal.onConfirm();
      });
      expect(toast.error).toHaveBeenCalledWith("Failed to close opportunity");
    });

    it("does nothing when the modal is closed", async () => {
      await renderDashboard();
      await open("close", recent.opportunities[0]);
      await act(async () => {
        modal.onClose();
      });
      expect(modal.isOpen).toBe(false);
    });
  });
});
