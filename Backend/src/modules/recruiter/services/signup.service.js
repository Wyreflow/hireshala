import mongoose from "mongoose";
import User from "../../auth/models/user.model.js";
import Recruiter from "../models/recruiter.model.js";

import {
  createRecruiter,
} from "../repositories/recruiter.repository.js";

import ApiError from "../../../utils/apiError.util.js";
import logger from "../../../config/logger.config.js";
import { createWelcomeNotification } from "../../notification/services/welcome-notification.service.js";
import { OTP_PURPOSE } from "../../../constants/otp.constant.js";
import { sendOtp } from "../../auth/services/otp.service.js";
import { ROLES, STUDENT_ROLES } from "../../../constants/roles.constant.js";

export const isRegistrationVerified = (otpRecord) =>
  Boolean(otpRecord?.isVerified);

const validateSelectedCompany = async (companyId) => {
  if (companyId === undefined || companyId === null || companyId === "") {
    return null;
  }

  if (!mongoose.Types.ObjectId.isValid(companyId)) {
    throw new ApiError(400, "Invalid Company Id");
  }

  const Company = (await import("../../company/models/company.model.js")).default;
  const { COMPANY_VERIFICATION_STATUS } = await import(
    "../../company/models/company.model.js"
  );
  const selectedCompany = await Company.findById(companyId);

  if (!selectedCompany) {
    throw new ApiError(404, "Company not found");
  }
  if (selectedCompany.verificationStatus === COMPANY_VERIFICATION_STATUS.PENDING) {
    throw new ApiError(
      400,
      "Selected company is pending verification. Only verified companies can be selected.",
    );
  }
  if (selectedCompany.verificationStatus === COMPANY_VERIFICATION_STATUS.REJECTED) {
    throw new ApiError(
      400,
      "Selected company is rejected. Only verified companies can be selected.",
    );
  }
  if (selectedCompany.verificationStatus !== COMPANY_VERIFICATION_STATUS.VERIFIED) {
    throw new ApiError(
      400,
      "Selected company is not verified. Only verified companies can be selected.",
    );
  }
  if (selectedCompany.showInDirectory === false) {
    throw new ApiError(400, "Selected company is not listed in the directory.");
  }

  return selectedCompany;
};

const createPendingCompanyForRecruiter = async (
  recruiter,
  companyName,
  normalizedEmail,
) => {
  const unlistedTrimmed =
    typeof companyName === "string" ? companyName.trim() : "";
  if (!unlistedTrimmed) return null;

  try {
    const Company = (await import("../../company/models/company.model.js")).default;
    const { COMPANY_VERIFICATION_STATUS } = await import(
      "../../company/models/company.model.js"
    );

    const pendingCompany = await Company.create({
      organizationName: unlistedTrimmed,
      industry: "Technology",
      officialEmail: normalizedEmail,
      contactNumber: "0000000000",
      location: "India",
      verificationStatus: COMPANY_VERIFICATION_STATUS.PENDING,
      createdBy: recruiter._id,
      createdByModel: "Recruiter",
      recruiterId: recruiter._id,
      showOnWebsite: false,
      showInDirectory: false,
    });

    await Recruiter.findByIdAndUpdate(recruiter._id, {
      $set: {
        companyId: pendingCompany._id,
        companyName: pendingCompany.organizationName,
      },
    });
    recruiter.companyId = pendingCompany._id;
    recruiter.companyName = pendingCompany.organizationName;
    return pendingCompany._id;
  } catch (compErr) {
    logger.error("Failed to auto-create pending company on signup", {
      recruiterId: String(recruiter._id),
      message: compErr?.message || String(compErr),
    });
    return null;
  }
};

const rollbackCreatedSignupRecords = async ({
  userId,
  recruiterId,
  pendingCompanyId,
  normalizedEmail,
}) => {
  if (pendingCompanyId) {
    try {
      const Company = (await import("../../company/models/company.model.js")).default;
      await Company.deleteOne({ _id: pendingCompanyId });
    } catch (rollbackErr) {
      logger.error("Failed to roll back pending company during recruiter signup", {
        companyId: String(pendingCompanyId),
        message: rollbackErr?.message,
      });
    }
  }

  if (recruiterId) {
    try {
      await Recruiter.deleteOne({ _id: recruiterId });
    } catch (rollbackErr) {
      logger.error("Failed to roll back recruiter profile during signup", {
        recruiterId: String(recruiterId),
        message: rollbackErr?.message,
      });
    }
  }

  if (userId) {
    try {
      await User.deleteOne({ _id: userId });
    } catch (rollbackErr) {
      logger.error("Failed to roll back User during recruiter signup", {
        userId: String(userId),
        email: normalizedEmail,
        message: rollbackErr?.message,
      });
    }
  }
};

const ensureUnverifiedRecruiterProfile = async ({
  existingUser,
  firstName,
  lastName,
  companyName,
  selectedCompany,
  normalizedEmail,
}) => {
  const existingRecruiter = await Recruiter.findOne({ userId: existingUser._id });
  const resolvedCompanyName = selectedCompany
    ? selectedCompany.organizationName
    : companyName;

  if (!existingRecruiter) {
    const recruiterPayload = {
      userId: existingUser._id,
      firstName,
      lastName,
      companyEmail: normalizedEmail,
      companyName: resolvedCompanyName,
      ...(selectedCompany ? { companyId: selectedCompany._id } : {}),
    };
    const createdRecruiter = await createRecruiter(recruiterPayload);
    if (!selectedCompany) {
      await createPendingCompanyForRecruiter(
        createdRecruiter,
        companyName,
        normalizedEmail,
      );
    }
    return createdRecruiter;
  }

  const profilePatch = {
    firstName,
    lastName,
    companyEmail: normalizedEmail,
    companyName: resolvedCompanyName,
    ...(selectedCompany ? { companyId: selectedCompany._id } : {}),
  };

  const updatedRecruiter =
    (await Recruiter.findByIdAndUpdate(
      existingRecruiter._id,
      { $set: profilePatch },
      { new: true, runValidators: true },
    )) || existingRecruiter;

  if (!selectedCompany && !updatedRecruiter.companyId) {
    await createPendingCompanyForRecruiter(
      updatedRecruiter,
      companyName,
      normalizedEmail,
    );
  }

  return updatedRecruiter;
};

const throwExistingUserConflict = (existingUser) => {
  if (STUDENT_ROLES.includes(existingUser.role)) {
    throw new ApiError(
      409,
      "This email is already registered as a student account. Please use a different email for recruiter registration.",
    );
  }
  if (existingUser.role !== ROLES.RECRUITER) {
    throw new ApiError(
      409,
      "This email is already registered under another account type. Please use a different email.",
    );
  }
  throw new ApiError(409, "Email already exists");
};

export const registerRecruiter = async (data) => {
  const {
    firstName,
    lastName,
    companyName,
    email,
    password,
  } = data;

  const normalizedEmail = String(email || "").trim().toLowerCase();

  // Check existing email before company creation or mutation
  const existingUser = await User.findOne({
    email: normalizedEmail,
  });

  if (existingUser) {
    const isUnverifiedRecruiter =
      !existingUser.isEmailVerified &&
      existingUser.role === ROLES.RECRUITER;

    if (!isUnverifiedRecruiter) {
      throwExistingUserConflict(existingUser);
    }

    const selectedCompany = await validateSelectedCompany(data.companyId);

    existingUser.password = password;
    await existingUser.save();

    const syncedRecruiter = await ensureUnverifiedRecruiterProfile({
      existingUser,
      firstName,
      lastName,
      companyName,
      selectedCompany,
      normalizedEmail,
    });

    await sendOtp({ email: normalizedEmail, purpose: OTP_PURPOSE.REGISTER });

    return {
      user: {
        id: existingUser._id,
        email: existingUser.email,
        role: existingUser.role,
        isEmailVerified: existingUser.isEmailVerified,
        isActive: existingUser.isActive,
      },
      recruiter: syncedRecruiter,
    };
  }

  // Validate companyId before creating user
  const selectedCompany = await validateSelectedCompany(data.companyId);

  let createdUser;
  try {
    createdUser = await User.create({
      email: normalizedEmail,
      password,
      role: ROLES.RECRUITER,
      isEmailVerified: false,
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError(409, "Email already exists");
    }
    throw error;
  }

  const recruiterPayload = {
    userId: createdUser._id,
    firstName,
    lastName,
    companyEmail: normalizedEmail,
    companyName: selectedCompany ? selectedCompany.organizationName : companyName,
    ...(selectedCompany ? { companyId: selectedCompany._id } : {}),
  };

  let recruiter = null;
  let pendingCompanyId = null;

  try {
    recruiter = await createRecruiter(recruiterPayload);

    // If company was unlisted, create a per-recruiter PENDING company document
    // without linking to another recruiter's existing Company by organizationName.
    if (!selectedCompany) {
      pendingCompanyId = await createPendingCompanyForRecruiter(
        recruiter,
        companyName,
        normalizedEmail,
      );
    }

    await sendOtp({ email: normalizedEmail, purpose: OTP_PURPOSE.REGISTER });
  } catch (error) {
    await rollbackCreatedSignupRecords({
      userId: createdUser._id,
      recruiterId: recruiter?._id,
      pendingCompanyId,
      normalizedEmail,
    });
    throw error;
  }

  try {
    await createWelcomeNotification(createdUser, { source: "recruiter-signup" });
  } catch (notifyErr) {
    logger.warn("Failed to create recruiter welcome notification", {
      userId: String(createdUser._id),
      message: notifyErr?.message || String(notifyErr),
    });
  }

  return {
    user: {
      id: createdUser._id,
      email: createdUser.email,
      role: createdUser.role,
      isEmailVerified: createdUser.isEmailVerified,
      isActive: createdUser.isActive,
    },
    recruiter,
  };
};
