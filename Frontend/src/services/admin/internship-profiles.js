import PrivateApi from "../../utils/privateApi";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";

const BASE = "/admin/internship-profiles";

const run = async (request) => {
  try {
    const response = await request();
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
};

/** GET /api/v1/admin/internship-profiles  (params: { search, status }) */
export const getInternshipProfiles = (params = {}) =>
  run(() => PrivateApi.get(BASE, { params, skipToast: true }));

/** POST /api/v1/admin/internship-profiles */
export const createInternshipProfile = (body) =>
  run(() => PrivateApi.post(BASE, body, { skipToast: true }));

/** PATCH /api/v1/admin/internship-profiles/:id  (any of name, location, description, isActive) */
export const updateInternshipProfile = (id, body) =>
  run(() => PrivateApi.patch(`${BASE}/${id}`, body, { skipToast: true }));

/** DELETE /api/v1/admin/internship-profiles/:id */
export const deleteInternshipProfile = (id) =>
  run(() => PrivateApi.delete(`${BASE}/${id}`, { skipToast: true }));
