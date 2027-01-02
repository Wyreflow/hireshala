import PrivateApi from "../../utils/privateApi";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";
import { isRequestCanceled } from "../../utils/error/errorHandler";

const MAX_PAGE_SIZE = 100;

const unwrapEnquiryPayload = (result) => {
  const payload = result?.data?.data ?? result?.data ?? {};
  return {
    records: Array.isArray(payload.enquiries) ? payload.enquiries : [],
    pagination: payload.pagination || {},
  };
};

export async function getManagedHiringEnquiries(params = {}, config = {}) {
  try {
    const response = await PrivateApi.get("/managed-hiring", {
      params,
      ...(config?.signal ? { signal: config.signal } : {}),
    });
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    if (!isRequestCanceled(err)) {
      console.error("Failed to fetch managed hiring enquiries:", err);
    }
    return ApiResponseMessage.err(err);
  }
}

export async function getAllManagedHiringEnquiries(params = {}, config = {}) {
  const query = { ...params };
  delete query.page;

  const requestedLimit = Number(query.limit);
  const limit = Math.min(
    Math.max(Number.isFinite(requestedLimit) && requestedLimit > 0 ? requestedLimit : MAX_PAGE_SIZE, 1),
    MAX_PAGE_SIZE,
  );
  query.limit = limit;

  const enquiries = [];
  let page = 1;
  let totalPages = 1;

  while (page <= totalPages) {
    if (config?.signal?.aborted) break;
    const result = await getManagedHiringEnquiries({ ...query, page }, config);

    if (!result.success) {
      return result;
    }

    const { records, pagination } = unwrapEnquiryPayload(result);
    enquiries.push(...records);

    const reportedTotalPages = Number(pagination.totalPages);
    if (Number.isFinite(reportedTotalPages) && reportedTotalPages > 0) {
      totalPages = reportedTotalPages;
    } else {
      totalPages = records.length === limit ? page + 1 : page;
    }

    if (!records.length) {
      break;
    }

    page += 1;
  }

  return ApiResponseMessage.success({
    enquiries,
    pagination: {
      currentPage: 1,
      limit,
      totalRecords: enquiries.length,
      totalPages: 1,
    },
  });
}

export async function getManagedHiringEnquiryById(id) {
  try {
    const response = await PrivateApi.get(`/managed-hiring/${id}`);
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error("Failed to fetch managed hiring enquiry:", err);
    return ApiResponseMessage.err(err);
  }
}

export async function updateManagedHiringEnquiryStatus(id, status) {
  try {
    const response = await PrivateApi.patch(`/managed-hiring/${id}/status`, { status });
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error("Failed to update managed hiring enquiry status:", err);
    return ApiResponseMessage.err(err);
  }
}

export async function deleteManagedHiringEnquiry(id) {
  try {
    const response = await PrivateApi.delete(`/managed-hiring/${encodeURIComponent(id)}`);
    return ApiResponseMessage.success(response.data);
  } catch (err) {
    console.error("Failed to delete managed hiring enquiry:", err);
    return ApiResponseMessage.err(err);
  }
}

export default {
  getManagedHiringEnquiries,
  getAllManagedHiringEnquiries,
  getManagedHiringEnquiryById,
  updateManagedHiringEnquiryStatus,
  deleteManagedHiringEnquiry,
};
