import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import AddManagerModal from "../AddManagerModal";
import {
  validateManagerExpiryDate,
  isAllowedExpiryPaste,
} from "../../../../../utils/helper/validation";

describe("AddManagerModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  const fillRequiredFields = ({
    name = "Vikram Sharma",
    email = "vikram@hireshala.com",
    mobile = "9876543210",
    password = "Password123",
    confirmPassword = "Password123",
  } = {}) => {
    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: name } });
    fireEvent.change(screen.getByLabelText(/Email ID/i), { target: { value: email } });
    fireEvent.change(screen.getByLabelText(/Mobile Number/i), { target: { value: mobile } });
    fireEvent.change(screen.getByLabelText(/^Password/i), { target: { value: password } });
    fireEvent.change(screen.getByLabelText(/Confirm Password/i), {
      target: { value: confirmPassword },
    });
  };

  describe("Live Password Requirement Feedback", () => {
    it("shows incomplete state when password is empty and keeps password masked", () => {
      render(<AddManagerModal isOpen={true} onClose={vi.fn()} onAddManager={vi.fn()} />);

      const passwordInput = screen.getByLabelText(/^Password/i);
      const indicator = screen.getByTestId("password-requirement-indicator");

      expect(passwordInput.getAttribute("type")).toBe("password");
      expect(indicator.getAttribute("data-status")).toBe("incomplete");
      expect(indicator.textContent).toContain("At least 8 characters required.");
    });

    it("updates live while typing: 7 chars incomplete, 8 chars fulfilled, 12 chars fulfilled", () => {
      render(<AddManagerModal isOpen={true} onClose={vi.fn()} onAddManager={vi.fn()} />);

      const passwordInput = screen.getByLabelText(/^Password/i);
      const indicator = screen.getByTestId("password-requirement-indicator");

      fireEvent.change(passwordInput, { target: { value: "1234567" } });
      expect(indicator.getAttribute("data-status")).toBe("incomplete");
      expect(indicator.textContent).toContain("At least 8 characters required.");
      expect(passwordInput.getAttribute("aria-invalid")).toBe("true");

      fireEvent.change(passwordInput, { target: { value: "12345678" } });
      expect(indicator.getAttribute("data-status")).toBe("fulfilled");
      expect(indicator.textContent).toContain("At least 8 characters fulfilled.");
      expect(passwordInput.getAttribute("aria-invalid")).toBe("false");

      fireEvent.change(passwordInput, { target: { value: "123456789012" } });
      expect(indicator.getAttribute("data-status")).toBe("fulfilled");
      expect(indicator.textContent).toContain("At least 8 characters fulfilled.");

      // Dropping back below 8 updates immediately to incomplete
      fireEvent.change(passwordInput, { target: { value: "1234" } });
      expect(indicator.getAttribute("data-status")).toBe("incomplete");
      expect(indicator.textContent).toContain("At least 8 characters required.");
      expect(passwordInput.getAttribute("type")).toBe("password");
    });
  });

  describe("Expiry Date Year Validation", () => {
    it("validates 4-digit numeric years and real calendar dates, rejecting short, long, alpha, special, and impossible dates", () => {
      expect(validateManagerExpiryDate("").valid).toBe(true);
      expect(validateManagerExpiryDate("2026-12-31").valid).toBe(true);
      expect(validateManagerExpiryDate("2027-06-15").valid).toBe(true);
      expect(validateManagerExpiryDate("2030-01-01").valid).toBe(true);
      expect(validateManagerExpiryDate("2028-02-29").valid).toBe(true);

      for (const bad of [
        "26-12-31",
        "202-12-31",
        "0026-12-31",
        "0202-12-31",
        "20267-12-31",
        "202600-12-31",
        "abcd-12-31",
        "20ab-12-31",
        "20@6-12-31",
        "2026-02-29",
        "2026-02-30",
        "2026-04-31",
        "2026-13-01",
      ]) {
        expect(validateManagerExpiryDate(bad).valid, `expected "${bad}" to fail`).toBe(false);
      }

      expect(isAllowedExpiryPaste("2026")).toBe(true);
      expect(isAllowedExpiryPaste("2027")).toBe(true);
      expect(isAllowedExpiryPaste("2030")).toBe(true);
      expect(isAllowedExpiryPaste("2026-12-31")).toBe(true);

      for (const badPaste of ["26", "202", "20267", "202600", "abcd", "20ab", "20@6", "2026-02-30"]) {
        expect(isAllowedExpiryPaste(badPaste), `expected paste "${badPaste}" to be rejected`).toBe(false);
      }
    });

    it("blocks submission when expiry date has invalid year, badInput, or impossible calendar date", () => {
      const onAddManager = vi.fn();
      render(<AddManagerModal isOpen={true} onClose={vi.fn()} onAddManager={onAddManager} />);

      fillRequiredFields();
      const expiryInput = screen.getByLabelText(/Expiry Date/i);

      // Simulate invalid paste
      fireEvent.paste(expiryInput, {
        clipboardData: { getData: () => "20267" },
      });
      expect(screen.getByRole("alert").textContent).toContain("4-digit year");

      // Simulate browser badInput (incomplete year like 26 or 202 in native date input)
      Object.defineProperty(expiryInput, "validity", {
        configurable: true,
        get: () => ({ badInput: true }),
      });
      fireEvent.submit(expiryInput.closest("form"));
      expect(onAddManager).not.toHaveBeenCalled();
      expect(screen.getAllByText(/complete expiry date with a 4-digit year/i).length).toBeGreaterThan(0);
    });

    it("submits successfully with valid 4-digit year expiry date and optional blank expiry date", async () => {
      const onAddManager = vi.fn().mockResolvedValue({});
      const onClose = vi.fn();
      render(<AddManagerModal isOpen={true} onClose={onClose} onAddManager={onAddManager} />);

      fillRequiredFields();
      const expiryInput = screen.getByLabelText(/Expiry Date/i);
      fireEvent.change(expiryInput, { target: { value: "2027-12-31" } });
      fireEvent.submit(expiryInput.closest("form"));

      await waitFor(() => {
        expect(onAddManager).toHaveBeenCalledTimes(1);
      });
      expect(onAddManager.mock.calls[0][0].expiryDate).toBe("2027-12-31");
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });
});
