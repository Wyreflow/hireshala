import ApiError from "../../../utils/apiError.util.js";
import ApiResponse from "../../../utils/apiResponse.util.js";
import asyncHandler from "../../../utils/asyncHandler.util.js";
import { COUPON_PROGRAMS } from "../../admin/coupon-management/coupon.model.js";
import { validateCouponForProgram } from "../../admin/coupon-management/coupon.service.js";
import internshipProgramPaymentService from "../services/internshipProgramPayment.service.js";
import corporateLaunchpadPaymentService from "../services/corporateLaunchpadPayment.service.js";

export const validateCandidateCouponController = asyncHandler(async (req, res) => {
  const { code, program } = req.body;

  if (program === COUPON_PROGRAMS.CORPORATE_LAUNCHPAD) {
    const fee = await corporateLaunchpadPaymentService.getCorporateLaunchpadFee();
    if (!Number.isFinite(Number(fee?.remainingFee)) || Number(fee.remainingFee) <= 0) {
      throw new ApiError(
        400,
        "Coupons apply only to the remaining program fee, and no remaining fee is due for this plan.",
        "COUPON_NO_REMAINING_FEE"
      );
    }

    const result = await validateCouponForProgram({
      code,
      program,
      baseAmount: fee.remainingFee,
      minFinalAmount: 0,
    });

    return res.status(200).json(
      new ApiResponse(
        200,
        {
          valid: true,
          appliesTo: "REMAINING_FEE",
          initialRegistrationFee: fee.amount,
          programFee: fee.programFee,
          remainingFeeBeforeDiscount: fee.remainingFee,
          remainingFeeAfterDiscount: result.finalAmount,
          ...result,
        },
        "Coupon / voucher applied to remaining program fee."
      )
    );
  }

  const fee = await internshipProgramPaymentService.getInternshipProgramFee();
  const result = await validateCouponForProgram({
    code,
    program,
    baseAmount: fee.amount,
    minFinalAmount: 1,
  });

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        valid: true,
        appliesTo: "FULL_FEE",
        ...result,
      },
      "Coupon / voucher applied successfully."
    )
  );
});
