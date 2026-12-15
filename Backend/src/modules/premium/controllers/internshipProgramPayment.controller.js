import asyncHandler from "../../../utils/asyncHandler.util.js";
import ApiResponse from "../../../utils/apiResponse.util.js";
import ApiError from "../../../utils/apiError.util.js";

import internshipProgramPaymentService from "../services/internshipProgramPayment.service.js";

const getStatus = asyncHandler(async (req, res) => {
  const status =
    await internshipProgramPaymentService.getInternshipProgramStatus(
      req.user.id
    );

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        status,
        "Internship Program enrollment status fetched successfully."
      )
    );
});

const getQuote = asyncHandler(async (req, res) => {
  const quote =
    await internshipProgramPaymentService.getPaymentQuote(
      req.user.id
    );

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        quote,
        "Internship Program payment quote fetched successfully."
      )
    );
});

const createOrder = asyncHandler(async (req, res) => {
  const order =
    await internshipProgramPaymentService.createOrder(
      req.user.id,
      req.body
    );

  return res
    .status(201)
    .json(
      new ApiResponse(
        201,
        order,
        "Internship Program payment order created successfully."
      )
    );
});

const verifyPayment = asyncHandler(async (req, res) => {
  const {
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
  } = req.body || {};

  if (
    !razorpay_order_id ||
    !razorpay_payment_id ||
    !razorpay_signature
  ) {
    throw new ApiError(
      400,
      "razorpay_order_id, razorpay_payment_id and razorpay_signature are required."
    );
  }

  const result =
    await internshipProgramPaymentService.verifyPayment(
      req.user.id,
      {
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
      }
    );

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        result,
        "Internship Program payment verified successfully."
      )
    );
});

export default {
  getStatus,
  getQuote,
  createOrder,
  verifyPayment,
};