import PrivateApi from "../../utils/privateApi";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";

const BASE = "/admin/launchpad-profiles";

const run = async (request) => {
  try {
    const response = await request();
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
};

/** GET /api/v1/admin/launchpad-profiles  (params: { search, status }) */
export const getLaunchpadProfiles = (params = {}) =>
  run(() => PrivateApi.get(BASE, { params, skipToast: true }));

/** POST /api/v1/admin/launchpad-profiles */
export const createLaunchpadProfile = (body) =>
  run(() => PrivateApi.post(BASE, body, { skipToast: true }));

/** PATCH /api/v1/admin/launchpad-profiles/:id  (any of name, location, description, isActive) */
export const updateLaunchpadProfile = (id, body) =>
  run(() => PrivateApi.patch(`${BASE}/${id}`, body, { skipToast: true }));

/** DELETE /api/v1/admin/launchpad-profiles/:id */
export const deleteLaunchpadProfile = (id) =>
  run(() => PrivateApi.delete(`${BASE}/${id}`, { skipToast: true }));
