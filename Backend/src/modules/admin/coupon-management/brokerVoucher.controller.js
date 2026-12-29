import ApiResponse from "../../../utils/apiResponse.util.js";
import asyncHandler from "../../../utils/asyncHandler.util.js";
import {
  createBrokerVoucher,
  deleteBrokerVoucher,
  getBrokerVoucherById,
  listBrokerVouchers,
  recordBrokerTransfer,
  updateBrokerVoucher,
} from "./brokerVoucher.service.js";

export const listBrokerVouchersController = asyncHandler(async (req, res) => {
  const data = await listBrokerVouchers({
    search: req.query.search,
    status: req.query.status,
    applicableProgram: req.query.program,
  });
  return res
    .status(200)
    .json(
      new ApiResponse(200, data, "Broker vouchers fetched successfully.")
    );
});

export const getBrokerVoucherByIdController = asyncHandler(async (req, res) => {
  const broker = await getBrokerVoucherById(req.params.id);
  return res
    .status(200)
    .json(
      new ApiResponse(200, broker, "Broker voucher fetched successfully.")
    );
});

export const createBrokerVoucherController = asyncHandler(async (req, res) => {
  const created = await createBrokerVoucher(req.body, req.user?.id || null);
  return res
    .status(201)
    .json(
      new ApiResponse(201, created, "Broker voucher created successfully.")
    );
});

export const updateBrokerVoucherController = asyncHandler(async (req, res) => {
  const updated = await updateBrokerVoucher(req.params.id, req.body);
  return res
    .status(200)
    .json(
      new ApiResponse(200, updated, "Broker voucher updated successfully.")
    );
});

export const deleteBrokerVoucherController = asyncHandler(async (req, res) => {
  const removed = await deleteBrokerVoucher(req.params.id);
  return res
    .status(200)
    .json(
      new ApiResponse(200, removed, "Broker voucher deleted successfully.")
    );
});

export const recordBrokerTransferController = asyncHandler(async (req, res) => {
  const updated = await recordBrokerTransfer(req.params.id, req.body);
  return res
    .status(201)
    .json(
      new ApiResponse(
        201,
        updated,
        "Broker commission transfer recorded successfully."
      )
    );
});
