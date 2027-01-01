import ManagedHiringRequest from "../models/managed-hiring.model.js";
import {
  ENQUIRY_TERMINAL_STATUSES,
  resolveStatusTransition,
  normalizeEnquirySort,
  buildPendingDaysSortPipeline,
} from "../../../helpers/enquiryResolution.helper.js";

const escapeRegex = (string = "") => string.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, String.raw`\$&`);

export const createManagedHiringRequest = async (requestData) => {
  return ManagedHiringRequest.create(requestData);
};

export const findManagedHiringRequests = async ({
  search,
  status,
  page = 1,
  limit = 10,
  sortBy,
  sortOrder,
}) => {
  const query = {};

  if (search) {
    const escaped = escapeRegex(search.trim());
    query.$or = [
      { "company.name": { $regex: escaped, $options: "i" } },
      { "company.contactPersonName": { $regex: escaped, $options: "i" } },
      { "company.workEmail": { $regex: escaped, $options: "i" } },
      { "company.phone": { $regex: escaped, $options: "i" } },
      { "hiring.jobRole": { $regex: escaped, $options: "i" } },
    ];
  }

  if (status) {
    query.status = status;
  }

  const parsedPage = Number(page);
  const parsedLimit = Number(limit);
  const skip = (parsedPage - 1) * parsedLimit;

  const { isPendingDaysSort, sortOrder: normalizedSortOrder } = normalizeEnquirySort({
    sortBy,
    sortOrder,
  });

  const enquiriesQuery = isPendingDaysSort
    ? ManagedHiringRequest.aggregate(
        buildPendingDaysSortPipeline(query, {
          sortOrder: normalizedSortOrder,
          skip,
          limit: parsedLimit,
          terminalStatuses: ENQUIRY_TERMINAL_STATUSES.MANAGED_HIRING,
        })
      )
    : ManagedHiringRequest.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parsedLimit)
        .lean();

  const [enquiries, totalRecords] = await Promise.all([
    enquiriesQuery,
    ManagedHiringRequest.countDocuments(query),
  ]);

  return {
    enquiries,
    pagination: {
      currentPage: parsedPage,
      limit: parsedLimit,
      totalRecords,
      totalPages: Math.ceil(totalRecords / parsedLimit) || 1,
    },
  };
};

export const findManagedHiringRequestById = async (id) => {
  return ManagedHiringRequest.findById(id).lean();
};

export const updateManagedHiringRequestStatusById = async (id, status) => {
  const existing = await ManagedHiringRequest.findById(id)
    .select("status resolvedAt updatedAt createdAt")
    .lean();

  if (!existing) {
    return null;
  }

  return ManagedHiringRequest.findByIdAndUpdate(
    id,
    {
      $set: {
        status,
        ...resolveStatusTransition(
          existing,
          status,
          ENQUIRY_TERMINAL_STATUSES.MANAGED_HIRING
        ),
      },
    },
    { returnDocument: "after", runValidators: true },
  ).lean();
};

export const deleteManagedHiringRequestById = async (id) => {
  return ManagedHiringRequest.findByIdAndDelete(id).lean();
};
