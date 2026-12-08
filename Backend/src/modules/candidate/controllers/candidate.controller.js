import candidateService from "../services/candidate.service.js";

import ApiResponse from "../../../utils/apiResponse.util.js";

import asyncHandler from "../../../utils/asyncHandler.util.js";

// Signup Candidate
const signupCandidate = asyncHandler(async (req, res) => {
  const candidate = await candidateService.registerCandidate(req.body);

  return res.status(201).json(
    new ApiResponse(
      201,

      candidate,

      "Candidate registered successfully",
    ),
  );
});

// Get Profile
const getProfile = asyncHandler(async (req, res) => {
  const profile = await candidateService.getCandidateProfile(req.user.id);

  return res.status(200).json(
    new ApiResponse(
      200,

      profile,

      "Candidate profile fetched successfully",
    ),
  );
});

// Update Section
const updateSection = asyncHandler(async (req, res) => {
  const updatedProfile = await candidateService.updateCandidateSection(
    req.user.id,
    req.params.section,
    req.body,
  );

  return res.status(200).json(
    new ApiResponse(
      200,

      updatedProfile,

      "Candidate profile section updated successfully",
    ),
  );
});

// Get Resume
const getResume = asyncHandler(async (req, res) => {
  const profile = await candidateService.getCandidateProfile(req.user.id);
  const resume = profile?.resume || null;
  return res.status(200).json(
    new ApiResponse(
      200,
      resume,
      "Candidate resume fetched successfully",
    ),
  );
});

// Upload Resume
const updateResume = asyncHandler(async (req, res) => {
  const resumeUrl =
    req.file?.path ||
    req.file?.secure_url ||
    req.body?.resumeUrl ||
    req.body?.url ||
    req.body?.secureUrl ||
    req.body?.resumeLink ||
    (typeof req.body?.resume === "string" ? req.body.resume : req.body?.resume?.url);

  const updatedProfile = await candidateService.updateCandidateResume(
    req.user.id,
    resumeUrl,
  );

  return res.status(200).json(
    new ApiResponse(
      200,
      updatedProfile,
      "Resume link updated successfully",
    ),
  );
});

// Delete Resume
const deleteResume = asyncHandler(async (req, res) => {
  const updatedProfile = await candidateService.deleteCandidateResume(req.user.id);

  return res.status(200).json(
    new ApiResponse(
      200,
      updatedProfile,
      "Resume deleted successfully",
    ),
  );
});

// Dashboard
const getDashboard = asyncHandler(async (req, res) => {
  const dashboard = await candidateService.getCandidateDashboard(req.user.id);

  return res.status(200).json(
    new ApiResponse(
      200,
      dashboard,
      "Candidate dashboard fetched successfully",
    ),
  );
});

// Pincode Lookup
const lookupPincode = asyncHandler(async (req, res) => {
  const result = await candidateService.lookupPincode(req.params.pincode);

  return res.status(200).json(
    new ApiResponse(
      200,
      result,
      "Pincode lookup completed",
    ),
  );
});

export default {
  signupCandidate,
  getProfile,
  updateSection,
  getResume,
  updateResume,
  deleteResume,
  getDashboard,
  lookupPincode,
};
