import ApiResponse from "../../../../utils/apiResponse.util.js";
import { getMasterDashboardService } from "../services/master-dashboard.service.js";

export const getMasterDashboardController = async (req, res, next) => {
  try {
    const query = req.validatedQuery || {};
    const payload = await getMasterDashboardService({
      month: query.month || "ALL_MONTHS",
      date: query.date || "",
      trafficStartDate: query.trafficStartDate || "",
      trafficEndDate: query.trafficEndDate || "",
    });
    return res
      .status(200)
      .json(new ApiResponse(200, payload, "Master admin dashboard fetched successfully"));
  } catch (error) {
    return next(error);
  }
};
