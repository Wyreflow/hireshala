import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import CreateHrAccountView from "../CreateHrAccountView";
import EditHrModal from "../EditHrModal";

describe("CreateHrAccountView", () => {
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

  it("rejects invalid email formats with the exact validation message", () => {
    const onCreateHr = vi.fn();
    render(<CreateHrAccountView onBack={vi.fn()} onCreateHr={onCreateHr} />);

    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: "HR Specialist" },
    });
    fillBaseFields();

    const emailInput = screen.getByPlaceholderText("hr@company.com");
    const form = emailInput.closest("form");

    for (const invalidEmail of [
      "",
      "plainaddress",
      "user@domain",
      "user name@domain.com",
    ]) {
      fireEvent.change(emailInput, { target: { value: invalidEmail } });
      fireEvent.submit(form);
      expect(screen.getByText("Enter a valid email address")).toBeInTheDocument();
    }

    expect(onCreateHr).not.toHaveBeenCalled();
  });

  it("accepts a valid email address and submits it normalized", async () => {
    const onCreateHr = vi.fn().mockResolvedValue({});
    const onBack = vi.fn();
    render(<CreateHrAccountView onBack={onBack} onCreateHr={onCreateHr} />);

    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: "HR Specialist" },
    });
    fillBaseFields({ email: "New.HR@Company.COM" });
    fireEvent.submit(screen.getByPlaceholderText("hr@company.com").closest("form"));

    await waitFor(() => {
      expect(onCreateHr).toHaveBeenCalledTimes(1);
    });
    expect(onCreateHr.mock.calls[0][0].email).toBe("new.hr@company.com");
    expect(screen.queryByText("Enter a valid email address")).not.toBeInTheDocument();
  });
});

describe("EditHrModal", () => {
  afterEach(() => {
    cleanup();
  });

  const baseHr = {
    id: "hr_1",
    hrId: "HR-1025",
    name: "Rahul Verma",
    email: "rahul@hireshala.in",
    mobile: "+91 98123 45670",
    status: "Active",
    role: "Talent Acquisition HR",
    jobPostingLimit: 25,
    portalExpiry: "2027-01-01",
  };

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
});
