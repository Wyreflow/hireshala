import ApiResponse from "../../../utils/apiResponse.util.js";
import asyncHandler from "../../../utils/asyncHandler.util.js";
import {
  addIncidentNoteService,
  assignIncidentService,
  createSecurityCheckpointService,
  exportSecurityEventsService,
  getSecurityAnalyticsService,
  getSecurityDashboardStatsService,
  getSecurityEventDetailService,
  getSecurityIncidentDetailService,
  listFlaggedIpsService,
  listSecurityCheckpointsService,
  listSecurityEventsService,
  listSecurityIncidentsService,
  updateIncidentLegalHoldService,
  updateIncidentStatusService,
  verifySecurityChainService,
} from "../services/securityDashboard.service.js";

export const getSecurityStatsController = asyncHandler(async (req, res) => {
  const query = req.validatedQuery || req.query || {};
  const data = await getSecurityDashboardStatsService(query);
  return res.status(200).json(new ApiResponse(200, data, "Security stats fetched successfully."));
});

export const listSecurityEventsController = asyncHandler(async (req, res) => {
  const query = req.validatedQuery || req.query || {};
  const data = await listSecurityEventsService(query);
  return res.status(200).json(new ApiResponse(200, data, "Security events fetched successfully."));
});

export const getSecurityEventDetailController = asyncHandler(async (req, res) => {
  const { eventId } = req.validatedParams || req.params;
  const data = await getSecurityEventDetailService(eventId);
  return res
    .status(200)
    .json(new ApiResponse(200, data, "Security event detail fetched successfully."));
});

export const exportSecurityEventsController = asyncHandler(async (req, res) => {
  const query = req.validatedQuery || req.query || {};
  const result = await exportSecurityEventsService(query, {
    actor: req.user,
    req,
  });
  res.setHeader("Content-Type", result.contentType);
  res.setHeader("Content-Disposition", `attachment; filename="${result.filename}"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  return res.status(200).send(result.body);
});

export const listSecurityIncidentsController = asyncHandler(async (req, res) => {
  const query = req.validatedQuery || req.query || {};
  const data = await listSecurityIncidentsService(query);
  return res
    .status(200)
    .json(new ApiResponse(200, data, "Security incidents fetched successfully."));
});

export const getSecurityIncidentDetailController = asyncHandler(async (req, res) => {
  const { id } = req.validatedParams || req.params;
  const data = await getSecurityIncidentDetailService(id);
  return res
    .status(200)
    .json(new ApiResponse(200, data, "Security incident detail fetched successfully."));
});

export const updateIncidentStatusController = asyncHandler(async (req, res) => {
  const { id } = req.validatedParams || req.params;
  const { status, note } = req.validatedBody || req.body;
  const data = await updateIncidentStatusService({ id, status, note, actor: req.user });
  return res
    .status(200)
    .json(new ApiResponse(200, data, "Security incident status updated successfully."));
});

export const assignIncidentController = asyncHandler(async (req, res) => {
  const { id } = req.validatedParams || req.params;
  const { assignedTo, note } = req.validatedBody || req.body;
  const data = await assignIncidentService({ id, assignedTo, note, actor: req.user });
  return res
    .status(200)
    .json(new ApiResponse(200, data, "Security incident assignment updated successfully."));
});

export const updateIncidentLegalHoldController = asyncHandler(async (req, res) => {
  const { id } = req.validatedParams || req.params;
  const { legalHold, reason } = req.validatedBody || req.body;
  const data = await updateIncidentLegalHoldService({
    id,
    legalHold,
    reason,
    actor: req.user,
  });
  return res
    .status(200)
    .json(new ApiResponse(200, data, "Security incident legal hold updated successfully."));
});

export const addIncidentNoteController = asyncHandler(async (req, res) => {
  const { id } = req.validatedParams || req.params;
  const { note } = req.validatedBody || req.body;
  const data = await addIncidentNoteService({ id, note, actor: req.user });
  return res
    .status(201)
    .json(new ApiResponse(201, data, "Investigation note recorded successfully."));
});

export const getSecurityAnalyticsController = asyncHandler(async (req, res) => {
  const query = req.validatedQuery || req.query || {};
  const data = await getSecurityAnalyticsService(query);
  return res
    .status(200)
    .json(new ApiResponse(200, data, "Security analytics fetched successfully."));
});

export const listFlaggedIpsController = asyncHandler(async (req, res) => {
  const query = req.validatedQuery || req.query || {};
  const data = await listFlaggedIpsService(query);
  return res
    .status(200)
    .json(new ApiResponse(200, data, "Flagged IP telemetry fetched successfully."));
});

export const listSecurityCheckpointsController = asyncHandler(async (req, res) => {
  const query = req.validatedQuery || req.query || {};
  const data = await listSecurityCheckpointsService(query);
  return res
    .status(200)
    .json(new ApiResponse(200, data, "Security checkpoints fetched successfully."));
});

export const verifySecurityChainController = asyncHandler(async (req, res) => {
  const body = req.validatedBody || req.body || {};
  const data = await verifySecurityChainService(body);
  return res
    .status(200)
    .json(new ApiResponse(200, data, "Security chain verification completed."));
});

export const createSecurityCheckpointController = asyncHandler(async (req, res) => {
  const body = req.validatedBody || req.body || {};
  const data = await createSecurityCheckpointService(body);
  return res
    .status(201)
    .json(new ApiResponse(201, data, "Security checkpoint created successfully."));
});
