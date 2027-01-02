
import PricingModel, {
  PRICING_KEYS,
} from "../../admin/content-management/models/pricing-model.model.js";
import { formatPublicProgramPricing } from "../../admin/content-management/helpers/program-pricing.util.js";

import ApiResponse from "../../../utils/apiResponse.util.js";
import asyncHandler from "../../../utils/asyncHandler.util.js";
import {
  CACHE_KEYS,
  CACHE_TTLS,
  getOrLoadCached,
} from "../../../utils/responseCache.util.js";

const loadPublicProgramPricing = async () => {
  const programs = await PricingModel.find()
    .select(
      "key name description price discountedPrice discountDurationDays discountExpiresAt currency selectionTimeline programDuration registrationCharge candidateWaitlist deploymentCommitment features isActive couponCelebrationEnabled disabledDescription reapplyCooldownValue reapplyCooldownUnit jobPostsPerMonth applicationsPerJob postLiveDuration visibilityDuration applicationCapacity plans candidateType profiles"
    )
    .lean();

  const programOrder = {
    [PRICING_KEYS.INTERNSHIP_PROGRAM]: 1,
    [PRICING_KEYS.CAREER_LAUNCHPAD]: 2,
    [PRICING_KEYS.CAREER_GUIDANCE]: 3,
    [PRICING_KEYS.PREMIUM_OPPORTUNITY]: 4,
    [PRICING_KEYS.FREE_JOB_POST]: 5,
    [PRICING_KEYS.PAID_JOB_POST]: 6,
    [PRICING_KEYS.JOB_POSTING]: 7,
    [PRICING_KEYS.ADMIN_NOTICE_BOARD]: 8,
    [PRICING_KEYS.TOP_ANNOUNCEMENT_STRIP]: 9,
  };

  // Students only see profiles the admin has left active.
  programs.forEach((program) => {
    if (Array.isArray(program.profiles)) {
      program.profiles = program.profiles.filter((profile) => profile.isActive !== false);
    }
  });

  programs.sort(
    (a, b) => (programOrder[a.key] || 99) - (programOrder[b.key] || 99)
  );

  return programs;
};

export const getProgramPricingController = asyncHandler(
  async (req, res) => {
    const cachedPrograms = await getOrLoadCached(
      CACHE_KEYS.PROGRAM_PRICING_PUBLIC,
      loadPublicProgramPricing,
      { ttlSeconds: CACHE_TTLS.PROGRAM_PRICING_SECONDS }
    );
    // Resolve active/expired discounts at request time so expired offers revert
    // immediately even when the base record comes from Redis cache.
    const now = new Date();
    const programs = Array.isArray(cachedPrograms)
      ? cachedPrograms.map((program) => formatPublicProgramPricing(program, now))
      : cachedPrograms;

    // Prices are edited by the admin at any time. Never let a browser or a proxy
    // keep an old copy, or students would keep seeing the previous price.
    res.set("Cache-Control", "no-store");

    return res.status(200).json(
      new ApiResponse(
        200,
        programs,
        "Program pricing fetched successfully."
      )
    );
  }
);

export default {
  getProgramPricingController,
};
