import CollegeEnquiry from "../models/collegeEnquiry.model.js";
import {
  ENQUIRY_TERMINAL_STATUSES,
  resolveStatusTransition,
  normalizeEnquirySort,
  buildPendingDaysSortPipeline,
} from "../../../helpers/enquiryResolution.helper.js";

export const createCollegeEnquiry = async (data) => {
  const enquiry = await CollegeEnquiry.create(data);

  return enquiry;
};


export const findAllCollegeEnquiries = async ({ sortBy, sortOrder } = {}) => {
  const { isPendingDaysSort, sortOrder: normalizedSortOrder } = normalizeEnquirySort({
    sortBy,
    sortOrder,
  });

  if (isPendingDaysSort) {
    return CollegeEnquiry.aggregate(
      buildPendingDaysSortPipeline(
        {},
        {
          sortOrder: normalizedSortOrder,
          terminalStatuses: ENQUIRY_TERMINAL_STATUSES.COLLEGE_ENQUIRY,
        }
      )
    );
  }

  return await CollegeEnquiry.find()
    .sort({ createdAt: -1 })
    .lean();
};

export const updateCollegeEnquiry = async (id, data) => {
  const existing = await CollegeEnquiry.findById(id)
    .select("status resolvedAt updatedAt createdAt")
    .lean();

  if (!existing) {
    return null;
  }

  const transitionFields =
    data?.status !== undefined
      ? resolveStatusTransition(
          existing,
          data.status,
          ENQUIRY_TERMINAL_STATUSES.COLLEGE_ENQUIRY
        )
      : {};

  return await CollegeEnquiry.findByIdAndUpdate(
    id,
    { $set: { ...data, ...transitionFields } },
    {
      returnDocument: "after",
      runValidators: true,
    }
  ).lean();
};

export const findCollegeEnquiryById = async (id) => {
  return await CollegeEnquiry.findById(id).lean();
};

export const deleteCollegeEnquiryById = async (id) => {
  return await CollegeEnquiry.findByIdAndDelete(id).lean();
};
