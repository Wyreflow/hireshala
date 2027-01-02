import {
  createManagedHiringRequest,
  findManagedHiringRequests,
  findManagedHiringRequestById,
  updateManagedHiringRequestStatusById,
  deleteManagedHiringRequestById,
} from "../repositories/managed-hiring.repository.js";
import ApiError from "../../../utils/apiError.util.js";
import {
  ENQUIRY_TERMINAL_STATUSES,
  attachEnquiryResolution,
  isTerminalEnquiryStatus,
} from "../../../helpers/enquiryResolution.helper.js";

export const submitManagedHiringRequestService = async (data) => {
  const requestData = {
    company: {
      name: data.companyName,
      contactPersonName: data.contactPersonName,
      designation: data.designation,
      workEmail: data.workEmail,
      phone: data.phoneNumber,
      website: data.companyWebsite,
      address: data.companyAddress,
      country: data.country,
    },

    hiring: {
      jobRole: data.jobRole,
      hiringType: data.hiringType,
      hiringModel: data.hiringModel,
      candidateType: data.candidateType,
      numberOfOpenings: data.numberOfOpenings,
      jobLocation: data.jobLocation,
      experienceRequired: data.experienceRequired ?? "",
      salaryRange: data.salaryRange,
      expectedTimeline: data.expectedHiringTimeline,
      jobDetails: data.hiringRequirement,
    },

    status: "NEW",
  };

  return createManagedHiringRequest(requestData);
};

export const getManagedHiringRequestsService = async (query = {}) => {
  const result = await findManagedHiringRequests(query);
  return {
    ...result,
    enquiries: (result.enquiries || []).map((enquiry) =>
      attachEnquiryResolution(enquiry, ENQUIRY_TERMINAL_STATUSES.MANAGED_HIRING)
    ),
  };
};

export const getManagedHiringRequestByIdService = async (id) => {
  const enquiry = await findManagedHiringRequestById(id);

  if (!enquiry) {
    throw new ApiError(404, "Managed hiring enquiry not found.");
  }

  return attachEnquiryResolution(enquiry, ENQUIRY_TERMINAL_STATUSES.MANAGED_HIRING);
};

export const updateManagedHiringStatusService = async (id, status) => {
  const updated = await updateManagedHiringRequestStatusById(id, status);

  if (!updated) {
    throw new ApiError(404, "Managed hiring enquiry not found.");
  }

  return attachEnquiryResolution(updated, ENQUIRY_TERMINAL_STATUSES.MANAGED_HIRING);
};

export const deleteManagedHiringRequestService = async (id) => {
  const existing = await findManagedHiringRequestById(id);
  if (!existing) {
    throw new ApiError(404, "Managed hiring enquiry not found.");
  }
  if (!isTerminalEnquiryStatus(existing.status, ENQUIRY_TERMINAL_STATUSES.MANAGED_HIRING)) {
    throw new ApiError(400, "Only resolved enquiries can be deleted.");
  }
  return deleteManagedHiringRequestById(id);
};
