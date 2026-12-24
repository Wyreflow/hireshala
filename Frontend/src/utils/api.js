import axios from "axios";
import { tokenStorage } from "./helper/tokenStorage";
import { handleApiError, isRequestCanceled } from "./error/errorHandler";
import { resolveApiBaseUrl } from "./apiBaseUrl";

//this file can only handle the public apis
const API = axios.create({
  baseURL: resolveApiBaseUrl(),
  withCredentials: true,
  timeout: 15000,
});

API.interceptors.request.use(
  (config) => {
    const token = tokenStorage.getToken();
    if (token) {
      config.headers = config.headers || {};
      config.headers["Authorization"] = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  },
);

// Add response interceptor for consistent error handling
API.interceptors.response.use(
  (response) => {
    return response;
  },
  (error) => {
    if (isRequestCanceled?.(error)) {
      return Promise.reject(error);
    }

    // Use global error handler for all API errors; blob callers and callers opting into local error UI handle their own toasts
    handleApiError(error, {
      showToast:
        error?.config?.responseType !== "blob" &&
        !error?.config?.suppressErrorToast,
      logError: true,
    });

    return Promise.reject(error);
  },
);

export default API;
