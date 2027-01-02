import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../utils/privateApi", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

import PrivateApi from "../utils/privateApi";
import {
  getRecruiterPaymentQuote,
  createRecruiterPaymentOrder,
  verifyRecruiterPayment,
} from "../services/recruiter/recruiter-payment";
import {
  getCareerLaunchpadQuote,
  createCareerLaunchpadOrder,
  verifyCareerLaunchpadPayment,
} from "../services/student/corporateLaunchpadPayment.service";

describe("recruiter-payment service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("handles getRecruiterPaymentQuote success and error", async () => {
    PrivateApi.get.mockResolvedValueOnce({ data: { quote: 2900 } });
    const res = await getRecruiterPaymentQuote({ opportunityId: "job1" });
    expect(res.success).toBe(true);
    expect(res.data).toEqual({ quote: 2900 });

    PrivateApi.get.mockRejectedValueOnce(new Error("Network fail"));
    const errRes = await getRecruiterPaymentQuote();
    expect(errRes.success).toBe(false);
  });

  it("handles createRecruiterPaymentOrder success and error", async () => {
    PrivateApi.post.mockResolvedValueOnce({ data: { id: "order_123" } });
    const res = await createRecruiterPaymentOrder({ opportunityId: "job1" });
    expect(res.success).toBe(true);
    expect(res.data).toEqual({ id: "order_123" });

    PrivateApi.post.mockRejectedValueOnce(new Error("Order failed"));
    const errRes = await createRecruiterPaymentOrder();
    expect(errRes.success).toBe(false);
  });

  it("handles verifyRecruiterPayment success and error", async () => {
    PrivateApi.post.mockResolvedValueOnce({ data: { verified: true } });
    const res = await verifyRecruiterPayment({ razorpay_payment_id: "pay_1" });
    expect(res.success).toBe(true);

    PrivateApi.post.mockRejectedValueOnce(new Error("Verify failed"));
    const errRes = await verifyRecruiterPayment();
    expect(errRes.success).toBe(false);
  });
});

describe("corporateLaunchpadPayment service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls getCareerLaunchpadQuote and createCareerLaunchpadOrder", async () => {
    PrivateApi.get.mockResolvedValueOnce({ data: { quote: 120000 } });
    const quoteRes = await getCareerLaunchpadQuote();
    expect(quoteRes.data.quote).toBe(120000);

    PrivateApi.post.mockResolvedValueOnce({ data: { id: "order_cl_1" } });
    const orderRes = await createCareerLaunchpadOrder();
    expect(orderRes.data.id).toBe("order_cl_1");
  });

  it("verifies payment with valid parameters and throws on incomplete parameters", async () => {
    await expect(verifyCareerLaunchpadPayment({})).rejects.toThrow(
      "Incomplete Razorpay payment information."
    );

    PrivateApi.post.mockResolvedValueOnce({ data: { status: "SUCCESS" } });
    const res = await verifyCareerLaunchpadPayment({
      razorpay_order_id: "ord_1",
      razorpay_payment_id: "pay_1",
      razorpay_signature: "sig_1",
    });
    expect(res.data.status).toBe("SUCCESS");
  });
});
