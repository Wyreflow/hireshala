import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("../../../../services/recruiter/recruiter-candidate&interview", () => ({
  getRecruiterApplicationStats: vi.fn(),
  getRecruiterApplications: vi.fn(),
  getCandidateApplicationProfile: vi.fn(),
  updateRecruiterApplicationStatus: vi.fn(),
}));

vi.mock("react-hot-toast", () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));

import {
  getRecruiterApplicationStats,
  getRecruiterApplications,
} from "../../../../services/recruiter/recruiter-candidate&interview";
import Applications from "../Applications";

const JOB_A_ID = "65f000000000000000000001";
const INT_B_ID = "65f000000000000000000002";

const makeApp = ({ id, name, email, role, status = "APPLIED", type = "JOB", postId }) => ({
  _id: id,
  applicationType: type,
  status,
  candidateId: {
    _id: `cand-${id}`,
    firstName: name.split(" ")[0],
    lastName: name.split(" ")[1] || "",
    email,
    personal: { contactNumber: "9876543210" },
    preferences: { skills: ["React"] },
  },
  ...(type === "INTERNSHIP"
    ? {
        internshipId: {
          _id: postId,
          title: role,
          internshipType: "Paid",
          stipend: { min: 10000, max: 15000 },
        },
      }
    : {
        jobId: {
          _id: postId,
          title: role,
          package: { minCTC: 600000, maxCTC: 900000 },
        },
      }),
});

const allMockApps = [
  makeApp({ id: "a1", name: "Asha Rao", email: "asha@test.com", role: "Backend Engineer", status: "APPLIED", postId: JOB_A_ID }),
  makeApp({ id: "a2", name: "Nand Kumar", email: "nand@test.com", role: "Backend Engineer", status: "SHORTLISTED", postId: JOB_A_ID }),
  makeApp({ id: "a3", name: "Riya Sen", email: "riya@test.com", role: "Backend Engineer", status: "SELECTED", postId: JOB_A_ID }),
  makeApp({ id: "b1", name: "Kabir Das", email: "kabir@test.com", role: "Design Intern", status: "APPLIED", type: "INTERNSHIP", postId: INT_B_ID }),
  makeApp({ id: "b2", name: "Tara Gill", email: "tara@test.com", role: "Design Intern", status: "APPLIED", type: "INTERNSHIP", postId: INT_B_ID }),
];

describe("Post-scoped recruiter applications view", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();

    getRecruiterApplicationStats.mockImplementation(async (params = {}) => {
      if (params?.jobId === JOB_A_ID) {
        return {
          success: true,
          data: {
            opportunityTitle: "Backend Engineer",
            totalApplications: 3,
            pendingInterview: 1,
            shortlisted: 1,
            selected: 1,
          },
        };
      }
      if (params?.jobId === INT_B_ID) {
        return {
          success: true,
          data: {
            opportunityTitle: "Design Intern",
            totalApplications: 2,
            pendingInterview: 2,
            shortlisted: 0,
            selected: 0,
          },
        };
      }
      return {
        success: true,
        data: {
          totalApplications: 5,
          pendingInterview: 3,
          shortlisted: 1,
          selected: 1,
        },
      };
    });

    getRecruiterApplications.mockImplementation(async (params = {}) => {
      let filtered = allMockApps;
      if (params.jobId) {
        filtered = filtered.filter(
          (app) => app.jobId?._id === params.jobId || app.internshipId?._id === params.jobId
        );
      }
      if (params.status === "PENDING_INTERVIEW") {
        filtered = filtered.filter((app) =>
          ["APPLIED", "UNDER_REVIEW", "INTERVIEW_SCHEDULED"].includes(app.status)
        );
      } else if (params.status === "SHORTLISTED") {
        filtered = filtered.filter((app) => app.status === "SHORTLISTED");
      } else if (params.status === "ACCEPTED") {
        filtered = filtered.filter((app) => app.status === "SELECTED");
      }
      return {
        success: true,
        data: {
          applications: filtered,
          pagination: { page: 1, limit: 10, total: filtered.length, totalPages: 1 },
        },
      };
    });
  });

  const getStatCard = (label) =>
    screen
      .getAllByText(label)
      .map((node) => node.closest('[role="button"]'))
      .find(Boolean);

  const getStatCardValue = (label) => {
    const cardBtn = getStatCard(label);
    return within(cardBtn).getByText(/^\d+$/).textContent;
  };

  it("loads stats and candidates strictly for the selected job post and switches cleanly to All Applications", async () => {
    render(
      <MemoryRouter initialEntries={[`/recruiter/applications?jobId=${JOB_A_ID}`]}>
        <Routes>
          <Route path="/recruiter/applications" element={<Applications />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(getRecruiterApplicationStats).toHaveBeenCalledWith({ jobId: JOB_A_ID });
      expect(getRecruiterApplications).toHaveBeenCalledWith(
        expect.objectContaining({ jobId: JOB_A_ID })
      );
      expect(screen.getByText("Asha Rao")).toBeInTheDocument();
    });

    expect(screen.queryByText("Kabir Das")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Applications — Backend Engineer" })).toBeInTheDocument();

    expect(getStatCardValue("Total Applications")).toBe("3");
    expect(getStatCardValue("Pending Interview")).toBe("1");
    expect(getStatCardValue("Shortlisted")).toBe("1");
    expect(getStatCardValue("Selected")).toBe("1");

    // Clicking Pending Interview stat card filters that post's applications by PENDING_INTERVIEW
    fireEvent.click(getStatCard("Pending Interview"));
    await waitFor(() => {
      expect(getRecruiterApplications).toHaveBeenCalledWith(
        expect.objectContaining({ jobId: JOB_A_ID, status: "PENDING_INTERVIEW" })
      );
      expect(screen.queryByText("Nand Kumar")).not.toBeInTheDocument();
    });
    expect(screen.getByText("Asha Rao")).toBeInTheDocument();

    // Clicking All Applications clears the post filter and fetches global stats & rows
    fireEvent.click(screen.getByRole("link", { name: /All Applications/i }));
    await waitFor(() => {
      expect(getRecruiterApplicationStats).toHaveBeenLastCalledWith();
      expect(screen.getByText("Kabir Das")).toBeInTheDocument();
      expect(getStatCardValue("Total Applications")).toBe("5");
    });
  });

  it("works for an internship post under the managed-hiring portal path too", async () => {
    render(
      <MemoryRouter initialEntries={[`/premium-hr-recruiter/applications?jobId=${INT_B_ID}`]}>
        <Routes>
          <Route path="/premium-hr-recruiter/applications" element={<Applications />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(getRecruiterApplicationStats).toHaveBeenCalledWith({ jobId: INT_B_ID });
      expect(screen.getByText("Kabir Das")).toBeInTheDocument();
    });

    expect(screen.queryByText("Asha Rao")).not.toBeInTheDocument();
    expect(getStatCardValue("Total Applications")).toBe("2");
    expect(getStatCardValue("Pending Interview")).toBe("2");
    expect(getStatCardValue("Shortlisted")).toBe("0");
    expect(getStatCardValue("Selected")).toBe("0");
    expect(screen.getByRole("link", { name: /All Applications/i })).toHaveAttribute(
      "href",
      "/premium-hr-recruiter/applications"
    );
  });
});
