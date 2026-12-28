// TODO: Implement
// TODO: Implement
// src/modules/candidate/permissions/candidate.permission.js

import ApiError from "../../../utils/apiError.util.js";
import { detectRbacViolation } from "../../security/services/accessControlThreatDetection.service.js";
const requireCandidate = (req, res, next) => {
  if (!req.user?.userId) {
    return next(
      new ApiError(401, "Authenticated user is required")
    );
  }

  if (req.user.role !== "candidate") {
    void Promise.resolve(
      detectRbacViolation({
        user: req.user,
        requiredRole: "candidate",
        decisionSource: "candidate.requireCandidate",
        req,
      }),
    ).catch(() => {});
    return next(
      new ApiError(
        403,
        "You do not have permission to access candidate resources"
      )
    );
  }

  next();
};

export default requireCandidate;