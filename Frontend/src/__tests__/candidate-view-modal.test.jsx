import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";

const apiMocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
}));

const toastMocks = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
}));

vi.mock("../utils/api", () => ({
  default: apiMocks,
}));

vi.mock("../utils/privateApi", () => ({
  default: apiMocks,
}));

vi.mock("../services/admin/candidate-feedback.service", () => ({
  getCandidateFeedback: vi.fn().mockResolvedValue({ success: true, data: { feedbackNotes: "" } }),
  updateCandidateFeedback: vi.fn().mockResolvedValue({ success: true, data: { feedbackNotes: "" } }),
}));

vi.mock("react-hot-toast", () => ({
  default: toastMocks,
}));

import {
  updateStudentProfile,
  uploadStudentResumeFile,
  fetchStudentResumeBlob,
} from "../services/admin/candidate-management";
import CandidateViewModal from "../components/admin/common/CandidateViewModal";
import { normalizeCandidateRecord } from "../pages/admin/StudentAccounts/utils/studentAccountUtils";
import { tokenStorage } from "../utils/helper/tokenStorage";

const baseStudent = {
  _id: "cand-1",
  candidateId: "cand-1",
  userId: "user-1",
  uniqueId: "HS000001",
  name: "Aditi Sharma",
  email: "aditi@example.com",
  mobileNo: "9876543210",
  gender: "Female",
  dob: "12 May 2002",
  currentCity: "Bhopal",
  currentState: "Madhya Pradesh",
  collegeName: "MANIT Bhopal",
  degree: "B.Tech",
  passingYear: 2025,
  tenthPercentage: "Above 60%",
  twelfthPercentage: "Above 60%",
  internshipExp: "Yes",
  fullTimeExp: "No",
  totalExp: "Fresher",
  whichRoleLookingFor: "Software Developer",
  opportunities: "Internship",
  workMode: "Hybrid",
  openToWork: "Yes",
  resumeUrl: "https://res.cloudinary.com/demo/image/upload/v1/hireshala/old_resume.pdf",
  resumeName: "old_resume.pdf",
  profileCompletionPercentage: 85,
  createdAt: "01 Jan 2026",
  lastLogin: "10 Nov 2026",
};

describe("candidate-management service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("updateStudentProfile sends PATCH and returns ApiResponseMessage", async () => {
    apiMocks.patch.mockResolvedValueOnce({ data: { success: true, data: { _id: "cand-1" } } });
    const res = await updateStudentProfile("cand-1", { collegeName: "IIT Bombay" });
    expect(apiMocks.patch).toHaveBeenCalledWith(
      "/admin/candidate-management/students/cand-1",
      { collegeName: "IIT Bombay" }
    );
    expect(res.success).toBe(true);
  });

  it("renders Current Academic Year as the same student dropdown options", async () => {
    tokenStorage.setVerifiedUser({ role: "admin" });
    apiMocks.get.mockResolvedValue({
      data: {
        success: true,
        data: {
          _id: "cand-1",
          firstName: "Aditi",
          lastName: "Sharma",
          academics: {
            higherEducation: {
              collegeName: "MANIT Bhopal",
              degree: "B.Tech",
              currentAcademicYear: "Final Year",
            },
          },
        },
      },
    });
    render(<CandidateViewModal user={baseStudent} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Education Details" }));
    fireEvent.click(await screen.findByRole("button", { name: /^edit$/i }));

    const academicYearSelect = screen.getByLabelText("Current Academic Year");
    expect(academicYearSelect.tagName).toBe("SELECT");
    expect(
      Array.from(academicYearSelect.options).map((option) => option.textContent),
    ).toEqual([
      "",
      "1st Year",
      "2nd Year",
      "3rd Year",
      "4th Year",
      "Final Year",
      "Graduate",
      "Postgraduate",
      "Other",
    ]);
  });

  it("uploadStudentResumeFile posts FormData to Cloudinary upload endpoint", async () => {
    apiMocks.post.mockResolvedValueOnce({
      data: { success: true, data: { url: "https://res.cloudinary.com/demo/image/upload/v2/new.pdf" } },
    });
    const file = new File(["pdf-bytes"], "resume.pdf", { type: "application/pdf" });
    const res = await uploadStudentResumeFile(file);
    expect(apiMocks.post).toHaveBeenCalledWith(
      "/uploads/cloudinary",
      expect.any(FormData),
      { headers: { "Content-Type": "multipart/form-data" }, skipToast: true }
    );
    expect(res.success).toBe(true);
  });

  it("fetchStudentResumeBlob requests blob and extracts headers", async () => {
    const blob = new Blob(["%PDF"], { type: "application/pdf" });
    apiMocks.get.mockResolvedValueOnce({
      data: blob,
      headers: {
        "content-type": "application/pdf",
        "content-disposition": 'inline; filename="Resume.pdf"',
      },
    });
    const res = await fetchStudentResumeBlob("cand-1");
    expect(apiMocks.get).toHaveBeenCalledWith(
      "/admin/candidate-management/students/cand-1/resume",
      { responseType: "blob", skipToast: true }
    );
    expect(res.success).toBe(true);
    expect(res.data.blob).toBe(blob);
  });

  it("handles API errors cleanly across all new service functions", async () => {
    const err = { response: { data: { message: "Server error" } }, status: 500 };
    apiMocks.patch.mockRejectedValueOnce(err);
    apiMocks.post.mockRejectedValueOnce(err);
    apiMocks.get.mockRejectedValueOnce(err);

    const r1 = await updateStudentProfile("cand-1", {});
    const r2 = await uploadStudentResumeFile(new File(["x"], "a.pdf"));
    const r3 = await fetchStudentResumeBlob("cand-1");

    expect(r1.success).toBe(false);
    expect(r2.success).toBe(false);
    expect(r3.success).toBe(false);
  });
});

describe("CandidateViewModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tokenStorage.setVerifiedUser({ role: "admin" });
    apiMocks.get.mockImplementation(() => {
      return Promise.resolve({
        data: {
          success: true,
          data: {
            _id: "cand-1",
            userId: { _id: "user-1", email: "aditi@example.com" },
            firstName: "Aditi",
            lastName: "Sharma",
            personal: {
              gender: "Female",
              contactNumber: "9876543210",
              currentAddress: { city: "Bhopal", state: "Madhya Pradesh" },
            },
            academics: {
              higherEducation: { collegeName: "MANIT Bhopal", degree: "B.Tech", currentAcademicYear: "Final Year", passingYear: 2025 },
              schoolEducation: {
                tenth: { percentageRange: "Above 60%" },
                twelfthOrDiploma: { percentageRange: "Above 60%" },
              },
            },
            experience: { hasInternshipExperience: true, hasFullTimeExperience: false },
            preferences: {
              preferredRoles: ["Software Developer"],
              preferredJobTypes: ["Internship"],
              workMode: "Hybrid",
              openToWork: true,
            },
            resume: { url: "https://res.cloudinary.com/demo/image/upload/v1/hireshala/old_resume.pdf" },
            programEnrollments: [
              {
                id: "program-1",
                type: "CAREER_SUPPORT",
                programName: "Career Support Program",
                planName: "3 Months Career Support",
                status: "Active",
                statusLabel: "Active",
                rawStatus: "ACTIVE",
                enrolledAt: "2026-09-10T10:00:00.000Z",
                validUntil: "2026-12-10T10:00:00.000Z",
                formattedAmountPaid: "\u20B9999",
              },
            ],
            paidServices: [
              {
                id: "paid-1",
                moduleType: "CORPORATE_LAUNCHPAD",
                referenceId: "launchpad-1",
                kind: "PAYMENT",
                title: "Corporate Launchpad",
                description: "Corporate Launchpad payment",
                amount: 4999,
                formattedAmount: "\u20B94,999",
                status: "Paid",
                statusLabel: "Paid",
                dateLabel: "10 Sep 2026",
              },
              {
                id: "paid-2",
                moduleType: "INTERNSHIP_PROGRAM",
                referenceId: "internship-1",
                kind: "PAYMENT",
                title: "Internship Program",
                description: "Internship Program payment",
                amount: 1999,
                formattedAmount: "\u20B91,999",
                status: "Paid",
                statusLabel: "Paid",
              },
            ],
            applications: [
              {
                applicationId: "APP-26-01",
                role: "Software Developer Intern",
                company: "Amazon",
                channel: "Managed Hiring",
                appliedAt: "2026-10-28T10:00:00.000Z",
                statusLabel: "Interview Scheduled",
              },
            ],
          },
        },
      });
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("shows the student's program enrollment count in the overview", async () => {
    render(<CandidateViewModal user={baseStudent} onClose={vi.fn()} />);

    expect(
      await screen.findByLabelText("1 program enrollments")
    ).toBeInTheDocument();
    expect(apiMocks.get).toHaveBeenCalledWith(
      "/admin/candidate-management/students/cand-1"
    );
    expect(await screen.findByLabelText("2 paid services")).toBeInTheDocument();
    expect(
      screen.getByLabelText("Total paid amount ₹6,998")
    ).toBeInTheDocument();
  });

  it("renders Account created, Last login, and Unique ID separators without mojibake across multiple profiles", async () => {
    const { rerender } = render(
      <CandidateViewModal
        user={{
          ...baseStudent,
          uniqueId: "STU-101",
          city: "Bengaluru",
          state: "Karnataka",
          createdAt: "12 Oct 2026",
          lastLogin: "17 Dec 2026",
        }}
        onClose={vi.fn()}
      />
    );

    expect(
      await screen.findByText(/Account created: 12 Oct 2026 · Last login: 17 Dec 2026/)
    ).toBeInTheDocument();
    expect(screen.getByText(/Candidate · Bhopal, Madhya Pradesh/)).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("Â");

    rerender(
      <CandidateViewModal
        user={{
          ...baseStudent,
          _id: "cand-2",
          candidateId: "cand-2",
          uniqueId: "STU-102",
          createdAt: "",
          createdDate: "05 Nov 2026",
          lastLogin: "",
          lastActive: "",
        }}
        onClose={vi.fn()}
      />
    );

    expect(
      await screen.findByText(/Account created: 05 Nov 2026 · Last login: Never/)
    ).toBeInTheDocument();
    expect(screen.getByText(/Candidate · Bhopal, Madhya Pradesh/)).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("Â");
  });

  it("renders a single top-level Edit button without Profile text and edits only the active section", async () => {
    const onUpdateUser = vi.fn();
    apiMocks.patch.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          _id: "cand-1",
          firstName: "Aditi",
          lastName: "Verma",
          academics: { higherEducation: { collegeName: "NIT Trichy", degree: "B.Tech", passingYear: 2025 } },
        },
      },
    });

    render(<CandidateViewModal user={baseStudent} onClose={vi.fn()} onUpdateUser={onUpdateUser} />);

    expect(screen.queryByRole("button", { name: /edit profile/i })).not.toBeInTheDocument();
    const editBtn = screen.getByRole("button", { name: /^edit$/i });

    // Edit Overview
    fireEvent.click(editBtn);
    fireEvent.change(screen.getByLabelText("College"), { target: { value: "NIT Trichy" } });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => {
      expect(apiMocks.patch).toHaveBeenCalledWith(
        "/admin/candidate-management/students/cand-1",
        expect.objectContaining({ collegeName: "NIT Trichy" })
      );
    });
    expect(onUpdateUser).toHaveBeenCalled();

    // Switch to Personal Details and test validation + Edit
    fireEvent.click(screen.getByRole("button", { name: "Personal Details" }));
    fireEvent.click(screen.getByRole("button", { name: /^edit$/i }));
    fireEvent.change(screen.getByLabelText("Email ID"), { target: { value: "invalid-email" } });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));
    expect(toastMocks.error).toHaveBeenCalledWith("Please enter a valid email address");

    // Switching tabs clears edit mode
    fireEvent.click(screen.getByRole("button", { name: "Education Details" }));
    expect(screen.queryByRole("button", { name: /^save$/i })).not.toBeInTheDocument();

    // Applications tab disables Edit and keeps Application IDs read-only
    fireEvent.click(screen.getByRole("button", { name: "Applications" }));
    expect(screen.getByRole("button", { name: /^edit$/i })).toBeDisabled();
    expect(screen.getByText("APP-26-01")).toBeInTheDocument();
  });

  it("opens inline URL form on Replace without file picker and saves valid Google Docs, Drive, and PDF URLs", async () => {
    const driveUrl = "https://drive.google.com/file/d/abc123def456/view";
    const docsUrl = "https://docs.google.com/document/d/doc123def456/edit";
    const pdfUrl = "https://res.cloudinary.com/demo/raw/upload/v2/hireshala/new_resume.pdf";

    apiMocks.patch
      .mockResolvedValueOnce({
        data: { success: true, data: { _id: "cand-1", resume: { url: driveUrl } } },
      })
      .mockResolvedValueOnce({
        data: { success: true, data: { _id: "cand-1", resume: { url: docsUrl } } },
      })
      .mockResolvedValueOnce({
        data: { success: true, data: { _id: "cand-1", resume: { url: pdfUrl } } },
      });

    const createObjectURLSpy = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:resume-preview");
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);

    render(<CandidateViewModal user={baseStudent} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Work Experience & Resume" }));

    // Replace shows URL input, Save, and Cancel — never a file input or Upload File button
    fireEvent.click(screen.getByRole("button", { name: /replace/i }));
    expect(screen.queryByLabelText("Upload resume file")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Upload File/i })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Resume URL")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^save$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^cancel$/i })).toBeInTheDocument();

    // Save Google Drive link
    fireEvent.change(screen.getByLabelText("Resume URL"), { target: { value: driveUrl } });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));
    await waitFor(() => {
      expect(apiMocks.patch).toHaveBeenCalledWith(
        "/admin/candidate-management/students/cand-1",
        { resumeUrl: driveUrl }
      );
    });
    expect(apiMocks.post).not.toHaveBeenCalled();
    expect(await screen.findByText("Google Drive Resume")).toBeInTheDocument();

    // Save Google Docs link
    fireEvent.click(screen.getByRole("button", { name: /replace/i }));
    fireEvent.change(screen.getByLabelText("Resume URL"), { target: { value: docsUrl } });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));
    await waitFor(() => {
      expect(apiMocks.patch).toHaveBeenCalledWith(
        "/admin/candidate-management/students/cand-1",
        { resumeUrl: docsUrl }
      );
    });
    expect(await screen.findByText("Google Docs Resume")).toBeInTheDocument();

    // Save direct PDF URL and verify View Resume uses backend blob endpoint
    fireEvent.click(screen.getByRole("button", { name: /replace/i }));
    fireEvent.change(screen.getByLabelText("Resume URL"), { target: { value: pdfUrl } });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));
    await waitFor(() => {
      expect(apiMocks.patch).toHaveBeenCalledWith(
        "/admin/candidate-management/students/cand-1",
        { resumeUrl: pdfUrl }
      );
    });
    expect(await screen.findByText("new_resume.pdf")).toBeInTheDocument();

    apiMocks.get.mockResolvedValueOnce({
      data: new Blob(["%PDF"], { type: "application/pdf" }),
      headers: {
        "content-type": "application/pdf",
        "content-disposition": 'inline; filename="Aditi_Resume.pdf"',
      },
    });
    fireEvent.click(screen.getByRole("link", { name: /view resume/i }));

    await waitFor(() => {
      expect(createObjectURLSpy).toHaveBeenCalled();
      expect(openSpy).toHaveBeenCalledWith("blob:resume-preview", "_blank", "noopener,noreferrer");
    });
  });

  it("supports editing Education, Work Experience, Career Preferences, Cancel, Block, and static tabs", async () => {
    apiMocks.patch.mockResolvedValue({ data: { success: true, data: { _id: "cand-1" } } });
    const onDelete = vi.fn();

    render(<CandidateViewModal user={baseStudent} onClose={vi.fn()} onDelete={onDelete} />);

    fireEvent.click(screen.getByRole("button", { name: /block account/i }));
    expect(screen.getByRole("button", { name: /unblock account/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^delete$/i }));
    expect(onDelete).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Education Details" }));
    fireEvent.click(screen.getByRole("button", { name: /^edit$/i }));
    expect(screen.getByLabelText("10th Percentage")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^cancel$/i }));
    expect(screen.queryByLabelText("10th Percentage")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Work Experience & Resume" }));
    fireEvent.click(screen.getByRole("button", { name: /^edit$/i }));
    fireEvent.change(screen.getByLabelText("Total Experience"), { target: { value: "1 Year" } });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));
    await waitFor(() => {
      expect(apiMocks.patch).toHaveBeenCalledWith(
        "/admin/candidate-management/students/cand-1",
        expect.objectContaining({ totalExp: "1 Year" })
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Career Preferences" }));
    fireEvent.click(screen.getByRole("button", { name: /^edit$/i }));
    fireEvent.change(screen.getByLabelText("Preferred Work Mode"), { target: { value: "Remote" } });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));
    await waitFor(() => {
      expect(apiMocks.patch).toHaveBeenCalledWith(
        "/admin/candidate-management/students/cand-1",
        expect.objectContaining({ workMode: "Remote" })
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Payment History" }));
    expect(screen.getByText("Payment History & Transactions")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Program Enrollments" }));
    expect(await screen.findByText("Career Support Program")).toBeInTheDocument();
    expect(apiMocks.get).toHaveBeenCalledWith(
      "/admin/candidate-management/students/cand-1"
    );
    fireEvent.click(screen.getByRole("button", { name: "Paid Services & Activities" }));
    expect(await screen.findByText("Corporate Launchpad")).toBeInTheDocument();
    expect(apiMocks.get).toHaveBeenCalledWith(
      "/admin/candidate-management/students/cand-1"
    );
  });

  it("validates invalid resume URLs, preserves existing resume on Cancel or API failure, and supports DOCX download", async () => {
    const createObjectURLSpy = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:docx-download");

    render(<CandidateViewModal user={baseStudent} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Work Experience & Resume" }));
    expect(await screen.findByText("old_resume.pdf")).toBeInTheDocument();

    // Clicking Replace opens inline URL form; Cancel closes it without modifying resume
    fireEvent.click(screen.getByRole("button", { name: /replace/i }));
    fireEvent.change(screen.getByLabelText("Resume URL"), { target: { value: "https://example.com/temp.pdf" } });
    fireEvent.click(screen.getByRole("button", { name: /^cancel$/i }));
    expect(screen.queryByLabelText("Resume URL")).not.toBeInTheDocument();
    expect(apiMocks.patch).not.toHaveBeenCalled();
    expect(screen.getByText("old_resume.pdf")).toBeInTheDocument();

    // Invalid URLs fail validation and preserve existing resume
    fireEvent.click(screen.getByRole("button", { name: /replace/i }));
    for (const invalidUrl of ["   ", "ftp://example.com/resume.pdf", "not-a-valid-url", "resume.pdf"]) {
      fireEvent.change(screen.getByLabelText("Resume URL"), { target: { value: invalidUrl } });
      fireEvent.click(screen.getByRole("button", { name: /^save$/i }));
      expect(toastMocks.error).toHaveBeenCalled();
    }
    expect(apiMocks.patch).not.toHaveBeenCalled();
    expect(screen.getByText("old_resume.pdf")).toBeInTheDocument();

    // API failure preserves existing resume
    apiMocks.patch.mockRejectedValueOnce({ response: { data: { message: "Update failed" } } });
    fireEvent.change(screen.getByLabelText("Resume URL"), {
      target: { value: "https://res.cloudinary.com/demo/raw/upload/v1/resume.docx" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));
    await waitFor(() => {
      expect(toastMocks.error).toHaveBeenCalledWith("Update failed");
    });
    expect(screen.getByText("old_resume.pdf")).toBeInTheDocument();

    // Retry succeeds and updates resume immediately
    apiMocks.patch.mockResolvedValueOnce({
      data: {
        success: true,
        data: { _id: "cand-1", resume: { url: "https://res.cloudinary.com/demo/raw/upload/v1/resume.docx" } },
      },
    });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));
    await waitFor(() => {
      expect(apiMocks.patch).toHaveBeenCalledWith(
        "/admin/candidate-management/students/cand-1",
        { resumeUrl: "https://res.cloudinary.com/demo/raw/upload/v1/resume.docx" }
      );
    });
    expect(await screen.findByText("resume.docx")).toBeInTheDocument();

    apiMocks.get.mockResolvedValueOnce({
      data: new Blob(["docx"], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }),
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "content-disposition": 'attachment; filename="Aditi_Resume.docx"',
      },
    });
    fireEvent.click(screen.getByRole("link", { name: /view resume/i }));
    await waitFor(() => {
      expect(createObjectURLSpy).toHaveBeenCalled();
    });
  });

  it("proxies Google Drive resume links via backend when View Resume is clicked", async () => {
    const createObjectURLSpy = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:drive-proxy");
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);

    render(
      <CandidateViewModal
        user={{
          ...baseStudent,
          resumeUrl: "https://drive.google.com/file/d/abc123/view",
        }}
        onClose={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Work Experience & Resume" }));

    apiMocks.get.mockResolvedValueOnce({
      data: new Blob(["%PDF"], { type: "application/pdf" }),
      headers: {
        "content-type": "application/pdf",
        "content-disposition": 'inline; filename="Aditi_Resume.pdf"',
      },
    });
    fireEvent.click(screen.getByRole("link", { name: /view resume/i }));

    await waitFor(() => {
      expect(apiMocks.get).toHaveBeenCalledWith(
        "/admin/candidate-management/students/cand-1/resume",
        { responseType: "blob", skipToast: true }
      );
      expect(createObjectURLSpy).toHaveBeenCalled();
      expect(openSpy).toHaveBeenCalledWith("blob:drive-proxy", "_blank", "noopener,noreferrer");
    });

    expect(document.querySelector('input[type="file"]')).toBeNull();
  });

  it("loads real payment history and clears stale rows when switching candidates", async () => {
    apiMocks.get.mockImplementation((url) => {
      if (url.endsWith("/payments")) {
        if (url.includes("cand-1")) {
          return Promise.resolve({
            data: {
              success: true,
              data: [
                {
                  id: "payment-1",
                  transactionId: "TXN-REAL-1",
                  serviceName: "Career Support",
                  formattedAmount: "₹999",
                  paymentStatus: "Success",
                  status: "Success",
                  paymentDate: "10 Sep 2026",
                  rawStatus: "SUCCESS",
                },
              ],
            },
          });
        }
        return Promise.resolve({ data: { success: true, data: [] } });
      }

      return Promise.resolve({
        data: {
          success: true,
          data: {
            _id: "cand-1",
            userId: { _id: "user-1", email: "aditi@example.com" },
            firstName: "Aditi",
            lastName: "Sharma",
          },
        },
      });
    });

    const { rerender } = render(
      <CandidateViewModal user={baseStudent} onClose={vi.fn()} />
    );

    fireEvent.click(screen.getByRole("button", { name: "Payment History" }));

    expect(await screen.findByText("TXN-REAL-1")).toBeInTheDocument();
    expect(screen.getByText("Career Support")).toBeInTheDocument();
    expect(screen.getByText("₹999")).toBeInTheDocument();
    expect(apiMocks.get).toHaveBeenCalledWith(
      "/admin/candidate-management/students/cand-1/payments"
    );

    rerender(
      <CandidateViewModal
        user={{
          ...baseStudent,
          _id: "cand-2",
          candidateId: "cand-2",
          userId: "user-2",
          name: "Rahul Verma",
        }}
        onClose={vi.fn()}
      />
    );

    expect(
      await screen.findByText("No payment history available.")
    ).toBeInTheDocument();
    expect(screen.queryByText("TXN-REAL-1")).not.toBeInTheDocument();
    expect(apiMocks.get).toHaveBeenCalledWith(
      "/admin/candidate-management/students/cand-2/payments"
    );
  });

  it("uses profile enrollments and clears stale rows when switching candidates", async () => {
    apiMocks.get.mockImplementation((url) => {
      const isFirstCandidate = url.endsWith("/cand-1");
      return Promise.resolve({
        data: {
          success: true,
          data: {
            _id: "cand-1",
            userId: { _id: "user-1", email: "aditi@example.com" },
            firstName: "Aditi",
            lastName: "Sharma",
            programEnrollments: isFirstCandidate
              ? [
                  {
                    id: "program-1",
                    type: "CAREER_SUPPORT",
                    programName: "Career Support Program",
                    planName: "3 Months Career Support",
                    status: "Active",
                    statusLabel: "Active",
                    rawStatus: "ACTIVE",
                    formattedAmountPaid: "\u20B9999",
                  },
                ]
              : [],
          },
        },
      });
    });

    const { rerender } = render(
      <CandidateViewModal user={baseStudent} onClose={vi.fn()} />
    );

    fireEvent.click(screen.getByRole("button", { name: "Program Enrollments" }));

    expect(await screen.findByText("Career Support Program")).toBeInTheDocument();
    expect(screen.getByText("Paid: \u20B9999")).toBeInTheDocument();
    expect(apiMocks.get).toHaveBeenCalledWith(
      "/admin/candidate-management/students/cand-1"
    );

    rerender(
      <CandidateViewModal
        user={{
          ...baseStudent,
          _id: "cand-2",
          candidateId: "cand-2",
          userId: "user-2",
          name: "Rahul Verma",
        }}
        onClose={vi.fn()}
      />
    );

    expect(
      await screen.findByText("No program enrollments available.")
    ).toBeInTheDocument();
    expect(screen.queryByText("Career Support Program")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Overview" }));
    expect(
      await screen.findByLabelText("0 program enrollments")
    ).toBeInTheDocument();
    expect(apiMocks.get).toHaveBeenCalledWith(
      "/admin/candidate-management/students/cand-2"
    );
  });

  it("renders applications from the candidate profile", async () => {
    render(<CandidateViewModal user={baseStudent} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Applications" }));

    expect(await screen.findByText("APP-26-01")).toBeInTheDocument();
    expect(await screen.findByText("Software Developer Intern")).toBeInTheDocument();
    expect(screen.getByText("Amazon")).toBeInTheDocument();
    expect(screen.getByText("Managed Hiring")).toBeInTheDocument();
    expect(screen.getByText("28 Oct 2026")).toBeInTheDocument();
    expect(screen.getByText("Interview Scheduled")).toBeInTheDocument();
  });

  it("shows an empty state when the candidate has no applications", async () => {
    apiMocks.get.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          _id: "cand-empty",
          applications: [],
        },
      },
    });

    render(
      <CandidateViewModal
        user={{ ...baseStudent, _id: "cand-empty", candidateId: "cand-empty" }}
        onClose={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Applications" }));
    expect(
      await screen.findByText("No job or internship applications found.")
    ).toBeInTheDocument();
  });

  it("updates Total Experience from live student profile even when fallback has stale value", async () => {
    apiMocks.get.mockImplementation((url) => {
      if (url === "/admin/candidate-management/students/cand-1") {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              _id: "cand-1",
              userId: { _id: "user-1", email: "aditi@example.com" },
              firstName: "Aditi",
              lastName: "Sharma",
              experience: {
                hasInternshipExperience: false,
                hasFullTimeExperience: true,
                workingExperience: "2 years",
                totalExperience: "2 years",
              },
            },
          },
        });
      }
      return Promise.resolve({ data: { success: true, data: [] } });
    });

    render(
      <CandidateViewModal
        user={{ ...baseStudent, totalExp: "1 year" }}
        onClose={vi.fn()}
      />
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Work Experience & Resume" })
    );

    expect(await screen.findByText("2 years")).toBeInTheDocument();
    expect(screen.queryByText("1 year")).not.toBeInTheDocument();
  });

  it("normalizeCandidateRecord resolves totalExp and experience flags from nested experience fields", () => {
    const normalized = normalizeCandidateRecord(
      {
        _id: "cand-1",
        firstName: "Aditi",
        lastName: "Sharma",
        experience: {
          hasInternshipExperience: true,
          hasFullTimeExperience: true,
          workingExperience: "2 years",
        },
      },
      0
    );

    expect(normalized.totalExp).toBe("2 years");
    expect(normalized.internshipExp).toBe("Yes");
    expect(normalized.fullTimeExp).toBe("Yes");
  });

  it("handles N/A defaults, birthplaceState & DD/MM/YYYY DOB edits, dirty-only PATCH, and same-student parent updates without refetching", async () => {
    const onUpdateUser = vi.fn();
    apiMocks.patch.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          _id: "cand-na",
          firstName: "Single",
          lastName: "Student",
          personal: {
            gender: "Female",
            dateOfBirth: "2001-03-14T00:00:00.000Z",
            currentAddress: { city: "Jaipur", state: "Rajasthan", addressLine1: "" },
            permanentAddress: { sameAsCurrent: false, address: { state: "Gujarat" } },
          },
          academics: {
            schoolEducation: {
              tenth: { percentageRange: "Above 60%" },
              twelfthOrDiploma: { percentageRange: "Above 60%" },
            },
          },
        },
      },
    });
    apiMocks.get.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          _id: "cand-na",
          userId: { _id: "u-na", email: "single@example.com" },
          firstName: "Single",
          lastName: "Student",
          programEnrollments: [
            {
              id: "prog-keep",
              type: "CAREER_SUPPORT",
              programName: "Career Support Program",
              planName: "Pro",
              status: "Active",
              rawStatus: "ACTIVE",
            },
          ],
          paidServices: [],
          applications: [],
        },
      },
    });

    const initialStudent = {
      ...baseStudent,
      _id: "cand-na",
      candidateId: "cand-na",
      name: "Single",
      email: "single@example.com",
      dob: "N/A",
      gender: "N/A",
      birthplaceState: "N/A",
      tenthPercentage: "N/A",
      twelfthPercentage: "N/A",
    };

    const { rerender } = render(
      <CandidateViewModal user={initialStudent} onClose={vi.fn()} onUpdateUser={onUpdateUser} />
    );

    expect(await screen.findByLabelText("1 program enrollments")).toBeInTheDocument();

    // No-op save exits edit mode cleanly without PATCH
    fireEvent.click(screen.getByRole("button", { name: /^edit$/i }));
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));
    expect(apiMocks.patch).not.toHaveBeenCalled();

    // Invalid name (1 word) and invalid DOB show clear validation errors
    fireEvent.click(screen.getByRole("button", { name: "Personal Details" }));
    fireEvent.click(screen.getByRole("button", { name: /^edit$/i }));
    expect(screen.getByLabelText("Date of Birth")).toHaveValue("");
    expect(screen.getByLabelText("Birthplace State")).toHaveValue("Madhya Pradesh");

    fireEvent.change(screen.getByLabelText("Full Name"), { target: { value: "OnlyOne" } });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));
    expect(toastMocks.error).toHaveBeenCalledWith(
      "Full name must include first and last name (at least 2 characters each)"
    );

    fireEvent.change(screen.getByLabelText("Full Name"), { target: { value: "Single Student" } });
    fireEvent.change(screen.getByLabelText("Date of Birth"), { target: { value: "31/02/2001" } });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));
    expect(toastMocks.error).toHaveBeenCalledWith(
      "Please enter a valid Date of Birth (e.g. YYYY-MM-DD or DD/MM/YYYY)"
    );

    // Fix DOB to DD/MM/YYYY and update birthplaceState cleanly
    fireEvent.change(screen.getByLabelText("Date of Birth"), { target: { value: "14/03/2001" } });
    fireEvent.change(screen.getByLabelText("Birthplace State"), { target: { value: "Gujarat" } });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => {
      expect(apiMocks.patch).toHaveBeenCalledWith(
        "/admin/candidate-management/students/cand-na",
        {
          dob: "14/03/2001",
          birthplaceState: "Gujarat",
        }
      );
    });

    // Simulate parent table updating same candidate prop -> no refetch & enrollments preserved
    rerender(
      <CandidateViewModal
        user={{ ...initialStudent, birthplaceState: "Gujarat" }}
        onClose={vi.fn()}
        onUpdateUser={onUpdateUser}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Overview" }));
    expect(screen.getByLabelText("1 program enrollments")).toBeInTheDocument();
    expect(apiMocks.get).toHaveBeenCalledTimes(1);
  });

  it("disables Edit and Replace for view-only sub-admins and allows sub-admins with edit permission", async () => {
    tokenStorage.setVerifiedUser({
      role: "subadmin",
      permissions: [{ module: "student-account-status", actions: ["view"] }],
    });

    const { rerender } = render(<CandidateViewModal user={baseStudent} onClose={vi.fn()} />);
    expect(screen.queryByRole("button", { name: /^edit$/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Work Experience & Resume" }));
    expect(screen.getByRole("button", { name: /replace/i })).toBeDisabled();

    // Update to edit permission and verify error fallback on API failure
    tokenStorage.setVerifiedUser({
      role: "subadmin",
      permissions: [{ module: "student-account-status", actions: ["view", "edit"] }],
    });
    rerender(<CandidateViewModal user={{ ...baseStudent }} onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Overview" }));
    const editBtn = screen.getByRole("button", { name: /^edit$/i });
    expect(editBtn).not.toBeDisabled();

    apiMocks.patch.mockRejectedValueOnce(new Error("Permission denied on edit"));
    fireEvent.click(editBtn);
    fireEvent.change(screen.getByLabelText("College"), { target: { value: "IIT Bombay" } });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => {
      expect(toastMocks.error).toHaveBeenCalledWith("Permission denied on edit");
    });

    localStorage.clear();
  });

  it("displays N/A for Open to Work when profile completion is below 100% and Yes/No when exactly 100%", async () => {
    const mockProfileWithCompletion = (pct, openFlag) => ({
      data: {
        success: true,
        data: {
          _id: "cand-otw",
          userId: { _id: "user-otw", email: "otw@example.com" },
          firstName: "Neha",
          lastName: "Verma",
          profileCompletionPercentage: pct,
          profileCompleted: pct === 100,
          preferences: {
            preferredRoles: ["Backend Developer"],
            preferredJobTypes: ["Job"],
            workMode: "Remote",
            openToWork: openFlag,
          },
          programEnrollments: [],
          paidServices: [],
          applications: [],
        },
      },
    });

    // Incomplete profile (80%) with saved openToWork: true -> N/A in Overview & Career Preferences, no hero badge
    apiMocks.get.mockResolvedValueOnce(mockProfileWithCompletion(80, true));
    const { rerender } = render(
      <CandidateViewModal
        user={{
          ...baseStudent,
          _id: "cand-otw",
          candidateId: "cand-otw",
          profileCompletionPercentage: 80,
          openToWork: "Yes",
        }}
        onClose={vi.fn()}
      />
    );

    const openLabels = await screen.findAllByText("Open to Work");
    expect(openLabels).toHaveLength(1); // Only the Overview field label, not the hero badge
    expect(openLabels[0].nextElementSibling).toHaveTextContent("N/A");

    // Edit mode preserves the saved Open to Work preference without overwriting it
    fireEvent.click(screen.getByRole("button", { name: /^edit$/i }));
    expect(screen.getByLabelText("Open to Work")).toHaveValue("Yes");
    fireEvent.click(screen.getByRole("button", { name: /^cancel$/i }));

    fireEvent.click(screen.getByRole("button", { name: "Career Preferences" }));
    expect(screen.getByText("Open to Work").nextElementSibling).toHaveTextContent("N/A");

    // Complete profile (100%) with openToWork: true -> Yes + hero badge
    apiMocks.get.mockResolvedValueOnce(mockProfileWithCompletion(100, true));
    rerender(
      <CandidateViewModal
        user={{
          ...baseStudent,
          _id: "cand-otw-yes",
          candidateId: "cand-otw-yes",
          profileCompletionPercentage: 100,
          profileCompleted: true,
          openToWork: "Yes",
        }}
        onClose={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Overview" }));
    const openLabelsCompleteYes = await screen.findAllByText("Open to Work");
    expect(openLabelsCompleteYes).toHaveLength(2); // Hero badge + Overview field label
    expect(openLabelsCompleteYes[1].nextElementSibling).toHaveTextContent("Yes");

    fireEvent.click(screen.getByRole("button", { name: "Career Preferences" }));
    expect(screen.getAllByText("Open to Work")[1].nextElementSibling).toHaveTextContent("Yes");

    // Complete profile (100%) with openToWork: false -> No, no hero badge
    apiMocks.get.mockResolvedValueOnce(mockProfileWithCompletion(100, false));
    rerender(
      <CandidateViewModal
        user={{
          ...baseStudent,
          _id: "cand-otw-no",
          candidateId: "cand-otw-no",
          profileCompletionPercentage: 100,
          profileCompleted: true,
          openToWork: "No",
        }}
        onClose={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Overview" }));
    const openLabelsCompleteNo = await screen.findAllByText("Open to Work");
    expect(openLabelsCompleteNo).toHaveLength(1);
    expect(openLabelsCompleteNo[0].nextElementSibling).toHaveTextContent("No");

    fireEvent.click(screen.getByRole("button", { name: "Career Preferences" }));
    expect(screen.getByText("Open to Work").nextElementSibling).toHaveTextContent("No");
  });

  it("opens normal external webpage URLs in a new tab with noopener,noreferrer when backend reports EXTERNAL_WEB_PAGE", async () => {
    const vecteezyUrl = "https://www.vecteezy.com/vector-art/27806381-doraemon-cute-vector";
    const htmlErr = {
      response: {
        status: 422,
        data: new Blob(
          [
            JSON.stringify({
              code: "EXTERNAL_WEB_PAGE",
              message:
                "The stored resume URL points to a web page instead of a resume file. Please replace it with a direct resume upload.",
            }),
          ],
          { type: "application/json" }
        ),
      },
      status: 422,
    };

    const errSpy = vi.spyOn(toastMocks, "error");
    apiMocks.get.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          _id: "cand-web-resume",
          userId: { _id: "user-web", email: "web@example.com" },
          firstName: "Rohan",
          lastName: "Das",
          resume: { url: vecteezyUrl },
          programEnrollments: [],
          paidServices: [],
          applications: [],
        },
      },
    });
    apiMocks.get.mockRejectedValueOnce(htmlErr);

    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);

    render(
      <CandidateViewModal
        user={{
          ...baseStudent,
          _id: "cand-web-resume",
          candidateId: "cand-web-resume",
          resumeUrl: vecteezyUrl,
          resumeName: "27806381-doraemon-cute-vector",
        }}
        onClose={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Work Experience & Resume" }));
    expect(await screen.findByText("27806381-doraemon-cute-vector")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("link", { name: /view resume/i }));

    await waitFor(() => {
      expect(apiMocks.get).toHaveBeenCalledWith(
        "/admin/candidate-management/students/cand-web-resume/resume",
        { responseType: "blob", skipToast: true }
      );
      expect(openSpy).toHaveBeenCalledWith(vecteezyUrl, "_blank", "noopener,noreferrer");
    });
    expect(errSpy).not.toHaveBeenCalled();
  });

  it("rejects invalid/unsafe URLs and displays a meaningful error when document retrieval fails", async () => {
    const errSpy = vi.spyOn(toastMocks, "error");
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);

    // 1. Unsafe scheme (javascript:) is blocked before calling backend or window.open
    apiMocks.get.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          _id: "cand-unsafe",
          firstName: "Unsafe",
          lastName: "Link",
          resume: { url: "javascript:alert(1)" },
          programEnrollments: [],
          paidServices: [],
          applications: [],
        },
      },
    });
    const { rerender } = render(
      <CandidateViewModal
        user={{
          ...baseStudent,
          _id: "cand-unsafe",
          candidateId: "cand-unsafe",
          resumeUrl: "javascript:alert(1)",
        }}
        onClose={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Work Experience & Resume" }));
    await screen.findByRole("link", { name: /view resume/i });
    fireEvent.click(screen.getByRole("link", { name: /view resume/i }));
    expect(errSpy).toHaveBeenCalledWith(
      "Stored resume URL is invalid or uses an unsupported protocol"
    );
    expect(openSpy).not.toHaveBeenCalled();
    expect(apiMocks.get).not.toHaveBeenCalledWith(
      "/admin/candidate-management/students/cand-unsafe/resume",
      expect.anything()
    );

    // 2. Failed document retrieval (e.g. private Drive or missing PDF) displays meaningful error and does NOT open window
    errSpy.mockClear();
    apiMocks.get.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          _id: "cand-doc-fail",
          firstName: "Doc",
          lastName: "Fail",
          resume: { url: "https://drive.google.com/file/d/private123/view" },
          programEnrollments: [],
          paidServices: [],
          applications: [],
        },
      },
    });
    apiMocks.get.mockRejectedValueOnce({
      response: {
        status: 422,
        data: new Blob(
          [
            JSON.stringify({
              code: "GOOGLE_DRIVE_PRIVATE",
              message:
                "This stored Google Drive resume link is private or requires Google login. Please replace it with a direct resume upload.",
            }),
          ],
          { type: "application/json" }
        ),
      },
      status: 422,
    });

    rerender(
      <CandidateViewModal
        user={{
          ...baseStudent,
          _id: "cand-doc-fail",
          candidateId: "cand-doc-fail",
          resumeUrl: "https://drive.google.com/file/d/private123/view",
        }}
        onClose={vi.fn()}
      />
    );
    await waitFor(() =>
      expect(apiMocks.get).toHaveBeenCalledWith("/admin/candidate-management/students/cand-doc-fail")
    );
    fireEvent.click(screen.getByRole("link", { name: /view resume/i }));

    await waitFor(() => {
      expect(errSpy).toHaveBeenCalledTimes(1);
      expect(errSpy).toHaveBeenCalledWith(
        "This stored Google Drive resume link is private or requires Google login. Please replace it with a direct resume upload."
      );
    });
    expect(openSpy).not.toHaveBeenCalled();
  });
});
