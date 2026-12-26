import { StatusCodes } from "http-status-codes";
import asyncHandler from "../../../utils/asyncHandler.util.js";
import { buildViewerKey } from "../../../helpers/opportunityView.helper.js";
import { recordPublicVisitService } from "../services/publicVisit.service.js";

export const recordPublicVisit = asyncHandler(async (req, res) => {
  const userId = req.user?.id || req.user?._id || null;
  const cookieVid = String(req.cookies?.vid || "").trim();
  const visitorKey = cookieVid ? `v:${cookieVid}` : buildViewerKey(req);

  await recordPublicVisitService({
    visitorKey,
    path: req.body?.path,
    userAgent: req.get?.("user-agent") || req.headers?.["user-agent"] || "",
    userId,
  });

  res.sendStatus(StatusCodes.NO_CONTENT);
});
