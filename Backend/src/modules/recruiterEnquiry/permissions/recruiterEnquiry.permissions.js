import ApiError from "../../../utils/apiError.util.js";
import { detectRbacViolation } from "../../security/services/accessControlThreatDetection.service.js";

/* -------------------------------------------------------------------------- */
/*                              Role Permission                               */
/* -------------------------------------------------------------------------- */

export const allowRoles = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(
        new ApiError(401, "Authentication required."),
      );
    }

    if (!roles.includes(req.user.role)) {
      void Promise.resolve(
        detectRbacViolation({
          user: req.user,
          requiredRole: roles.join("|"),
          decisionSource: "recruiterEnquiry.allowRoles",
          req,
        }),
      ).catch(() => {});
      return next(
        new ApiError(
          403,
          "You do not have permission to perform this action.",
        ),
      );
    }

    next();
  };
};

/* -------------------------------------------------------------------------- */
/*                           Recruiter Permission                             */
/* -------------------------------------------------------------------------- */

export const recruiterOnly = allowRoles("Recruiter");

/* -------------------------------------------------------------------------- */
/*                             Admin Permission                               */
/* -------------------------------------------------------------------------- */

export const adminOnly = allowRoles("Admin");

/* -------------------------------------------------------------------------- */
/*                     Recruiter Or Admin Permission                          */
/* -------------------------------------------------------------------------- */

export const recruiterOrAdmin = allowRoles(
  "Recruiter",
  "Admin",
);