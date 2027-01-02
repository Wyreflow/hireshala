import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, waitFor, act } from "@testing-library/react";
import RecruiterDashboard from "../RecruiterDashboard";
import { getRecruiterPostedJobs } from "../../../../../services/recruiter/recruiter-job";
import { getRecruiterPostedInternships } from "../../../../../services/recruiter/recruiter-internship";
import { getRecruiterApplicationStats } from "../../../../../services/recruiter/recruiter-candidate&interview";
import toast from "react-hot-toast";

const navigate = vi.fn();
vi.mock("react-router-dom", () => ({
  useNavigate: () => navigate,
  useLocation: () => ({ pathname: "/premium-hr-recruiter/dashboard" }),
}));

vi.mock("react-hot-toast", () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("../../../../../services/recruiter/recruiter-job", () => ({
  getRecruiterPostedJobs: vi.fn(),
  updateJob: vi.fn(),
  deleteJob: vi.fn(),
}));

vi.mock("../../../../../services/recruiter/recruiter-internship", () => ({
  getRecruiterPostedInternships: vi.fn(),
  updateInternship: vi.fn(),
  deleteInternship: vi.fn(),
}));

vi.mock("../../../../../services/recruiter/recruiter-candidate&interview", () => ({
  getRecruiterApplicationStats: vi.fn(),
}));

let recent;
let header;
vi.mock("../../../../recruiter/Dashboard/component/DashboardHeader", () => ({
  default: (props) => {
    header = props;
    return null;
  },
}));
vi.mock("../../../../recruiter/Dashboard/component/DashboardStats", () => ({ default: () => null }));
vi.mock("../../../../recruiter/Dashboard/component/RecentOpportunities", () => ({
  default: (props) => {
    recent = props;
    return null;
  },
}));
vi.mock("../../../../recruiter/Dashboard/component/ConfirmationModal", () => ({ default: () => null }));

const ok = (data) => ({ success: true, data });
const deferred = () => {
  let resolve;
  const promise = new Promise((res) => {
    resolve = res;
  });
  return { promise, resolve };
};

describe("Premium recruiter (manage-hiring) dashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    getRecruiterApplicationStats.mockResolvedValue(ok({ totalApplicant: 3, shortlisted: 0, selected: 0 }));
  });

  it("maps per-job application counts and navigates by jobId", async () => {
    getRecruiterPostedJobs.mockResolvedValue(
      ok({
        data: {
          jobs: [
            { _id: "j1", title: "Python Software Developer", status: "PUBLISHED", applicationCount: 1, createdAt: "2026-05-03T00:00:00.000Z" },
            { _id: "j2", title: "Java Developer", status: "PUBLISHED", applicationCount: 1, createdAt: "2026-05-02T00:00:00.000Z" },
            { _id: "j3", title: "Java Developer Intern", status: "PUBLISHED", applicationCount: 0, createdAt: "2026-05-01T00:00:00.000Z" },
          ],
        },
      })
    );
    getRecruiterPostedInternships.mockResolvedValue(ok({ data: { internships: [] } }));

    await act(async () => {
      render(<RecruiterDashboard />);
    });
    await waitFor(() => expect(recent.loading).toBe(false));

    expect(recent.opportunities.map((o) => [o.title, o.applicationsCount])).toEqual([
      ["Python Software Developer", 1],
      ["Java Developer", 1],
      ["Java Developer Intern", 0],
    ]);

    recent.onApplications(recent.opportunities[0]);
    expect(navigate).toHaveBeenCalledWith("/premium-hr-recruiter/applications?jobId=j1");

    recent.onApplications(recent.opportunities[2]);
    expect(navigate).toHaveBeenCalledWith("/premium-hr-recruiter/applications?jobId=j3");
  });

  it("maps internship applicationCount from backend", async () => {
    getRecruiterPostedJobs.mockResolvedValue(ok({ data: { jobs: [] } }));
    getRecruiterPostedInternships.mockResolvedValue(
      ok({ data: { internships: [{ _id: "i1", title: "Java Developer Intern", status: "PUBLISHED", applicationCount: 1, createdAt: "2026-05-01T00:00:00.000Z" }] } })
    );

    await act(async () => {
      render(<RecruiterDashboard />);
    });
    await waitFor(() => expect(recent.loading).toBe(false));

    expect(recent.opportunities[0].applicationsCount).toBe(1);
    expect(recent.opportunities[0].isInternship).toBe(true);
  });

  it("refreshes dashboard data and reflects updated application counts", async () => {
    getRecruiterPostedJobs
      .mockResolvedValueOnce(ok({ data: { jobs: [{ _id: "j1", title: "Java Developer", status: "PUBLISHED", applicationCount: 0, createdAt: "2026-05-01T00:00:00.000Z" }] } }))
      .mockResolvedValueOnce(ok({ data: { jobs: [{ _id: "j1", title: "Java Developer", status: "PUBLISHED", applicationCount: 2, createdAt: "2026-05-01T00:00:00.000Z" }] } }));
    getRecruiterPostedInternships.mockResolvedValue(ok({ data: { internships: [] } }));

    await act(async () => {
      render(<RecruiterDashboard />);
    });
    await waitFor(() => expect(recent.opportunities?.[0]?.applicationsCount).toBe(0));

    const pendingJobs = deferred();
    getRecruiterPostedJobs.mockReturnValueOnce(pendingJobs.promise);

    let refreshPromise;
    await act(async () => {
      refreshPromise = header.onRefresh();
    });

    expect(getRecruiterPostedJobs).toHaveBeenCalledTimes(2);

    await act(async () => {
      pendingJobs.resolve(ok({ data: { jobs: [{ _id: "j1", title: "Java Developer", status: "PUBLISHED", applicationCount: 2, createdAt: "2026-05-01T00:00:00.000Z" }] } }));
      await refreshPromise;
    });

    await waitFor(() => expect(recent.opportunities?.[0]?.applicationsCount).toBe(2));
    expect(getRecruiterPostedInternships).toHaveBeenCalledTimes(2);
    expect(getRecruiterApplicationStats).toHaveBeenCalledTimes(2);
    expect(header.isRefreshing).toBe(false);
    expect(toast.success).toHaveBeenCalledWith("Dashboard data updated");
  });

  it("resets refresh loading state and reports failure", async () => {
    getRecruiterPostedJobs.mockResolvedValue(ok({ data: { jobs: [] } }));
    getRecruiterPostedInternships.mockResolvedValue(ok({ data: { internships: [] } }));

    await act(async () => {
      render(<RecruiterDashboard />);
    });
    await waitFor(() => expect(recent.loading).toBe(false));

    getRecruiterPostedJobs.mockImplementationOnce(() => {
      throw new Error("network");
    });

    await act(async () => {
      await header.onRefresh();
    });

    await waitFor(() => expect(header.isRefreshing).toBe(false));
    expect(toast.error).toHaveBeenCalledWith("Failed to refresh data");
  });
});
