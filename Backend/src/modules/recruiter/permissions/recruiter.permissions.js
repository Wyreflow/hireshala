import { ROLES } from "../../../constants/roles.constant.js";
import ApiError from "../../../utils/apiError.util.js";
import { detectRbacViolation } from "../../security/services/accessControlThreatDetection.service.js";
import Recruiter from "../models/recruiter.model.js";
import { isManagedHiringRecruiter } from "../services/managedHiringLimits.service.js";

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

/**
 * Blocks standard (non-managed) recruiters whose accountStatus is "rejected"
 * from accessing operational recruiter APIs until they update & resubmit.
 * Non-recruiter roles (e.g., admin on shared routes) pass through unchanged.
 */
export const requireApprovedRecruiter = async (req, _res, next) => {
  try {
    const role = String(req.user?.role || "").toLowerCase();
    if (role !== ROLES.RECRUITER) {
      return next();
    }

    const recruiterQuery = Recruiter.findOne({ userId: req.user.id });
    const selectedQuery =
      typeof recruiterQuery?.select === "function"
        ? recruiterQuery.select(
            "accountStatus rejectionReason isManagedHiringHr isAdminManaged managedHiringHrId personalEmail companyEmail",
          )
        : recruiterQuery;
    const recruiter =
      typeof selectedQuery?.lean === "function"
        ? await selectedQuery.lean()
        : await selectedQuery;

    if (!recruiter) {
      return next();
    }

    if (isManagedHiringRecruiter(recruiter, req.user.email)) {
      return next();
    }

    const status = String(recruiter.accountStatus || "under_review").toLowerCase();
    if (status === "rejected") {
      return next(
        new ApiError(
          403,
          "Your recruiter profile has been rejected. Please update and resubmit your details to regain access.",
          "RECRUITER_ACCOUNT_REJECTED",
        ),
      );
    }

    return next();
  } catch (error) {
    return next(error);
  }
};
