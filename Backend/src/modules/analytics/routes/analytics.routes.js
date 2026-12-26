import express from "express";
import { optionalAuthMiddleware } from "../../../middlewares/optionalAuth.middleware.js";
import visitorId from "../../../middlewares/visitorId.middleware.js";
import { jobEventRateLimiter } from "../../../middlewares/rateLimiter.middleware.js";
import { recordPublicVisit } from "../controllers/analytics.controller.js";

const router = express.Router();

router.post(
  "/public-visit",
  jobEventRateLimiter,
  visitorId,
  optionalAuthMiddleware,
  recordPublicVisit
);

export default router;
