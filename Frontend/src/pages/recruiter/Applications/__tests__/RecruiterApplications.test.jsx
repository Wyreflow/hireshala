import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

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
  getCandidateApplicationProfile,
  updateRecruiterApplicationStatus,
} from "../../../../services/recruiter/recruiter-candidate&interview";
import {
  mapRecruiterApplication,
  formatOpportunityCompensation,
} from "../../common/applicationHelper";
import ApplicationTable from "../ApplicationTable";
import CandidateProfilePanel from "../CandidateProfilePanel";
import Applications from "../Applications";

describe("Recruiter Applications mapping & rendering", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  describe("mapRecruiterApplication & formatOpportunityCompensation", () => {
    it("extracts mobile from personal.contactNumber, skills from preferences.skills, and job package range", () => {
      const mapped = mapRecruiterApplication({
        _id: "app-1",
        applicationType: "JOB",
        status: "APPLIED",
        candidateId: {
          _id: "u-1",
          firstName: "Asha",
          lastName: "Rao",
          email: "asha@example.com",
          personal: { contactNumber: "9876543210" },
          preferences: { skills: ["React", "Node.js"] },
        },
        jobId: {
          _id: "job-1",
          title: "Backend Engineer",
          department: "Engineering",
          package: { isNotDisclosed: false, minCTC: 600000, maxCTC: 1000000 },
        },
      });

      expect(mapped.phone).toBe("9876543210");
      expect(mapped.mobile).toBe("9876543210");
      expect(mapped.skills).toBe("React, Node.js");
      expect(mapped.department).toBe("Engineering");
      expect(mapped.salary).toBe("₹6,00,000 - ₹10,00,000");
      expect(mapped.type).toBe("Full Time");
    });

    it("formats paid internship stipend, unpaid internship, undisclosed job, and single-bound CTC without hardcoded fallbacks", () => {
      const paidIntern = mapRecruiterApplication({
        _id: "app-2",
        applicationType: "INTERNSHIP",
        status: "APPLIED",
        candidateId: {
          _id: "u-2",
          firstName: "Nand",
          lastName: "Sharma",
          email: "nand@example.com",
          personal: { whatsappNumber: "9123456789" },
          skills: ["Python", "SQL"],
        },
        internshipId: {
          _id: "int-1",
          title: "Software Engineer",
          department: "Product",
          internshipType: "Paid",
          stipend: { min: 15000, max: 20000 },
        },
      });

      expect(paidIntern.phone).toBe("9123456789");
      expect(paidIntern.skills).toBe("Python, SQL");
      expect(paidIntern.salary).toBe("₹15,000 - ₹20,000/month");
      expect(paidIntern.type).toBe("Internship");

      const unpaidIntern = mapRecruiterApplication({
        _id: "app-3",
        applicationType: "INTERNSHIP",
        internshipId: {
          _id: "int-2",
          title: "Design Intern",
          internshipType: "Unpaid",
          stipend: { min: 0, max: 0 },
        },
      });
      expect(unpaidIntern.salary).toBe("Unpaid");

      const undisclosedJob = mapRecruiterApplication({
        _id: "app-4",
        applicationType: "JOB",
        jobId: {
          _id: "job-2",
          title: "Analyst",
          package: { isNotDisclosed: true, minCTC: null, maxCTC: null },
        },
      });
      expect(undisclosedJob.salary).toBe("Not Disclosed");

      const minOnlyJob = mapRecruiterApplication({
        _id: "app-5",
        applicationType: "JOB",
        jobId: {
          _id: "job-3",
          title: "QA",
          package: { isNotDisclosed: false, minCTC: 500000, maxCTC: null },
        },
      });
      expect(minOnlyJob.salary).toBe("₹5,00,000");

      const missingOppData = mapRecruiterApplication({
        _id: "app-6",
        applicationType: "JOB",
        jobId: { _id: "job-4", title: "Support" },
      });
      expect(missingOppData.salary).toBe("");
      expect(missingOppData.phone).toBe("");
      expect(missingOppData.skills).toBe("");

      expect(formatOpportunityCompensation({ internshipType: "Paid", stipend: { min: 12000, max: 0 } }, true)).toBe("₹12,000/month");
      expect(formatOpportunityCompensation({ package: { isNotDisclosed: false, minCTC: null, maxCTC: 800000 } }, false)).toBe("₹8,00,000");
    });

    it("preserves Shortlisted and Selected default status mapping with updated fields", () => {
      const shortlisted = mapRecruiterApplication(
        {
          _id: "app-s",
          applicationType: "JOB",
          candidateId: {
            firstName: "A",
            lastName: "B",
            personal: { contactNumber: "9000011111" },
            preferences: { skills: ["Go"] },
          },
          jobId: { title: "Go Dev", package: { minCTC: 900000, maxCTC: 1200000 } },
        },
        0,
        "SHORTLISTED"
      );
      expect(shortlisted.status).toBe("Shortlisted");
      expect(shortlisted.phone).toBe("9000011111");
      expect(shortlisted.skills).toBe("Go");
      expect(shortlisted.salary).toBe("₹9,00,000 - ₹12,00,000");

      const selected = mapRecruiterApplication(
        {
          _id: "app-sel",
          applicationType: "INTERNSHIP",
          candidateId: {
            firstName: "C",
            lastName: "D",
            personal: { contactNumber: "9000022222" },
            skills: ["Figma"],
          },
          internshipId: { title: "UI Intern", internshipType: "Paid", stipend: { min: 10000, max: 10000 } },
        },
        0,
        "ACCEPTED"
      );
      expect(selected.status).toBe("Selected");
      expect(selected.phone).toBe("9000022222");
      expect(selected.skills).toBe("Figma");
      expect(selected.salary).toBe("₹10,000/month");
    });
  });

  describe("ApplicationTable rendering", () => {
    it("displays mobile, skills, and corresponding job/internship compensation for multiple applicants", () => {
      const rows = [
        mapRecruiterApplication({
          _id: "r-1",
          applicationType: "JOB",
          status: "APPLIED",
          candidateId: {
            _id: "c-1",
            firstName: "Asha",
            lastName: "Rao",
            email: "asha@example.com",
            personal: { contactNumber: "9876543210" },
            preferences: { skills: ["React", "Node.js"] },
          },
          jobId: {
            _id: "j-1",
            title: "Frontend Dev",
            department: "Engineering",
            package: { isNotDisclosed: false, minCTC: 600000, maxCTC: 900000 },
          },
        }),
        mapRecruiterApplication({
          _id: "r-2",
          applicationType: "INTERNSHIP",
          status: "APPLIED",
          candidateId: {
            _id: "c-2",
            firstName: "Nand",
            lastName: "Sharma",
            email: "nand@example.com",
            personal: { contactNumber: "9988776655" },
            preferences: { skills: ["Java", "Spring Boot"] },
          },
          internshipId: {
            _id: "i-1",
            title: "Software Intern",
            department: "Platform",
            internshipType: "Paid",
            stipend: { min: 15000, max: 25000 },
          },
        }),
        mapRecruiterApplication({
          _id: "r-3",
          applicationType: "INTERNSHIP",
          status: "APPLIED",
          candidateId: {
            _id: "c-3",
            firstName: "Mia",
            lastName: "Das",
            email: "mia@example.com",
            personal: {},
            preferences: { skills: [] },
          },
          internshipId: {
            _id: "i-2",
            title: "Content Intern",
            internshipType: "Unpaid",
            stipend: { min: 0, max: 0 },
          },
        }),
      ];

      render(<ApplicationTable candidates={rows} pagination={{ page: 1, limit: 10, total: 3, totalPages: 1 }} />);

      expect(screen.getByText("9876543210")).toBeInTheDocument();
      expect(screen.getByText("React, Node.js")).toBeInTheDocument();
      expect(screen.getByText("₹6,00,000 - ₹9,00,000")).toBeInTheDocument();

      expect(screen.getByText("9988776655")).toBeInTheDocument();
      expect(screen.getByText("Java, Spring Boot")).toBeInTheDocument();
      expect(screen.getByText("₹15,000 - ₹25,000/month")).toBeInTheDocument();

      expect(screen.getByText("Unpaid")).toBeInTheDocument();
      const bodyRows = screen.getAllByRole("row").slice(1);
      expect(within(bodyRows[2]).getAllByText("—").length).toBeGreaterThanOrEqual(2);
    });

    it("renders Email immediately after Candidate, keeps Candidate name only, removes Engineering label, and handles missing emails", () => {
      const rows = [
        mapRecruiterApplication({
          _id: "r-email-1",
          applicationType: "JOB",
          status: "APPLIED",
          candidateId: {
            _id: "c-e1",
            firstName: "Asha",
            lastName: "Rao",
            email: "asha@gmail.com",
            personal: { contactNumber: "9876543210" },
            preferences: { skills: ["React"] },
          },
          jobId: {
            _id: "j-e1",
            title: "Frontend Engineer",
            department: "Engineering",
            package: { minCTC: 600000, maxCTC: 900000 },
          },
        }),
        mapRecruiterApplication({
          _id: "r-email-2",
          applicationType: "JOB",
          status: "SHORTLISTED",
          candidateId: {
            _id: "c-e2",
            firstName: "Vikram",
            lastName: "Patel",
            email: "",
            personal: { contactNumber: "9998887776" },
            preferences: { skills: ["Node.js"] },
          },
          jobId: {
            _id: "j-e2",
            title: "Backend Developer",
            department: "Engineering",
            package: { minCTC: 700000, maxCTC: 1100000 },
          },
        }),
      ];

      const onPageChange = vi.fn();
      const onLimitChange = vi.fn();
      const onViewProfile = vi.fn();

      render(
        <ApplicationTable
          candidates={rows}
          pagination={{ page: 1, limit: 10, total: 15, totalPages: 2 }}
          onPageChange={onPageChange}
          onLimitChange={onLimitChange}
          onViewProfile={onViewProfile}
        />
      );

      const headers = screen.getAllByRole("columnheader").map((th) => th.textContent.trim());
      expect(headers).toEqual([
        "S.NO.",
        "CANDIDATE",
        "EMAIL",
        "POSITION",
        "TYPE",
        "MOBILE NO.",
        "EXPERIENCE",
        "SKILLS",
        "SALARY / STIPEND",
        "STATUS",
        "ACTION",
      ]);

      const bodyRows = screen.getAllByRole("row").slice(1);
      const firstCells = within(bodyRows[0]).getAllByRole("cell");
      expect(firstCells[1]).toHaveTextContent("Asha Rao");
      expect(firstCells[1]).not.toHaveTextContent("asha@gmail.com");
      expect(firstCells[2]).toHaveTextContent("asha@gmail.com");
      expect(firstCells[3]).toHaveTextContent("Frontend Engineer");
      expect(firstCells[3]).not.toHaveTextContent("Engineering");
      expect(within(bodyRows[0]).getAllByText("asha@gmail.com")).toHaveLength(1);
      expect(screen.queryByText("Engineering")).not.toBeInTheDocument();

      const secondCells = within(bodyRows[1]).getAllByRole("cell");
      expect(secondCells[1]).toHaveTextContent("Vikram Patel");
      expect(secondCells[2]).toHaveTextContent("—");
      expect(secondCells[3]).toHaveTextContent("Backend Developer");
      expect(secondCells[3]).not.toHaveTextContent("Engineering");

      fireEvent.click(within(firstCells[1]).getByText("Asha Rao"));
      expect(onViewProfile).toHaveBeenCalledWith(rows[0]);

      fireEvent.click(screen.getByRole("button", { name: "Next page" }));
      expect(onPageChange).toHaveBeenCalledWith(2);

      fireEvent.change(screen.getByLabelText("Rows per page"), { target: { value: "25" } });
      expect(onLimitChange).toHaveBeenCalledWith(25);
    });

    it("renders loading and empty states spanning all 11 columns", () => {
      const { rerender } = render(
        <ApplicationTable candidates={[]} loading={true} pagination={{ page: 1, limit: 10, total: 0, totalPages: 1 }} />
      );
      const loadingCells = screen.getAllByRole("row").slice(1)[0].querySelectorAll("td");
      expect(loadingCells[0]).toHaveAttribute("colspan", "11");

      rerender(
        <ApplicationTable candidates={[]} loading={false} pagination={{ page: 1, limit: 10, total: 0, totalPages: 1 }} />
      );
      const emptyCell = screen.getByText("No applications found").closest("td");
      expect(emptyCell).toHaveAttribute("colspan", "11");
    });
  });

  describe("CandidateProfilePanel & Applications integration", () => {
    it("displays phone, skills, and appropriate compensation label in CandidateProfilePanel", () => {
      const jobCandidate = mapRecruiterApplication({
        _id: "app-job",
        applicationType: "JOB",
        status: "APPLIED",
        candidateId: {
          firstName: "Asha",
          lastName: "Rao",
          email: "asha@example.com",
          personal: { contactNumber: "9876543210" },
          preferences: { skills: ["React", "TypeScript"] },
        },
        jobId: {
          title: "Backend Engineer",
          department: "Engineering",
          package: { minCTC: 800000, maxCTC: 1200000 },
        },
      });

      render(<CandidateProfilePanel candidate={jobCandidate} isOpen={true} onClose={() => {}} />);

      expect(screen.getByText("Salary / CTC")).toBeInTheDocument();
      expect(screen.getByText("₹8,00,000 - ₹12,00,000")).toBeInTheDocument();
      expect(screen.getByText("9876543210")).toBeInTheDocument();
      expect(screen.getByText("React")).toBeInTheDocument();
      expect(screen.getByText("TypeScript")).toBeInTheDocument();
    });

    it("loads applications and preserves mobile, skills, and stipend when opening CandidateProfilePanel", async () => {
      getRecruiterApplicationStats.mockResolvedValue({
        success: true,
        data: { total: 1, applied: 1, shortlisted: 0, selected: 0 },
      });
      getRecruiterApplications.mockResolvedValue({
        success: true,
        data: {
          applications: [
            {
              _id: "app-10",
              applicationType: "INTERNSHIP",
              status: "APPLIED",
              candidateId: {
                _id: "u-10",
                firstName: "Nand",
                lastName: "Sharma",
                email: "nand@example.com",
                personal: { contactNumber: "9111222333" },
                skills: ["JavaScript", "CSS"],
              },
              internshipId: {
                _id: "int-10",
                title: "software engineer",
                department: "Engineering",
                internshipType: "Paid",
                stipend: { min: 10000, max: 15000 },
              },
            },
          ],
          pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
        },
      });
      getCandidateApplicationProfile.mockResolvedValue({
        success: true,
        data: {
          _id: "app-10",
          applicationType: "INTERNSHIP",
          candidate: {
            name: "Nand Sharma",
            email: "nand@example.com",
            phone: "9111222333",
            skills: ["JavaScript", "CSS"],
            experience: {
              fullTimeExperiences: [
                {
                  jobTitle: "Frontend Developer",
                  companyName: "Acme Ltd",
                  startDate: "2022-01-01",
                  endDate: "2023-02-01",
                },
              ],
              internshipExperiences: [
                {
                  jobTitle: "Web Development Intern",
                  companyName: "Beta Labs",
                  startDate: "2024-01-01",
                  endDate: "2024-03-01",
                },
                {
                  jobTitle: "UX Design Intern",
                  companyName: "Gamma Studio",
                  startDate: "2025-11-01",
                  currentlyWorking: false,
                },
              ],
            },
          },
          internshipId: {
            _id: "int-10",
            title: "software engineer",
            department: "Engineering",
            internshipType: "Paid",
            stipend: { min: 10000, max: 15000 },
          },
          resume: { url: "https://example.com/nand.pdf" },
        },
      });

      render(
        <MemoryRouter>
          <Applications />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText("9111222333")).toBeInTheDocument();
      });
      expect(screen.getByText("JavaScript, CSS")).toBeInTheDocument();
      expect(screen.getByText("₹10,000 - ₹15,000/month")).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /^View$/i }));

      await waitFor(() => {
        expect(getCandidateApplicationProfile).toHaveBeenCalledWith("app-10");
        expect(screen.getByText("Monthly Stipend")).toBeInTheDocument();
      });
      expect(screen.getAllByText("9111222333").length).toBeGreaterThanOrEqual(2);
      expect(screen.getByText("JavaScript")).toBeInTheDocument();
      expect(screen.getByText("CSS")).toBeInTheDocument();
      expect(screen.getByText("Frontend Developer")).toBeInTheDocument();
      expect(screen.getByText("Acme Ltd")).toBeInTheDocument();
      expect(screen.getByText("Web Development Intern")).toBeInTheDocument();
      expect(screen.getByText("Beta Labs")).toBeInTheDocument();
      expect(screen.getByText("UX Design Intern")).toBeInTheDocument();
      expect(screen.getByText("Period: Nov 2025 - Present")).toBeInTheDocument();
      expect(screen.getAllByText("Internship Experience")).toHaveLength(2);
      expect(screen.getByText("Full-Time Work Experience")).toBeInTheDocument();
      expect(screen.getAllByText("Experience: 1 year 1 month").length).toBeGreaterThan(0);
      expect(screen.getAllByText("Experience: 2 months").length).toBeGreaterThan(0);
    });

    it("does not render Reject, Shortlist, or Select Candidate in CandidateProfilePanel for Applied candidates", async () => {
      const appliedCandidate = mapRecruiterApplication({
        _id: "app-applied",
        applicationType: "JOB",
        status: "APPLIED",
        candidateId: {
          firstName: "Asha",
          lastName: "Rao",
          email: "asha@example.com",
          personal: { contactNumber: "9876543210" },
          preferences: { skills: ["React"] },
        },
        jobId: {
          title: "Frontend Engineer",
          department: "Engineering",
          package: { minCTC: 600000, maxCTC: 900000 },
        },
      });

      const onUpdateStatus = vi.fn().mockResolvedValue(undefined);
      const onClose = vi.fn();

      render(
        <CandidateProfilePanel
          candidate={appliedCandidate}
          isOpen={true}
          onClose={onClose}
          onUpdateStatus={onUpdateStatus}
        />
      );

      expect(screen.queryByRole("button", { name: /^Shortlist$/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /^Reject$/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /^Select Candidate$/i })).not.toBeInTheDocument();
    });

    it.each(["Shortlisted", "SHORTLISTED", "shortlisted"])(
      "does not render Reject, Shortlist, or Select Candidate in CandidateProfilePanel when status is %s",
      async (rawStatus) => {
        const shortlistedCandidate = {
          id: "app-shortlisted",
          applicationId: "app-shortlisted",
          name: "Asha Rao",
          email: "asha@example.com",
          role: "Frontend Engineer",
          department: "Engineering",
          type: "Full Time",
          status: rawStatus,
        };

        const onUpdateStatus = vi.fn().mockResolvedValue(undefined);
        const onClose = vi.fn();

        render(
          <CandidateProfilePanel
            candidate={shortlistedCandidate}
            isOpen={true}
            onClose={onClose}
            onUpdateStatus={onUpdateStatus}
          />
        );

        expect(screen.queryByRole("button", { name: /^Shortlist$/i })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /^Reject$/i })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /^Select Candidate$/i })).not.toBeInTheDocument();
        expect(screen.getByText("Shortlisted")).toBeInTheDocument();
      }
    );

    it("keeps main table Shortlist functional and hides Shortlist in View panel after shortlisting", async () => {
      getRecruiterApplicationStats.mockResolvedValue({
        success: true,
        data: { total: 1, applied: 1, shortlisted: 0, selected: 0 },
      });

      const baseApp = {
        _id: "app-20",
        applicationType: "JOB",
        candidateId: {
          _id: "u-20",
          firstName: "Asha",
          lastName: "Rao",
          email: "asha@example.com",
          personal: { contactNumber: "9876543210" },
          preferences: { skills: ["React", "TypeScript"] },
        },
        jobId: {
          _id: "j-20",
          title: "Frontend Engineer",
          department: "Engineering",
          package: { minCTC: 600000, maxCTC: 900000 },
        },
      };

      getRecruiterApplications
        .mockResolvedValueOnce({
          success: true,
          data: {
            applications: [{ ...baseApp, status: "APPLIED" }],
            pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
          },
        })
        .mockResolvedValue({
          success: true,
          data: {
            applications: [{ ...baseApp, status: "SHORTLISTED" }],
            pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
          },
        });

      updateRecruiterApplicationStatus.mockResolvedValue({
        success: true,
        data: { status: "SHORTLISTED" },
      });

      getCandidateApplicationProfile.mockResolvedValue({
        success: true,
        data: {
          _id: "app-20",
          applicationType: "JOB",
          status: "SHORTLISTED",
          candidate: {
            name: "Asha Rao",
            email: "asha@example.com",
            phone: "9876543210",
            skills: ["React", "TypeScript"],
          },
          jobId: baseApp.jobId,
          resume: { url: "https://example.com/asha.pdf" },
        },
      });

      render(
        <MemoryRouter>
          <Applications />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText("Asha Rao")).toBeInTheDocument();
      });

      const tableShortlistBtn = screen.getByRole("button", { name: /^Shortlist$/i });
      fireEvent.click(tableShortlistBtn);

      const confirmShortlistBtn = await screen.findByRole("button", { name: /Yes, Shortlist/i });
      fireEvent.click(confirmShortlistBtn);

      await waitFor(() => {
        expect(updateRecruiterApplicationStatus).toHaveBeenCalledWith("app-20", "SHORTLISTED");
      });

      await waitFor(() => {
        expect(screen.queryByRole("button", { name: /^Shortlist$/i })).not.toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole("button", { name: /^View$/i }));

      await waitFor(() => {
        expect(getCandidateApplicationProfile).toHaveBeenCalledWith("app-20");
        expect(screen.getByText("Candidate Application")).toBeInTheDocument();
      });

      const panel = screen.getByText("Candidate Application").closest("div").parentElement.parentElement;
      expect(within(panel).queryByRole("button", { name: /^Shortlist$/i })).not.toBeInTheDocument();
      expect(within(panel).queryByRole("button", { name: /^Reject$/i })).not.toBeInTheDocument();
      expect(within(panel).queryByRole("button", { name: /^Select Candidate$/i })).not.toBeInTheDocument();
    });

    it("verifies Normal Recruiter Portal Candidate Applications table columns, email separation, Engineering removal, filters, and pagination", async () => {
      getRecruiterApplicationStats.mockResolvedValue({
        success: true,
        data: { total: 15, applied: 10, shortlisted: 3, selected: 2 },
      });

      const normalApps = [
        {
          _id: "app-nr-1",
          applicationType: "JOB",
          status: "APPLIED",
          candidateId: {
            _id: "u-nr-1",
            firstName: "Kiran",
            lastName: "Mehta",
            email: "kiran.mehta@gmail.com",
            personal: { contactNumber: "9876500001" },
            preferences: { skills: ["React", "GraphQL"] },
          },
          jobId: {
            _id: "j-nr-1",
            title: "Fullstack Developer",
            department: "Engineering",
            package: { isNotDisclosed: false, minCTC: 800000, maxCTC: 1400000 },
          },
        },
        {
          _id: "app-nr-2",
          applicationType: "INTERNSHIP",
          status: "SHORTLISTED",
          candidateId: {
            _id: "u-nr-2",
            firstName: "Ananya",
            lastName: "Roy",
            email: "   ",
            personal: { contactNumber: "9876500002" },
            skills: ["Figma"],
          },
          internshipId: {
            _id: "i-nr-2",
            title: "UI/UX Intern",
            department: "Engineering",
            internshipType: "Paid",
            stipend: { min: 10000, max: 12000 },
          },
        },
      ];

      getRecruiterApplications.mockImplementation(async (params = {}) => ({
        success: true,
        data: {
          applications: normalApps,
          pagination: { page: params.page || 1, limit: params.limit || 10, total: 15, totalPages: 2 },
        },
      }));

      render(
        <MemoryRouter initialEntries={["/recruiter/applications"]}>
          <Applications />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText("Kiran Mehta")).toBeInTheDocument();
      });

      const headers = screen.getAllByRole("columnheader").map((th) => th.textContent.trim());
      expect(headers[1]).toBe("CANDIDATE");
      expect(headers[2]).toBe("EMAIL");
      expect(headers[3]).toBe("POSITION");

      const bodyRows = screen.getAllByRole("row").slice(1);
      const row1Cells = within(bodyRows[0]).getAllByRole("cell");
      expect(row1Cells[1]).toHaveTextContent("Kiran Mehta");
      expect(row1Cells[1]).not.toHaveTextContent("kiran.mehta@gmail.com");
      expect(row1Cells[2]).toHaveTextContent("kiran.mehta@gmail.com");
      expect(row1Cells[3]).toHaveTextContent("Fullstack Developer");
      expect(row1Cells[3]).not.toHaveTextContent("Engineering");
      expect(within(bodyRows[0]).getAllByText("kiran.mehta@gmail.com")).toHaveLength(1);

      const row2Cells = within(bodyRows[1]).getAllByRole("cell");
      expect(row2Cells[1]).toHaveTextContent("Ananya Roy");
      expect(row2Cells[2]).toHaveTextContent("—");
      expect(row2Cells[3]).toHaveTextContent("UI/UX Intern");
      expect(row2Cells[3]).not.toHaveTextContent("Engineering");
      expect(screen.queryByText("Engineering")).not.toBeInTheDocument();

      // Filters work
      const comboboxes = screen.getAllByRole("combobox");
      const statusSelect = comboboxes.find((el) =>
        within(el).queryByRole("option", { name: "All Status" })
      );
      fireEvent.change(statusSelect, { target: { value: "Shortlisted" } });
      await waitFor(() => {
        expect(getRecruiterApplications).toHaveBeenCalledWith(
          expect.objectContaining({ status: "SHORTLISTED", page: 1 })
        );
      });

      // Pagination works
      fireEvent.click(screen.getByRole("button", { name: "Next page" }));
      await waitFor(() => {
        expect(getRecruiterApplications).toHaveBeenCalledWith(
          expect.objectContaining({ page: 2, limit: 10 })
        );
      });
    });

    it("renders Not Shortlisted only during initial screening stages and updates directly without confirmation modal", async () => {
      getRecruiterApplicationStats.mockResolvedValue({
        success: true,
        data: { total: 5, applied: 2, shortlisted: 1, selected: 1 },
      });
      const sampleApps = [
        ["app-ns-1", "APPLIED", "Meera", "Nair", "meera@example.com", "QA Engineer"],
        ["app-ns-2", "SHORTLISTED", "Arjun", "Verma", "arjun@example.com", "DevOps Engineer"],
        ["app-ns-3", "INTERVIEW_SCHEDULED", "Sneha", "Iyer", "sneha@example.com", "Data Analyst"],
        ["app-ns-4", "SELECTED", "Kunal", "Das", "kunal@example.com", "SDE"],
        ["app-ns-5", "REJECTED", "Pooja", "Sen", "pooja@example.com", "UI Designer"],
      ].map(([id, appStatus, firstName, lastName, email, title], idx) => ({
        _id: id,
        applicationType: "JOB",
        status: appStatus,
        candidateId: { _id: `u-ns-${idx + 1}`, firstName, lastName, email },
        jobId: { _id: `j-ns-${idx + 1}`, title },
      }));

      getRecruiterApplications.mockResolvedValue({
        success: true,
        data: {
          applications: sampleApps,
          pagination: { page: 1, limit: 10, total: 5, totalPages: 1 },
        },
      });
      updateRecruiterApplicationStatus.mockResolvedValue({
        success: true,
        data: { applicationId: "app-ns-1", status: "NOT_SHORTLISTED" },
      });

      render(
        <MemoryRouter>
          <Applications />
        </MemoryRouter>
      );

      // Only the APPLIED row has the Not Shortlisted button; SHORTLISTED, INTERVIEW_SCHEDULED, SELECTED, REJECTED do not
      const notShortlistedBtns = await screen.findAllByRole("button", {
        name: /^Not Shortlisted$/i,
      });
      expect(notShortlistedBtns).toHaveLength(1);

      const meeraRow = screen.getByText("Meera Nair").closest("tr");
      expect(within(meeraRow).getByRole("button", { name: /^Not Shortlisted$/i })).toBeInTheDocument();

      for (const hiddenName of ["Arjun Verma", "Sneha Iyer", "Kunal Das", "Pooja Sen"]) {
        const row = screen.getByText(hiddenName).closest("tr");
        expect(within(row).queryByRole("button", { name: /^Not Shortlisted$/i })).not.toBeInTheDocument();
      }

      fireEvent.click(notShortlistedBtns[0]);

      // Must call backend directly without opening a confirmation modal
      expect(screen.queryByRole("button", { name: /Yes,/i })).not.toBeInTheDocument();
      await waitFor(() => {
        expect(updateRecruiterApplicationStatus).toHaveBeenCalledWith(
          "app-ns-1",
          "NOT_SHORTLISTED"
        );
      });
    });

    it("renders Shortlist, Select, and Reject actions for INTERVIEW_SCHEDULED candidates and updates status", async () => {
      getRecruiterApplicationStats.mockResolvedValue({
        success: true,
        data: { total: 1, pendingInterview: 1, shortlisted: 0, selected: 0 },
      });

      getRecruiterApplications.mockResolvedValue({
        success: true,
        data: {
          applications: [
            {
              _id: "app-int-1",
              applicationType: "JOB",
              status: "INTERVIEW_SCHEDULED",
              candidateId: {
                _id: "u-int-1",
                firstName: "Sneha",
                lastName: "Iyer",
                email: "sneha@example.com",
              },
              jobId: { _id: "j-int-1", title: "Data Analyst" },
            },
          ],
          pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
        },
      });
      updateRecruiterApplicationStatus.mockResolvedValue({
        success: true,
        data: { applicationId: "app-int-1", status: "SELECTED" },
      });

      render(
        <MemoryRouter>
          <Applications />
        </MemoryRouter>
      );

      const row = (await screen.findByText("Sneha Iyer")).closest("tr");
      expect(within(row).getByText("Interview Scheduled")).toBeInTheDocument();
      expect(within(row).getByRole("button", { name: /^Shortlist$/i })).toBeInTheDocument();
      expect(within(row).getByRole("button", { name: /^Select$/i })).toBeInTheDocument();
      expect(within(row).getByRole("button", { name: /^Reject$/i })).toBeInTheDocument();

      fireEvent.click(within(row).getByRole("button", { name: /^Select$/i }));
      const confirmBtn = await screen.findByRole("button", { name: /Yes, Select Candidate/i });
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(updateRecruiterApplicationStatus).toHaveBeenCalledWith(
          "app-int-1",
          "SELECTED"
        );
      });
    });
  });
});
