import { beforeEach, describe, expect, it, vi } from "vitest";

const { postMock } = vi.hoisted(() => ({ postMock: vi.fn() }));

vi.mock("../../../utils/privateApi", () => ({
  default: { post: postMock },
}));

import { createInternshipProgramPaymentOrder } from "../internshipProgramPayment.service";

describe("internshipProgramPayment service", () => {
  beforeEach(() => {
    postMock.mockReset();
  });

  it("sends all required enrollment details with the payment order request", async () => {
    const details = {
      fullName: "Aarav Kumar",
      mobile: "9876543210",
      email: "aarav@example.com",
      profile: "Cloud Engineering",
      candidateType: "Student",
      agreed: true,
    };

    await createInternshipProgramPaymentOrder(details);

    expect(postMock).toHaveBeenCalledWith(
      "/premium/internship-program/payment/order",
      {
        fullName: "Aarav Kumar",
        mobile: "9876543210",
        email: "aarav@example.com",
        profile: "Cloud Engineering",
        candidateType: "Student",
        agreed: true,
      }
    );
  });
});
