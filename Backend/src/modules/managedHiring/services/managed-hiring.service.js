import {
  createManagedHiringRequest,
  findManagedHiringRequests,
  findManagedHiringRequestById,
  updateManagedHiringRequestStatusById,
} from "../repositories/managed-hiring.repository.js";
import ApiError from "../../../utils/apiError.util.js";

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
  return findManagedHiringRequests(query);
};

export const getManagedHiringRequestByIdService = async (id) => {
  const enquiry = await findManagedHiringRequestById(id);

  if (!enquiry) {
    throw new ApiError(404, "Managed hiring enquiry not found.");
  }

  return enquiry;
};

export const updateManagedHiringStatusService = async (id, status) => {
  const updated = await updateManagedHiringRequestStatusById(id, status);

  if (!updated) {
    throw new ApiError(404, "Managed hiring enquiry not found.");
  }

  return updated;
};
