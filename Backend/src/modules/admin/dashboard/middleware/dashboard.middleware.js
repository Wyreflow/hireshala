import { PROTECTED_ROLES } from "../../../../constants/roles.constant.js";
import ApiError from "../../../../utils/apiError.util.js";
import { requireAccessPermission } from "../../../../middlewares/sub-admin-access.middleware.js";
import { viewOrEditForMethod } from "../../../../middlewares/admin.middleware.js";


// Admin dashboard analytics are accessible to admins and subadmins only.
export const allowAdminOrSubAdmin = (req, res, next) => {
  if (req.user?.role === "subadmin") {
    return requireAccessPermission("dashboard", viewOrEditForMethod(req.method))(req, res, next);
  }
  if (!PROTECTED_ROLES.includes(req.user?.role)) {
    throw new ApiError(
      403,
      "Forbidden: Only admins or subadmins can access this resource."
    );
  }
  next();
};


