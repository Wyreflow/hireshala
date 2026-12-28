import { ROLES } from "../../../constants/roles.constant.js";
import ApiError from "../../../utils/apiError.util.js";
import { detectRbacViolation } from "../../security/services/accessControlThreatDetection.service.js";

const requireRole = (roles, message) => (req, _res, next) => {
  if (!roles.includes(String(req.user?.role || "").toLowerCase())) {
    void Promise.resolve(
      detectRbacViolation({
        user: req.user,
        requiredRole: roles.join("|"),
        decisionSource: "application.requireRole",
        req,
      }),
    ).catch(() => {});
    return next(new ApiError(403, message));
  }
  next();
};

export const requireCandidate = requireRole(
  [ROLES.CANDIDATE, ROLES.STUDENT],
  "Only candidates or students can access this resource.",
);

export const requireRecruiter = requireRole(
  [ROLES.RECRUITER],
  "Only recruiters can access this resource.",
);
