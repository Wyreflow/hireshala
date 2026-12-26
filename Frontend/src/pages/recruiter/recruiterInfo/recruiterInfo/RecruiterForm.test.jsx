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
