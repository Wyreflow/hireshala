import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { mockNavigate, mockVerifiedUser, mockRecruiterProfile } = vi.hoisted(() => ({
  mockNavigate: vi.fn(),
  mockVerifiedUser: { current: null },
  mockRecruiterProfile: vi.fn(),
}));

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("../../../../utils/helper/tokenStorage", () => ({
  tokenStorage: {
    getVerifiedUser: () => mockVerifiedUser.current,
    setVerifiedUser: (u) => {
      mockVerifiedUser.current = u;
    },
  },
}));

vi.mock("../../../../services/recruiter/recruiter-profile", () => ({
  recruiterProfile: (...args) => mockRecruiterProfile(...args),
}));

import AccountVerificationModal from "../AccountVerificationModal";

describe("AccountVerificationModal", () => {
  beforeEach(() => {
    mockNavigate.mockReset();
    mockRecruiterProfile.mockReset();
  });

  it("renders non-dismissible rejection popup with reason and routes to /recruiter/info", async () => {
    mockVerifiedUser.current = {
      id: "r1",
      role: "recruiter",
      accountStatus: "rejected",
      rejectionReason: "Invalid GST document",
    };
    mockRecruiterProfile.mockResolvedValue({
      success: true,
      data: {
        data: {
          accountStatus: "rejected",
          rejectionReason: "Invalid GST document",
        },
      },
    });

    render(
      <MemoryRouter initialEntries={["/recruiter/dashboard"]}>
        <AccountVerificationModal />
      </MemoryRouter>,
    );

    expect(screen.getByTestId("account-verification-modal")).toBeInTheDocument();
    expect(screen.getByText("Your Profile Has Been Rejected")).toBeInTheDocument();
    expect(screen.getByText("Invalid GST document")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Update & Resubmit Details/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/recruiter/info");
  });

  it("does not render modal when accountStatus is under_review (first-time / mark pending)", async () => {
    mockVerifiedUser.current = {
      id: "r1",
      role: "recruiter",
      accountStatus: "under_review",
    };
    mockRecruiterProfile.mockResolvedValue({
      success: true,
      data: {
        data: {
          accountStatus: "under_review",
        },
      },
    });

    render(
      <MemoryRouter initialEntries={["/recruiter/dashboard"]}>
        <AccountVerificationModal />
      </MemoryRouter>,
    );

    expect(screen.queryByTestId("account-verification-modal")).not.toBeInTheDocument();
  });

  it("does not render modal when accountStatus is approved", async () => {
    mockVerifiedUser.current = {
      id: "r1",
      role: "recruiter",
      accountStatus: "approved",
    };
    mockRecruiterProfile.mockResolvedValue({
      success: true,
      data: {
        data: {
          accountStatus: "approved",
        },
      },
    });

    render(
      <MemoryRouter initialEntries={["/recruiter/dashboard"]}>
        <AccountVerificationModal />
      </MemoryRouter>,
    );

    expect(screen.queryByTestId("account-verification-modal")).not.toBeInTheDocument();
  });
});
