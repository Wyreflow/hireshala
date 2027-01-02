import Subscription from "../models/subscription.model.js";
import ApiError from "../../../../utils/apiError.util.js";
import { escapeSearchTerm } from "../../../../utils/regex.util.js";
import { pickAllowedFields } from "../../../../utils/validation.util.js";

const ALLOWED_SUBSCRIPTION_UPDATE_FIELDS = [
  "userName",
  "userEmail",
  "userMobile",
  "planName",
  "planDuration",
  "price",
  "currency",
  "startDate",
  "expiryDate",
  "status",
  "assignedMentor",
  "goals",
  "college",
  "branch",
  "degree",
  "yearOfPassing",
];

const ALLOWED_SUBSCRIPTION_CREATE_FIELDS = [
  ...ALLOWED_SUBSCRIPTION_UPDATE_FIELDS,
  "userId",
  "nextSession",
];

export const getAllSubscriptionsService = async ({
  search,
  status,
  planName,
  page = 1,
  limit = 10,
}) => {
  const query = {};

  const escaped = escapeSearchTerm(search);
  if (escaped) {
    query.$or = [
      { userName: { $regex: escaped, $options: "i" } },
      { userEmail: { $regex: escaped, $options: "i" } },
      { userMobile: { $regex: escaped, $options: "i" } },
      { uniqueId: { $regex: escaped, $options: "i" } },
      { planName: { $regex: escaped, $options: "i" } },
    ];
  }

  if (status && status !== "All") {
    query.status = status.toUpperCase();
  }

  if (planName && planName !== "All") {
    query.planName = planName;
  }

  const skip = (Number(page) - 1) * Number(limit);

  const [subscriptions, totalRecords] = await Promise.all([
    Subscription.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit))
      .lean(),
    Subscription.countDocuments(query),
  ]);

  const totalPages = Math.ceil(totalRecords / Number(limit)) || 1;

  return {
    subscriptions,
    pagination: {
      currentPage: Number(page),
      limit: Number(limit),
      totalRecords,
      totalPages,
    },
  };
};

export const getSubscriptionByIdService = async (id) => {
  const subscription = await Subscription.findById(id).lean();
  if (!subscription) {
    throw new ApiError(404, "Subscription not found");
  }
  return subscription;
};

export const createSubscriptionService = async (data) => {
  const sanitized = pickAllowedFields(data, ALLOWED_SUBSCRIPTION_CREATE_FIELDS);
  if (!sanitized.expiryDate && sanitized.planDuration) {
    const now = new Date(sanitized.startDate || Date.now());
    if (sanitized.planDuration.includes("1 Year") || sanitized.planDuration.includes("12 Month")) {
      now.setFullYear(now.getFullYear() + 1);
    } else if (sanitized.planDuration.includes("6 Month")) {
      now.setMonth(now.getMonth() + 6);
    } else if (sanitized.planDuration.includes("3 Month")) {
      now.setMonth(now.getMonth() + 3);
    } else {
      now.setMonth(now.getMonth() + 1);
    }
    sanitized.expiryDate = now;
  } else if (!sanitized.expiryDate) {
    const now = new Date();
    now.setMonth(now.getMonth() + 1);
    sanitized.expiryDate = now;
  }

  return await Subscription.create(sanitized);
};

export const updateSubscriptionService = async (id, data) => {
  const sanitized = pickAllowedFields(data, ALLOWED_SUBSCRIPTION_UPDATE_FIELDS);

  const subscription = await Subscription.findByIdAndUpdate(
    id,
    { $set: sanitized },
    { new: true, runValidators: true }
  );

  if (!subscription) {
    throw new ApiError(404, "Subscription not found");
  }

  return subscription;
};

export const deleteSubscriptionService = async (id) => {
  const subscription = await Subscription.findByIdAndDelete(id);
  if (!subscription) {
    throw new ApiError(404, "Subscription not found");
  }
  return subscription;
};

export const getSubscriptionStatsService = async () => {
  const [total, active, expired, cancelled] = await Promise.all([
    Subscription.countDocuments(),
    Subscription.countDocuments({ status: "ACTIVE" }),
    Subscription.countDocuments({ status: "EXPIRED" }),
    Subscription.countDocuments({ status: "CANCELLED" }),
  ]);

  return {
    total,
    active,
    expired,
    cancelled,
  };
};
