import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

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

vi.mock("react-hot-toast", () => ({
  default: toastMocks,
}));

import {
  updateStudentProfile,
  uploadStudentResumeFile,
  fetchStudentResumeBlob,
} from "../services/admin/candidate-management";
import CandidateViewModal from "../components/admin/common/CandidateViewModal";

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

  it("uploadStudentResumeFile posts FormData to Cloudinary upload endpoint", async () => {
    apiMocks.post.mockResolvedValueOnce({
      data: { success: true, data: { url: "https://res.cloudinary.com/demo/image/upload/v2/new.pdf" } },
    });
    const file = new File(["pdf-bytes"], "resume.pdf", { type: "application/pdf" });
    const res = await uploadStudentResumeFile(file);
    expect(apiMocks.post).toHaveBeenCalledWith(
      "/uploads/cloudinary",
      expect.any(FormData),
      { headers: { "Content-Type": "multipart/form-data" } }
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
      { responseType: "blob" }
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
    apiMocks.get.mockImplementation((url) => {
      if (url.endsWith("/program-enrollments")) {
        return Promise.resolve({
          data: {
            success: true,
            data: [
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
          },
        });
      }
      if (url.endsWith("/paid-services")) {
        return Promise.resolve({
          data: {
            success: true,
            data: [
              {
                id: "paid-1",
                type: "PAID_SERVICE",
                kind: "PAYMENT",
                title: "Managed Hiring Application",
                description: "Amazon Software Developer Intern",
                formattedAmount: "\u20B91,299",
                status: "Paid",
                statusLabel: "Paid",
                dateLabel: "10 Sep 2026",
              },
            ],
          },
        });
      }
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
              higherEducation: { collegeName: "MANIT Bhopal", degree: "B.Tech", passingYear: 2025 },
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
          },
        },
      });
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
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
    expect(screen.getByText("APP-2026-00412")).toBeInTheDocument();
  });

  it("uploads and replaces resume file via Cloudinary and opens View Resume securely", async () => {
    const newUrl = "https://res.cloudinary.com/demo/image/upload/v2/hireshala/new_resume.pdf";
    apiMocks.post.mockResolvedValueOnce({
      data: { success: true, data: { url: newUrl, fileName: "new_resume.pdf" } },
    });
    apiMocks.patch.mockResolvedValueOnce({
      data: { success: true, data: { _id: "cand-1", resume: { url: newUrl } } },
    });

    const createObjectURLSpy = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:resume-preview");
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);

    render(<CandidateViewModal user={baseStudent} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Work Experience & Resume" }));

    const fileInput = screen.getByLabelText("Upload resume file");
    const inputClickSpy = vi.spyOn(fileInput, "click").mockImplementation(() => {});
    fireEvent.click(screen.getByRole("button", { name: /replace/i }));
    expect(inputClickSpy).toHaveBeenCalledTimes(1);
    const file = new File(["pdf"], "new_resume.pdf", { type: "application/pdf" });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(apiMocks.post).toHaveBeenCalledWith(
        "/uploads/cloudinary",
        expect.any(FormData),
        { headers: { "Content-Type": "multipart/form-data" } }
      );
      expect(apiMocks.patch).toHaveBeenCalledWith(
        "/admin/candidate-management/students/cand-1",
        { resumeUrl: newUrl }
      );
    });

    // View Resume fetches authenticated blob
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
      "/admin/candidate-management/students/cand-1/program-enrollments"
    );
    fireEvent.click(screen.getByRole("button", { name: "Paid Services & Activities" }));
    expect(await screen.findByText("Managed Hiring Application")).toBeInTheDocument();
    expect(apiMocks.get).toHaveBeenCalledWith(
      "/admin/candidate-management/students/cand-1/paid-services"
    );
  });

  it("handles resume URL manual save, upload error, and DOCX attachment download", async () => {
    const createObjectURLSpy = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:docx-download");

    render(<CandidateViewModal user={{ ...baseStudent, resumeUrl: "" }} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Work Experience & Resume" }));

    fireEvent.click(screen.getByRole("button", { name: /replace/i }));
    apiMocks.post.mockRejectedValueOnce({ response: { data: { message: "Upload failed" } } });
    fireEvent.change(screen.getByLabelText("Upload resume file"), {
      target: { files: [new File(["x"], "bad.pdf", { type: "application/pdf" })] },
    });
    await waitFor(() => {
      expect(toastMocks.error).toHaveBeenCalled();
    });

    apiMocks.patch.mockResolvedValueOnce({
      data: {
        success: true,
        data: { _id: "cand-1", resume: { url: "https://res.cloudinary.com/demo/raw/upload/v1/resume.docx" } },
      },
    });
    fireEvent.change(screen.getByLabelText("Resume URL"), {
      target: { value: "https://res.cloudinary.com/demo/raw/upload/v1/resume.docx" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));
    await waitFor(() => {
      expect(apiMocks.patch).toHaveBeenCalledWith(
        "/admin/candidate-management/students/cand-1",
        { resumeUrl: "https://res.cloudinary.com/demo/raw/upload/v1/resume.docx" }
      );
    });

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

  it("proxies Google Drive resume links via backend and validates file type/size on replace", async () => {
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
        { responseType: "blob" }
      );
      expect(createObjectURLSpy).toHaveBeenCalled();
      expect(openSpy).toHaveBeenCalledWith("blob:drive-proxy", "_blank", "noopener,noreferrer");
    });

    fireEvent.click(screen.getByRole("button", { name: /replace/i }));
    const fileInput = screen.getByLabelText("Upload resume file");

    // Unsupported file type
    const pngFile = new File(["png"], "photo.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [pngFile] } });
    expect(toastMocks.error).toHaveBeenCalledWith("Only PDF, DOC, and DOCX files are allowed");
    expect(apiMocks.post).not.toHaveBeenCalled();

    // Oversized file (> 5MB)
    const bigFile = new File(["x"], "huge.pdf", { type: "application/pdf" });
    Object.defineProperty(bigFile, "size", { value: 6 * 1024 * 1024 });
    fireEvent.change(fileInput, { target: { files: [bigFile] } });
    expect(toastMocks.error).toHaveBeenCalledWith("Resume file size must be 5MB or less");
    expect(apiMocks.post).not.toHaveBeenCalled();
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

  it("loads real program enrollments and clears stale rows when switching candidates", async () => {
    apiMocks.get.mockImplementation((url) => {
      if (url.endsWith("/program-enrollments")) {
        if (url.includes("cand-1")) {
          return Promise.resolve({
            data: {
              success: true,
              data: [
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

    fireEvent.click(screen.getByRole("button", { name: "Program Enrollments" }));

    expect(await screen.findByText("Career Support Program")).toBeInTheDocument();
    expect(screen.getByText("Paid: \u20B9999")).toBeInTheDocument();
    expect(apiMocks.get).toHaveBeenCalledWith(
      "/admin/candidate-management/students/cand-1/program-enrollments"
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
    expect(apiMocks.get).toHaveBeenCalledWith(
      "/admin/candidate-management/students/cand-2/program-enrollments"
    );
  });
});
