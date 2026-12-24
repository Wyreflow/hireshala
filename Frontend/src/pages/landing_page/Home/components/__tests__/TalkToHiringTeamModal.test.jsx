import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  apiPost: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../../../../../utils/api", () => ({
  default: {
    post: (...args) => mocks.apiPost(...args),
  },
}));

vi.mock("react-hot-toast", () => ({
  default: {
    success: (...args) => mocks.toastSuccess(...args),
    error: (...args) => mocks.toastError(...args),
  },
}));

import TalkToHiringTeamModal from "../TalkToHiringTeamModal";

const fillRequiredFields = () => {
  fireEvent.change(screen.getByLabelText(/Company Name/i), {
    target: { value: "Acme Technologies" },
  });
  fireEvent.change(screen.getByLabelText(/Contact Person Name/i), {
    target: { value: "Aarav Mehta" },
  });
  fireEvent.change(screen.getByLabelText(/Person Designation/i), {
    target: { value: "Hiring Lead" },
  });
  fireEvent.change(screen.getByLabelText(/Work Email/i), {
    target: { value: "aarav@acme.in" },
  });
  fireEvent.change(screen.getByLabelText(/Phone Number \/ WhatsApp/i), {
    target: { value: "9876543210" },
  });
  fireEvent.change(screen.getByLabelText(/Company Website/i), {
    target: { value: "https://acme.in" },
  });
  fireEvent.change(screen.getByLabelText(/Company Address/i), {
    target: { value: "HSR Layout, Bengaluru" },
  });
  fireEvent.change(screen.getByLabelText(/Country/i), {
    target: { value: "India" },
  });
  fireEvent.change(screen.getByLabelText(/Job Role \/ Position/i), {
    target: { value: "Frontend Engineer" },
  });

  fireEvent.click(screen.getByText("Select hiring type"));
  fireEvent.click(screen.getByText("Full-time"));

  fireEvent.click(screen.getByText("Select candidate type"));
  fireEvent.click(screen.getByText("Experienced"));

  fireEvent.change(screen.getByLabelText(/Number of Openings/i), {
    target: { value: "4" },
  });

  fireEvent.change(screen.getByLabelText(/Job Location/i), {
    target: { value: "Remote" },
  });

  fireEvent.change(screen.getByLabelText(/Salary \/ Stipend Range/i), {
    target: { value: "8-12 LPA" },
  });

  fireEvent.click(screen.getByRole("button", { name: /Expected Hiring Timeline/i }));
  fireEvent.click(screen.getByText("Within 30 Days"));

  fireEvent.change(screen.getByLabelText(/Hiring Requirement \/ Job Details/i), {
    target: {
      value: "Looking for experienced React developers to build modern web apps.",
    },
  });
};

describe("TalkToHiringTeamModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.apiPost.mockResolvedValue({
      data: { success: true, message: "Submitted!" },
    });
  });

  afterEach(() => {
    cleanup();
    document.body.style.overflow = "unset";
  });

  it("renders aligned white header, Pricing Information footer, and all existing fields in screenshot order", () => {
    const { container } = render(<TalkToHiringTeamModal isOpen onClose={vi.fn()} />);

    expect(screen.queryByText(/hire with hireshala/i)).not.toBeInTheDocument();
    expect(screen.getByText("Talk to Hiring Team")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Share your hiring requirements and our team will contact you to discuss the next steps."
      )
    ).toBeInTheDocument();
    expect(screen.getByText("Company Details")).toBeInTheDocument();
    expect(screen.getByText("Hiring Requirements")).toBeInTheDocument();

    const labels = Array.from(container.querySelectorAll("label")).map((el) =>
      el.textContent.replace(/\s*\*\s*$/, "").trim()
    );

    expect(labels).toEqual([
      "Company Name",
      "Contact Person Name",
      "Work Email",
      "Phone Number / WhatsApp",
      "Company Website",
      "Person Designation",
      "Country",
      "Company Address",
      "Job Role / Position",
      "Hiring Model",
      "Number of Openings",
      "Job Location",
      "Experience Required",
      "Salary / Stipend Range",
      "Hiring Type",
      "Candidate Type",
      "Expected Hiring Timeline",
      "Hiring Requirement / Job Details",
    ]);

    expect(screen.getByText(/Pricing Information:/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Submit Hiring Requirement" })).toHaveAttribute(
      "form",
      "hiringRequirementForm"
    );
  });

  it("renders Experience Required as a free-text input with placeholder and Hiring Model as a mandatory dropdown with exact options", () => {
    render(<TalkToHiringTeamModal isOpen onClose={vi.fn()} />);

    const expInput = screen.getByLabelText(/Experience Required/i);
    expect(expInput.tagName).toBe("INPUT");
    expect(expInput).toHaveAttribute("type", "text");
    expect(expInput).toHaveAttribute("placeholder", "e.g. 2–5 years");
    expect(expInput).not.toBeRequired();

    for (const sample of ["Fresher", "0", "1", "2", "5+", "3 years in React.js"]) {
      fireEvent.change(expInput, { target: { value: sample } });
      expect(expInput).toHaveValue(sample);
    }

    const hiringModelTrigger = screen.getByRole("button", {
      name: /Hiring Model/i,
    });
    expect(hiringModelTrigger).toHaveTextContent("Select hiring model");
    fireEvent.click(hiringModelTrigger);

    expect(screen.getByText("Permanent Recruitment – 12%")).toBeInTheDocument();
    expect(screen.getByText("Bulk Hiring – ₹6,000 per joining")).toBeInTheDocument();
    expect(screen.getByText("Executive Search – 20%")).toBeInTheDocument();
    expect(screen.getByText("RPO – Custom Pricing")).toBeInTheDocument();

    const locationInput = screen.getByLabelText(/Job Location/i);
    expect(locationInput.tagName).toBe("INPUT");
    expect(locationInput).toHaveAttribute("type", "text");
    expect(locationInput).toHaveAttribute("placeholder", "e.g. Pune/hybrid");

    for (const sample of ["Pune", "Hybrid", "Remote", "Pune/hybrid", "Bangalore/Hybrid", "Mumbai"]) {
      fireEvent.change(locationInput, { target: { value: sample } });
      expect(locationInput).toHaveValue(sample);
    }
  });

  it("rejects empty and whitespace-only Job Location and preserves trimmed custom values on submit", async () => {
    render(<TalkToHiringTeamModal isOpen onClose={vi.fn()} />);

    fillRequiredFields();
    fireEvent.click(screen.getByRole("button", { name: /Hiring Model/i }));
    fireEvent.click(screen.getByText("Bulk Hiring – ₹6,000 per joining"));

    // Blank / whitespace-only Job Location should fail required validation
    fireEvent.change(screen.getByLabelText(/Job Location/i), {
      target: { value: "   " },
    });
    fireEvent.click(screen.getByRole("button", { name: /Submit Hiring Requirement/i }));
    expect(screen.getByText("Job Location is required")).toBeInTheDocument();
    expect(mocks.apiPost).not.toHaveBeenCalled();

    // Custom Job Location with surrounding spaces should trim cleanly without splitting or enum conversion
    fireEvent.change(screen.getByLabelText(/Job Location/i), {
      target: { value: "  Pune/hybrid  " },
    });
    fireEvent.click(screen.getByRole("button", { name: /Submit Hiring Requirement/i }));

    await waitFor(() => expect(mocks.apiPost).toHaveBeenCalledTimes(1));

    expect(mocks.apiPost).toHaveBeenCalledWith(
      "/managed-hiring",
      expect.objectContaining({
        jobLocation: ["Pune/hybrid"],
      })
    );
  });

  it("requires Hiring Model while keeping Experience Required optional and submits separate hiringModel, hiringType, and free-text experienceRequired", async () => {
    render(<TalkToHiringTeamModal isOpen onClose={vi.fn()} />);

    fillRequiredFields();

    // Missing Hiring Model should block submission
    fireEvent.click(screen.getByRole("button", { name: /Submit Hiring Requirement/i }));
    expect(screen.getByText("Please select a hiring model")).toBeInTheDocument();
    expect(mocks.apiPost).not.toHaveBeenCalled();

    // Select Hiring Model and type descriptive Experience Required
    fireEvent.change(screen.getByLabelText(/Experience Required/i), {
      target: { value: "3 years in React.js" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Hiring Model/i }));
    fireEvent.click(screen.getByText("Bulk Hiring – ₹6,000 per joining"));

    fireEvent.click(screen.getByRole("button", { name: /Submit Hiring Requirement/i }));

    await waitFor(() => expect(mocks.apiPost).toHaveBeenCalledTimes(1));

    expect(mocks.apiPost).toHaveBeenCalledWith(
      "/managed-hiring",
      expect.objectContaining({
        hiringType: ["FULL_TIME"],
        hiringModel: "BULK_HIRING",
        experienceRequired: "3 years in React.js",
      })
    );
  });
});
