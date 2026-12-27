import PrivateApi from "../../utils/privateApi";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";
import { resolveApiBaseUrl } from "../../utils/apiBaseUrl";

const BASE_URL = "/admin/security";

const cleanParams = (obj = {}) => {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== null && v !== "") {
      out[k] = v;
    }
  }
  return out;
};

export function getSecurityAlertStreamUrl() {
  return `${resolveApiBaseUrl()}${BASE_URL}/alerts/stream`;
}

export async function getSecurityStats({ portal, hours = 24 } = {}) {
  try {
    const response = await PrivateApi.get(`${BASE_URL}/stats`, {
      params: cleanParams({ portal, hours }),
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data?.data ?? response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function listSecurityEvents(params = {}) {
  try {
    const response = await PrivateApi.get(`${BASE_URL}/events`, {
      params: cleanParams(params),
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data?.data ?? response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function getSecurityEventDetail(eventId) {
  try {
    const response = await PrivateApi.get(
      `${BASE_URL}/events/${encodeURIComponent(eventId)}`,
      { skipToast: true },
    );
    return ApiResponseMessage.success(response.data?.data ?? response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function exportSecurityEventsBlob(params = {}) {
  try {
    const cleaned = cleanParams({ format: "csv", ...(params || {}) });
    delete cleaned.page;
    const response = await PrivateApi.get(`${BASE_URL}/events/export`, {
      params: cleaned,
      responseType: "blob",
      skipToast: true,
    });
    const disposition = response.headers?.["content-disposition"] || "";
    const match = /filename="?([^";]+)"?/i.exec(disposition);
    const filename = match?.[1] || `security-events-${Date.now()}.csv`;
    return ApiResponseMessage.success({
      blob: response.data,
      filename,
      contentType: response.headers?.["content-type"] || "text/csv; charset=utf-8",
    });
  } catch (error) {
    if (error?.response?.data instanceof Blob) {
      try {
        const text = await error.response.data.text();
        const parsed = JSON.parse(text);
        error.response.data = parsed;
      } catch {
        // Ignore non-JSON error blob
      }
    }
    return ApiResponseMessage.err(error);
  }
}

export async function listSecurityIncidents(params = {}) {
  try {
    const response = await PrivateApi.get(`${BASE_URL}/incidents`, {
      params: cleanParams(params),
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data?.data ?? response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function getSecurityIncidentDetail(id) {
  try {
    const response = await PrivateApi.get(
      `${BASE_URL}/incidents/${encodeURIComponent(id)}`,
      { skipToast: true },
    );
    return ApiResponseMessage.success(response.data?.data ?? response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function updateSecurityIncidentStatus(id, { status, note }) {
  try {
    const response = await PrivateApi.patch(
      `${BASE_URL}/incidents/${encodeURIComponent(id)}/status`,
      { status, note },
      { skipToast: true },
    );
    return ApiResponseMessage.success(response.data?.data ?? response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function assignSecurityIncident(id, { assignedTo, note }) {
  try {
    const response = await PrivateApi.patch(
      `${BASE_URL}/incidents/${encodeURIComponent(id)}/assign`,
      note ? { assignedTo, note } : { assignedTo },
      { skipToast: true },
    );
    return ApiResponseMessage.success(response.data?.data ?? response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function updateSecurityIncidentLegalHold(id, { legalHold, reason }) {
  try {
    const response = await PrivateApi.patch(
      `${BASE_URL}/incidents/${encodeURIComponent(id)}/legal-hold`,
      { legalHold, reason },
      { skipToast: true },
    );
    return ApiResponseMessage.success(response.data?.data ?? response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function addSecurityIncidentNote(id, { note }) {
  try {
    const response = await PrivateApi.post(
      `${BASE_URL}/incidents/${encodeURIComponent(id)}/notes`,
      { note },
      { skipToast: true },
    );
    return ApiResponseMessage.success(response.data?.data ?? response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function getSecurityAnalytics({ portal, hours = 24 } = {}) {
  try {
    const response = await PrivateApi.get(`${BASE_URL}/analytics`, {
      params: cleanParams({ portal, hours }),
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data?.data ?? response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function listFlaggedIps({ portal, hours = 24, page = 1, limit = 20 } = {}) {
  try {
    const response = await PrivateApi.get(`${BASE_URL}/flagged-ips`, {
      params: cleanParams({ portal, hours, page, limit }),
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data?.data ?? response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function listSecurityCheckpoints({ partitionKey, page = 1, limit = 20 } = {}) {
  try {
    const response = await PrivateApi.get(`${BASE_URL}/integrity/checkpoints`, {
      params: cleanParams({ partitionKey, page, limit }),
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data?.data ?? response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function verifySecurityChain(payload = {}) {
  try {
    const response = await PrivateApi.post(
      `${BASE_URL}/integrity/verify`,
      cleanParams(payload),
      { skipToast: true },
    );
    return ApiResponseMessage.success(response.data?.data ?? response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function createSecurityCheckpoint(payload = {}) {
  try {
    const response = await PrivateApi.post(
      `${BASE_URL}/integrity/checkpoints`,
      cleanParams(payload),
      { skipToast: true },
    );
    return ApiResponseMessage.success(response.data?.data ?? response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

export async function getRecentSecurityAlerts({ limit = 20 } = {}) {
  try {
    const response = await PrivateApi.get(`${BASE_URL}/alerts/recent`, {
      params: { limit },
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data?.data ?? response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}
