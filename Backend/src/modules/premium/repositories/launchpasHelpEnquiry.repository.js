import LaunchpadHelpEnquiry from "../models/launchpadHelpEnquiry.model.js";

export const createHelpEnquiry = async (enquiryData) => {
  return await LaunchpadHelpEnquiry.create(enquiryData);
};

export const findHelpEnquiryById = async (enquiryId) => {
  return await LaunchpadHelpEnquiry.findById(enquiryId);
};

export const findActiveHelpEnquiry = async ({ userId, email, mobileNumber }) => {
  const identityMatches = [];
  if (userId) identityMatches.push({ userId });
  if (email) identityMatches.push({ email });
  if (mobileNumber) identityMatches.push({ mobileNumber });

  if (identityMatches.length === 0) return null;

  return await LaunchpadHelpEnquiry.findOne({
    status: { $in: ["NEW", "IN_PROGRESS"] },
    $or: identityMatches,
  })
    .sort({ createdAt: -1 })
    .lean();
};
