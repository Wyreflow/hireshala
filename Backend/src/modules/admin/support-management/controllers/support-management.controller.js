import asyncHandler from "../../../../utils/asyncHandler.util.js";
import ApiResponse from "../../../../utils/apiResponse.util.js";
import {
  getTicketsService,
  getTicketByIdService,
  replyToTicketService,
  updateTicketStatusService,
  getSupportStatsService,
  deleteTicketService,
} from "../services/support-management.service.js";

export const getTicketsController = asyncHandler(async (req, res) => {
  const { search, status, category, page = 1, limit = 10, sortBy, sortOrder } =
    req.validatedQuery || req.query;

  const result = await getTicketsService({
    search: search?.trim(),
    status: status?.trim(),
    category: category?.trim(),
    page: Number(page),
    limit: Number(limit),
    sortBy: sortBy?.trim(),
    sortOrder: sortOrder?.trim(),
  });

  return res.status(200).json(
    new ApiResponse(200, result, "Support tickets fetched successfully.")
  );
});

export const getTicketByIdController = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const ticket = await getTicketByIdService(id);
  return res.status(200).json(
    new ApiResponse(200, ticket, "Support ticket details fetched successfully.")
  );
});

export const replyToTicketController = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { message } = req.body;
  const adminId = req.user?._id || req.user?.id;

  const updatedTicket = await replyToTicketService(id, { message, adminId });
  return res.status(200).json(
    new ApiResponse(200, updatedTicket, "Reply added successfully.")
  );
});

export const updateTicketStatusController = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  const adminId = req.user?._id || req.user?.id;

  const updatedTicket = await updateTicketStatusService(id, { status, adminId });
  return res.status(200).json(
    new ApiResponse(200, updatedTicket, "Support ticket status updated successfully.")
  );
});

export const getSupportStatsController = asyncHandler(async (req, res) => {
  const stats = await getSupportStatsService();
  return res.status(200).json(
    new ApiResponse(200, stats, "Support stats fetched successfully.")
  );
});

export const deleteTicketController = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const deleted = await deleteTicketService(id);
  return res.status(200).json(
    new ApiResponse(200, deleted, "Support ticket deleted permanently.")
  );
});
