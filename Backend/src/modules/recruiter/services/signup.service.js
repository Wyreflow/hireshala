 import mongoose from "mongoose";
import User from "../../auth/models/user.model.js";

import {
    createRecruiter
} from "../repositories/recruiter.repository.js";

import ApiError from "../../../utils/apiError.util.js";
import { createWelcomeNotification } from "../../notification/services/welcome-notification.service.js";
import { OTP_PURPOSE } from "../../../constants/otp.constant.js";
import { getOtp, deleteOtp } from "../../../utils/otpRedis.util.js";

export const isRegistrationVerified = (otpRecord) =>
  Boolean(otpRecord?.isVerified);

/**
 * Registration OTP is preserved after verification because no user exists yet.
 * Consume it here so signup cannot be completed without passing OTP verification.
 */
export const assertRegistrationVerified = async (email) => {
  const otpRecord = await getOtp(email, OTP_PURPOSE.REGISTER);

  if (!isRegistrationVerified(otpRecord)) {
    throw new ApiError(
      400,
      "Please verify your email address before creating an account.",
      "EMAIL_NOT_VERIFIED",
    );
  }

  return otpRecord;
};


export const registerRecruiter = async(data)=>{


    const {
        firstName,
        lastName,
        companyName,
        email,
        password
    } = data;



    // Check existing email
    const existingUser = await User.findOne({
        email
    });


    if(existingUser){

        throw new ApiError(
            409,
            "Email already exists"
        );

    }

    await assertRegistrationVerified(email);



    // Create User
    // const createdUser = await User.create({

    //     email,

    //     password,

    //     role:"recruiter"

    // });

    // If companyId is provided, validate it first before creating user
    let selectedCompany = null;
    if (data.companyId !== undefined && data.companyId !== null && data.companyId !== "") {
      if (!mongoose.Types.ObjectId.isValid(data.companyId)) {
        throw new ApiError(400, "Invalid Company Id");
      }
      const Company = (await import("../../company/models/company.model.js")).default;
      const { COMPANY_VERIFICATION_STATUS } = await import("../../company/models/company.model.js");
      selectedCompany = await Company.findById(data.companyId);
      if (!selectedCompany) {
        throw new ApiError(404, "Company not found");
      }
      if (selectedCompany.verificationStatus === COMPANY_VERIFICATION_STATUS.PENDING) {
        throw new ApiError(400, "Selected company is pending verification. Only verified companies can be selected.");
      }
      if (selectedCompany.verificationStatus === COMPANY_VERIFICATION_STATUS.REJECTED) {
        throw new ApiError(400, "Selected company is rejected. Only verified companies can be selected.");
      }
      if (selectedCompany.verificationStatus !== COMPANY_VERIFICATION_STATUS.VERIFIED) {
        throw new ApiError(400, "Selected company is not verified. Only verified companies can be selected.");
      }
      if (selectedCompany.showInDirectory === false) {
        throw new ApiError(400, "Selected company is not listed in the directory.");
      }
    }

    const createdUser = await User.create({
    email,
    password,
    role: "recruiter",
    isEmailVerified: true
});



    // Create Recruiter Profile
    const recruiterPayload = {
      userId: createdUser._id,
      firstName,
      lastName,
      companyName: selectedCompany ? selectedCompany.organizationName : companyName,
    };

    if (selectedCompany) {
      recruiterPayload.companyId = selectedCompany._id;
    }

    const recruiter = await createRecruiter(recruiterPayload);

    // If company was unlisted, create PENDING company document so it appears in Admin Not Listed
    if (!selectedCompany && companyName && typeof companyName === "string" && companyName.trim()) {
      try {
        const Company = (await import("../../company/models/company.model.js")).default;
        const { COMPANY_VERIFICATION_STATUS } = await import("../../company/models/company.model.js");
        const { normalizeCompanyName } = await import("../../company/services/company.service.js");

        const unlistedTrimmed = companyName.trim();
        const norm = normalizeCompanyName(unlistedTrimmed);
        const escaped = (norm || unlistedTrimmed).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const nameRegex = new RegExp(`^${escaped}$`, "i");

        let existingComp = await Company.findOne({
          organizationName: { $regex: nameRegex },
        });

        if (!existingComp) {
          existingComp = await Company.create({
            organizationName: unlistedTrimmed,
            industry: "Technology",
            officialEmail: email.toLowerCase().trim(),
            contactNumber: "0000000000",
            location: "India",
            verificationStatus: COMPANY_VERIFICATION_STATUS.PENDING,
            createdBy: recruiter._id,
            createdByModel: "Recruiter",
            recruiterId: recruiter._id,
            showOnWebsite: false,
          });
        }

        const Recruiter = (await import("../models/recruiter.model.js")).default;
        await Recruiter.findByIdAndUpdate(recruiter._id, {
          $set: {
            companyId: existingComp._id,
            companyName: existingComp.organizationName,
          },
        });
        recruiter.companyId = existingComp._id;
        recruiter.companyName = existingComp.organizationName;
      } catch (compErr) {
        console.error("Failed to auto-create pending company on signup:", compErr);
      }
    }
 await createWelcomeNotification(createdUser, { source: "recruiter-signup" });

 // Verification is single-use; consuming the key prevents replaying signup.
 await deleteOtp(email, OTP_PURPOSE.REGISTER);


    return {

        user: {

            id: createdUser._id,

            email: createdUser.email,

            role: createdUser.role,

            isEmailVerified: createdUser.isEmailVerified,

            isActive: createdUser.isActive

        },

        recruiter

    };

};
