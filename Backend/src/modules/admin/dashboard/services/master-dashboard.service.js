import { fetchMasterDashboardRawData } from "../repositories/master-dashboard.repository.js";
import { buildMasterDashboardPayload } from "../utils/master-dashboard.utils.js";

export const getMasterDashboardService = async ({
  month = "ALL_MONTHS",
  date = "",
  trafficStartDate = "",
  trafficEndDate = "",
  now = new Date(),
} = {}) => {
  const raw = await fetchMasterDashboardRawData({
    trafficStartDate,
    trafficEndDate,
    now,
  });
  return buildMasterDashboardPayload(raw, {
    month,
    date,
    trafficStartDate,
    trafficEndDate,
    now,
  });
};
