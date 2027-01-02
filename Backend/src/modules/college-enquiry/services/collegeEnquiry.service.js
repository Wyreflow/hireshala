import { 
   createCollegeEnquiry ,
   findAllCollegeEnquiries, 
   findCollegeEnquiryById,
   updateCollegeEnquiry,
   deleteCollegeEnquiryById,
 } from "../repositories/collegeEnquiry.repository.js";
import ApiError from "../../../utils/apiError.util.js";
import {
  ENQUIRY_TERMINAL_STATUSES,
  attachEnquiryResolution,
  isTerminalEnquiryStatus,
} from "../../../helpers/enquiryResolution.helper.js";

export const createCollegeEnquiryService = async (data) => {
  return await createCollegeEnquiry(data);
};

export const getAllCollegeEnquiriesService = async (query = {}) => {
  const enquiries = await findAllCollegeEnquiries(query);
  return enquiries.map((enquiry) =>
    attachEnquiryResolution(enquiry, ENQUIRY_TERMINAL_STATUSES.COLLEGE_ENQUIRY)
  );
};

export const updateCollegeEnquiryService = async (id, data) => {
  const enquiry = await updateCollegeEnquiry(id, data);

  if (!enquiry) {
    throw new ApiError(404, "College enquiry not found");
  }

  return attachEnquiryResolution(enquiry, ENQUIRY_TERMINAL_STATUSES.COLLEGE_ENQUIRY);
};

export const deleteCollegeEnquiryService = async (id) => {
  const existing = await findCollegeEnquiryById(id);
  if (!existing) {
    throw new ApiError(404, "College enquiry not found");
  }
  if (!isTerminalEnquiryStatus(existing.status, ENQUIRY_TERMINAL_STATUSES.COLLEGE_ENQUIRY)) {
    throw new ApiError(400, "Only resolved enquiries can be deleted.");
  }
  return await deleteCollegeEnquiryById(id);
};
