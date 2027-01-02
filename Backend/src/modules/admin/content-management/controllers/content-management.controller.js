import Banner from "../models/banner.model.js";
import PlatformCommunication, { COMMUNICATION_TYPES } from "../models/platform-communication.model.js";
import PricingModel, { PRICING_KEYS } from "../models/pricing-model.model.js";
import { DAY_MS } from "../helpers/program-pricing.util.js";
import { seedPricingModels } from "../helpers/seed-pricing.helper.js";
import ApiResponse from "../../../../utils/apiResponse.util.js";
import ApiError from "../../../../utils/apiError.util.js";
import asyncHandler from "../../../../utils/asyncHandler.util.js";
import { invalidatePricingCache } from "../../../../utils/responseCache.util.js";

/* =========================================================================
   STATISTICS
   ========================================================================= */

export const getStatsController = asyncHandler(async (req, res) => {
  const [bannersCount, notificationsCount, announcementsCount, pricingModelsCount] = await Promise.all([
    Banner.countDocuments(),
    PlatformCommunication.countDocuments({ type: COMMUNICATION_TYPES.NOTIFICATION }),
    PlatformCommunication.countDocuments({ type: COMMUNICATION_TYPES.ANNOUNCEMENT }),
    PricingModel.countDocuments(),
  ]);

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        bannersCount,
        notificationsCount,
        announcementsCount,
        pricingModelsCount,
      },
      "Content management stats fetched successfully."
    )
  );
});

/* =========================================================================
   BANNERS
   ========================================================================= */

export const getAllBannersController = asyncHandler(async (req, res) => {
  const { page, limit, portal } = req.validatedQuery;
  const filter = {};
  if (portal) {
    filter.portal = portal;
  }

  const skip = (page - 1) * limit;
  const [banners, total] = await Promise.all([
    Banner.find(filter).sort({ order: 1, createdAt: -1 }).skip(skip).limit(limit),
    Banner.countDocuments(filter),
  ]);

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        banners,
        pagination: {
          total,
          page,
          limit,
          pages: Math.ceil(total / limit),
        },
      },
      "Banners fetched successfully."
    )
  );
});

export const getBannerByIdController = asyncHandler(async (req, res) => {
  const { bannerId } = req.validatedParams;
  const banner = await Banner.findById(bannerId);

  if (!banner) {
    throw new ApiError(404, "Banner not found");
  }

  return res.status(200).json(
    new ApiResponse(200, banner, "Banner details fetched successfully.")
  );
});

export const createBannerController = asyncHandler(async (req, res) => {
  const newBanner = await Banner.create(req.validatedBody);

  return res.status(201).json(
    new ApiResponse(201, newBanner, "Banner created successfully.")
  );
});

export const updateBannerController = asyncHandler(async (req, res) => {
  const { bannerId } = req.validatedParams;
  const updatedBanner = await Banner.findByIdAndUpdate(
    bannerId,
    { $set: req.validatedBody },
    { new: true, runValidators: true }
  );

  if (!updatedBanner) {
    throw new ApiError(404, "Banner not found");
  }

  return res.status(200).json(
    new ApiResponse(200, updatedBanner, "Banner updated successfully.")
  );
});

export const deleteBannerController = asyncHandler(async (req, res) => {
  const { bannerId } = req.validatedParams;
  const deletedBanner = await Banner.findByIdAndDelete(bannerId);

  if (!deletedBanner) {
    throw new ApiError(404, "Banner not found");
  }

  return res.status(200).json(
    new ApiResponse(200, null, "Banner deleted successfully.")
  );
});

/* =========================================================================
   PLATFORM COMMUNICATIONS
   ========================================================================= */

export const getAllCommunicationsController = asyncHandler(async (req, res) => {
  const { page, limit, type, status } = req.validatedQuery;
  const filter = {};
  if (type) filter.type = type;
  if (status) filter.status = status;

  const skip = (page - 1) * limit;
  const [communications, total] = await Promise.all([
    PlatformCommunication.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    PlatformCommunication.countDocuments(filter),
  ]);

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        communications,
        pagination: {
          total,
          page,
          limit,
          pages: Math.ceil(total / limit),
        },
      },
      "Platform communications fetched successfully."
    )
  );
});

export const getCommunicationByIdController = asyncHandler(async (req, res) => {
  const { commId } = req.validatedParams;
  const communication = await PlatformCommunication.findById(commId);

  if (!communication) {
    throw new ApiError(404, "Platform communication not found");
  }

  return res.status(200).json(
    new ApiResponse(200, communication, "Platform communication details fetched successfully.")
  );
});

export const createCommunicationController = asyncHandler(async (req, res) => {
  const payload = {
    ...req.validatedBody,
    createdBy: req.user ? req.user.id : undefined,
  };
  const newComm = await PlatformCommunication.create(payload);

  return res.status(201).json(
    new ApiResponse(201, newComm, "Platform communication created successfully.")
  );
});

export const updateCommunicationController = asyncHandler(async (req, res) => {
  const { commId } = req.validatedParams;
  const updatedComm = await PlatformCommunication.findByIdAndUpdate(
    commId,
    { $set: req.validatedBody },
    { new: true, runValidators: true }
  );

  if (!updatedComm) {
    throw new ApiError(404, "Platform communication not found");
  }

  return res.status(200).json(
    new ApiResponse(200, updatedComm, "Platform communication updated successfully.")
  );
});

export const deleteCommunicationController = asyncHandler(async (req, res) => {
  const { commId } = req.validatedParams;
  const deletedComm = await PlatformCommunication.findByIdAndDelete(commId);

  if (!deletedComm) {
    throw new ApiError(404, "Platform communication not found");
  }

  return res.status(200).json(
    new ApiResponse(200, null, "Platform communication deleted successfully.")
  );
});

/* =========================================================================
   PRICING MODELS
   ========================================================================= */

export const getAllPricingModelsController = asyncHandler(async (req, res) => {
  let pricingModels = await PricingModel.find().sort({ createdAt: 1 }).lean();

  if (
    !pricingModels.some((model) => model.key === PRICING_KEYS.ADMIN_NOTICE_BOARD) ||
    !pricingModels.some((model) => model.key === PRICING_KEYS.TOP_ANNOUNCEMENT_STRIP)
  ) {
    await seedPricingModels();
    pricingModels = await PricingModel.find().sort({ createdAt: 1 }).lean();
  }

  return res.status(200).json(
    new ApiResponse(200, pricingModels, "Pricing models fetched successfully.")
  );
});

export const getPricingModelByIdController = asyncHandler(async (req, res) => {
  const { pricingId } = req.validatedParams || req.params;
  const pricingModel = await PricingModel.findById(pricingId).lean();

  if (!pricingModel) {
    throw new ApiError(404, "Pricing model not found");
  }

  return res.status(200).json(
    new ApiResponse(200, pricingModel, "Pricing model details fetched successfully.")
  );
});

export const createPricingModelController = asyncHandler(async (req, res) => {
  const newPricingModel = await PricingModel.create(req.validatedBody);
  await invalidatePricingCache();

  return res.status(201).json(
    new ApiResponse(201, newPricingModel, "Pricing model created successfully.")
  );
});

const applyDiscountChanges = (changes, existing, nowMs = Date.now()) => {
  const touchesDiscountOrPrice =
    changes.price !== undefined ||
    changes.discountedPrice !== undefined ||
    changes.discountDurationDays !== undefined ||
    changes.registrationCharge !== undefined;
  if (!touchesDiscountOrPrice) return;

  const nextPrice =
    changes.price !== undefined ? changes.price : existing?.price;
  const nextDiscounted =
    changes.discountedPrice !== undefined
      ? changes.discountedPrice
      : existing?.discountedPrice ?? null;
  const nextDuration =
    changes.discountDurationDays !== undefined
      ? changes.discountDurationDays
      : existing?.discountDurationDays ?? null;
  const nextRegistrationCharge =
    changes.registrationCharge !== undefined
      ? changes.registrationCharge
      : existing?.registrationCharge ?? 0;

  if (nextDiscounted === null || nextDiscounted === undefined) {
    if (nextDuration !== null && nextDuration !== undefined) {
      throw new ApiError(
        400,
        "Enter a discounted amount before setting discount duration."
      );
    }
    changes.discountedPrice = null;
    changes.discountDurationDays = null;
    changes.discountExpiresAt = null;
    return;
  }

  if (nextDiscounted <= 0) {
    throw new ApiError(400, "Discounted amount must be greater than zero.");
  }

  if (
    nextPrice !== null &&
    nextPrice !== undefined &&
    nextDiscounted >= nextPrice
  ) {
    throw new ApiError(
      400,
      "Discounted amount must be less than actual amount."
    );
  }

  if (
    Number.isFinite(Number(nextRegistrationCharge)) &&
    Number(nextRegistrationCharge) > nextDiscounted
  ) {
    throw new ApiError(
      400,
      "Registration charge cannot exceed discounted total amount."
    );
  }

  if (nextDuration === null || nextDuration === undefined) {
    changes.discountDurationDays = null;
    changes.discountExpiresAt = null;
    return;
  }

  const discountPriceChanged =
    changes.discountedPrice !== undefined &&
    changes.discountedPrice !== existing?.discountedPrice;
  const durationChanged =
    changes.discountDurationDays !== undefined &&
    changes.discountDurationDays !== existing?.discountDurationDays;
  const existingExpiryMs = existing?.discountExpiresAt
    ? new Date(existing.discountExpiresAt).getTime()
    : null;
  const wasExpired =
    existingExpiryMs !== null &&
    !Number.isNaN(existingExpiryMs) &&
    existingExpiryMs <= nowMs;

  if (discountPriceChanged || durationChanged || wasExpired || !existingExpiryMs) {
    changes.discountExpiresAt = new Date(nowMs + nextDuration * DAY_MS);
  }
};

export const updatePricingModelController = asyncHandler(async (req, res) => {
  const { pricingId } = req.validatedParams;
  const changes = { ...req.validatedBody };

  const needsExisting =
    changes.profiles !== undefined ||
    changes.price !== undefined ||
    changes.discountedPrice !== undefined ||
    changes.discountDurationDays !== undefined ||
    changes.registrationCharge !== undefined;

  if (needsExisting) {
    const existing = await PricingModel.findById(pricingId)
      .select("key price discountedPrice discountDurationDays discountExpiresAt registrationCharge")
      .lean();
    if (!existing) {
      throw new ApiError(404, "Pricing model not found");
    }

    // Internship and Launchpad profiles are managed on their own pages; a pricing save never rewrites them.
    if (changes.profiles !== undefined) {
      const profileKeys = [PRICING_KEYS.INTERNSHIP_PROGRAM, PRICING_KEYS.CAREER_LAUNCHPAD];
      if (profileKeys.includes(existing.key)) delete changes.profiles;
    }

    applyDiscountChanges(changes, existing);
  }

  const updatedPricing = await PricingModel.findByIdAndUpdate(
    pricingId,
    { $set: changes },
    { new: true, runValidators: true }
  );

  if (!updatedPricing) {
    throw new ApiError(404, "Pricing model not found");
  }

  await invalidatePricingCache();

  return res.status(200).json(
    new ApiResponse(200, updatedPricing, "Pricing model updated successfully.")
  );
});
