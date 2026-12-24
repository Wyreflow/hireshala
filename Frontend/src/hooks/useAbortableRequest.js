import { useCallback, useEffect, useRef } from "react";
import { useMountedRef } from "./useMountedRef";
import { isRequestCanceled } from "../utils/error/errorHandler";

export function useAbortableRequest({ abortOnUnmount = true } = {}) {
  const mountedRef = useMountedRef();
  const controllerRef = useRef(null);
  const requestIdRef = useRef(0);

  useEffect(() => () => {
    if (abortOnUnmount) {
      controllerRef.current?.abort();
    }
  }, [abortOnUnmount]);

  const start = useCallback((abortPrevious = true) => {
    if (abortPrevious) {
      controllerRef.current?.abort();
    }
    const controller = new AbortController();
    controllerRef.current = controller;
    const requestId = ++requestIdRef.current;

    const isCurrent = () =>
      mountedRef.current &&
      !controller.signal.aborted &&
      requestId === requestIdRef.current;

    const shouldIgnoreError = (err) =>
      isRequestCanceled(err) || !isCurrent();

    return {
      signal: controller.signal,
      isCurrent,
      shouldIgnoreError,
    };
  }, [mountedRef]);

  const abort = useCallback(() => {
    controllerRef.current?.abort();
  }, []);

  return { start, abort };
}
