import { describe, it, expect } from "vitest";
import {
  applyOpportunityStatusToRecord,
  getApplicationOpportunityId,
  getApplicationSnapshot,
  getApplicationStatus,
  mergeCachedApplicationMeta,
  rememberSubmittedApplicationSnapshot,
  resolveCandidateApplicationStatus,
} from "../applicationStatus";
import { extractCompanyName } from "../../../../../utils/helper/detailsDataHelper";

describe("getApplicationStatus", () => {
  it("maps a known status to its label and badge styles", () => {
    const status = getApplicationStatus("INTERVIEW_SCHEDULED");
    expect(status.key).toBe("INTERVIEW_SCHEDULED");
    expect(status.label).toBe("Interview Scheduled");
    expect(status.className).toContain("bg-[#F5F3FF]");
    expect(status.dotClassName).toContain("bg-[#8B5CF6]");
  });

  it("normalizes lowercase, spaced and hyphenated values", () => {
    expect(getApplicationStatus(" shortlisted ").label).toBe("Shortlisted");
    expect(getApplicationStatus("under-review").label).toBe("Under Review");
  });

  it("shows legacy ACCEPTED selections as Selected", () => {
    expect(getApplicationStatus("ACCEPTED").label).toBe("Selected");
  });

  it("falls back to Applied when no status is provided", () => {
    expect(getApplicationStatus().label).toBe("Applied");
    expect(getApplicationStatus("").key).toBe("APPLIED");
  });

  it("produces a readable label for unknown statuses", () => {
    const status = getApplicationStatus("MYSTERY_STATE");
    expect(status.label).toBe("Mystery state");
    expect(status.className).toBe(getApplicationStatus("APPLIED").className);
  });

  it("has a label and style for every backend status", () => {
    const statuses = [
      "APPLIED",
      "UNDER_REVIEW",
      "ONHOLD",
      "SHORTLISTED",
      "NOT_SHORTLISTED",
      "INTERVIEW_SCHEDULED",
      "SELECTED",
      "ACCEPTED",
      "OFFER_ACCEPTED",
      "JOINING_PENDING",
      "JOINED",
      "REJECTED",
      "NOT_JOINED",
      "WITHDRAWN",
      "OFFER_DECLINED",
      "JOB_DELETED",
      "INTERNSHIP_DELETED",
    ];
    statuses.forEach((key) => {
      const status = getApplicationStatus(key);
      expect(status.key).toBe(key);
      expect(status.label.length).toBeGreaterThan(0);
      expect(status.className).toContain("bg-[");
    });
  });

  it("resolves DELETED, REJECTED, or recruiter-deleted listings as unavailable and restores Applied when PUBLISHED", () => {
    const cases = [
      [{ status: "APPLIED", type: "job", opportunityStatus: "DELETED" }, "Job Deleted", true],
      [{ status: "APPLIED", type: "job", rawApplication: { jobId: { status: "REJECTED" } } }, "Job Deleted", true],
      [{ status: "APPLIED", type: "internship", rawApplication: { internshipId: { status: "REJECTED" } } }, "Internship Deleted", true],
      [{ status: "APPLIED", type: "job", rawApplication: { jobId: { status: "PUBLISHED" } } }, "Applied", false],
      [{ status: "APPLIED", applicationType: "JOB", jobId: null }, "Job Deleted", true],
      [{ status: "APPLIED", applicationType: "INTERNSHIP", internshipId: { isDeleted: true } }, "Internship Deleted", true],
      [{ status: "APPLIED", applicationType: "JOB", jobId: { deletedAt: "2026-12-16T10:00:00Z" } }, "Job Deleted", true],
      [{ status: "APPLIED", applicationType: "JOB", isOpportunityDeleted: true }, "Job Deleted", true],
    ];

    for (const [record, expectedLabel, expectedUnavailable] of cases) {
      const resolved = resolveCandidateApplicationStatus(record);
      expect(resolved.label).toBe(expectedLabel);
      expect(resolved.isOpportunityUnavailable).toBe(expectedUnavailable);
    }
  });

  it("extracts opportunity id and patches status on formatted application records", () => {
    const record = {
      id: "app-1",
      type: "job",
      opportunityId: "job-99",
      opportunityStatus: "PUBLISHED",
      rawApplication: { jobId: { _id: "job-99", status: "PUBLISHED" } },
    };

    expect(getApplicationOpportunityId(record)).toBe("job-99");
    const updated = applyOpportunityStatusToRecord(record, "job-99", "REJECTED");
    expect(updated.opportunityStatus).toBe("REJECTED");
    expect(updated.rawApplication.jobId.status).toBe("REJECTED");
    expect(applyOpportunityStatusToRecord(record, "other-id", "DELETED")).toBe(record);
  });

  it("remembers opportunity title and company from application submission response", () => {
    rememberSubmittedApplicationSnapshot(
      { data: { data: { application: { _id: "app-sub-1" } } } },
      { title: "Software Engineer", companyName: "HireShala Managed Hiring", opportunityId: "job-sub-1" }
    );
    const saved = getApplicationSnapshot("app-sub-1");
    expect(saved?.title).toBe("Software Engineer");
    expect(saved?.companyName).toBe("HireShala Managed Hiring");
  });

  it("extracts non-placeholder recruiter companyName and preserves cached company over HireShala fallback", () => {
    expect(
      extractCompanyName({
        companyId: { organizationName: "HireShala" },
        recruiterId: { companyName: "Amazon" },
      })
    ).toBe("Amazon");

    mergeCachedApplicationMeta("app-amazon-cache", {
      title: "AI",
      companyName: "Amazon",
      logo: "",
      location: "Ahmednagar, India",
      hasLocation: true,
      salary: "",
      hasSalary: false,
      opportunityId: "job-amazon",
    });

    const merged = mergeCachedApplicationMeta("app-amazon-cache", {
      title: "AI",
      companyName: "HireShala",
      logo: "",
      location: "Ahmednagar, India",
      hasLocation: true,
      salary: "",
      hasSalary: false,
      opportunityId: "job-amazon",
    });

    expect(merged.companyName).toBe("Amazon");
  });
});
