import ApiResponse from "../../../utils/apiResponse.util.js";
import asyncHandler from "../../../utils/asyncHandler.util.js";
import * as couponService from "./coupon.service.js";

export const listCouponsController = asyncHandler(async (req, res) => {
  const result = await couponService.listCoupons(req.query || {});
  return res
    .status(200)
    .json(new ApiResponse(200, result, "Coupons & vouchers fetched successfully."));
});

export const getCouponByIdController = asyncHandler(async (req, res) => {
  const voucher = await couponService.getCouponById(req.params.id);
  return res
    .status(200)
    .json(new ApiResponse(200, voucher, "Coupon / voucher fetched successfully."));
});

export const createCouponController = asyncHandler(async (req, res) => {
  const created = await couponService.createCoupon(req.body, req.user?.id);
  return res
    .status(201)
    .json(new ApiResponse(201, created, "Coupon / voucher created successfully."));
});

export const updateCouponController = asyncHandler(async (req, res) => {
  const updated = await couponService.updateCoupon(req.params.id, req.body);
  return res
    .status(200)
    .json(new ApiResponse(200, updated, "Coupon / voucher updated successfully."));
});

export const deleteCouponController = asyncHandler(async (req, res) => {
  const deleted = await couponService.deleteCoupon(req.params.id);
  return res
    .status(200)
    .json(new ApiResponse(200, deleted, "Coupon / voucher deleted successfully."));
});
