import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../../../../services/recruiter/recruiter-candidate&interview", () => ({
  getRecruiterApplicationStats: vi.fn(),
  getRecruiterApplications: vi.fn(),
  getCandidateApplicationProfile: vi.fn(),
  updateRecruiterApplicationStatus: vi.fn(),
}));

vi.mock("react-hot-toast", () => ({ default: { success: vi.fn(), error: vi.fn() } }));

import { getRecruiterApplicationStats, getRecruiterApplications } from "../../../../services/recruiter/recruiter-candidate&interview";
import Applications from "../Applications";

const allApps = [
  { _id: "1", applicationType: "JOB", status: "APPLIED", candidateId: { _id: "u-1", firstName: "Asha", lastName: "Test", email: "asha@example.com", personal: { contactNumber: "7741911672" } }, jobId: { _id: "j-1", title: "Dev", department: "Eng", package: { minCTC: 1, maxCTC: 2 } } },
  { _id: "2", applicationType: "JOB", status: "APPLIED", candidateId: { _id: "u-2", firstName: "Nand", lastName: "Test", email: "nand@example.com", personal: { contactNumber: "9988776655" } }, jobId: { _id: "j-2", title: "Dev", department: "Eng", package: { minCTC: 1, maxCTC: 2 } } },
  { _id: "3", applicationType: "JOB", status: "APPLIED", candidateId: { _id: "u-3", firstName: "Mia", lastName: "Test", email: "mia@example.com", personal: { contactNumber: "9111222333" } }, jobId: { _id: "j-3", title: "Dev", department: "Eng", package: { minCTC: 1, maxCTC: 2 } } },
];

const typeSearch = async (value) => {
  const input = screen.getByPlaceholderText("Search by name, role, email, skills or mobile number...");
  fireEvent.change(input, { target: { value } });
  await act(async () => { await new Promise((r) => setTimeout(r, 350)); });
};

describe("Applications search", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getRecruiterApplicationStats.mockResolvedValue({ success: true, data: { total: 3, applied: 3 } });
    getRecruiterApplications.mockImplementation(async (params = {}) => {
      const q = String(params.search || "").trim().toLowerCase();
      const filtered = q
        ? allApps.filter((a) => [a.candidateId.firstName, a.candidateId.lastName, a.candidateId.email].some((v) => String(v || "").toLowerCase().includes(q)))
        : allApps;
      return { success: true, data: { applications: filtered, pagination: { page: 1, limit: 10, total: filtered.length, totalPages: 1 } } };
    });
  });

  it("filters by exact mobile number and restores on clear", async () => {
    render(<MemoryRouter><Applications /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText("Asha Test")).toBeInTheDocument());
    await typeSearch("7741911672");
    await waitFor(() => expect(screen.getByText("Asha Test")).toBeInTheDocument());
    await waitFor(() => expect(screen.queryByText("Nand Test")).not.toBeInTheDocument());
    await typeSearch("");
    await waitFor(() => expect(screen.getByText("Nand Test")).toBeInTheDocument());
  });

  it("matches formatted mobile numbers and non-matching shows no results", async () => {
    render(<MemoryRouter><Applications /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText("Asha Test")).toBeInTheDocument());
    await typeSearch("+91 77419 11672");
    await waitFor(() => expect(screen.getByText("Asha Test")).toBeInTheDocument());
    await waitFor(() => expect(screen.queryByText("Nand Test")).not.toBeInTheDocument());
    await typeSearch("0000000000");
    await waitFor(() => expect(screen.getByText("No applications found")).toBeInTheDocument());
  });

  it("keeps name/email search behavior", async () => {
    render(<MemoryRouter><Applications /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText("Asha Test")).toBeInTheDocument());
    await typeSearch("Nand");
    await waitFor(() => expect(screen.getByText("Nand Test")).toBeInTheDocument());
    await waitFor(() => expect(screen.queryByText("Asha Test")).not.toBeInTheDocument());
    await typeSearch("mia@example.com");
    await waitFor(() => expect(screen.getByText("Mia Test")).toBeInTheDocument());
  });
});
