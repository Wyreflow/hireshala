import PrivateApi from "../../utils/privateApi";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";

const BASE_URL = "/admin/support";

/**
 * Fetch paginated recruiter tickets/enquiries
 * @param {Object} params - { page, limit, search, status, category }
 */
export async function fetchRecruiterEnquiryTickets(params = {}) {
  try {
    const response = await PrivateApi.get(`${BASE_URL}/tickets`, {
      params,
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error("Failed to fetch recruiter enquiry tickets:", err);
    return ApiResponseMessage.err(err);
  }
}

/**
 * Fetch recruiter ticket statistics (total, open, pending, resolved, closed)
 */
export async function fetchRecruiterTicketStats() {
  try {
    const response = await PrivateApi.get(`${BASE_URL}/stats`, { skipToast: true });
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error("Failed to fetch recruiter ticket stats:", err);
    return ApiResponseMessage.err(err);
  }
}

/**
 * Fetch single ticket details by ID
 * @param {string} ticketId
 */
export async function getRecruiterTicketById(ticketId) {
  try {
    const response = await PrivateApi.get(`${BASE_URL}/tickets/${ticketId}`, {
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error(`Failed to fetch ticket ${ticketId}:`, err);
    return ApiResponseMessage.err(err);
  }
}

/**
 * Update recruiter ticket status (OPEN, PENDING, RESOLVED, CLOSED)
 * @param {string} ticketId
 * @param {string} status
 */
export async function updateTicketStatus(ticketId, status) {
  try {
    const response = await PrivateApi.patch(
      `${BASE_URL}/tickets/${ticketId}/status`,
      { status },
      { skipToast: true }
    );
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error(`Failed to update status for ticket ${ticketId}:`, err);
    return ApiResponseMessage.err(err);
  }
}

/**
 * Reply to a recruiter ticket
 * @param {string} ticketId
 * @param {string} message
 */
export async function replyToRecruiterTicket(ticketId, message) {
  try {
    const response = await PrivateApi.post(
      `${BASE_URL}/tickets/${ticketId}/reply`,
      { message },
      { skipToast: true }
    );
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error(`Failed to reply to ticket ${ticketId}:`, err);
    return ApiResponseMessage.err(err);
  }
}

/**
 * Permanently delete a resolved recruiter ticket
 * @param {string} ticketId
 */
export async function deleteRecruiterTicket(ticketId) {
  try {
    const response = await PrivateApi.delete(
      `${BASE_URL}/tickets/${encodeURIComponent(ticketId)}`,
      { skipToast: true }
    );
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error(`Failed to delete ticket ${ticketId}:`, err);
    return ApiResponseMessage.err(err);
  }
}
