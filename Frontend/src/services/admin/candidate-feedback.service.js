import PrivateApi from "../../utils/privateApi";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";

export async function getCandidateFeedback({ candidateId, userId, email } = {}) {
  try {
    const params = {};
    if (candidateId) params.candidateId = candidateId;
    if (userId) params.userId = userId;
    if (email) params.email = email;

    const response = await PrivateApi.get("/admin/student-accounts/feedback", {
      params,
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function updateCandidateFeedback({
  candidateId,
  userId,
  email,
  feedbackNotes,
} = {}) {
  try {
    const payload = { feedbackNotes: feedbackNotes ?? "" };
    if (candidateId) payload.candidateId = candidateId;
    if (userId) payload.userId = userId;
    if (email) payload.email = email;

    const response = await PrivateApi.patch("/admin/student-accounts/feedback", payload, {
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export default {
  getCandidateFeedback,
  updateCandidateFeedback,
};
