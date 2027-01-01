import API from "../../utils/api";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";
import { tokenStorage } from "../../utils/helper/tokenStorage";

const BASE_URL = "/admin/premium-management/enquiries/contact-us";

/**
 * Fetch stats for Contact Us / Student enquiries (total, pending, resolved)
 */
export async function getContactUsEnquiryStats() {
  if (!tokenStorage.hasToken()) {
    return ApiResponseMessage.err(new Error("No authentication token"));
  }
  try {
    const response = await API.get(`${BASE_URL}/stats`);
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error("Failed to fetch contact us enquiry stats:", err);
    return ApiResponseMessage.err(err);
  }
}

/**
 * Fetch paginated list of Contact Us / Student enquiries with optional filters
 * @param {Object} params - { page, limit, search, status, fromDate, toDate }
 */
export async function getContactUsEnquiries(params = {}) {
  if (!tokenStorage.hasToken()) {
    return ApiResponseMessage.err(new Error("No authentication token"));
  }
  try {
    const response = await API.get(BASE_URL, {
      params,
    });
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error("Failed to fetch contact us enquiries:", err);
    return ApiResponseMessage.err(err);
  }
}

/**
 * Fetch a single Contact Us enquiry by ticket ID
 * @param {string} ticketId
 */
export async function getContactUsEnquiryById(ticketId) {
  try {
    const response = await API.get(`${BASE_URL}/${encodeURIComponent(ticketId)}`);
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error(`Failed to fetch contact us enquiry ${ticketId}:`, err);
    return ApiResponseMessage.err(err);
  }
}

/**
 * Update status of a Contact Us enquiry
 * @param {string} ticketId
 * @param {string} status - PENDING, IN_PROGRESS, RESOLVED, CLOSED
 */
export async function updateContactUsEnquiryStatus(ticketId, status) {
  try {
    const response = await API.patch(`${BASE_URL}/${encodeURIComponent(ticketId)}/status`, {
      status,
    });
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error(`Failed to update contact us enquiry ${ticketId} status:`, err);
    return ApiResponseMessage.err(err);
  }
}

/**
 * Export Contact Us enquiries as CSV
 */
export async function exportContactUsEnquiries() {
  try {
    const response = await API.get(`${BASE_URL}/export`, {
      responseType: "blob",
    });
    return response.data;
  } catch (err) {
    console.error("Failed to export contact us enquiries:", err);
    return null;
  }
}

/**
 * Permanently delete a resolved Contact Us enquiry
 * @param {string} ticketId
 */
export async function deleteContactUsEnquiry(ticketId) {
  try {
    const response = await API.delete(`${BASE_URL}/${encodeURIComponent(ticketId)}`);
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error(`Failed to delete contact us enquiry ${ticketId}:`, err);
    return ApiResponseMessage.err(err);
  }
}

export default {
  getContactUsEnquiryStats,
  getContactUsEnquiries,
  getContactUsEnquiryById,
  updateContactUsEnquiryStatus,
  deleteContactUsEnquiry,
  exportContactUsEnquiries,
};
