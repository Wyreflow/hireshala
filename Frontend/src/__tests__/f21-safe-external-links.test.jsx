import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import StudentAccounts from "../pages/admin/StudentAccounts/StudentAccounts";
import CompanyDetailsViewModal from "../pages/admin/PartnerCompanies/components/CompanyDetailsViewModal";
import CompanyDirectoryListTable from "../pages/admin/PartnerCompanies/components/CompanyDirectoryListTable";
import NotListedCompaniesTable from "../pages/admin/PartnerCompanies/components/NotListedCompaniesTable";
import RecruiterTable from "../pages/admin/RecruiterAccounts/Components/RecruiterTable";
import RecruiterAccountDetails from "../pages/admin/RecruiterAccounts/Components/RecruiterAccountDetails";
import VacancyDetailsModal from "../pages/admin/TotalVacancies/components/VacancyDetailsModal";
import VacancyTable from "../pages/admin/TotalVacancies/components/VacancyTable";
import JobPostsModal from "../pages/hrmanagerportal/components/JobPostsModal";
import CompanyDetailModal from "../pages/admin/ManagedHiringEnquiries/components/CompanyDetailModal";
import CompanyEnquiriesTable from "../pages/admin/ManagedHiringEnquiries/components/CompanyEnquiriesTable";
import ViewRecruiterModal from "../pages/admin/RecruiterAccounts/Components/ViewRecruiterModal";
import EnquiryDetailsModal from "../pages/admin/RecruiterManagement/components/EnquiryDetailsModal";
import { DetailItem } from "../pages/recruiter/RecruiterProfile/components/ProfileSection";
import ResumeSection from "../pages/Candidate/Profile/components/ResumeSection";
import ResumeUpload from "../pages/Candidate/components/ApplyShared/ResumeUpload";
import CandidateProfilePanel from "../pages/recruiter/Applications/CandidateProfilePanel";
import * as candidateApi from "../services/admin/candidate-management";
import * as managerService from "../services/admin/managerManagementService";
import toast from "react-hot-toast";

vi.mock("../services/admin/candidate-management", () => ({
  getCandidateAccountStats: vi.fn(),
  getCandidatesList: vi.fn(),
  exportCandidatesData: vi.fn(),
  toggleStudentStatus: vi.fn(),
  deleteStudent: vi.fn(),
  createStudent: vi.fn(),
  getStudentById: vi.fn(),
  updateStudentProfile: vi.fn(),
  uploadStudentResumeFile: vi.fn(),
  fetchStudentResumeBlob: vi.fn(),
}));

vi.mock("../pages/admin/StudentAccounts/components/StudentAccountsAnalytics", () => ({
  default: () => <div data-testid="analytics-mock" />,
}));

vi.mock("../services/admin/managerManagementService", () => ({
  getHrJobPosts: vi.fn(),
}));

vi.mock("../services/admin/admin-recruiter-plans", () => ({
  updateAdminRecruiterPlan: vi.fn(),
}));

vi.mock("react-hot-toast", () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe("F-21: Unsafe External URLs & window.open Prevention Across Components", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    candidateApi.getCandidateAccountStats.mockResolvedValue({ success: true, data: { totalAccounts: 1 } });
    candidateApi.getCandidatesList.mockResolvedValue({
      success: true,
      data: { students: [], pagination: { total: 0, totalPages: 1 } },
    });
    managerService.getHrJobPosts.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("blocks dangerous href schemes in Partner Companies tables/modal while keeping valid https links with noopener noreferrer", () => {
    render(
      <>
        <CompanyDetailsViewModal
          isOpen={true}
          onClose={vi.fn()}
          company={{ companyName: "Evil Corp", website: "javascript:alert(1)" }}
        />
        <CompanyDetailsViewModal
          isOpen={true}
          onClose={vi.fn()}
          company={{ companyName: "Good Corp", website: "https://goodcorp.example.com" }}
        />
        <CompanyDirectoryListTable
          companies={[
            { _id: "c1", companyName: "Bad Dir", companyWebsite: "data:text/html,<script>alert(1)</script>" },
            { _id: "c2", companyName: "Good Dir", companyWebsite: "https://dir.example.com" },
          ]}
        />
        <NotListedCompaniesTable
          companies={[
            { id: "n1", companyName: "Bad Unlisted", website: "//evil.example/phish" },
            { id: "n2", companyName: "Good Unlisted", website: "http://unlisted.example.org" },
          ]}
        />
      </>
    );

    const anchors = Array.from(document.querySelectorAll("a"));
    expect(anchors).toHaveLength(3);
    for (const anchor of anchors) {
      const href = anchor.getAttribute("href") || "";
      expect(href).toMatch(/^https?:\/\//);
      expect(anchor).toHaveAttribute("target", "_blank");
      expect(anchor).toHaveAttribute("rel", "noopener noreferrer");
    }
    expect(screen.getByText("javascript:alert(1)")).toBeInTheDocument();
    expect(screen.getByText("//evil.example/phish")).toBeInTheDocument();
  });

  it("sanitizes website, linkedinUrl, and linkedinCompanyPage in RecruiterTable and RecruiterAccountDetails", () => {
    render(
      <>
        <RecruiterTable
          rows={[
            { _id: "r1", recruiter: "Bad Recruiter", company: "Evil", website: "vbscript:msgbox(1)" },
            { _id: "r2", recruiter: "Good Recruiter", company: "Safe", website: "https://safe-recruiter.com" },
          ]}
          onViewRecruiter={vi.fn()}
        />
        <RecruiterAccountDetails
          recruiter={{
            _id: "r3",
            name: "Mixed Recruiter",
            email: "rec@example.com",
            linkedinUrl: "javascript:alert('xss')",
            website: "https://company.example.com/careers",
            linkedinCompanyPage: "data:text/html,hi",
          }}
          onBack={vi.fn()}
        />
      </>
    );

    const links = Array.from(document.querySelectorAll("a"));
    expect(links.map((a) => a.getAttribute("href"))).toEqual([
      "https://safe-recruiter.com/",
      "https://company.example.com/careers",
    ]);
    for (const link of links) {
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
  });

  it("blocks unsafe jobUrl/website/linkedin/instagram in VacancyDetailsModal, VacancyTable, and JobPostsModal while preserving safe links and internal paths", async () => {
    managerService.getHrJobPosts.mockResolvedValueOnce([
      { _id: "j1", jobTitle: "Evil Post", link: "javascript:alert(1)" },
      { _id: "j2", jobTitle: "Safe Post", link: "https://jobs.example.com/role/2" },
    ]);

    render(
      <>
        <VacancyDetailsModal
          isOpen={true}
          onClose={vi.fn()}
          vacancy={{
            id: "v1",
            jobTitle: "Engineer",
            jobUrl: "javascript:alert(1)",
            companyWebsite: "file:///etc/passwd",
            companyLinkedIn: "https://www.linkedin.com/company/hireshala",
            companyInstagram: null,
          }}
        />
        <VacancyTable
          vacancies={[
            { id: "v2", jobTitle: "Malicious Link Job", jobUrl: "javascript:alert(1)", opportunityKind: "JOB" },
            { id: "v3", jobId: "HSPJ10", jobTitle: "Fallback Internal Job", opportunityKind: "JOB" },
          ]}
          onSelectVacancy={vi.fn()}
        />
        <JobPostsModal isOpen={true} onClose={vi.fn()} hr={{ id: "hr1", name: "Admin", jobPosts: [] }} />
      </>
    );

    await waitFor(() => expect(screen.getByText("Safe Post")).toBeInTheDocument());

    const hrefs = Array.from(document.querySelectorAll("a")).map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual([
      "/jobs/v1",
      "https://www.linkedin.com/company/hireshala",
      "/jobs/v2",
      "/jobs/v3",
      "https://jobs.example.com/role/2",
    ]);
    expect(screen.getAllByText("file:///etc/passwd").length).toBeGreaterThan(0);
    expect(hrefs.some((href) => href?.includes("javascript:") || href?.includes("file:"))).toBe(false);
  });

  it("blocks unsafe downloadUrl in StudentAccounts.jsx window.open and allows safe https downloadUrl with noopener,noreferrer", async () => {
    const openSpy = vi.spyOn(window, "open").mockReturnValue(null);

    candidateApi.exportCandidatesData.mockResolvedValueOnce({
      success: true,
      data: { downloadUrl: "javascript:alert(document.cookie)" },
    });

    render(<StudentAccounts />);
    fireEvent.click(screen.getByRole("button", { name: /^Export$/i }));
    fireEvent.click(screen.getByRole("button", { name: /Export Table \(Excel\)/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Invalid or unsafe download URL"));
    expect(openSpy).not.toHaveBeenCalled();

    candidateApi.exportCandidatesData.mockResolvedValueOnce({
      success: true,
      data: { downloadUrl: "https://cdn.example.com/students-export.csv" },
    });

    fireEvent.click(screen.getByRole("button", { name: /^Export$/i }));
    fireEvent.click(screen.getByRole("button", { name: /Export Table \(Excel\)/i }));
    await waitFor(() =>
      expect(openSpy).toHaveBeenCalledWith(
        "https://cdn.example.com/students-export.csv",
        "_blank",
        "noopener,noreferrer"
      )
    );
  });

  it("blocks unsafe URLs across ManagedHiringEnquiries, ViewRecruiterModal, EnquiryDetailsModal, ProfileSection, and resume links", () => {
    render(
      <MemoryRouter>
        <CompanyDetailModal
          isOpen={true}
          onClose={vi.fn()}
          enquiry={{ companyName: "Co A", companyWebsite: "javascript:alert(1)" }}
        />
        <CompanyEnquiriesTable
          enquiries={[
            { id: "e1", companyName: "Co Bad", companyWebsite: "data:text/html,xss", status: "PENDING" },
            { id: "e2", companyName: "Co Good", companyWebsite: "https://cogood.example.com", status: "PENDING" },
          ]}
        />
        <ViewRecruiterModal
          isOpen={true}
          onClose={vi.fn()}
          recruiter={{
            name: "Rec",
            website: "javascript:alert(2)",
            linkedinProfile: "data:text/html,bad",
            linkedinCompanyPage: "https://linkedin.com/company/good",
            instagram: "javascript:alert(8)",
          }}
        />
        <EnquiryDetailsModal
          isOpen={true}
          onClose={vi.fn()}
          recruiter={{ name: "Enq", company: "Org", website: "vbscript:alert(3)" }}
        />
        <DetailItem label="Unsafe" value="javascript:alert(4)" isLink />
        <DetailItem label="Safe" value="https://profile.example.com" isLink />
        <ResumeSection profileData={{ resumeUrl: "javascript:alert(5)" }} />
        <ResumeUpload resume={{ url: "javascript:alert(6)" }} setResume={vi.fn()} />
        <CandidateProfilePanel
          isOpen={true}
          onClose={vi.fn()}
          candidate={{ name: "Cand", resumeUrl: "javascript:alert(7)" }}
        />
      </MemoryRouter>
    );

    const anchors = Array.from(document.querySelectorAll("a"));
    const externalAnchors = anchors.filter((a) => !a.getAttribute("href")?.startsWith("/"));
    expect(externalAnchors.map((a) => a.getAttribute("href"))).toEqual([
      "https://cogood.example.com/",
      "https://linkedin.com/company/good",
      "https://profile.example.com/",
    ]);
    for (const anchor of externalAnchors) {
      expect(anchor).toHaveAttribute("target", "_blank");
      expect(anchor).toHaveAttribute("rel", "noopener noreferrer");
    }
  });
});
