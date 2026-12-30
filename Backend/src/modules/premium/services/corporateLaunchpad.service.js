import candidateRepository from "../../candidate/repositories/candidate.repository.js";
import corporateLaunchpadRepository from "../repositories/corporateLaunchpad.repository.js";
import ApiError from "../../../utils/apiError.util.js";
import {
  updateEmail,
  findUserById,
} from "../../auth/repositories/auth.repository.js";
import { randomInt } from "node:crypto";
import { buildLaunchpadStatus } from "../utils/launchpadStatus.util.js";
import PricingModel, {
  PRICING_KEYS,
} from "../../admin/content-management/models/pricing-model.model.js";
import { resolveEffectiveProgramPricing } from "../../admin/content-management/helpers/program-pricing.util.js";

const getCorporateLaunchpadApplication = async (userId) => {
  const candidate =
    await candidateRepository.getProfile(userId);

  if (!candidate) {
    throw new ApiError(404, "Candidate profile not found.");
  }

  const user = await findUserById(userId);

  if (!user) {
    throw new ApiError(404, "User not found.");
  }

  const application =
    await corporateLaunchpadRepository.findByCandidateId(
      candidate._id,
    );

  return {
    personalInformation: {
      firstName: candidate.firstName ?? null,
      lastName: candidate.lastName ?? null,
      email: user.email ?? null,
      contactNumber:
        candidate.personal?.contactNumber ?? null,
      college:
        candidate.academics?.higherEducation?.collegeName ??
        null,
      graduationYear:
        candidate.academics?.higherEducation?.passingYear ??
        null,
      degree:
        candidate.academics?.higherEducation?.degree ?? null,
      preferredLocations:
        candidate.preferences?.preferredLocations ?? [],
      resume: candidate.resume ?? null,
    },

    careerPreferences:
      application?.careerPreferences ?? null,

    skillsExperience:
      application?.skillsExperience ?? null,

    declaration:
      application?.declaration ?? null,

    applicationId:
      application?.applicationId ?? null,

    applicationStatus:
      application?.applicationStatus ?? "DRAFT",

    reviewStatus:
      application?.reviewStatus ?? "UNDER_REVIEW",

    submittedAt:
      application?.submittedAt ?? null,
  };
};

const generateApplicationId = async () => {
  const year = new Date().getFullYear();

  let applicationId;
  let exists = true;

  while (exists) {
    const randomNumber = randomInt(100000, 1000000);

    applicationId =
      `HS-CLP-${year}-${randomNumber}`;

    const existingApplication =
      await corporateLaunchpadRepository.findByApplicationId(
        applicationId,
      );

    exists = !!existingApplication;
  }

  return applicationId;
};

const updateCorporateLaunchpadApplication = async (
  userId,
  action,
  data,
) => {
  const candidate =
    await candidateRepository.getProfile(userId);

  if (!candidate) {
    throw new ApiError(
      404,
      "Candidate profile not found.",
    );
  }

  if (!["SAVE_DRAFT", "SUBMIT"].includes(action)) {
    throw new ApiError(
      400,
      "Invalid action. Use SAVE_DRAFT or SUBMIT.",
    );
  }

  const existingApplication =
    await corporateLaunchpadRepository.findByCandidateId(
      candidate._id,
    );

  // Prevent any modification after submission
  if (
    existingApplication?.applicationStatus === "SUBMITTED"
  ) {
    throw new ApiError(
      400,
      "Application has already been submitted.",
    );
  }

  // --------------------------------------------------
  // SAVE DRAFT
  // --------------------------------------------------

  if (action === "SAVE_DRAFT") {
    const updateData = {
      ...data,
      applicationStatus: "DRAFT",
    };

    if (data.declaration) {
      updateData.declaration = {
        ...data.declaration,
        acceptedAt: new Date(),
      };
    }

    return corporateLaunchpadRepository.updateApplication(
      candidate._id,
      updateData,
    );
  }

  // --------------------------------------------------
  // SUBMIT
  // --------------------------------------------------

  // Merge request data with existing draft.
  // This allows the frontend to simply send:
  //
  // {
  //   "action": "SUBMIT"
  // }
  //
  // after saving all three sections.

  const applicationData = {
    careerPreferences:
      data.careerPreferences ??
      existingApplication?.careerPreferences,

    skillsExperience:
      data.skillsExperience ??
      existingApplication?.skillsExperience,

    declaration:
      data.declaration ??
      existingApplication?.declaration,
  };

  const {
    careerPreferences,
    skillsExperience,
    declaration,
  } = applicationData;

  // --------------------------------------------------
  // CAREER PREFERENCES
  // --------------------------------------------------

  if (!careerPreferences) {
    throw new ApiError(
      400,
      "Please complete your career preferences.",
    );
  }

  const {
    preferredCareerDomain,
    preferredJobRole,
    preferredWorkLocation,
    availabilityToJoin,
  } = careerPreferences;

  if (
    !preferredCareerDomain ||
    !preferredJobRole ||
    !preferredWorkLocation ||
    !availabilityToJoin
  ) {
    throw new ApiError(
      400,
      "Please complete all career preference fields.",
    );
  }

  // --------------------------------------------------
  // SKILLS & EXPERIENCE
  // --------------------------------------------------

  if (!skillsExperience) {
    throw new ApiError(
      400,
      "Please complete your skills and experience.",
    );
  }

  if (
    !skillsExperience.technicalSkills ||
    skillsExperience.technicalSkills.length === 0
  ) {
    throw new ApiError(
      400,
      "Please add at least one technical skill.",
    );
  }

  // --------------------------------------------------
  // DECLARATION
  // --------------------------------------------------

  if (!declaration) {
    throw new ApiError(
      400,
      "Please complete the declaration.",
    );
  }

  const {
    informationAccurate,
    agreeToTermsAndConditions,
    consentToPrivacyPolicy,
    acknowledgeProgramPolicy,
  } = declaration;

  if (
    !informationAccurate ||
    !agreeToTermsAndConditions ||
    !consentToPrivacyPolicy ||
    !acknowledgeProgramPolicy
  ) {
    throw new ApiError(
      400,
      "Please accept all declarations before submitting.",
    );
  }

  // --------------------------------------------------
  // GENERATE APPLICATION ID
  // --------------------------------------------------

  const applicationId =
    await generateApplicationId();

  // --------------------------------------------------
  // SUBMIT APPLICATION
  // --------------------------------------------------

  const submittedApplication =
    await corporateLaunchpadRepository.updateApplication(
      candidate._id,
      {
        ...applicationData,
        applicationId,
        applicationStatus: "SUBMITTED",
        reviewStatus: "UNDER_REVIEW",
        submittedAt: new Date(),
        declaration: {
          ...declaration,
          acceptedAt:
            declaration.acceptedAt ?? new Date(),
        },
      },
    );

  if (!submittedApplication) {
    throw new ApiError(
      400,
      "Application could not be submitted.",
    );
  }

  return submittedApplication;
};

// --------------------------------------------------
// UPDATE PERSONAL INFORMATION
// --------------------------------------------------

const updatePersonalInformation = async (
  userId,
  data,
) => {
  const candidate =
    await candidateRepository.updatePremiumPersonalInformation(
      userId,
      data,
    );

  if (!candidate) {
    throw new ApiError(
      404,
      "Candidate profile not found.",
    );
  }

  let user;

  if (data.email !== undefined) {
    user = await updateEmail(
      userId,
      data.email,
    );
  }

  return {
    firstName: candidate.firstName,
    lastName: candidate.lastName,
    email: user?.email ?? data.email ?? null,
    contactNumber:
      candidate.personal?.contactNumber ?? null,
    college:
      candidate.academics?.higherEducation
        ?.collegeName ?? null,
  };
};

const getCorporateLaunchpadStatus = async (userId) => {
  const candidate = await candidateRepository.getProfile(userId);

  if (!candidate) {
    throw new ApiError(404, "Candidate profile not found.");
  }

  // Loaded here, not at the top of the file, so that importing this service does not
  // load the payment modules early; test files that configure Razorpay before their
  // own imports break when those modules are loaded first.
  const [
    { default: paymentRepository },
    { PAYMENT_MODULES },
    { default: LaunchpadEnrollment, resolveLaunchpadCommitmentDays },
  ] = await Promise.all([
    import("../../payment/repositories/payment.repository.js"),
    import("../../payment/models/payment.model.js"),
    import("../../admin/enrollment-management/models/launchpad-enrollment.model.js"),
  ]);

  const [application, enrollment, payment, pricing] = await Promise.all([
    corporateLaunchpadRepository.findByCandidateId(candidate._id),
    LaunchpadEnrollment.findOne({ candidateId: candidate._id }).lean(),
    paymentRepository.findSuccessfulPayment({
      userId,
      moduleType: PAYMENT_MODULES.CORPORATE_LAUNCHPAD,
      referenceId: candidate._id,
    }),
    PricingModel.findOne({ key: PRICING_KEYS.CAREER_LAUNCHPAD })
      .select("price discountedPrice discountDurationDays discountExpiresAt currency deploymentCommitment")
      .lean(),
  ]);

  return buildLaunchpadStatus({
    payment,
    application,
    enrollment,
    publishedProgramFee: pricing?.price,
    currentProgramFee: resolveEffectiveProgramPricing(pricing)?.effectivePrice,
    currentProgramCurrency: pricing?.currency || "INR",
    deploymentCommitmentDays: resolveLaunchpadCommitmentDays(pricing),
  });
};

export default {
  getCorporateLaunchpadApplication,
  getCorporateLaunchpadStatus,
  updateCorporateLaunchpadApplication,
  updatePersonalInformation,
};