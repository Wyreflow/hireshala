import ApiError from "../../../utils/apiError.util.js";
import {ROLES} from "../../../constants/roles.constant.js";
import { detectRbacViolation } from "../../security/services/accessControlThreatDetection.service.js";

export const allowPublicJobAccess = (req, res, next) => {
  next();
};


export const allowRecruiter = (req, res, next) => {
  if (req.user?.role !== ROLES.RECRUITER) {
    void Promise.resolve(
      detectRbacViolation({
        user: req.user,
        requiredRole: ROLES.RECRUITER,
        decisionSource: "job.allowRecruiter",
        req,
      }),
    ).catch(() => {});
    throw new ApiError(
      403,
      "Forbidden: Only recruiters can access this resource."
    );
  }
  next();
};

export const allowAdmin = (req, res, next) => {
  if (req.user?.role !== ROLES.ADMIN) {
    void Promise.resolve(
      detectRbacViolation({
        user: req.user,
        requiredRole: ROLES.ADMIN,
        decisionSource: "job.allowAdmin",
        req,
      }),
    ).catch(() => {});
    throw new ApiError(
      403,
      "Forbidden: Only admins can access this resource."
    );
  }
  next();
};

export const allowRecruiterOrAdmin = (req, res, next) => {
  if (
    req.user?.role !== ROLES.RECRUITER &&
    req.user?.role !== ROLES.ADMIN
  ) {
    void Promise.resolve(
      detectRbacViolation({
        user: req.user,
        requiredRole: "recruiter_or_admin",
        decisionSource: "job.allowRecruiterOrAdmin",
        req,
      }),
    ).catch(() => {});
    throw new ApiError(
      403,
      "Forbidden: Only recruiters or admins can access this resource."
    );
  }
  next();
};