import PrivateApi from "../../utils/privateApi";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";

/**
 * 1. Get stats for recruiter candidate screen
 * Endpoint: GET /api/v1/applications/recruiter/stats
 * @param {Object} params - Optional { jobId, internshipId, applicationType }
 */
export async function getRecruiterApplicationStats(params = {}, config = {}) {
  try {
    const queryParams = Object.fromEntries(
      Object.entries(params || {}).filter(
        ([, v]) => v !== undefined && v !== null && v !== "" && v !== "All"
      )
    );
    const baseConfig = Object.keys(queryParams).length > 0 ? { params: queryParams } : {};
    const requestConfig = config?.signal
      ? { ...baseConfig, signal: config.signal }
      : Object.keys(baseConfig).length > 0
        ? baseConfig
        : undefined;
    const response = await PrivateApi.get("/applications/recruiter/stats", requestConfig);
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

/**
 * 2. Get paginated and filtered applications list ss
 * Endpoint: GET /api/v1/applications/recruiter/applicationss
 * @param {Object} params - { page, limit, search, status, job }
 */
export async function getRecruiterApplications(params = {}) {
  try {
    // Clean empty params so query string stays tidy (?page=1&limit=10)
    const queryParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== "" && v !== "All")
    );

    const response = await PrivateApi.get("/applications/recruiter/applications", {
      params: queryParams,
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

/**
 * 3. Get specific candidate profile by ID
 * Endpoint: GET /api/v1/applications/candidate/profile/{id}
 * @param {string} id - Candidate or Application ID
 */
export async function getCandidateApplicationProfile(id) {
  try {
    const response = await PrivateApi.get(`/applications/candidate/profile/${id}`);
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

/**
 * 4. Schedule an interview
 * Endpoint: POST /api/v1/interviews
 * @param {Object} interviewData - { candidateId, applicationId, date, time, interviewType, meetingLink, notes }
 */
export async function scheduleCandidateInterview(interviewData) {
  try {
    const response = await PrivateApi.post("/interviews", interviewData);
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

/**
 * 5. Update application status
 * Endpoint: PATCH /api/v1/applications/recruiter/applications/{id}/status
 * @param {string} applicationId - Application ID
 * @param {string} status - New application status
 * @param {string} [note] - Optional note to attach to the status change
 */
export async function updateRecruiterApplicationStatus(applicationId, status, note) {
  try {
    const body = { status };
    if (note) body.note = note;
    const response = await PrivateApi.patch(
      `/applications/recruiter/applications/${applicationId}/status`,
      body
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

/**
 * 6. Get Shortlisted Candidates directly
 * Endpoint: GET /api/v1/applications/recruiter/shortlisted
 * @param {Object} params - { page, limit, search, job, type }
 */
export async function getShortlistedCandidates(params = {}) {
  try {
    const queryParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== "" && v !== "All")
    );
    let response;
    try {
      response = await PrivateApi.get("/applications/recruiter/shortlisted", {
        params: queryParams,
      });
    } catch {
      response = await PrivateApi.get("/recruiter/shortlisted", {
        params: queryParams,
      });
    }
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    try {
      const fb = await PrivateApi.get("/applications/recruiter/applications", {
        params: { ...params, status: "SHORTLISTED" },
      });
      return ApiResponseMessage.success(fb.data);
    } catch {
      return ApiResponseMessage.err(error);
    }
  }
}

/**
 * 7. Mark candidate as Shortlisted
 * Endpoint: PATCH /api/v1/applications/recruiter/applications/{id}/shortlist
 * @param {string} applicationId - Application ID
 */
export async function markCandidateShortlisted(applicationId, note) {
  try {
    let response;
    try {
      response = await PrivateApi.patch(
        `/applications/recruiter/applications/${applicationId}/shortlist`,
        { note }
      );
    } catch {
      response = await PrivateApi.patch(
        `/applications/recruiter/applications/${applicationId}/status`,
        { status: "SHORTLISTED", note }
      );
    }
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

/**
 * 8. Get Selected Candidates directly
 * Endpoint: GET /api/v1/applications/recruiter/applications?status=ACCEPTED
 * @param {Object} params - { page, limit, search, job, type }
 */
export async function getSelectedCandidates(params = {}) {
  try {
    const queryParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== "" && v !== "All")
    );
    const response = await PrivateApi.get("/applications/recruiter/applications", {
      params: { ...queryParams, status: "ACCEPTED" },
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

