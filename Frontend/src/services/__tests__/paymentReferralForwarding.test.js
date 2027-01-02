import { beforeEach, describe, expect, it, vi } from "vitest";
import apiClient from "../../utils/privateApi";
import { createInternshipProgramPaymentOrder } from "../student/internshipProgramPayment.service";
import { createCareerLaunchpadOrder } from "../student/corporateLaunchpadPayment.service";

vi.mock("../../utils/privateApi", () => ({
  default: {
    post: vi.fn(),
    get: vi.fn(),
  },
}));

describe("Student payment services forward referralCode", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("createInternshipProgramPaymentOrder forwards referralCode without altering existing fields", async () => {
    apiClient.post.mockResolvedValueOnce({ data: { success: true } });

    await createInternshipProgramPaymentOrder({
      fullName: "Test Friend",
      mobile: "9876543210",
      email: "friend@example.com",
      profile: "Data Analytics",
      candidateType: "Student",
      agreed: true,
      referralCode: "HSHARLEE675",
    });

    expect(apiClient.post).toHaveBeenCalledWith(
      "/premium/internship-program/payment/order",
      {
        fullName: "Test Friend",
        mobile: "9876543210",
        email: "friend@example.com",
        profile: "Data Analytics",
        candidateType: "Student",
        agreed: true,
        referralCode: "HSHARLEE675",
      }
    );
  });

  it("createCareerLaunchpadOrder forwards referralCode without altering existing fields", async () => {
    apiClient.post.mockResolvedValueOnce({ data: { success: true } });

    await createCareerLaunchpadOrder({
      profile: "Full Stack",
      candidateType: "Fresher",
      qualification: "B.Tech / B.E.",
      careerDomain: "Full Stack",
      joiningAvailability: "Immediately",
      referralCode: "HSHARLEE675",
    });

    expect(apiClient.post).toHaveBeenCalledWith(
      "/premium/corporate-launchpad/payment/order",
      {
        profile: "Full Stack",
        candidateType: "Fresher",
        qualification: "B.Tech / B.E.",
        careerDomain: "Full Stack",
        joiningAvailability: "Immediately",
        referralCode: "HSHARLEE675",
      }
    );
  });
});
