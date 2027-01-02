import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import OpeningsInput from "../components/OpeningsInput";
import {
  MAX_OPENINGS,
  MAX_OPENINGS_ERROR,
  MAX_OPENINGS_LENGTH,
  getOpeningsError,
  normalizeOpeningsPayload,
  sanitizeOpeningsInput,
} from "../postingHelpers";

describe("Openings validation helpers & input", () => {
  it("sanitizes input to at most 6 digits and strips non-digits and leading zeros", () => {
    expect(MAX_OPENINGS).toBe(100000);
    expect(MAX_OPENINGS_LENGTH).toBe(6);
    expect(sanitizeOpeningsInput("0012a")).toBe("12");
    expect(sanitizeOpeningsInput("1111111111111111")).toBe("111111");
    expect(sanitizeOpeningsInput("100000")).toBe("100000");
  });

  it("validates bounds from 1 to 100000 and clamps payload values", () => {
    expect(getOpeningsError("")).toBe("Number of Openings must be at least 1.");
    expect(getOpeningsError("0")).toBe("Number of Openings must be at least 1.");
    expect(getOpeningsError("100000")).toBe("");
    expect(getOpeningsError("100001")).toBe(MAX_OPENINGS_ERROR);
    expect(normalizeOpeningsPayload("")).toBe(1);
    expect(normalizeOpeningsPayload("250000")).toBe(100000);
    expect(normalizeOpeningsPayload("25")).toBe(25);
  });

  it("renders inline alert error when openings exceed 100000 and enforces maxLength", () => {
    const onChange = vi.fn();
    const { rerender } = render(<OpeningsInput value="" onChange={onChange} />);

    const input = screen.getByLabelText(/Number of Openings/i);
    expect(input).toHaveAttribute("maxLength", "6");

    fireEvent.change(input, { target: { value: "1111111111111111" } });
    expect(onChange).toHaveBeenCalledWith("111111");

    rerender(<OpeningsInput value="111111" onChange={onChange} />);
    expect(screen.getByRole("alert")).toHaveTextContent(MAX_OPENINGS_ERROR);
    expect(input).toHaveAttribute("aria-invalid", "true");
  });
});
