import API from "../../utils/api";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";

/**
 * Fetch candidate account stats for user management
 */
export async function getCandidateAccountStats(params = {}) {
  try {
    const response = await API.get("/admin/candidate-management/account-status/stats", {
      params,
    });
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error("Failed to fetch candidate account stats:", err);
    return ApiResponseMessage.err(err);
  }
}

/**
 * Fetch paginated list of students with filters
 */
export async function getCandidatesList(params = {}) {
  try {
    const response = await API.get("/admin/candidate-management/students", {
      params,
    });
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error("Failed to fetch candidates list:", err);
    return ApiResponseMessage.err(err);
  }
}

/**
 * Export student data
 */
export async function exportCandidatesData(params = {}) {
  try {
    const response = await API.get("/admin/candidate-management/students/export", {
      params,
    });
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error("Failed to export candidates data:", err);
    return ApiResponseMessage.err(err);
  }
}

/**
 * Toggle student account block / unblock status
 * @param {string} id - Candidate MongoDB _id
 * @param {{ isBlocked: boolean, reason?: string }} payload
 */
export async function toggleStudentStatus(id, payload = {}) {
  try {
    const response = await API.patch(
      `/admin/candidate-management/students/${id}/status`,
      payload
    );
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error("Failed to toggle student status:", err);
    return ApiResponseMessage.err(err);
  }
}

/**
 * Soft-delete a student account
 * @param {string} id - Candidate MongoDB _id
 */
export async function deleteStudent(id) {
  try {
    const response = await API.delete(
      `/admin/candidate-management/students/${id}`
    );
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error("Failed to delete student:", err);
    return ApiResponseMessage.err(err);
  }
}

/**
 * Fetch a single student's full profile dossier
 * @param {string} id - Candidate MongoDB _id
 */
export async function getStudentById(id) {
  try {
    const response = await API.get(
      `/admin/candidate-management/students/${id}`
    );
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error("Failed to fetch student profile:", err);
    return ApiResponseMessage.err(err);
  }
}

/**
 * Manually create a new student / candidate account from the admin portal
 * @param {object} data - Candidate form data
 */
export async function createStudent(data) {
  try {
    const response = await API.post(
      `/admin/candidate-management/students`,
      data
    );
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error("Failed to create student:", err);
    return ApiResponseMessage.err(err);
  }
}

/**
 * Fetch candidate analytics distribution (monthly trend, degrees, states, completion)
 */
export async function getStudentAnalytics(params = {}) {
  try {
    const response = await API.get("/admin/candidate-management/analytics", {
      params,
    });
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error("Failed to fetch student analytics:", err);
    return ApiResponseMessage.err(err);
  }
}

/**
 * Update a student's profile from the admin portal
 * @param {string} id - Candidate MongoDB _id, userId, or uniqueId
 * @param {object} data - Profile fields to update
 */
export async function updateStudentProfile(id, data = {}) {
  try {
    const response = await API.patch(
      `/admin/candidate-management/students/${id}`,
      data
    );
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error("Failed to update student profile:", err);
    return ApiResponseMessage.err(err);
  }
}

/**
 * Fetch a candidate's successful payment history
 * @param {string} id - Candidate MongoDB _id, userId, or uniqueId
 */
export async function getStudentPaymentHistory(id) {
  try {
    const response = await API.get(
      `/admin/candidate-management/students/${id}/payments`
    );
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error("Failed to fetch student payment history:", err);
    return ApiResponseMessage.err(err);
  }
}

/**
 * Fetch a candidate's program enrollments
 * @param {string} id - Candidate MongoDB _id, userId, or uniqueId
 */
export async function getStudentProgramEnrollments(id) {
  try {
    const response = await API.get(
      `/admin/candidate-management/students/${id}/program-enrollments`
    );
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error("Failed to fetch student program enrollments:", err);
    return ApiResponseMessage.err(err);
  }
}

/**
 * Fetch a candidate's paid services and activities
 * @param {string} id - Candidate MongoDB _id, userId, or uniqueId
 */
export async function getStudentPaidServices(id) {
  try {
    const response = await API.get(
      `/admin/candidate-management/students/${id}/paid-services`
    );
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error("Failed to fetch student paid services:", err);
    return ApiResponseMessage.err(err);
  }
}

/**
 * Upload a resume file via the existing Cloudinary upload endpoint
 * @param {File} file - PDF, DOC, or DOCX file
 */
export async function uploadStudentResumeFile(file, { onUploadProgress } = {}) {
  try {
    const formData = new FormData();
    formData.append("file", file);
    const config = {
      headers: {
        "Content-Type": "multipart/form-data",
      },
      ...(onUploadProgress ? { onUploadProgress } : {}),
    };
    const response = await API.post("/uploads/cloudinary", formData, config);
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error("Failed to upload resume file:", err);
    return ApiResponseMessage.err(err);
  }
}

/**
 * Fetch a student's resume file as an authenticated Blob from the backend proxy
 * @param {string} id - Candidate MongoDB _id, userId, or uniqueId
 */
export async function fetchStudentResumeBlob(id) {
  try {
    const response = await API.get(
      `/admin/candidate-management/students/${id}/resume`,
      { responseType: "blob" }
    );
    return ApiResponseMessage.success({
      blob: response.data,
      contentType: response.headers?.["content-type"] || "",
      contentDisposition: response.headers?.["content-disposition"] || "",
    });
  } catch (err) {
    console.error("Failed to fetch student resume:", err);
    if (
      typeof Blob !== "undefined" &&
      err?.response?.data instanceof Blob &&
      err.response.data.type?.includes("application/json")
    ) {
      try {
        const text = await err.response.data.text();
        err.response.data = JSON.parse(text);
      } catch {
        // Keep original error if blob JSON parsing fails
      }
    }
    return ApiResponseMessage.err(err);
  }
}

export default {
  getCandidateAccountStats,
  getCandidatesList,
  exportCandidatesData,
  toggleStudentStatus,
  deleteStudent,
  getStudentById,
  createStudent,
  getStudentAnalytics,
  updateStudentProfile,
  uploadStudentResumeFile,
  fetchStudentResumeBlob,
  getStudentPaymentHistory,
  getStudentProgramEnrollments,
  getStudentPaidServices,
};
