import "@testing-library/jest-dom/vitest";
import { Suspense } from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { tokenStorage } from "../utils/helper/tokenStorage";
import PublicRoute from "../routes/PublicRoute";

const mockGetPublicJobById = vi.fn();
const mockGetPublicInternshipById = vi.fn();

vi.mock("../layouts/PublicLayout", async () => {
  const { Outlet } = await import("react-router-dom");
  return { default: () => <Outlet /> };
});

vi.mock("../pages/landing_page/Home/Home", () => ({
  default: () => <div>Public Home Page</div>,
}));

vi.mock("../pages/landing_page/Jobs/JobsList", () => ({
  default: () => <div>Public Jobs Page</div>,
}));

vi.mock("../pages/landing_page/Internships/InternshipList", () => ({
  default: () => <div>Public Internships Page</div>,
}));

vi.mock("../services/jobs/publicJobService", () => ({
  getPublicJobs: vi.fn(),
  getPublicJobById: (...args) => mockGetPublicJobById(...args),
}));

vi.mock("../services/internship/publicInternshipService", () => ({
  getPublicInternships: vi.fn(),
  getPublicInternshipById: (...args) => mockGetPublicInternshipById(...args),
}));

vi.mock("../hooks/useSEO", () => ({
  useSEO: () => {},
}));

vi.mock("../utils/opportunityEvents", () => ({
  subscribeLiveSync: () => () => {},
}));

function makeJwt(payload) {
  const encode = (obj) =>
    btoa(JSON.stringify(obj))
      .replace(/=/g, "")
      .replace(/\+/g, "-")
      .replace(/\//g, "_");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}.sig`;
}

function setAuthRole(role) {
  const token = makeJwt({
    role,
    exp: Math.floor(Date.now() / 1000) + 3600,
  });
  tokenStorage.setToken(token);
  tokenStorage.setVerifiedUser({ role });
}

function renderWithRouter(initialPath) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Suspense fallback={<div>Loading...</div>}>
        <Routes>
          <Route path="/*" element={<PublicRoute />} />
          <Route path="/admin/dashboard" element={<div>Admin Dashboard</div>} />
          <Route path="/admin/total-vacancies" element={<div>Admin Total Vacancies</div>} />
          <Route path="/recruiter/dashboard" element={<div>Recruiter Dashboard</div>} />
          <Route path="/premium-job-manager" element={<div>Manager Portal</div>} />
          <Route path="/student/opportunities/job" element={<div>Student Jobs</div>} />
          <Route path="/student/opportunities/internship" element={<div>Student Internships</div>} />
        </Routes>
      </Suspense>
    </MemoryRouter>
  );
}

const SAMPLE_JOB = {
  _id: "backend-engineer-123",
  slug: "backend-engineer-123",
  title: "Backend Engineer",
  status: "PUBLISHED",
  companyId: {
    companyName: "Acme Corp",
    aboutCompany: "Building developer tools",
  },
  location: "Bengaluru",
  workMode: "HYBRID",
  experience: "2-4 years",
  package: "12-16 LPA",
  numberOfOpenings: 3,
  aboutTheRole: "Design and build scalable backend APIs.",
  responsibilities: ["Own core microservices", "Write unit tests"],
  preferredQualifications: ["B.Tech in CS"],
  eligibility: "Graduates with 2+ years experience",
  skills: ["Node.js", "MongoDB"],
  createdAt: "2026-12-01T00:00:00.000Z",
  applicationDeadline: "2099-12-31T00:00:00.000Z",
};

const SAMPLE_INTERNSHIP = {
  _id: "frontend-intern-456",
  slug: "frontend-intern-456",
  title: "Frontend Intern",
  status: "PUBLISHED",
  companyId: {
    companyName: "Beta Labs",
  },
  location: "Remote",
  workMode: "REMOTE",
  duration: "6 Months",
  stipend: "20000",
  internshipType: "Paid",
  numberOfOpenings: 2,
  aboutTheRole: "Build React UI components.",
  skills: ["React", "Tailwind CSS"],
  createdAt: "2026-12-01T00:00:00.000Z",
  applicationDeadline: "2099-12-31T00:00:00.000Z",
};

describe("Admin & Subadmin access to Job and Internship details routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    tokenStorage.removeToken();
    window.scrollTo = vi.fn();

    mockGetPublicJobById.mockResolvedValue({
      success: true,
      data: { data: SAMPLE_JOB },
    });
    mockGetPublicInternshipById.mockResolvedValue({
      success: true,
      data: { data: SAMPLE_INTERNSHIP },
    });
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    tokenStorage.removeToken();
  });

  it("allows admin to open /jobs/:slug without redirecting to /admin/dashboard and displays job data", async () => {
    setAuthRole("admin");
    renderWithRouter("/jobs/backend-engineer-123");

    expect(await screen.findByText("Backend Engineer")).toBeInTheDocument();
    expect(screen.getByText("Acme Corp")).toBeInTheDocument();
    expect(screen.getByText("Bengaluru")).toBeInTheDocument();
    expect(screen.queryByText("Admin Dashboard")).not.toBeInTheDocument();
    expect(mockGetPublicJobById).toHaveBeenCalledWith("backend-engineer-123");
  });

  it("allows subadmin to open /jobs/:slug without redirecting to /admin/dashboard", async () => {
    setAuthRole("subadmin");
    renderWithRouter("/jobs/backend-engineer-123");

    expect(await screen.findByText("Backend Engineer")).toBeInTheDocument();
    expect(screen.queryByText("Admin Dashboard")).not.toBeInTheDocument();
  });

  it("allows admin to open /internships/:slug without redirecting to /admin/dashboard", async () => {
    setAuthRole("admin");
    renderWithRouter("/internships/frontend-intern-456");

    expect(await screen.findByText("Frontend Intern")).toBeInTheDocument();
    expect(screen.getByText("Beta Labs")).toBeInTheDocument();
    expect(screen.queryByText("Admin Dashboard")).not.toBeInTheDocument();
  });

  it("still redirects admin to /admin/dashboard on public listing routes", async () => {
    for (const listingPath of ["/", "/jobs", "/internships"]) {
      setAuthRole("admin");
      const view = renderWithRouter(listingPath);
      expect(await screen.findByText("Admin Dashboard")).toBeInTheDocument();
      view.unmount();
    }
  });

  it("keeps candidate, recruiter, and manager redirects unchanged on /jobs/:slug and /internships/:slug", async () => {
    setAuthRole("candidate");
    let view = renderWithRouter("/jobs/backend-engineer-123");
    expect(await screen.findByText("Student Jobs")).toBeInTheDocument();
    view.unmount();

    setAuthRole("student");
    view = renderWithRouter("/internships/frontend-intern-456");
    expect(await screen.findByText("Student Internships")).toBeInTheDocument();
    view.unmount();

    setAuthRole("recruiter");
    view = renderWithRouter("/jobs/backend-engineer-123");
    expect(await screen.findByText("Recruiter Dashboard")).toBeInTheDocument();
    view.unmount();

    setAuthRole("manager");
    view = renderWithRouter("/jobs/backend-engineer-123");
    expect(await screen.findByText("Manager Portal")).toBeInTheDocument();
    view.unmount();
  });

  it("preserves Premium Opportunity details for admin", async () => {
    setAuthRole("admin");
    renderWithRouter("/premium-opportunities/job/backend-engineer-123");

    expect(await screen.findByText("Backend Engineer")).toBeInTheDocument();
    expect(screen.getByText("Acme Corp")).toBeInTheDocument();
    expect(screen.queryByText("Admin Dashboard")).not.toBeInTheDocument();
  });

  it("shows not-found state for invalid job ID and returns admin to /admin/total-vacancies", async () => {
    setAuthRole("admin");
    mockGetPublicJobById.mockResolvedValueOnce({
      success: false,
      data: null,
    });

    renderWithRouter("/jobs/non-existent-id");

    expect(await screen.findByText("Job Opportunity Not Found")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Back to Listing" }));
    expect(await screen.findByText("Admin Total Vacancies")).toBeInTheDocument();
  });

  it("navigates admin back to /admin/total-vacancies when Back button is clicked without history", async () => {
    setAuthRole("admin");
    const originalHistoryState = window.history.state;
    window.history.replaceState({ idx: 0 }, "");

    renderWithRouter("/jobs/backend-engineer-123");

    expect(await screen.findByText("Backend Engineer")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /back/i }));
    expect(await screen.findByText("Admin Total Vacancies")).toBeInTheDocument();

    window.history.replaceState(originalHistoryState, "");
  });
});
