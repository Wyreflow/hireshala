import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

const h = vi.hoisted(() => ({
  getRecruiterPostedJobById: vi.fn(),
  createJob: vi.fn(),
  updateJob: vi.fn(),
  deleteJob: vi.fn(),
  getRecruiterPostedInternshipById: vi.fn(),
  updateInternship: vi.fn(),
  deleteInternship: vi.fn(),
  getRecruiterApplications: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  toastInfo: vi.fn(),
}));

vi.mock("react-hot-toast", () => {
  const toastFn = (...args) => h.toastInfo(...args);
  toastFn.success = (...args) => h.toastSuccess(...args);
  toastFn.error = (...args) => h.toastError(...args);
  return { default: toastFn };
});

vi.mock("../../../Navbar/RecruiterNavbar", () => ({
  default: () => <div data-testid="recruiter-navbar" />,
}));

vi.mock("../../../PostOpportunity/components/RichTextArea", () => ({
  default: ({ label, value, onChange, required, error }) => (
    <div>
      <label>
        <span>{label}</span>
        <textarea
          aria-label={label}
          aria-required={required}
          aria-invalid={Boolean(error)}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
      {error && <span role="alert">{error}</span>}
    </div>
  ),
}));

vi.mock("../../../PostOpportunity/components/CustomSelect", () => ({
  default: ({ label, value, onChange, options = [] }) => (
    <label>
      <span>{label}</span>
      <input
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-options-count={options.length}
      />
    </label>
  ),
}));

vi.mock("../../../../../services/recruiter/recruiter-job", () => ({
  getRecruiterPostedJobById: (...args) => h.getRecruiterPostedJobById(...args),
  createJob: (...args) => h.createJob(...args),
  updateJob: (...args) => h.updateJob(...args),
  deleteJob: (...args) => h.deleteJob(...args),
}));

vi.mock("../../../../../services/recruiter/recruiter-internship", () => ({
  getRecruiterPostedInternshipById: (...args) =>
    h.getRecruiterPostedInternshipById(...args),
  updateInternship: (...args) => h.updateInternship(...args),
  deleteInternship: (...args) => h.deleteInternship(...args),
}));

vi.mock("../../../../../services/recruiter/recruiter-candidate&interview", () => ({
  getRecruiterApplications: (...args) => h.getRecruiterApplications(...args),
}));

vi.mock("../../../../../hooks/usePostingQuota", () => ({
  default: () => ({
    total: 5,
    used: 1,
    remaining: 4,
    isQuotaDisabled: false,
    disabledNote: "",
    appsPerPost: 50,
    paidPrice: "₹2,999",
    quota: { appsPerPost: 50 },
  }),
}));

vi.mock("../../../../../hooks/useProgramPricing", () => ({
  default: () => ({
    freeJobPost: { isActive: true },
    paidJobPost: { isActive: true, price: 2999 },
  }),
}));

import JobDetails from "../JobDetails";
import PostJob from "../../../PostOpportunity/PostJob";
import InternshipDetails from "../../../Internships/InternshipDetails/InternshipDetails";

const draftJobRecord = {
  _id: "65f000000000000000000101",
  jobId: "HSPJ101",
  status: "DRAFT",
  title: "Senior Frontend Engineer",
  employmentType: "FULL_TIME",
  numberOfOpenings: 4,
  experience: "2-5 Years",
  category: "Engineering",
  department: "Platform",
  workMode: "HYBRID",
  location: { city: "Pune", state: "Maharashtra", country: "India" },
  applicationDeadline: "2026-12-31T00:00:00.000Z",
  aboutTheRole: "<p>Build recruiter experiences</p>",
  roleResponsibilities: ["<ul><li>Own React workflows</li></ul>"],
  requirements: ["4+ years React"],
  preferredQualifications: ["TypeScript"],
  eligibility: ["B.Tech / B.E. or equivalent"],
  skills: ["React", "TailwindCSS"],
  employeeBenefits: ["healthInsurance"],
  additionalEmployeeBenefits: "Learning budget",
  additionalInfo: "Flexible working hours",
  package: {
    minCTC: 1200000,
    maxCTC: 1800000,
    discloseToCandidates: true,
    additionalCompensation: "Annual performance bonus",
  },
};

const LocationObserver = () => {
  const location = useLocation();
  return (
    <div data-testid="location-observer">
      {`${location.pathname}${location.search}`}
    </div>
  );
};

describe("Draft Job Details Edit Flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.getRecruiterPostedJobById.mockResolvedValue({
      success: true,
      data: { data: draftJobRecord },
    });
    h.getRecruiterPostedInternshipById.mockResolvedValue({ success: false });
    h.getRecruiterApplications.mockResolvedValue({ success: true, data: { applications: [] } });
    h.updateJob.mockResolvedValue({
      success: true,
      data: { data: { _id: draftJobRecord._id, status: "DRAFT" } },
    });
    h.deleteJob.mockResolvedValue({ success: true });
  });

  it("renders Edit Job immediately to the left of Delete Job on Draft Job Details and shows Draft badge", async () => {
    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: `/recruiter/jobs/details/${draftJobRecord._id}`,
            state: { jobData: draftJobRecord, jobId: draftJobRecord._id },
          },
        ]}
      >
        <Routes>
          <Route path="/recruiter/jobs/details/:id" element={<JobDetails />} />
        </Routes>
      </MemoryRouter>
    );

    const editBtn = await screen.findByRole("button", { name: /^Edit Job$/i });
    const deleteBtn = screen.getByRole("button", { name: /^Delete Job$/i });
    expect(editBtn).toBeInTheDocument();
    expect(deleteBtn).toBeInTheDocument();

    // Verify Edit Job sits directly before Delete Job inside the same top-right action container
    expect(editBtn.parentElement).toBe(deleteBtn.parentElement);
    const buttons = Array.from(editBtn.parentElement.querySelectorAll("button"));
    expect(buttons.indexOf(editBtn)).toBeLessThan(buttons.indexOf(deleteBtn));
    expect(buttons).toEqual([editBtn, deleteBtn]);

    expect(screen.getByText("Draft")).toBeInTheDocument();
  });

  it("does not render Edit Job for non-Draft job statuses (PUBLISHED, CLOSED, UNDER_REVIEW, REJECTED)", async () => {
    for (const status of ["PUBLISHED", "CLOSED", "UNDER_REVIEW", "REJECTED"]) {
      const record = { ...draftJobRecord, _id: `job-${status}`, status };
      h.getRecruiterPostedJobById.mockResolvedValueOnce({
        success: true,
        data: { data: record },
      });

      const { unmount } = render(
        <MemoryRouter
          initialEntries={[
            {
              pathname: `/recruiter/jobs/details/${record._id}`,
              state: { jobData: record, jobId: record._id },
            },
          ]}
        >
          <Routes>
            <Route path="/recruiter/jobs/details/:id" element={<JobDetails />} />
          </Routes>
        </MemoryRouter>
      );

      await screen.findByRole("button", { name: /^Delete Job$/i });
      expect(screen.queryByRole("button", { name: /^Edit Job$/i })).not.toBeInTheDocument();
      unmount();
    }
  });

  it("does not render Edit Job on Draft Internship Details", async () => {
    const draftInternship = {
      _id: "int-draft-1",
      internshipId: "HSPI01",
      title: "Frontend Intern",
      status: "DRAFT",
      stipend: { amount: 15000, currency: "INR", type: "MONTHLY" },
      internshipDuration: "3 Months",
    };
    h.getRecruiterPostedInternshipById.mockResolvedValueOnce({
      success: true,
      data: { data: draftInternship },
    });

    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: `/recruiter/internships/details/${draftInternship._id}`,
            state: { internshipData: draftInternship, internshipId: draftInternship._id },
          },
        ]}
      >
        <Routes>
          <Route path="/recruiter/internships/details/:id" element={<InternshipDetails />} />
        </Routes>
      </MemoryRouter>
    );

    await screen.findByRole("button", { name: /^Delete Internship$/i });
    expect(screen.queryByRole("button", { name: /^Edit Job$/i })).not.toBeInTheDocument();
  });

  it("navigates from Draft Job Details to PostJob, pre-populates fields, updates existing draft ID, and preserves DRAFT status", async () => {
    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: `/recruiter/jobs/details/${draftJobRecord._id}`,
            state: { jobData: draftJobRecord, jobId: draftJobRecord._id },
          },
        ]}
      >
        <LocationObserver />
        <Routes>
          <Route path="/recruiter/jobs/details/:id" element={<JobDetails />} />
          <Route path="/recruiter/post-job" element={<PostJob />} />
          <Route path="/recruiter/jobs" element={<div data-testid="recruiter-jobs-list" />} />
        </Routes>
      </MemoryRouter>
    );

    const editBtn = await screen.findByRole("button", { name: /^Edit Job$/i });
    fireEvent.click(editBtn);

    await waitFor(() => {
      expect(screen.getByTestId("location-observer")).toHaveTextContent(
        `/recruiter/post-job?edit=${draftJobRecord._id}`
      );
    });

    await waitFor(() => {
      expect(screen.getByLabelText("About the Role").value).toBe("<p>Build recruiter experiences</p>");
    });

    expect(screen.getByLabelText(/Profile \/ Role/i).value).toBe("Senior Frontend Engineer");
    expect(screen.getByLabelText("Roles and Responsibility").value).toBe(
      "<ul><li>Own React workflows</li></ul>"
    );
    expect(screen.getByText("React")).toBeInTheDocument();
    expect(screen.getByText("TailwindCSS")).toBeInTheDocument();
    expect(screen.getByLabelText(/Who Can Apply/i).value).toBe("B.Tech / B.E. or equivalent");
    expect(screen.getByLabelText("Additional Employee Benefits").value).toBe("Learning budget");
    expect(screen.getByLabelText("Additional Information").value).toBe("Flexible working hours");

    // Edit field and click Save as Draft
    fireEvent.change(screen.getByLabelText("Additional Information"), {
      target: { value: "Updated interview steps for draft" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save as Draft/i }));

    await waitFor(() => expect(h.updateJob).toHaveBeenCalledTimes(1));
    expect(h.createJob).not.toHaveBeenCalled();
    expect(h.updateJob.mock.calls[0][0]).toBe(draftJobRecord._id);
    expect(h.updateJob.mock.calls[0][1].status).toBe("DRAFT");
    expect(h.updateJob.mock.calls[0][1].additionalInfo).toBe("Updated interview steps for draft");

    await waitFor(() => {
      expect(screen.getByTestId("recruiter-jobs-list")).toBeInTheDocument();
    });
  });

  it("navigates to /recruiter-manage-hiring/post-job when Edit Job is clicked on managed-hiring route", async () => {
    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: `/recruiter-manage-hiring/jobs/details/${draftJobRecord._id}`,
            state: { jobData: draftJobRecord, jobId: draftJobRecord._id },
          },
        ]}
      >
        <LocationObserver />
        <Routes>
          <Route path="/recruiter-manage-hiring/jobs/details/:id" element={<JobDetails />} />
          <Route
            path="/recruiter-manage-hiring/post-job"
            element={<div data-testid="managed-post-job" />}
          />
        </Routes>
      </MemoryRouter>
    );

    const editBtn = await screen.findByRole("button", { name: /^Edit Job$/i });
    fireEvent.click(editBtn);

    await waitFor(() => {
      expect(screen.getByTestId("managed-post-job")).toBeInTheDocument();
      expect(screen.getByTestId("location-observer")).toHaveTextContent(
        `/recruiter-manage-hiring/post-job?edit=${draftJobRecord._id}`
      );
    });
  });

  it("keeps existing Delete Job action working cleanly for Draft jobs", async () => {
    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: `/recruiter/jobs/details/${draftJobRecord._id}`,
            state: { jobData: draftJobRecord, jobId: draftJobRecord._id },
          },
        ]}
      >
        <Routes>
          <Route path="/recruiter/jobs/details/:id" element={<JobDetails />} />
          <Route path="/recruiter/jobs" element={<div data-testid="jobs-after-delete" />} />
        </Routes>
      </MemoryRouter>
    );

    const deleteBtn = await screen.findByRole("button", { name: /^Delete Job$/i });
    fireEvent.click(deleteBtn);

    const confirmBtn = await screen.findByRole("button", { name: /Yes, Delete/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(h.deleteJob).toHaveBeenCalledWith(draftJobRecord._id);
      expect(screen.getByTestId("jobs-after-delete")).toBeInTheDocument();
    });
  });
});
