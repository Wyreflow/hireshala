import ApiResponse from "../../../utils/apiResponse.util.js";
import asyncHandler from "../../../utils/asyncHandler.util.js";
import {
  submitManagedHiringRequestService,
  getManagedHiringRequestsService,
  getManagedHiringRequestByIdService,
  updateManagedHiringStatusService,
  deleteManagedHiringRequestService,
} from "../services/managed-hiring.service.js";

export const submitManagedHiringRequestController = asyncHandler(async (req, res) => {
  const payload = req.validatedBody || req.body;
  const managedHiringRequest = await submitManagedHiringRequestService(payload);

  const data = {
    id: managedHiringRequest._id,
    status: managedHiringRequest.status,
    createdAt: managedHiringRequest.createdAt,
  };

  return res
    .status(201)
    .json(
      new ApiResponse(
        201,
        data,
        "Managed hiring request submitted successfully.",
      ),
    );
});

export const getManagedHiringRequestsController = asyncHandler(async (req, res) => {
  const result = await getManagedHiringRequestsService(req.validatedQuery || req.query);

  return res.status(200).json(
    new ApiResponse(200, result, "Managed hiring enquiries fetched successfully."),
  );
});

export const getManagedHiringRequestByIdController = asyncHandler(async (req, res) => {
  const { id } = req.validatedParams || req.params;
  const enquiry = await getManagedHiringRequestByIdService(id);

  return res.status(200).json(
    new ApiResponse(200, enquiry, "Managed hiring enquiry fetched successfully."),
  );
});

export const updateManagedHiringStatusController = asyncHandler(async (req, res) => {
  const { id } = req.validatedParams || req.params;
  const { status } = req.validatedBody || req.body;

  const enquiry = await updateManagedHiringStatusService(id, status);

  return res.status(200).json(
    new ApiResponse(200, enquiry, "Managed hiring enquiry status updated successfully."),
  );
});

export const deleteManagedHiringRequestController = asyncHandler(async (req, res) => {
  const { id } = req.validatedParams || req.params;
  const deleted = await deleteManagedHiringRequestService(id);

  return res.status(200).json(
    new ApiResponse(200, deleted, "Managed hiring enquiry deleted permanently."),
  );
});
