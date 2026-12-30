export const MIN_PAYMENT_OVERLAY_MS = 2200;

/**
 * Waits any remaining time up to `minMs` since `startedAt` so the payment
 * processing overlay persists long enough for all verification steps to read smoothly.
 */
export const waitMinimumOverlayDuration = async (
  startedAt,
  { minMs = MIN_PAYMENT_OVERLAY_MS, force = false } = {}
) => {
  if (
    !force &&
    typeof import.meta !== "undefined" &&
    import.meta.env?.MODE === "test"
  ) {
    return;
  }
  const elapsed = Date.now() - startedAt;
  const remaining = Math.max(0, Number(minMs) - elapsed);
  if (remaining > 0) {
    await new Promise((resolve) => window.setTimeout(resolve, remaining));
  }
};

export const startOverlayTimer = () => Date.now();
