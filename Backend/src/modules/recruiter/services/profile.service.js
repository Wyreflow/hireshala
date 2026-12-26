import mongoose from "mongoose";
import {
  findRecruiterByUserId,
  findRecruiterProfileByUserId,
  updateRecruiterByUserId,
} from "../repositories/recruiter.repository.js";

import ApiError from "../../../utils/apiError.util.js";
import { escapeRegExp } from "../../../utils/regex.util.js";
import { buildPrefixedId } from "../../auth/utils/student-id.util.js";
import Company, {
  COMPANY_VERIFICATION_STATUS,
} from "../../company/models/company.model.js";
import {
  calculateRecruiterCompletion,
  getPostingEligibility,
} from "../helper/profileCompletion.helper.js";
import {
  resolveGovernmentIdUpdate,
  sanitizeRecruiterGovernmentId,
} from "../helper/governmentId.helper.js";


/**
 * Get recruiter profile
 */
export const getRecruiterProfile = async (userId) => {
  const recruiter = await findRecruiterProfileByUserId(userId);

  if (!recruiter) {
    throw new ApiError(
      404,
      "Recruiter profile not found"
    );
  }

  const company = recruiter.companyId
    ? await Company.findById(recruiter.companyId).lean()
    : null;

  const recruiterObj = sanitizeRecruiterGovernmentId(recruiter);
  delete recruiterObj.recruiterUniqueId;
  const uniqueId =
    recruiter.recruiterUniqueId ||
    buildPrefixedId(recruiter._id, "HSR");
  const isManagedHr = Boolean(
    recruiter.isManagedHiringHr ||
      recruiter.isAdminManaged ||
      recruiter.managedHiringHrId
  );
  const isCompanyLocked = Boolean(
    !isManagedHr &&
      String(recruiter.accountStatus || "").toLowerCase() === "approved"
  );
  const isCompanyCreator = Boolean(
    company &&
      company.createdByModel === "Recruiter" &&
      company.createdBy &&
      String(company.createdBy) === String(recruiter._id)
  );
  const isOwnedByAnotherRecruiter = Boolean(
    company &&
      company.createdByModel === "Recruiter" &&
      company.createdBy &&
      String(company.createdBy) !== String(recruiter._id)
  );
  const isSharedVerifiedDirectoryCompany = Boolean(
    company &&
      String(company.verificationStatus || "").toLowerCase() === "verified" &&
      !isCompanyCreator
  );
  const visibleCompany =
    company &&
    (isCompanyLocked ||
      isManagedHr ||
      (!isOwnedByAnotherRecruiter && !isSharedVerifiedDirectoryCompany))
      ? company
      : null;
  const eligibility = getPostingEligibility(recruiter, visibleCompany);

  return {
    ...recruiterObj,
    recruiterId: recruiter.managedHiringHrId || uniqueId,
    uniqueId,
    isCompanyLocked,
    profileCompletion: eligibility.recruiterCompletion,
    companyCompletion: eligibility.companyCompletion,
    canPostOpportunities: eligibility.canPost,
  };
};


/**
 * Update recruiter profile
 */
export const updateRecruiterProfile = async (
  userId,
  profileData
) => {

  // Find existing recruiter
  const recruiter = await findRecruiterByUserId(userId);

  if (!recruiter) {
    throw new ApiError(
      404,
      "Recruiter profile not found"
    );
  }


  const isManagedHr = Boolean(
    recruiter.isManagedHiringHr ||
      recruiter.isAdminManaged ||
      recruiter.managedHiringHrId
  );

  const normalizedData = {
    ...profileData,
    contactNumber: profileData.contactNumber || profileData.contactNo,
    whatsappNumber: profileData.whatsappNumber || profileData.whatsappNo,
    linkedinUrl: profileData.linkedinUrl || profileData.linkedInUrl,
    profileCompleted: true,
  };

  if (String(recruiter.accountStatus || "").toLowerCase() === "rejected") {
    normalizedData.accountStatus = "under_review";
    normalizedData.rejectionReason = "";
  }

  if (isManagedHr) {
    delete normalizedData.whatsappNumber;
    delete normalizedData.whatsappNo;
    delete normalizedData.employeeId;
    delete normalizedData.linkedinUrl;
    delete normalizedData.linkedInUrl;
    delete normalizedData.workLocation;
    delete normalizedData.governmentIdType;
    delete normalizedData.idProofType;
    delete normalizedData.idNumber;
    delete normalizedData.idNumberHash;
  } else {
    Object.assign(
      normalizedData,
      resolveGovernmentIdUpdate({
        incomingIdType: profileData.governmentIdType ?? profileData.idProofType,
        incomingIdNumber: profileData.idNumber,
        existingRecruiter: recruiter,
      }),
    );
  }

  if (profileData.companyId !== undefined && profileData.companyId !== null && profileData.companyId !== "") {
    if (!mongoose.Types.ObjectId.isValid(profileData.companyId)) {
      throw new ApiError(400, "Invalid Company Id");
    }

    const company = await Company.findById(profileData.companyId);
    if (!company) {
      throw new ApiError(404, "Company not found");
    }

    if (company.verificationStatus === COMPANY_VERIFICATION_STATUS.PENDING) {
      throw new ApiError(
        400,
        "Selected company is pending verification. Only verified companies can be selected."
      );
    }

    if (company.verificationStatus === COMPANY_VERIFICATION_STATUS.REJECTED) {
      throw new ApiError(
        400,
        "Selected company is rejected. Only verified companies can be selected."
      );
    }

    if (company.verificationStatus !== COMPANY_VERIFICATION_STATUS.VERIFIED) {
      throw new ApiError(
        400,
        "Selected company is not verified. Only verified companies can be selected."
      );
    }

    normalizedData.companyId = company._id;
    normalizedData.companyName = company.organizationName;
  } else if (profileData.companyId === null) {
    normalizedData.companyId = null;
  } else if (
    !recruiter.companyId &&
    profileData.companyName &&
    typeof profileData.companyName === "string" &&
    profileData.companyName.trim()
  ) {
    try {
      const unlistedName = profileData.companyName.trim();
      const { normalizeCompanyName } = await import("../../company/services/company.service.js");
      const norm = normalizeCompanyName(unlistedName);
      const escaped = escapeRegExp(String(norm || unlistedName).slice(0, 200));
      const nameRegex = new RegExp(`^${escaped}$`, "i");

      let existingComp = await Company.findOne({
        organizationName: { $regex: nameRegex },
      });

      if (!existingComp) {
        existingComp = await Company.create({
          organizationName: unlistedName,
          industry: profileData.industry || "Technology",
          officialEmail: profileData.officialEmail || recruiter.personalEmail || recruiter.corporateEmail || "contact@company.com",
          contactNumber: profileData.contactNumber || recruiter.contactNumber || "0000000000",
          location: profileData.location || "India",
          verificationStatus: COMPANY_VERIFICATION_STATUS.PENDING,
          createdBy: recruiter._id,
          createdByModel: "Recruiter",
          recruiterId: recruiter._id,
          showOnWebsite: false,
        });
      }

      normalizedData.companyId = existingComp._id;
      normalizedData.companyName = existingComp.organizationName;
    } catch (compErr) {
      console.error("Failed to auto-create pending company on profile update:", compErr);
    }
  }

  const mergedProfile = {
  ...recruiter.toObject(),
  ...normalizedData,
};

normalizedData.profileCompleted =
  calculateRecruiterCompletion(mergedProfile).completed;

  // Update existing recruiter
  const updatedRecruiter =
    await updateRecruiterByUserId(
      userId,
      normalizedData
    );

  if (!updatedRecruiter) {
    throw new ApiError(
      500,
      "Failed to update recruiter profile"
    );
  }


  const sanitizedUpdated = sanitizeRecruiterGovernmentId(updatedRecruiter);
  delete sanitizedUpdated.recruiterUniqueId;
  return sanitizedUpdated;
};