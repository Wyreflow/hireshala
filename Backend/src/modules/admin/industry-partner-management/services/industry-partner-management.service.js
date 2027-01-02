import IndustryPartner from "../models/industry-partner.model.js";
import ApiError from "../../../../utils/apiError.util.js";
import { escapeSearchTerm } from "../../../../utils/regex.util.js";
import { pickAllowedFields } from "../../../../utils/validation.util.js";

const ALLOWED_PARTNER_FIELDS = [
  "name",
  "website",
  "logo",
  "industry",
  "companyType",
  "location",
  "visible",
  "category",
];

export const getAllPartnersService = async ({
  search,
  visible,
  category,
  page = 1,
  limit = 20,
}) => {
  const query = {};

  const escaped = escapeSearchTerm(search);
  if (escaped) {
    query.$or = [
      { name: { $regex: escaped, $options: "i" } },
      { website: { $regex: escaped, $options: "i" } },
      { industry: { $regex: escaped, $options: "i" } },
    ];
  }

  if (visible !== undefined && visible !== "all" && visible !== "") {
    query.visible = visible === "true" || visible === true;
  }

  if (category && category !== "all") {
    query.category = category.toUpperCase();
  }

  const skip = (Number(page) - 1) * Number(limit);

  const [partners, totalRecords] = await Promise.all([
    IndustryPartner.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit))
      .lean(),
    IndustryPartner.countDocuments(query),
  ]);

  const totalPages = Math.ceil(totalRecords / Number(limit)) || 1;

  return {
    partners,
    pagination: {
      currentPage: Number(page),
      limit: Number(limit),
      totalRecords,
      totalPages,
    },
  };
};

export const getPartnerByIdService = async (id) => {
  const partner = await IndustryPartner.findById(id).lean();
  if (!partner) {
    throw new ApiError(404, "Partner company not found");
  }
  return partner;
};

export const createPartnerService = async (data) => {
  const sanitized = pickAllowedFields(data, ALLOWED_PARTNER_FIELDS);
  if (!sanitized.name || !String(sanitized.name).trim()) {
    throw new ApiError(400, "Partner company name is required");
  }
  return await IndustryPartner.create(sanitized);
};

export const updatePartnerService = async (id, data) => {
  const sanitized = pickAllowedFields(data, ALLOWED_PARTNER_FIELDS);

  const partner = await IndustryPartner.findByIdAndUpdate(
    id,
    { $set: sanitized },
    { new: true, runValidators: true }
  );

  if (!partner) {
    throw new ApiError(404, "Partner company not found");
  }

  return partner;
};

export const toggleVisibilityService = async (id) => {
  const partner = await IndustryPartner.findById(id);
  if (!partner) {
    throw new ApiError(404, "Partner company not found");
  }

  partner.visible = !partner.visible;
  await partner.save();

  return partner;
};

export const deletePartnerService = async (id) => {
  const partner = await IndustryPartner.findByIdAndDelete(id);
  if (!partner) {
    throw new ApiError(404, "Partner company not found");
  }
  return partner;
};

export const getPartnerStatsService = async () => {
  const [total, visible, hidden] = await Promise.all([
    IndustryPartner.countDocuments(),
    IndustryPartner.countDocuments({ visible: true }),
    IndustryPartner.countDocuments({ visible: false }),
  ]);

  return {
    total,
    visible,
    hidden,
  };
};
