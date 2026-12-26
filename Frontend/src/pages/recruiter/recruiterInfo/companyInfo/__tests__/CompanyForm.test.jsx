import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import CompanyForm from "../CompanyForm";

const h = vi.hoisted(() => ({ get: vi.fn(), save: vi.fn() }));

vi.mock("../../../../../utils/privateApi", () => ({ default: { get: h.get } }));
vi.mock("../../../../../services/recruiter/recruiter-profile", () => ({
  companyInfo: h.save,
}));

const filledCompany = {
  organizationName: "Acme Inc",
  officialEmail: "hr@acme.com",
  contactNumber: "9876543210",
  industry: "Technology",
  companySize: "51-200",
  headquartersLocation: "Pune",
  fullAddress: "MG Road, Pune",
};

const respondWith = (company) => h.get.mockResolvedValue({ data: { data: company } });

const NOTICE = /company information is locked after admin approval/i;

describe("CompanyForm - locked after admin approval", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("shows the approval-lock notice, disabled fields and Continue button when isCompanyLocked is true", async () => {
    respondWith({ ...filledCompany, isCompanyLocked: true });

    render(<CompanyForm onSubmitSuccess={vi.fn()} onCancel={vi.fn()} />);

    expect(await screen.findByText(NOTICE)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /continue to dashboard/i })).toBeEnabled();
    expect(screen.getByLabelText(/official company email/i)).toBeDisabled();
    expect(screen.queryByRole("button", { name: /complete profile/i })).not.toBeInTheDocument();
  });

  it("continues to the dashboard without saving anything when locked", async () => {
    respondWith({ ...filledCompany, isCompanyLocked: true });
    const onSubmitSuccess = vi.fn();

    render(<CompanyForm onSubmitSuccess={onSubmitSuccess} onCancel={vi.fn()} />);

    fireEvent.click(await screen.findByRole("button", { name: /continue to dashboard/i }));

    expect(onSubmitSuccess).toHaveBeenCalledTimes(1);
    expect(h.save).not.toHaveBeenCalled();
  });

  it("keeps the Back button working when locked", async () => {
    respondWith({ ...filledCompany, isCompanyLocked: true });
    const onCancel = vi.fn();

    render(<CompanyForm onSubmitSuccess={vi.fn()} onCancel={onCancel} />);

    await screen.findByText(NOTICE);
    fireEvent.click(screen.getByRole("button", { name: /back/i }));

    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe("CompanyForm - editable before admin approval (no freezing)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("stays completely editable even when all fields are already filled if isCompanyLocked is false", async () => {
    respondWith({
      ...filledCompany,
      isCompanyLocked: false,
      lockedFields: ["organizationName", "officialEmail"],
    });

    render(<CompanyForm onSubmitSuccess={vi.fn()} onCancel={vi.fn()} />);

    await waitFor(() => expect(h.get).toHaveBeenCalled());
    expect(await screen.findByRole("button", { name: /complete profile/i })).toBeInTheDocument();
    expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/company name/i)).not.toHaveAttribute("readonly");
    expect(screen.getByLabelText(/official company email/i)).toBeEnabled();
    expect(screen.getByLabelText(/official company email/i)).not.toHaveAttribute("readonly");
    expect(screen.getByLabelText(/company size/i)).not.toHaveAttribute("aria-readonly", "true");
  });

  it("prefills Official Company Email from the recruiter's login email and keeps it non-editable", async () => {
    localStorage.setItem(
      "recruiter-signup-info",
      JSON.stringify({ email: "login@acme.com", companyName: "Acme Inc" })
    );
    h.get.mockImplementation(async (url) => {
      if (url === "/recruiter/profile") {
        return { data: { data: { email: "login@acme.com", personalEmail: "personal@gmail.com" } } };
      }
      return {
        data: {
          data: {
            ...filledCompany,
            officialEmail: "other@acme.com",
            isCompanyLocked: false,
          },
        },
      };
    });
    h.save.mockResolvedValue({ success: true, data: {} });

    render(<CompanyForm onSubmitSuccess={vi.fn()} onCancel={vi.fn()} />);

    const emailField = await screen.findByLabelText(/official company email/i);
    await waitFor(() => expect(emailField).toHaveValue("login@acme.com"));
    expect(emailField).toHaveAttribute("readonly");
    expect(emailField).toHaveAttribute("aria-readonly", "true");
    expect(screen.getByLabelText(/company name/i)).not.toHaveAttribute("readonly");

    fireEvent.click(screen.getByRole("button", { name: /complete profile/i }));

    await waitFor(() => expect(h.save).toHaveBeenCalledTimes(1));
    expect(h.save.mock.calls[0][0].officialEmail).toBe("login@acme.com");
  });

  it("stays editable for a recruiter with no company yet", async () => {
    h.get.mockRejectedValue(new Error("not found"));

    render(<CompanyForm onSubmitSuccess={vi.fn()} onCancel={vi.fn()} />);

    expect(await screen.findByRole("button", { name: /complete profile/i })).toBeInTheDocument();
    expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
  });
});

describe("CompanyForm - headquartersLocation validation", () => {
  const INVALID_HQ_MSG =
    "Please enter a valid headquarters location containing at least one alphabetic character.";

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  const fillRequiredFieldsExceptHq = async () => {
    await screen.findByRole("button", { name: /complete profile/i });
    fireEvent.change(screen.getByLabelText(/company name/i), {
      target: { value: "Acme Inc" },
    });
    fireEvent.change(screen.getByLabelText(/official company email/i), {
      target: { value: "hr@acme.com" },
    });
    fireEvent.change(screen.getByLabelText(/company contact number/i), {
      target: { value: "9876543210" },
    });
    fireEvent.change(screen.getByLabelText(/company size/i), {
      target: { value: "51-200" },
    });
    fireEvent.change(screen.getByLabelText(/full company address/i), {
      target: { value: "MG Road, Bengaluru 560001" },
    });
  };

  const renderAndFillHq = async (hqValue) => {
    const onSubmitSuccess = vi.fn();
    render(<CompanyForm onSubmitSuccess={onSubmitSuccess} onCancel={vi.fn()} />);
    await fillRequiredFieldsExceptHq();

    const hqInput = screen.getByLabelText(/headquarters location/i);
    fireEvent.change(hqInput, { target: { value: hqValue } });
    fireEvent.blur(hqInput);
    return { onSubmitSuccess };
  };

  it.each([
    "Bangalore",
    "Bengaluru",
    "Bangalore 560001",
    "Sector 18, Noida",
    "Plot 12, Phase-2",
    "12/A, MG Road",
    "New Delhi",
  ])("accepts valid headquarters location '%s' and saves company info", async (validLocation) => {
    h.get.mockRejectedValue(new Error("not found"));
    h.save.mockResolvedValue({ success: true, data: {} });

    const { onSubmitSuccess } = await renderAndFillHq(validLocation);
    fireEvent.click(screen.getByRole("button", { name: /complete profile/i }));

    await waitFor(() => expect(h.save).toHaveBeenCalledTimes(1));
    expect(h.save.mock.calls[0][0].headquartersLocation).toBe(validLocation);
    expect(h.save.mock.calls[0][0].location).toBe(validLocation);
    expect(onSubmitSuccess).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["123456", INVALID_HQ_MSG],
    ["000000", INVALID_HQ_MSG],
    ["123-456", INVALID_HQ_MSG],
    ["", "Headquarters Location is required"],
    ["   ", "Headquarters Location is required"],
  ])(
    "rejects invalid headquarters location '%s' and prevents saving",
    async (invalidLocation, expectedMessage) => {
      h.get.mockRejectedValue(new Error("not found"));

      const { onSubmitSuccess } = await renderAndFillHq(invalidLocation);
      expect(await screen.findByText(expectedMessage)).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /complete profile/i }));
      await waitFor(() => expect(h.save).not.toHaveBeenCalled());
      expect(onSubmitSuccess).not.toHaveBeenCalled();
    }
  );
});

describe("CompanyForm - single CIN/REGISTRATION NUMBER field", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  const fillOtherRequiredFields = () => {
    fireEvent.change(screen.getByLabelText(/company name/i), {
      target: { value: "Acme Inc" },
    });
    fireEvent.change(screen.getByLabelText(/official company email/i), {
      target: { value: "hr@acme.com" },
    });
    fireEvent.change(screen.getByLabelText(/company contact number/i), {
      target: { value: "9876543210" },
    });
    fireEvent.change(screen.getByLabelText(/company size/i), {
      target: { value: "51-200" },
    });
    fireEvent.change(screen.getByLabelText(/headquarters location/i), {
      target: { value: "Bengaluru" },
    });
    fireEvent.change(screen.getByLabelText(/full company address/i), {
      target: { value: "MG Road, Bengaluru" },
    });
  };

  it("renders a single CIN/REGISTRATION NUMBER field with no separate CIN Number input", async () => {
    h.get.mockRejectedValue(new Error("not found"));

    render(<CompanyForm onSubmitSuccess={vi.fn()} onCancel={vi.fn()} />);

    const idInput = await screen.findByLabelText(/CIN\/REGISTRATION NUMBER/);
    expect(idInput).toBeInTheDocument();
    expect(screen.getByText("CIN/REGISTRATION NUMBER")).toBeInTheDocument();
    expect(screen.queryByLabelText(/^cin number/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^registration number/i)).not.toBeInTheDocument();
  });

  it("submits a single identification number across entity formats without sending duplicate cinNumber", async () => {
    h.get.mockRejectedValue(new Error("not found"));
    h.save.mockResolvedValue({ success: true, data: {} });
    const onSubmitSuccess = vi.fn();

    render(<CompanyForm onSubmitSuccess={onSubmitSuccess} onCancel={vi.fn()} />);
    await screen.findByRole("button", { name: /complete profile/i });

    fillOtherRequiredFields();
    const idInput = screen.getByLabelText(/CIN\/REGISTRATION NUMBER/);
    fireEvent.change(idInput, { target: { value: "U72900KA2021PTC123456" } });
    fireEvent.click(screen.getByRole("button", { name: /complete profile/i }));

    await waitFor(() => expect(h.save).toHaveBeenCalledTimes(1));
    expect(h.save.mock.calls[0][0].registrationNumber).toBe("U72900KA2021PTC123456");
    expect(h.save.mock.calls[0][0].cinNumber).toBeUndefined();
    expect(onSubmitSuccess).toHaveBeenCalledTimes(1);
  });

  it("loads legacy cinNumber into the single field and saves edited values cleanly", async () => {
    respondWith({
      ...filledCompany,
      cinNumber: "LLPIN-AAA-1234",
      isCompanyLocked: false,
    });
    h.save.mockResolvedValue({ success: true, data: {} });

    render(<CompanyForm onSubmitSuccess={vi.fn()} onCancel={vi.fn()} />);

    const idInput = await screen.findByLabelText(/CIN\/REGISTRATION NUMBER/);
    await waitFor(() => expect(idInput).toHaveValue("LLPIN-AAA-1234"));

    fireEvent.change(idInput, { target: { value: "REG-2026-999" } });
    fireEvent.click(screen.getByRole("button", { name: /complete profile/i }));

    await waitFor(() => expect(h.save).toHaveBeenCalledTimes(1));
    expect(h.save.mock.calls[0][0].registrationNumber).toBe("REG-2026-999");
    expect(h.save.mock.calls[0][0].cinNumber).toBeUndefined();
  });
});
