import { useEffect, useRef, useState } from "react";
import { getNextCooldownTickDelayMs } from "../utils/helper/reapplyCooldown";

/**
 * Keeps a live `nowMs` clock running only while at least one cooldown target timestamp
 * is still in the future. Reschedules automatically at tighter intervals as unlock
 * approaches, refreshes on admin config changes, and creates zero timers otherwise.
 */
export default function useCooldownClock(unlockAtTargets, configKey = "") {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const prevConfigKeyRef = useRef(configKey);

  useEffect(() => {
    if (prevConfigKeyRef.current === configKey) return undefined;
    prevConfigKeyRef.current = configKey;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        setNowMs(Date.now());
      }
    });
    return () => {
      cancelled = true;
    };
  }, [configKey]);

  const targets = Array.isArray(unlockAtTargets)
    ? unlockAtTargets
    : [unlockAtTargets];
  let earliestRemainingMs = null;
  for (const rawTarget of targets) {
    const targetMs = Number(rawTarget);
    if (!Number.isFinite(targetMs) || targetMs <= 0) continue;
    const remaining = targetMs - nowMs;
    if (
      remaining > 0 &&
      (earliestRemainingMs === null || remaining < earliestRemainingMs)
    ) {
      earliestRemainingMs = remaining;
    }
  }

  useEffect(() => {
    const delay = getNextCooldownTickDelayMs(earliestRemainingMs);
    if (!delay) return undefined;
    const timerId = window.setTimeout(() => {
      setNowMs(Date.now());
    }, delay);
    return () => window.clearTimeout(timerId);
  }, [earliestRemainingMs, nowMs]);

  return nowMs;
}
