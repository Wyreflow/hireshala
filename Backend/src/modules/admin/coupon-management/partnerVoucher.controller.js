import ApiResponse from "../../../utils/apiResponse.util.js";
import asyncHandler from "../../../utils/asyncHandler.util.js";

/**
 * Creates Express controller handlers for a partner voucher resource.
 */
export const createPartnerVoucherController = ({ service, partnerLabel }) => ({
  listController: asyncHandler(async (req, res) => {
    const data = await service.listRecords({
      search: req.query.search,
      status: req.query.status,
      applicableProgram: req.query.program,
    });
    return res
      .status(200)
      .json(
        new ApiResponse(200, data, `${partnerLabel} vouchers fetched successfully.`)
      );
  }),

  getByIdController: asyncHandler(async (req, res) => {
    const record = await service.getRecordById(req.params.id);
    return res
      .status(200)
      .json(
        new ApiResponse(200, record, `${partnerLabel} voucher fetched successfully.`)
      );
  }),

  createController: asyncHandler(async (req, res) => {
    const created = await service.createRecord(req.body, req.user?.id || null);
    return res
      .status(201)
      .json(
        new ApiResponse(201, created, `${partnerLabel} voucher created successfully.`)
      );
  }),

  updateController: asyncHandler(async (req, res) => {
    const updated = await service.updateRecord(req.params.id, req.body);
    return res
      .status(200)
      .json(
        new ApiResponse(200, updated, `${partnerLabel} voucher updated successfully.`)
      );
  }),

  deleteController: asyncHandler(async (req, res) => {
    const removed = await service.deleteRecord(req.params.id);
    return res
      .status(200)
      .json(
        new ApiResponse(200, removed, `${partnerLabel} voucher deleted successfully.`)
      );
  }),

  recordTransferController: asyncHandler(async (req, res) => {
    const updated = await service.recordTransfer(req.params.id, req.body);
    return res
      .status(201)
      .json(
        new ApiResponse(
          201,
          updated,
          `${partnerLabel} commission transfer recorded successfully.`
        )
      );
  }),
});
