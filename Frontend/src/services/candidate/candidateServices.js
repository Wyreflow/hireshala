import PrivateApi from "../../utils/privateApi";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";
import { tokenStorage } from "../../utils/helper/tokenStorage";
import { changeEmail as changeCandidateEmail } from "./candidate-auth/candidate-change";

// This page handles complete candidate services [APIs]
async function getCandidateProfile() {
  try {
    const response = await PrivateApi.get("/candidate/profile");
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}

async function candidateProfile() {
  try {
    const response = await PrivateApi.get("/candidate/profile");
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}

async function getCandidateNotifications(params = {}) {
  try {
    const response = await PrivateApi.get("/notifications", {
      params: { ...params, limit: 5 },
    });
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}

async function getUnreadNotificationCount() {
  try {
    const response = await PrivateApi.get("/notifications/unread-count");
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}

async function markAllNotificationsAsRead() {
  try {
    const response = await PrivateApi.patch("/notifications/read-all");
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}

const isValidObjectId = (id) =>
  typeof id === "string" && /^[0-9a-fA-F]{24}$/.test(id);

async function markNotificationAsRead(notificationId) {
  // If not a valid MongoDB ObjectId (e.g. mock notification or numeric id), skip network request
  if (!isValidObjectId(notificationId)) {
    return ApiResponseMessage.success({ success: true, localOnly: true });
  }

  try {
    const response = await PrivateApi.patch(`/notifications/${notificationId}/read`);
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}
async function lookupCandidatePincode(pincode) {
  try {
    const response = await PrivateApi.get(`/candidate/pincode/${pincode}`);
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}

async function updateCandidatePersonal(data) {
  try {
    const response = await PrivateApi.patch(
      "/candidate/profile/personal",
      data,
    );
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}

async function updateCandidateAcademics(data) {
  try {
    const response = await PrivateApi.patch(
      "/candidate/profile/academics",
      data,
    );
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}

async function updateCandidateExperience(data) {
  try {
    const response = await PrivateApi.patch(
      "/candidate/profile/experience",
      data,
    );
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}

async function updateCandidatePreferences(data) {
  try {
    const response = await PrivateApi.patch(
      "/candidate/profile/preferences",
      data,
    );
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}

async function updateCandidateSkills(skills) {
  try {
    const response = await PrivateApi.patch("/candidate/profile/skills", {
      skills,
    });
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}


async function uploadCandidateResume(resumeInput) {
  try {
    let response;
    if (typeof window !== "undefined" && resumeInput instanceof File) {
      const formData = new FormData();
      formData.append("resume", resumeInput);
      response = await PrivateApi.post(
        "/candidate/profile/resume",
        formData,
        {
          headers: {
            "Content-Type": "multipart/form-data",
          },
        }
      );
    } else if (typeof window !== "undefined" && resumeInput instanceof FormData) {
      response = await PrivateApi.post(
        "/candidate/profile/resume",
        resumeInput,
        {
          headers: {
            "Content-Type": "multipart/form-data",
          },
        }
      );
    } else {
      const url =
        typeof resumeInput === "object"
          ? (resumeInput?.url || resumeInput?.resumeUrl || resumeInput?.secureUrl || "")
          : resumeInput;
      response = await PrivateApi.post(
        "/candidate/profile/resume",
        { resumeUrl: url }
      );
    }

    return ApiResponseMessage.success(response.data);
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}


async function getCandidateResume() {
  try {
    const response = await PrivateApi.get("/candidate/profile/resume");
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}

async function deleteCandidateResume() {
  try {
    const response = await PrivateApi.delete("/candidate/profile/resume");
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}

// Premium Internship Program for candidates
async function getPremiumApplication() {
  try {
    const response = await PrivateApi.get("/premium/application");
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}

async function addPremiumApplication(data) {
  try {
    const response = await PrivateApi.post("/premium/application", data);
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}

async function getCandidateEmail() {
  try {
    const response = await PrivateApi.get("/auth/me");
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}
async function updateCandidateEmail(new_email) {
  const emailValue =
    typeof new_email === "string" ? new_email : new_email?.newEmail || "";
  return changeCandidateEmail(emailValue);
}

async function getCandidateDashboard() {
  try {
    const response = await PrivateApi.get("/candidate/dashboard");
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}

async function getAllCandidates({ page = 1, limit = 10, search = "" } = {}) {
  try {
    const response = await PrivateApi.get("/candidate", {
      params: { page, limit, search },
    });
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}

async function getCandidateById(candidateId) {
  try {
    const response = await PrivateApi.get(`/candidate/${candidateId}`);
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}

async function deleteCandidate(candidateId) {
  try {
    const response = await PrivateApi.delete(`/candidate/${candidateId}`);
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    return ApiResponseMessage.err(err);
  }
}

function candidateLogout() {
  try {
    tokenStorage.removeToken();
  } catch (err) {
    console.error("Failed to logout:", err);
  }
}

export {
  candidateProfile,
  candidateLogout,
  getCandidateProfile,
  lookupCandidatePincode,
  addPremiumApplication,
  updateCandidatePersonal,
  updateCandidateAcademics,
  updateCandidateExperience,
  updateCandidatePreferences,
  updateCandidateSkills,
  uploadCandidateResume,
  getCandidateResume,
  deleteCandidateResume,
  getCandidateDashboard,
  getAllCandidates,
  getCandidateById,
  getPremiumApplication,
  getCandidateEmail,
  updateCandidateEmail,
  getCandidateNotifications,
  getUnreadNotificationCount,
  markAllNotificationsAsRead,
  markNotificationAsRead,
};