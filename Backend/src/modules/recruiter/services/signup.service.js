 import mongoose from "mongoose";
import User from "../../auth/models/user.model.js";

import {
    createRecruiter
} from "../repositories/recruiter.repository.js";

import ApiError from "../../../utils/apiError.util.js";
import { escapeRegExp } from "../../../utils/regex.util.js";
import { createWelcomeNotification } from "../../notification/services/welcome-notification.service.js";
import { OTP_PURPOSE } from "../../../constants/otp.constant.js";
import { sendOtp } from "../../auth/services/otp.service.js";
import { ROLES } from "../../../constants/roles.constant.js";

export const isRegistrationVerified = (otpRecord) =>
  Boolean(otpRecord?.isVerified);

export const registerRecruiter = async(data)=>{


    const {
        firstName,
        lastName,
        companyName,
        email,
        password
    } = data;

    const normalizedEmail = String(email || "").trim().toLowerCase();

    // Check existing email
    const existingUser = await User.findOne({
        email: normalizedEmail
    });

    if (existingUser) {
      const isUnverifiedRecruiter =
        !existingUser.isEmailVerified &&
        existingUser.role === ROLES.RECRUITER;

      if (!isUnverifiedRecruiter) {
        if (existingUser.role === ROLES.STUDENT) {
          throw new ApiError(
            409,
            "This email is already registered as a student account. Please use a different email for recruiter registration."
          );
        }
        if (existingUser.role !== ROLES.RECRUITER) {
          throw new ApiError(
            409,
            "This email is already registered under another account type. Please use a different email."
          );
        }
        throw new ApiError(409, "Email already exists");
      }

      existingUser.password = password;
      await existingUser.save();

      const Recruiter = (await import("../models/recruiter.model.js")).default;
      const existingRecruiter = await Recruiter.findOne({ userId: existingUser._id });

      await sendOtp({ email: normalizedEmail, purpose: OTP_PURPOSE.REGISTER });

      return {
        user: {
          id: existingUser._id,
          email: existingUser.email,
          role: existingUser.role,
          isEmailVerified: existingUser.isEmailVerified,
          isActive: existingUser.isActive,
        },
        recruiter: existingRecruiter,
      };
    }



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
    email: normalizedEmail,
    password,
    role: "recruiter",
    isEmailVerified: false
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
        const escaped = escapeRegExp(String(norm || unlistedTrimmed).slice(0, 200));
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
 await sendOtp({ email: normalizedEmail, purpose: OTP_PURPOSE.REGISTER });
 await createWelcomeNotification(createdUser, { source: "recruiter-signup" });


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
