import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";

const { mockToastError, mockToastSuccess } = vi.hoisted(() => ({
  mockToastError: vi.fn(),
  mockToastSuccess: vi.fn(),
}));

vi.mock("react-hot-toast", () => ({
  default: {
    error: mockToastError,
    success: mockToastSuccess,
  },
}));

import CreateHrAccountView from "../CreateHrAccountView";
import EditHrModal from "../EditHrModal";

describe("CreateHrAccountView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  const fillBaseFields = ({
    name = "Ananya Sharma",
    email = "ananya@company.com",
    mobile = "9876543210",
    jobPostingLimit = "25",
    password = "Password123",
  } = {}) => {
    fireEvent.change(screen.getByPlaceholderText("Enter full name"), {
      target: { value: name },
    });
    fireEvent.change(screen.getByPlaceholderText("hr@company.com"), {
      target: { value: email },
    });
    fireEvent.change(screen.getByPlaceholderText("Enter mobile number"), {
      target: { value: mobile },
    });
    fireEvent.change(screen.getByPlaceholderText("e.g. 25 job posts"), {
      target: { value: jobPostingLimit },
    });
    fireEvent.change(screen.getByPlaceholderText("Create password"), {
      target: { value: password },
    });
    fireEvent.change(screen.getByPlaceholderText("Confirm password"), {
      target: { value: password },
    });
  };

  it("preserves Custom HR option and submits custom designation without Others option", async () => {
    const onCreateHr = vi.fn().mockResolvedValue({});
    const onBack = vi.fn();
    render(<CreateHrAccountView onBack={onBack} onCreateHr={onCreateHr} />);

    expect(screen.queryByRole("option", { name: "Others" })).not.toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Custom HR" })).toBeInTheDocument();

    fireEvent.change(screen.getByRole("combobox"), { target: { value: "Custom HR" } });
    const customInput = screen.getByPlaceholderText(
      "Enter custom designation (e.g. Lead Talent Partner / HR Consultant)"
    );
    expect(customInput).toBeInTheDocument();

    fireEvent.change(customInput, { target: { value: "Lead Talent Partner" } });
    fillBaseFields();
    fireEvent.submit(customInput.closest("form"));

    await waitFor(() => {
      expect(onCreateHr).toHaveBeenCalledTimes(1);
    });
    expect(onCreateHr.mock.calls[0][0].role).toBe("Lead Talent Partner");
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("restricts phone number to digits only and max 10 digits, and rejects short numbers", () => {
    const onCreateHr = vi.fn();
    render(<CreateHrAccountView onBack={vi.fn()} onCreateHr={onCreateHr} />);

    const phoneInput = screen.getByPlaceholderText("Enter mobile number");
    fireEvent.change(phoneInput, { target: { value: "abc98765-4321099!@#" } });
    expect(phoneInput.value).toBe("9876543210");

    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: "HR Specialist" },
    });
    fillBaseFields({ mobile: "98765" });
    fireEvent.submit(phoneInput.closest("form"));

    expect(
      screen.getByText("Contact number must be a valid 10-digit number.")
    ).toBeInTheDocument();
    expect(onCreateHr).not.toHaveBeenCalled();
  });

  it("restricts jobPostingLimit to whole numbers with max 4 digits and rejects 0", () => {
    const onCreateHr = vi.fn();
    render(<CreateHrAccountView onBack={vi.fn()} onCreateHr={onCreateHr} />);

    const limitInput = screen.getByPlaceholderText("e.g. 25 job posts");
    fireEvent.change(limitInput, { target: { value: "12.5abc999" } });
    expect(limitInput.value).toBe("1259");

    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: "HR Specialist" },
    });
    fillBaseFields({ jobPostingLimit: "0" });
    fireEvent.submit(limitInput.closest("form"));

    expect(
      screen.getByText("Job posting limit must be a whole number between 1 and 9999.")
    ).toBeInTheDocument();
    expect(onCreateHr).not.toHaveBeenCalled();
  });

  it("accepts valid Gmail and company .com emails while trimming whitespace and normalizing casing", async () => {
    const validEmails = [
      { input: "user@gmail.com", expected: "user@gmail.com" },
      { input: "firstname.lastname@gmail.com", expected: "firstname.lastname@gmail.com" },
      { input: "  User.Name+hr@Gmail.COM  ", expected: "user.name+hr@gmail.com" },
      { input: "hr@company.com", expected: "hr@company.com" },
      { input: "recruiter@anothercompany.com", expected: "recruiter@anothercompany.com" },
      { input: "hr.department@company.com", expected: "hr.department@company.com" },
      { input: "  HR.Department@Company.COM ", expected: "hr.department@company.com" },
    ];

    for (const { input, expected } of validEmails) {
      const onCreateHr = vi.fn().mockResolvedValue({});
      const onBack = vi.fn();
      render(<CreateHrAccountView onBack={onBack} onCreateHr={onCreateHr} />);

      fireEvent.change(screen.getByRole("combobox"), {
        target: { value: "HR Specialist" },
      });
      fillBaseFields({ email: input });
      fireEvent.click(screen.getByRole("button", { name: /\+ Create HR Account/i }));

      await waitFor(() => {
        expect(onCreateHr).toHaveBeenCalledTimes(1);
      });
      expect(onCreateHr.mock.calls[0][0].email).toBe(expected);
      expect(mockToastError).not.toHaveBeenCalled();
      cleanup();
      vi.clearAllMocks();
    }
  });

  it("shows exact popup and blocks submission for invalid, typo, or unsupported-TLD emails when Create HR Account is clicked", () => {
    const invalidEmails = [
      "nanditha",
      "123456789",
      "nanditha@mail.cam",
      "nanditha@gmail",
      "nanditha@gmail.con",
      "nanditha@gmial.com",
      "nanditha@gmai.com",
      "nanditha@gmal.com",
      "nanditha@gamil.com",
      "nanditha@company.cmo",
      "nanditha@company.co",
      "nanditha@company.in",
      "nanditha@company.org",
      "nanditha@company.net",
      "@company.com",
      "nanditha@",
      "nanditha@@gmail.com",
      "nanditha@.com",
      "nanditha@company..com",
      "nanditha @gmail.com",
      "nanditha@sub.gmail.com",
      "nanditha@12345.com",
      "nanditha@sadasd.cam",
      "nanditha@123sdasd.com",
    ];

    const onCreateHr = vi.fn();
    render(<CreateHrAccountView onBack={vi.fn()} onCreateHr={onCreateHr} />);

    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: "HR Specialist" },
    });
    fillBaseFields();

    for (const badEmail of invalidEmails) {
      mockToastError.mockClear();
      onCreateHr.mockClear();
      fireEvent.change(screen.getByPlaceholderText("hr@company.com"), {
        target: { value: badEmail },
      });
      fireEvent.click(screen.getByRole("button", { name: /\+ Create HR Account/i }));

      expect(mockToastError, `expected popup for "${badEmail}"`).toHaveBeenCalledWith(
        "Please enter a valid email address."
      );
      expect(screen.getAllByText("Please enter a valid email address.").length).toBeGreaterThan(0);
      expect(onCreateHr, `expected "${badEmail}" to block creation`).not.toHaveBeenCalled();
    }
  });

  it("prevents duplicate API submission when Create HR Account is double-clicked rapidly", async () => {
    let resolveCreate;
    const onCreateHr = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveCreate = resolve;
        })
    );
    const onBack = vi.fn();
    render(<CreateHrAccountView onBack={onBack} onCreateHr={onCreateHr} />);

    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: "HR Specialist" },
    });
    fillBaseFields({ email: "user@gmail.com" });

    const submitBtn = screen.getByRole("button", { name: /\+ Create HR Account/i });
    const form = submitBtn.closest("form");
    fireEvent.submit(form);
    fireEvent.submit(form);

    expect(onCreateHr).toHaveBeenCalledTimes(1);
    resolveCreate({});
    await waitFor(() => expect(onBack).toHaveBeenCalledTimes(1));
  });
});

describe("EditHrModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  const baseHr = {
    id: "hr_1",
    hrId: "HR-1025",
    name: "Rahul Verma",
    email: "rahul@hireshala.com",
    mobile: "+91 98123 45670",
    status: "Active",
    role: "Talent Acquisition HR",
    jobPostingLimit: 25,
    portalExpiry: "2027-01-01",
  };

  it("does not allow HR ID to be edited and preserves the fetched ID", () => {
    const onSave = vi.fn();
    render(<EditHrModal isOpen={true} onClose={vi.fn()} onSave={onSave} hr={baseHr} />);

    expect(screen.queryByLabelText("HR ID")).toBeNull();
    expect(screen.queryByPlaceholderText("HR-1025")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0].hrId).toBe("HR-1025");
  });

  it("restricts mobile to 10 digits and jobPostingLimit to 4 whole-number digits", () => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    render(<EditHrModal isOpen={true} onClose={onClose} onSave={onSave} hr={baseHr} />);

    const phoneInput = screen.getByPlaceholderText("9812345670");
    expect(phoneInput.value).toBe("9812345670");
    fireEvent.change(phoneInput, { target: { value: "998877665544abc!" } });
    expect(phoneInput.value).toBe("9988776655");

    const limitInput = screen.getByPlaceholderText("20");
    fireEvent.change(limitInput, { target: { value: "12.345xyz" } });
    expect(limitInput.value).toBe("1234");

    fireEvent.submit(limitInput.closest("form"));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0].mobile).toBe("9988776655");
    expect(onSave.mock.calls[0][0].jobPostingLimit).toBe(1234);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("shows validation errors for invalid mobile length or zero jobPostingLimit", () => {
    const onSave = vi.fn();
    render(<EditHrModal isOpen={true} onClose={vi.fn()} onSave={onSave} hr={baseHr} />);

    const phoneInput = screen.getByPlaceholderText("9812345670");
    fireEvent.change(phoneInput, { target: { value: "12345" } });
    fireEvent.submit(phoneInput.closest("form"));
    expect(
      screen.getByText("Mobile number must be a valid 10-digit number.")
    ).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.change(phoneInput, { target: { value: "9812345670" } });
    const limitInput = screen.getByPlaceholderText("20");
    fireEvent.change(limitInput, { target: { value: "0" } });
    fireEvent.submit(limitInput.closest("form"));
    expect(
      screen.getByText("Job posting limit must be a whole number between 1 and 9999.")
    ).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("normalizes non-91 overlong mobile and defaults missing jobPostingLimit", () => {
    render(
      <EditHrModal
        isOpen={true}
        onClose={vi.fn()}
        onSave={vi.fn()}
        hr={{ ...baseHr, mobile: "123456789012", jobPostingLimit: undefined }}
      />
    );

    expect(screen.getByPlaceholderText("9812345670").value).toBe("1234567890");
    expect(screen.getByPlaceholderText("20").value).toBe("25");
  });

  it("validates and normalizes email in EditHrModal", () => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    render(<EditHrModal isOpen={true} onClose={onClose} onSave={onSave} hr={baseHr} />);

    const emailInput = screen.getByLabelText("Work Email");
    fireEvent.change(emailInput, { target: { value: "bad@@domain" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    expect(mockToastError).toHaveBeenCalledWith("Please enter a valid email address.");
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.change(emailInput, { target: { value: "  HR.Updated@Company.COM  " } });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0].email).toBe("hr.updated@company.com");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("accepts valid Gmail and corporate .com emails in EditHrModal", () => {
    const validEmails = [
      { input: "nanditha@gmail.com", expected: "nanditha@gmail.com" },
      { input: "firstname.lastname@gmail.com", expected: "firstname.lastname@gmail.com" },
      { input: "user.name123@gmail.com", expected: "user.name123@gmail.com" },
      { input: "nanditha@amazon.com", expected: "nanditha@amazon.com" },
      { input: "recruiter@flipkart.com", expected: "recruiter@flipkart.com" },
      { input: "hr@company.com", expected: "hr@company.com" },
      { input: "  Firstname.Lastname@Company.COM  ", expected: "firstname.lastname@company.com" },
    ];

    for (const { input, expected } of validEmails) {
      const onSave = vi.fn();
      const onClose = vi.fn();
      render(<EditHrModal isOpen={true} onClose={onClose} onSave={onSave} hr={baseHr} />);

      fireEvent.change(screen.getByLabelText("Work Email"), { target: { value: input } });
      fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

      expect(mockToastError).not.toHaveBeenCalled();
      expect(onSave).toHaveBeenCalledTimes(1);
      expect(onSave.mock.calls[0][0].email).toBe(expected);
      expect(onClose).toHaveBeenCalledTimes(1);
      cleanup();
      vi.clearAllMocks();
    }
  });

  it("rejects misspelled Gmail, non-.com TLDs, plain text, digits-only, and malformed emails in EditHrModal", () => {
    const invalidEmails = [
      "nanditha",
      "123456789",
      "nanditha@gmail",
      "nanditha@gmail.cam",
      "nanditha@gmial.com",
      "nanditha@gmai.com",
      "nanditha@gmail.con",
      "nanditha@gmal.com",
      "nanditha@gamil.com",
      "nanditha@company.cmo",
      "nanditha@company.in",
      "nanditha@@gmail.com",
      "@company.com",
      "nanditha@",
      "nanditha @gmail.com",
    ];

    for (const badEmail of invalidEmails) {
      const onSave = vi.fn();
      const onClose = vi.fn();
      render(<EditHrModal isOpen={true} onClose={onClose} onSave={onSave} hr={baseHr} />);

      fireEvent.change(screen.getByLabelText("Work Email"), { target: { value: badEmail } });
      fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

      expect(mockToastError, `expected popup for "${badEmail}"`).toHaveBeenCalledWith(
        "Please enter a valid email address."
      );
      expect(screen.getAllByText("Please enter a valid email address.").length).toBeGreaterThan(0);
      expect(onSave, `expected "${badEmail}" to block save`).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
      cleanup();
      vi.clearAllMocks();
    }
  });

  it("keeps EditHrModal open and shows error if async onSave rejects", async () => {
    const onSave = vi.fn().mockRejectedValue(new Error("Email already registered"));
    const onClose = vi.fn();
    render(<EditHrModal isOpen={true} onClose={onClose} onSave={onSave} hr={baseHr} />);

    fireEvent.change(screen.getByLabelText("Work Email"), {
      target: { value: "other@amazon.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() => {
      expect(screen.getByText("Email already registered")).toBeInTheDocument();
    });
    expect(onClose).not.toHaveBeenCalled();
  });
});
