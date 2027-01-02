import asyncHandler from "../../../utils/asyncHandler.util.js";
import { 
   createCollegeEnquiryService ,
   getAllCollegeEnquiriesService,
   updateCollegeEnquiryService,
   deleteCollegeEnquiryService,
 } from "../services/collegeEnquiry.service.js";

export const createCollegeEnquiryController = asyncHandler(async (req, res) => {
  const enquiry = await createCollegeEnquiryService(req.validatedBody);
  res.status(201).json({
    success: true,
    message: "College enquiry submitted successfully.",
    data: { enquiryId: enquiry._id },
  });
});

export const getAllCollegeEnquiriesController = asyncHandler(
  async (req, res) => {
    const { sortBy, sortOrder } = req.query || {};
    const enquiries = await getAllCollegeEnquiriesService({
      sortBy,
      sortOrder,
    });

    res.status(200).json({
      success: true,
      message: "College enquiries fetched successfully.",
      data: {
        enquiries,
        total: enquiries.length,
      },
    });
  }
);

export const updateCollegeEnquiryController = asyncHandler(
  async (req,res)=>{
    const {id}=req.params;
    const enquiry = await updateCollegeEnquiryService(
      id,
      req.validatedBody
    );

    res.status(200).json({
      success: true,
      message: "College enquiry updated successfully.",
      data: {
        enquiry,
      },
    });
  }
);

export const deleteCollegeEnquiryController = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const deleted = await deleteCollegeEnquiryService(id);

  res.status(200).json({
    success: true,
    message: "College enquiry deleted permanently.",
    data: {
      enquiry: deleted,
    },
  });
});