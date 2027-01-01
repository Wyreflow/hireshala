import ApiError from "../../../../utils/apiError.util.js";
import Manager from "../models/manager.model.js";

/**
 * Verifies that an HR Manager's portal access has not expired.
 * @param {string|import("mongoose").Types.ObjectId} userId
 */
export const verifyManagerPortalExpiry = async (userId) => {
  const query = Manager.findOne({ userId });
  const manager =
    typeof query?.lean === "function" ? await query.lean() : await query;
  if (manager?.expiryDate) {
    const expiryDate = new Date(manager.expiryDate);
    if (!Number.isNaN(expiryDate.getTime()) && expiryDate <= new Date()) {
      throw new ApiError(
        403,
        "Manager account access has expired. Please contact the administrator.",
      );
    }
  }
  return manager;
};
