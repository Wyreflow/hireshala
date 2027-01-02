import { useState, useEffect, useCallback } from "react";
import {
  getRecruiterQuota,
  getRecruiterPlans,
} from "../services/recruiter/recruiter-profile";
import * as programPricingHook from "./useProgramPricing";
import { useAbortableRequest } from "./useAbortableRequest";

const pickNumber = (...candidates) => {
  for (const value of candidates) {
    const num = Number(value);
    if (Number.isFinite(num)) return num;
  }
  return null;
};

const pickPlansArray = (payload) => {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== "object") return [];
  if (Array.isArray(payload.plans)) return payload.plans;
  if (Array.isArray(payload.data?.plans)) return payload.data.plans;
  return [];
};

const formatPrice = (plan) => {
  if (!plan) return null;
  const raw =
    plan.price ??
    plan.amount ??
    plan.perPostPrice ??
    plan.postPrice ??
    plan.cost ??
    null;
  const num = Number(raw);
  if (Number.isFinite(num) && num > 0) {
    return `₹${num.toLocaleString("en-IN")}`;
  }
  if (typeof raw === "string" && raw.trim()) {
    return raw.trim().startsWith("₹") ? raw.trim() : `₹${raw.trim()}`;
  }
  return null;
};

const isPerPostPlan = (plan) => {
  const haystack = [
    plan?.type,
    plan?.planType,
    plan?.category,
    plan?.name,
    plan?.title,
    plan?.code,
  ]
    .map((v) => String(v || "").toLowerCase())
    .join(" ");
  return (
    haystack.includes("per_post") ||
    haystack.includes("per post") ||
    haystack.includes("per-post") ||
    haystack.includes("starter") ||
    haystack.includes("single") ||
    haystack.includes("paid post")
  );
};

const isPremiumPlan = (plan) => {
  const haystack = [
    plan?.type,
    plan?.planType,
    plan?.category,
    plan?.name,
    plan?.title,
    plan?.code,
  ]
    .map((v) => String(v || "").toLowerCase())
    .join(" ");
  return (
    haystack.includes("premium") ||
    haystack.includes("pro") ||
    haystack.includes("unlimited")
  );
};

const parseQuotaData = (raw) => {
  const d = raw.quota && typeof raw.quota === "object" ? raw.quota : raw;
  const total =
    pickNumber(d.total, d.limit, d.monthlyLimit, d.freeLimit, d.freePosts) ?? 0;
  const used =
    pickNumber(
      d.used,
      d.usedCount,
      d.postsUsedThisMonth,
      d.usedThisMonth,
      d.consumed,
    ) ?? 0;
  const remainingRaw = pickNumber(d.remaining, d.remainingCount, d.remainingPosts);
  const remaining =
    remainingRaw != null ? Math.max(0, remainingRaw) : Math.max(0, total - used);

  let paidPrice = null;
  if (d.paidPrice) {
    if (typeof d.paidPrice === "string" && d.paidPrice.startsWith("₹")) {
      paidPrice = d.paidPrice;
    } else {
      paidPrice = `₹${Number(d.paidPrice).toLocaleString("en-IN")}`;
    }
  }

  let premiumPrice = null;
  if (d.premiumPrice) {
    if (typeof d.premiumPrice === "string" && d.premiumPrice.startsWith("₹")) {
      premiumPrice = d.premiumPrice;
    } else {
      premiumPrice = `₹${Number(d.premiumPrice).toLocaleString("en-IN")}`;
    }
  }

  const rawApps = d.appsPerPost ?? d.applicationsPerPost ?? d.upToApplications;
  const appsPerPost =
    typeof rawApps === "string" && rawApps.trim().toLowerCase() === "unlimited"
      ? "unlimited"
      : (pickNumber(rawApps) ?? null);

  return {
    total: Math.max(0, total),
    used: Math.max(0, used),
    remaining,
    appsPerPost,
    planType: d.planType || "Default",
    isQuotaDisabled: Boolean(d.isQuotaDisabled),
    disabledNote: d.disabledNote || "",
    paidPrice,
    premiumPrice,
  };
};

const parsePlansData = (plansRaw) => {
  const plans = pickPlansArray(plansRaw);
  const perPostPlan = plans.find(isPerPostPlan) || null;
  const premiumPlan = plans.find(isPremiumPlan) || null;
  const premiumApps = premiumPlan
    ? (pickNumber(
        premiumPlan.applicationsPerPost,
        premiumPlan.appsPerPost,
        premiumPlan.upToApplications,
        premiumPlan.maxApplications,
      )?.toLocaleString("en-IN") ?? null)
    : null;
  return {
    paidPrice: formatPrice(perPostPlan),
    premiumPrice: formatPrice(premiumPlan),
    premiumApps,
  };
};

/**
 * usePostingQuota
 * Reads the recruiter's real monthly posting quota from the backend
 * (GET /recruiter/quota) and plan pricing from GET /recruiter/plans.
 * Never fabricates usage counts or prices: unknown values stay empty/zero.
 */
export const usePostingQuota = () => {
  const [quota, setQuota] = useState({
    total: 0,
    used: 0,
    remaining: 0,
    appsPerPost: null,
    planType: "Default",
    isQuotaDisabled: false,
    disabledNote: "",
    premiumPrice: null,
    premiumApps: null,
    paidPrice: null,
    loading: true,
    error: false,
  });

  const { start, abort } = useAbortableRequest();

  const fetchQuota = useCallback(async () => {
    const req = start();

    try {
      const [quotaRes, plansRes] = await Promise.allSettled([
        getRecruiterQuota({ signal: req.signal }),
        getRecruiterPlans({ signal: req.signal }),
      ]);

      if (!req.isCurrent()) return;

      const next = {
        total: 0,
        used: 0,
        remaining: 0,
        appsPerPost: null,
        planType: "Default",
        isQuotaDisabled: false,
        disabledNote: "",
        premiumPrice: null,
        premiumApps: null,
        paidPrice: null,
        loading: false,
        error: false,
      };

      if (quotaRes.status === "fulfilled" && quotaRes.value?.success) {
        const raw = quotaRes.value.data?.data || quotaRes.value.data || {};
        const parsed = parseQuotaData(raw);
        Object.assign(next, parsed);
      } else {
        next.error = true;
      }

      if (plansRes.status === "fulfilled" && plansRes.value?.success) {
        const plansRaw = plansRes.value.data?.data || plansRes.value.data || {};
        const parsed = parsePlansData(plansRaw);
        Object.assign(next, parsed);
      }

      setQuota(next);
    } catch (err) {
      if (req.shouldIgnoreError(err)) return;
      console.warn("Could not load recruiter quota from backend:", err);
      setQuota((prev) => ({ ...prev, loading: false, error: true }));
    }
  }, [start]);

  useEffect(() => {
    void (async () => {
      await fetchQuota();
    })();
    let unsubscribePricing;
    if (
      Object.hasOwn(programPricingHook, "subscribeToPricingUpdates") &&
      typeof programPricingHook.subscribeToPricingUpdates === "function"
    ) {
      unsubscribePricing = programPricingHook.subscribeToPricingUpdates(fetchQuota);
    }
    return () => {
      abort();
      if (typeof unsubscribePricing === "function") {
        unsubscribePricing();
      }
    };
  }, [fetchQuota, abort]);

  return {
    ...quota,
    refreshQuota: fetchQuota,
  };
};

export default usePostingQuota;
