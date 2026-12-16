import premiumRepository from "../repositories/premium.repository.js";
import candidateRepository from "../../candidate/repositories/candidate.repository.js";
import {findUserById} from "../../auth/repositories/auth.repository.js";
import ApiError from "../../../utils/apiError.util.js";
import paymentRepository from "../../payment/repositories/payment.repository.js";
import { PAYMENT_MODULES } from "../../payment/models/payment.model.js";
import { ensureEnrollmentAtomic } from "./internshipProgramPayment.service.js";
import logger from "../../../config/logger.config.js";
import enrollmentEmailService from "../../../services/enrollment-email.service.js";

const buildInternshipEnrollmentId = (userId, date = new Date()) => {
  const parsedDate =
    date instanceof Date ? date : date ? new Date(date) : new Date();
  const year =
    parsedDate instanceof Date && !Number.isNaN(parsedDate.getTime())
      ? parsedDate.getFullYear()
      : new Date().getFullYear();
  const suffix = String(userId || "").slice(-6).toUpperCase();
  return `HS-INT-${year}-${suffix || "000000"}`;
};

/* -------------------------------------------------------------------------- */
/*                         GET PREMIUM APPLICATION                            */
/* -------------------------------------------------------------------------- */

const getPremiumApplication = async (userId) => {
  const candidate = await candidateRepository.getProfile(userId);

  if (!candidate) {
    throw new ApiError(404, "Candidate not found.");
  }
  const user = await findUserById(userId);

  if (!user) {
    throw new ApiError(404, "User not found.");
  }

  const premiumApplication =
    await premiumRepository.findByCandidateId(candidate._id);

  const hasDraft =
    premiumApplication?.applicationStatus === "DRAFT";

  return {
    personalInformation: {
      firstName: candidate.firstName ?? null,
      lastName: candidate.lastName ?? null,
      email: user.email ?? null,
      contactNumber: candidate.personal?.contactNumber ?? null,
      college:
        candidate.academics?.higherEducation?.collegeName ?? null,
      graduationYear:
        candidate.academics?.higherEducation?.passingYear ?? null,
      degree:
        candidate.academics?.higherEducation?.degree ?? null,
      preferredLocation:
        candidate.preferences?.preferredLocations ?? [],
      resume: candidate.resume ?? null,
    },

    hasDraft,

    application: premiumApplication ?? null,
  };
};

/* -------------------------------------------------------------------------- */
/*                       CREATE / UPDATE APPLICATION                          */
/* -------------------------------------------------------------------------- */
const updatePremiumApplication = async (userId, action, data) => {
  const candidate = await candidateRepository.getProfile(userId);

  if (!candidate) {
    throw new ApiError(404, "Candidate not found.");
  }

  if (!["SAVE_DRAFT", "SUBMIT"].includes(action)) {
    throw new ApiError(
      400,
      "Invalid action. Use SAVE_DRAFT or SUBMIT.",
    );
  }

  const existingApplication =
    await premiumRepository.findByCandidateId(candidate._id);

  if (existingApplication?.applicationStatus === "SUBMITTED") {
    throw new ApiError(
      400,
      "Application has already been submitted.",
    );
  }

  /* ------------------------------------------------------------------------ */
  /*                              SAVE DRAFT                                  */
  /* ------------------------------------------------------------------------ */

  if (action === "SAVE_DRAFT") {
    const updateData = {
      ...data,
      applicationStatus: "DRAFT",
    };

    return premiumRepository.updateApplication(
      candidate._id,
      updateData,
    );
  }

  /* ------------------------------------------------------------------------ */
  /*                              SUBMIT                                      */
  /* ------------------------------------------------------------------------ */

  const applicationData = {
    internshipProgramSelection:
      data.internshipProgramSelection ??
      existingApplication?.internshipProgramSelection,

    roleReadiness:
      data.roleReadiness ??
      existingApplication?.roleReadiness,

    declaration:
      data.declaration ??
      existingApplication?.declaration,
  };

  const {
    internshipProgramSelection,
    roleReadiness,
    declaration,
  } = applicationData;

  if (
    !internshipProgramSelection?.internshipProgram ||
    !internshipProgramSelection?.preferredDomain ||
    !internshipProgramSelection?.preferredBatch ||
    !internshipProgramSelection?.joiningAvailability ||
    !internshipProgramSelection?.preferredWorkMode
  ) {
    throw new ApiError(
      400,
      "Please complete the Internship Program Selection section.",
    );
  }

  if (!roleReadiness?.skillProficiencies?.length) {
    throw new ApiError(
      400,
      "Please add your skill proficiencies.",
    );
  }

  if (
    !declaration?.informationAccurate ||
    !declaration?.agreeToTermsAndConditions ||
    !declaration?.consentToPrivacyPolicy 
  ) {
    throw new ApiError(
      400,
      "Please accept all declarations before submitting.",
    );
  }

  const updateData = {
    ...applicationData,
    applicationStatus: "SUBMITTED",
    reviewStatus: "UNDER_REVIEW",
    submittedAt: new Date(),
  };

  const savedApplication = await premiumRepository.updateApplication(
    candidate._id,
    updateData,
  );

  if (action === "SUBMIT") {
    // Check if candidate has completed payment for the Internship Program
    const paid = await paymentRepository.findSuccessfulPayment({
      userId,
      moduleType: PAYMENT_MODULES.INTERNSHIP_PROGRAM,
      referenceId: candidate._id,
    });

    if (paid) {
      try {
        const enrollmentResult = await ensureEnrollmentAtomic(
          candidate._id,
          savedApplication._id,
        );
        if (enrollmentResult.linkStatus === "CREATED") {
          await enrollmentEmailService.sendEnrollmentConfirmationSafely({
            userId,
            candidate,
            programName: "Internship Program",
            enrollmentId: buildInternshipEnrollmentId(userId, paid.paymentDate),
            enrollmentDate: paid.paymentDate || new Date(),
            amountPaid: paid.amount,
          });
        }
      } catch (enrollErr) {
        logger.error("Failed to ensure enrollment during application submission:", {
          candidateId: candidate._id,
          applicationId: savedApplication._id,
          stack: enrollErr?.stack || enrollErr?.message,
        });
      }
    }
  }

  return savedApplication;
};

export default {
  getPremiumApplication,
  updatePremiumApplication,
};