import ApiResponseMessage from "../../utils/helper/apiResponseMessage";
import PrivateApi from "../../utils/privateApi";

export async function reqEnq(data) {
  try {
    const response = await PrivateApi.post("/recruiter-enquiry", data);
    return ApiResponseMessage.success(response.data);
  } catch (error_) {
    return ApiResponseMessage.err(error_);
  }
}
