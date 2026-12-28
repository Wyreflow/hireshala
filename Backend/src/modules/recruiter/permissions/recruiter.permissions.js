import { ROLES } from "../../../constants/roles.constant.js";
import ApiError from "../../../utils/apiError.util.js";
import { detectRbacViolation } from "../../security/services/accessControlThreatDetection.service.js";

const requireRole = (roles, message) => (req, _res, next) => {
  const role = String(req.user?.role || "").toLowerCase();

  if (!roles.includes(role)) {
    void Promise.resolve(
      detectRbacViolation({
        user: req.user,
        requiredRole: roles.join("|"),
        decisionSource: "recruiter.requireRole",
        req,
      }),
    ).catch(() => {});
    return next(new ApiError(403, message));
  }

  next();
};

export const requireRecruiter = requireRole(
  [ROLES.RECRUITER],
  "Only recruiters can access this resource.",
);
