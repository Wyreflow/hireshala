import { AsyncLocalStorage } from "node:async_hooks";
import crypto from "node:crypto";

const requestStorage = new AsyncLocalStorage();

export const runWithSecurityRequestContext = (req, fn) => {
  const existing = requestStorage.getStore();
  if (existing) {
    return fn();
  }

  const context = {
    requestId: req?.headers?.["x-request-id"] || crypto.randomUUID(),
    method: req?.method || null,
    path: req?.originalUrl || req?.path || req?.url || null,
    ipAddress: req?.ip || req?.socket?.remoteAddress || null,
    userAgent: req?.headers?.["user-agent"] || null,
    origin: req?.headers?.origin || req?.headers?.referer || null,
    acTracked: false,
    reqRef: req || null,
  };

  return requestStorage.run(context, fn);
};

export const requestContextMiddleware = (req, _res, next) =>
  runWithSecurityRequestContext(req, next);

export const getSecurityRequestContext = () => requestStorage.getStore() || null;

export const isAccessControlTrackedForRequest = (req = null) => {
  if (req && req._accessControlThreatTracked === true) {
    return true;
  }
  const store = requestStorage.getStore();
  if (store?.acTracked === true) {
    return true;
  }
  return false;
};

export const markAccessControlTrackedForRequest = (req = null) => {
  if (req && typeof req === "object") {
    req._accessControlThreatTracked = true;
  }
  const store = requestStorage.getStore();
  if (store) {
    store.acTracked = true;
  }
};
