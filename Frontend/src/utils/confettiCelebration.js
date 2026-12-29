import confetti from "canvas-confetti";

const canRenderCanvasConfetti = () => {
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      canvas &&
        typeof canvas.getContext === "function" &&
        canvas.getContext("2d")
    );
  } catch {
    return false;
  }
};

/**
 * Triggers the multi-layered "Realistic Look" confetti burst from
 * canvas-confetti when a candidate applies a valid coupon or voucher.
 */
export const fireRealisticConfetti = () => {
  if (typeof window === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;
  if (!canRenderCanvasConfetti()) return;

  try {
    const count = 200;
    const defaults = {
      origin: { y: 0.7 },
      zIndex: 9999,
      disableForReducedMotion: true,
    };

    const fire = (particleRatio, opts) => {
      confetti({
        ...defaults,
        ...opts,
        particleCount: Math.floor(count * particleRatio),
      });
    };

    fire(0.25, {
      spread: 26,
      startVelocity: 55,
    });
    fire(0.2, {
      spread: 60,
    });
    fire(0.35, {
      spread: 100,
      decay: 0.91,
      scalar: 0.8,
    });
    fire(0.1, {
      spread: 120,
      startVelocity: 25,
      decay: 0.92,
      scalar: 1.2,
    });
    fire(0.1, {
      spread: 120,
      startVelocity: 45,
    });
  } catch {
    // Ignore canvas context errors in headless/non-canvas environments.
  }
};
