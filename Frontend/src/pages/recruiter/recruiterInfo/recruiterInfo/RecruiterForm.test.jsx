import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { recruiterProfileInfo } from "../../../../services/recruiter/recruiter-profile";
import "@testing-library/jest-dom/vitest";

const { mockGet } = vi.hoisted(() => ({ mockGet: vi.fn() }));

vi.mock("../../../../utils/privateApi", () => ({
  default: { get: mockGet },
}));

vi.mock("../../../../services/recruiter/recruiter-profile", () => ({
  recruiterProfileInfo: vi.fn(),
}));

import RecruiterForm from "./RecruiterForm";

describe("RecruiterForm autocomplete hints", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("uses field-specific autocomplete hints", async () => {
    mockGet.mockResolvedValue({
      data: {
        data: {},
      },
    });

    render(<RecruiterForm />);

    expect(screen.getByLabelText(/work location/i)).toHaveAttribute(
      "autocomplete",
      "address-level2"
    );
    expect(document.getElementById("idNumber")).toHaveAttribute(
      "autocomplete",
      "new-password"
    );
    expect(screen.getByLabelText(/government id type/i)).toHaveAttribute(
      "autocomplete",
      "off"
    );
    expect(screen.getByLabelText(/personal \/ work email/i)).toHaveAttribute(
      "autocomplete",
      "email"
    );
    expect(document.querySelector("form")).toHaveAttribute(
      "autocomplete",
      "off"
    );
  });
});

const renderRecruiterForm = async (profileOverrides = {}, props = {}) => {
  mockGet.mockResolvedValue({
    data: {
      data: {
        firstName: "Asha",
        lastName: "Rao",
        personalEmail: "asha@example.com",
        contactNo: "9876543210",
        whatsappNo: "9876543210",
        designation: "HR Manager",
        workLocation: "Bengaluru",
        governmentIdType: "Aadhaar Card",
        idNumber: "234567890124",
        ...profileOverrides,
      },
    },
  });
  const onSubmitSuccess = vi.fn();
  render(<RecruiterForm onSubmitSuccess={onSubmitSuccess} {...props} />);
  await waitFor(() =>
    expect(screen.getByLabelText(/first name/i)).toHaveValue("Asha")
  );
  return { onSubmitSuccess };
};

const changeIdAndSubmit = (idType, idNumber, buttonLabel = /save & continue/i) => {
  fireEvent.change(screen.getByLabelText(/government id type/i), {
    target: { value: idType },
  });
  if (idNumber !== undefined) {
    fireEvent.change(document.getElementById("idNumber"), {
      target: { value: idNumber },
    });
  }
  fireEvent.click(screen.getByRole("button", { name: buttonLabel }));
};

describe("RecruiterForm government ID validation", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("blocks submission for invalid Aadhaar format and submits normalized Aadhaar masked in callback", async () => {
    recruiterProfileInfo.mockResolvedValue({ success: true });
    const { onSubmitSuccess } = await renderRecruiterForm({}, { isManagedPortal: false });

    changeIdAndSubmit("Aadhaar Card", "034567890124");
    expect(
      await screen.findByText("Enter valid Aadhaar number")
    ).toBeInTheDocument();
    expect(recruiterProfileInfo).not.toHaveBeenCalled();

    changeIdAndSubmit("Aadhaar Card", "1234 5678 9922");
    await waitFor(() =>
      expect(recruiterProfileInfo).toHaveBeenCalledWith(
        expect.objectContaining({
          governmentIdType: "Aadhaar Card",
          idNumber: "123456789922",
        })
      )
    );
    expect(onSubmitSuccess).toHaveBeenCalledWith(
      expect.objectContaining({ idNumber: "XXXX XXXX 9922" })
    );
  });

  it("auto-uppercases PAN input, allows masked Aadhaar prefill, and shows backend field errors inline", async () => {
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    recruiterProfileInfo.mockResolvedValueOnce({ success: true });
    await renderRecruiterForm({ idNumber: "XXXX XXXX 0124" }, { isManagedPortal: false });

    changeIdAndSubmit("Aadhaar Card", undefined);
    await waitFor(() => expect(recruiterProfileInfo).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /save & continue/i })).toBeEnabled()
    );

    recruiterProfileInfo.mockResolvedValueOnce({
      success: false,
      fieldErrors: [
        { field: "idProofType", message: "Unsupported ID proof type" },
        { field: "idNumber", message: "Server rejected ID" },
      ],
    });
    changeIdAndSubmit("PAN Card", "abcde1234f");
    expect(document.getElementById("idNumber")).toHaveValue("ABCDE1234F");
    expect(await screen.findByText("Server rejected ID")).toHaveAttribute("role", "alert");
    expect(screen.getByText("Unsupported ID proof type")).toHaveAttribute("role", "alert");
    expect(document.getElementById("idNumber")).toHaveAttribute("aria-invalid", "true");
    expect(alertSpy).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it("allows submitting recruiter profile without government ID type or ID number", async () => {
    recruiterProfileInfo.mockResolvedValue({ success: true });
    const { onSubmitSuccess } = await renderRecruiterForm(
      { governmentIdType: "", idNumber: "" },
      { isManagedPortal: false }
    );

    fireEvent.click(screen.getByRole("button", { name: /save & continue/i }));

    await waitFor(() =>
      expect(recruiterProfileInfo).toHaveBeenCalledWith(
        expect.objectContaining({
          firstName: "Asha",
          lastName: "Rao",
          companyEmail: "",
          governmentIdType: "",
          idNumber: "",
        })
      )
    );
    expect(onSubmitSuccess).toHaveBeenCalled();
  });

  it("keeps companyEmail bound to login/corporate email instead of personalEmail", async () => {
    recruiterProfileInfo.mockResolvedValue({ success: true });
    await renderRecruiterForm(
      {
        email: "hr@acme.com",
        personalEmail: "personal@gmail.com",
        governmentIdType: "",
        idNumber: "",
      },
      { isManagedPortal: false }
    );

    fireEvent.click(screen.getByRole("button", { name: /save & continue/i }));

    await waitFor(() =>
      expect(recruiterProfileInfo).toHaveBeenCalledWith(
        expect.objectContaining({
          personalEmail: "personal@gmail.com",
          companyEmail: "hr@acme.com",
        })
      )
    );
  });

  it("shows rejection reason and Resubmit button when accountStatus is rejected", async () => {
    recruiterProfileInfo.mockResolvedValue({ success: true });
    const { onSubmitSuccess } = await renderRecruiterForm(
      {
        accountStatus: "rejected",
        rejectionReason: "Designation is unclear",
        governmentIdType: "",
        idNumber: "",
      },
      { isManagedPortal: false }
    );

    expect(screen.getByText(/Reason: Designation is unclear/i)).toBeInTheDocument();
    const resubmitBtn = screen.getByRole("button", { name: /resubmit/i });
    fireEvent.click(resubmitBtn);

    await waitFor(() => expect(recruiterProfileInfo).toHaveBeenCalledTimes(1));
    expect(onSubmitSuccess).toHaveBeenCalled();
  });
});

describe("RecruiterForm workLocation validation", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("rejects numeric-only values in Work Location", async () => {
    mockGet.mockResolvedValue({ data: { data: {} } });

    render(<RecruiterForm isManagedPortal={false} />);

    const workLocationInput = await screen.findByLabelText(/work location/i);
    fireEvent.focus(workLocationInput);
    fireEvent.change(workLocationInput, { target: { value: "123456" } });
    fireEvent.blur(workLocationInput);
    fireEvent.click(screen.getByRole("button", { name: /save & continue/i }));

    expect(
      await screen.findByText(/work location must contain valid alphabetic characters/i)
    ).toBeInTheDocument();
  });
});

describe("K35 Aadhaar 12-digit limit and Government ID type switching", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("restricts Aadhaar Card input to 12 numeric digits across typing and pasting", async () => {
    recruiterProfileInfo.mockResolvedValue({ success: true });
    await renderRecruiterForm(
      { governmentIdType: "", idNumber: "" },
      { isManagedPortal: false }
    );

    const idTypeSelect = screen.getByLabelText(/government id type/i);
    const idNumberInput = document.getElementById("idNumber");

    fireEvent.change(idTypeSelect, { target: { value: "Aadhaar Card" } });
    expect(idNumberInput).toHaveAttribute("maxLength", "12");

    // 13th/14th digits and pasted 14 digits are truncated to 12
    fireEvent.change(idNumberInput, { target: { value: "23456789012345" } });
    expect(idNumberInput).toHaveValue("234567890123");

    // Alphabetic and special characters are stripped
    fireEvent.change(idNumberInput, { target: { value: "23ab45-67@890123" } });
    expect(idNumberInput).toHaveValue("234567890123");

    // 11 digits fail on submit
    fireEvent.change(idNumberInput, { target: { value: "23456789012" } });
    fireEvent.click(screen.getByRole("button", { name: /save & continue/i }));
    expect(await screen.findByText("Enter valid Aadhaar number")).toBeInTheDocument();
    expect(recruiterProfileInfo).not.toHaveBeenCalled();

    // Exactly 12 digits succeed
    fireEvent.change(idNumberInput, { target: { value: "234567890124" } });
    fireEvent.click(screen.getByRole("button", { name: /save & continue/i }));
    await waitFor(() =>
      expect(recruiterProfileInfo).toHaveBeenCalledWith(
        expect.objectContaining({
          governmentIdType: "Aadhaar Card",
          idNumber: "234567890124",
        })
      )
    );
  });

  it("clears ID Number, errors, and shows the new placeholder without premature error when switching ID types", async () => {
    recruiterProfileInfo.mockResolvedValue({ success: true });
    await renderRecruiterForm(
      { governmentIdType: "", idNumber: "" },
      { isManagedPortal: false }
    );

    const idTypeSelect = screen.getByLabelText(/government id type/i);
    const idNumberInput = document.getElementById("idNumber");

    // Trigger an invalid Aadhaar error first
    fireEvent.change(idTypeSelect, { target: { value: "Aadhaar Card" } });
    fireEvent.change(idNumberInput, { target: { value: "23456789012" } });
    fireEvent.click(screen.getByRole("button", { name: /save & continue/i }));
    expect(await screen.findByText("Enter valid Aadhaar number")).toBeInTheDocument();

    // Switch to PAN Card: value + error clear immediately, placeholder updates, no PAN error yet
    fireEvent.change(idTypeSelect, { target: { value: "PAN Card" } });
    expect(idNumberInput).toHaveValue("");
    expect(idNumberInput).toHaveAttribute("placeholder", "e.g. ABCDE1234F");
    expect(idNumberInput).toHaveAttribute("maxLength", "10");
    expect(screen.queryByText("Enter valid Aadhaar number")).not.toBeInTheDocument();
    expect(screen.queryByText("Enter valid PAN number")).not.toBeInTheDocument();
    expect(screen.queryByText("ID Number is required")).not.toBeInTheDocument();

    // Submitting with PAN selected and empty ID number validates on submit
    fireEvent.click(screen.getByRole("button", { name: /save & continue/i }));
    expect(await screen.findByText("ID Number is required")).toBeInTheDocument();

    // Switch from PAN Card -> Passport clears ID number and preserves Passport validation
    fireEvent.change(idNumberInput, { target: { value: "abcde1234f" } });
    expect(idNumberInput).toHaveValue("ABCDE1234F");
    fireEvent.change(idTypeSelect, { target: { value: "Passport" } });
    expect(idNumberInput).toHaveValue("");
    expect(idNumberInput).toHaveAttribute("placeholder", "e.g. A1234567");

    fireEvent.change(idNumberInput, { target: { value: "A1234567" } });
    fireEvent.click(screen.getByRole("button", { name: /save & continue/i }));
    await waitFor(() =>
      expect(recruiterProfileInfo).toHaveBeenCalledWith(
        expect.objectContaining({
          governmentIdType: "Passport",
          idNumber: "A1234567",
        })
      )
    );
  });
});
