import asyncHandler from "../../../../utils/asyncHandler.util.js";
import ApiResponse from "../../../../utils/apiResponse.util.js";
import {
  getManagedHrAccountsService,
  getManagedHrAccountByIdService,
  createManagedHrAccountService,
  updateManagedHrAccountService,
  disableManagedHrAccountService,
  getManagedHrOverviewService,
  resetManagedHrPasswordService,
  getManagedHrActivityService,
} from "../services/managed-hr-management.service.js";

export const getManagedHrAccountsController = asyncHandler(async (req, res) => {
  const { search, status } = req.validatedQuery || req.query;
  const accounts = await getManagedHrAccountsService({ search, status });
  return res.status(200).json(
    new ApiResponse(200, accounts, "Managed HR accounts fetched successfully")
  );
});

export const getManagedHrAccountByIdController = asyncHandler(async (req, res) => {
  const { recruiterId } = req.params;
  const account = await getManagedHrAccountByIdService(recruiterId);
  return res.status(200).json(
    new ApiResponse(200, account, "Managed HR account details fetched successfully")
  );
});

export const createManagedHrAccountController = asyncHandler(async (req, res) => {
  const newAccount = await createManagedHrAccountService(req.body);
  return res.status(201).json(
    new ApiResponse(201, newAccount, "Managed HR account created successfully")
  );
});

export const updateManagedHrAccountController = asyncHandler(async (req, res) => {
  const { recruiterId } = req.params;
  const updatedAccount = await updateManagedHrAccountService(recruiterId, req.body);
  return res.status(200).json(
    new ApiResponse(200, updatedAccount, "Managed HR account updated successfully")
  );
});

export const disableManagedHrAccountController = asyncHandler(async (req, res) => {
  const { recruiterId } = req.params;
  const result = await disableManagedHrAccountService(recruiterId);
  return res.status(200).json(
    new ApiResponse(200, result, "Managed HR account deleted successfully")
  );
});

export const deleteManagedHrAccountController = disableManagedHrAccountController;

export const getManagedHrOverviewController = asyncHandler(async (req, res) => {
  const overview = await getManagedHrOverviewService();
  return res.status(200).json(
    new ApiResponse(200, overview, "Managed HR overview fetched successfully")
  );
});

/**
 * Reset password for a Managed HR account.
 * Body: { password: string }
 */
export const resetManagedHrPasswordController = asyncHandler(async (req, res) => {
  const { recruiterId } = req.params;
  const { password } = req.body;
  if (!password || String(password).trim().length < 6) {
    return res.status(400).json(
      new ApiResponse(400, null, "Password must be at least 6 characters")
    );
  }
  const result = await resetManagedHrPasswordService(recruiterId, String(password).trim());
  return res.status(200).json(
    new ApiResponse(200, result, "Password reset successfully")
  );
});

export const getManagedHrActivityController = asyncHandler(async (req, res) => {
  const activity = await getManagedHrActivityService();
  return res.status(200).json(
    new ApiResponse(200, activity, "Managed HR paid activity fetched successfully")
  );
});

export default {
  getManagedHrAccountsController,
  getManagedHrAccountByIdController,
  createManagedHrAccountController,
  updateManagedHrAccountController,
  disableManagedHrAccountController,
  getManagedHrOverviewController,
  resetManagedHrPasswordController,
  getManagedHrActivityController,
};
