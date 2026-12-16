import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

const { mockGet } = vi.hoisted(() => ({ mockGet: vi.fn() }));

vi.mock("../../../../utils/privateApi", () => ({
  default: { get: mockGet },
}));

vi.mock("../../../../services/recuriter/recruiter-profile", () => ({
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

describe("RecruiterForm workLocation validation", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("rejects numeric-only values in Work Location", async () => {
    mockGet.mockResolvedValue({ data: { data: {} } });

    render(<RecruiterForm isManagedPortal />);

    const workLocationInput = screen.getByLabelText(/work location/i);
    fireEvent.change(workLocationInput, { target: { value: "123456" } });
    fireEvent.blur(workLocationInput);

    expect(
      await screen.findByText(/work location must contain valid alphabetic characters/i)
    ).toBeInTheDocument();
  });
});