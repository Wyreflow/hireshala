import ApiError from "../utils/apiError.util.js";
import asyncHandler from "../utils/asyncHandler.util.js";
import { findCandidateByUserId } from "../modules/candidate/repositories/candidate.repository.js";
import { calculateProfileCompletion } from "../modules/candidate/helper/profileCompletion.helper.js";

export const PROFILE_INCOMPLETE_MESSAGE =
  "Please complete your profile before proceeding with the purchase.";

/**
 * Ensures the authenticated candidate/student has completed 100% of all five
 * profile sections (personal, academics, experience, preferences, resume)
 * before creating a purchase record or payment order.
 */
export const requireCompletedCandidateProfile = asyncHandler(async (req, _res, next) => {
  if (!req.user?.id) {
    throw new ApiError(401, "Authorization token required", "ACCESS_TOKEN_MISSING");
  }

  const candidate = await findCandidateByUserId(req.user.id);
  if (!candidate) {
    throw new ApiError(
      404,
      "Candidate profile not found.",
      "CANDIDATE_PROFILE_NOT_FOUND",
    );
  }

  const completion = calculateProfileCompletion(candidate);
  if (completion.incomplete.length > 0) {
    throw new ApiError(
      403,
      PROFILE_INCOMPLETE_MESSAGE,
      "PROFILE_INCOMPLETE",
    );
  }

  next();
});

export default requireCompletedCandidateProfile;
