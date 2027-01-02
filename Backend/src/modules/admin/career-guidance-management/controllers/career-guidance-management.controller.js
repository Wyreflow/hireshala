import { EOL } from "node:os";
import asyncHandler from "../../../../utils/asyncHandler.util.js";
import ApiResponse from "../../../../utils/apiResponse.util.js";
import {
  getAdminStatsService,
  getAllGuidanceRequestsService,
  getGuidanceRequestByIdService,
  updateGuidanceStatusService,
  createGuidanceRequestService,
  getGuidanceExportCursorService,
} from "../services/career-guidance-management.service.js";
import {
  formatGuidanceCsvChunk,
  GUIDANCE_CSV_FIELDS,
} from "../utils/career-guidance-management.utils.js";
import {
  getCareerSupportTicketsService,
  updateCareerSupportTicketStatusService,
} from "../services/career-support-tickets.service.js";
import { getCareerSupportEnrollmentsService } from "../services/career-support-enrollments.service.js";

export const getAdminStatsController = asyncHandler(async (req, res) => {
  const stats = await getAdminStatsService();
  res.json(new ApiResponse(200, stats, "Admin stats fetched successfully"));
});

export const getAllGuidanceRequestsController = asyncHandler(async (req, res) => {
  const query = req.validatedQuery || req.query;
  const result = await getAllGuidanceRequestsService(query);
  res.json(new ApiResponse(200, result, "Guidance requests fetched successfully"));
});

export const getGuidanceRequestByIdController = asyncHandler(async (req, res) => {
  const { id } = req.validatedParams;
  const request = await getGuidanceRequestByIdService(id);
  res.json(new ApiResponse(200, request, "Guidance request details fetched successfully"));
});

export const createGuidanceRequestController = asyncHandler(async (req, res) => {
  const request = await createGuidanceRequestService(req.validatedBody || req.body);
  res.status(201).json(new ApiResponse(201, request, "Guidance request created successfully"));
});

export const updateGuidanceStatusController = asyncHandler(async (req, res) => {
  const { id } = req.validatedParams;
  const { bookingStatus } = req.validatedBody;
  const updatedRequest = await updateGuidanceStatusService(id, bookingStatus);
  res.json(new ApiResponse(200, updatedRequest, "Guidance request status updated successfully"));
});

const EXPORT_BATCH_SIZE = 200;

const writeChunkWithBackpressure = (res, chunk) =>
  new Promise((resolve, reject) => {
    if (res.destroyed || res.writableEnded) {
      reject(new Error("Response stream closed"));
      return;
    }
    const onError = (err) => reject(err);
    res.once("error", onError);
    const ok = res.write(chunk);
    res.off("error", onError);
    if (ok) {
      resolve();
      return;
    }
    res.once("drain", () => {
      res.off("error", onError);
      resolve();
    });
  });

export const exportGuidanceRequestsController = asyncHandler(async (req, res) => {
  const query = req.validatedQuery || req.query;
  const cursorOrPromise = getGuidanceExportCursorService(query, {
    batchSize: EXPORT_BATCH_SIZE,
  });

  let closed = false;
  const onClose = () => {
    closed = true;
    if (cursorOrPromise && typeof cursorOrPromise.close === "function") {
      Promise.resolve(cursorOrPromise.close()).catch(() => {});
    }
  };
  req.on?.("close", onClose);

  let headersSent = false;
  let totalExported = 0;
  let batch = [];

  const flushBatch = async (docs) => {
    if (closed || docs.length === 0) return;
    const isFirst = !headersSent;
    if (!headersSent) {
      res.setHeader("Content-Type", "text/csv");
      res.attachment(`career-guidance-${Date.now()}.csv`);
      res.status(200);
      headersSent = true;
    }
    const csvChunk = formatGuidanceCsvChunk(docs, totalExported, isFirst);
    await writeChunkWithBackpressure(res, isFirst ? csvChunk : `${EOL}${csvChunk}`);
    totalExported += docs.length;
  };

  try {
    if (cursorOrPromise && typeof cursorOrPromise[Symbol.asyncIterator] === "function") {
      for await (const doc of cursorOrPromise) {
        if (closed) break;
        batch.push(doc);
        if (batch.length >= EXPORT_BATCH_SIZE) {
          const toFlush = batch;
          batch = [];
          await flushBatch(toFlush);
        }
      }
      if (!closed && batch.length > 0) {
        await flushBatch(batch);
      }
    } else {
      const docs = (await cursorOrPromise) || [];
      for (let i = 0; i < docs.length; i += EXPORT_BATCH_SIZE) {
        if (closed) break;
        await flushBatch(docs.slice(i, i + EXPORT_BATCH_SIZE));
      }
    }

    if (!closed && !headersSent) {
      const emptyCsv = formatGuidanceCsvChunk([], 0, true);
      res.setHeader("Content-Type", "text/csv");
      res.attachment(`career-guidance-${Date.now()}.csv`);
      return res.status(200).send(emptyCsv || GUIDANCE_CSV_FIELDS.map((f) => `"${f}"`).join(","));
    }

    if (!closed && !res.writableEnded) {
      res.end();
    }
    return undefined;
  } catch (err) {
    if (!headersSent) {
      throw err;
    }
    if (!res.destroyed && !res.writableEnded) {
      res.destroy(err);
    }
    return undefined;
  } finally {
    req.off?.("close", onClose);
    if (cursorOrPromise && typeof cursorOrPromise.close === "function") {
      Promise.resolve(cursorOrPromise.close()).catch(() => {});
    }
  }
});

export const getCareerSupportEnrollmentsController = asyncHandler(async (req, res) => {
  const result = await getCareerSupportEnrollmentsService();
  res.json(new ApiResponse(200, result, "Career support enrollments fetched successfully"));
});

export const getCareerSupportTicketsController = asyncHandler(async (req, res) => {
  const result = await getCareerSupportTicketsService();
  res.json(new ApiResponse(200, result, "Career support tickets fetched successfully"));
});

export const updateCareerSupportTicketStatusController = asyncHandler(async (req, res) => {
  const { ticketId } = req.validatedParams;
  const { status } = req.validatedBody;
  const ticket = await updateCareerSupportTicketStatusService(ticketId, status);
  res.json(new ApiResponse(200, ticket, "Career support ticket updated successfully"));
});

export default {
  getAdminStatsController,
  getAllGuidanceRequestsController,
  getGuidanceRequestByIdController,
  updateGuidanceStatusController,
  exportGuidanceRequestsController,
};
