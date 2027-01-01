import mongoose from "mongoose";
import ApiError from "../../../../utils/apiError.util.js";
import { ROLES } from "../../../../constants/roles.constant.js";
import { assertDeliverableEmailDomain } from "../../../../utils/emailValidation.util.js";
import User from "../../../auth/models/user.model.js";
import Recruiter from "../../../recruiter/models/recruiter.model.js";
import Company, {
  COMPANY_VERIFICATION_STATUS,
} from "../../../company/models/company.model.js";
import { buildPrefixedId } from "../../../auth/utils/student-id.util.js";
import { createWelcomeNotification } from "../../../notification/services/welcome-notification.service.js";
import {
  toListCompletionPercentage,
  toListProfile,
} from "../../recruiter-acc-status/services/recruiter.service.js";
import { getAccessSummaries } from "./recruiter-access.service.js";
import {
  findAdminCreatedRecruiterById,
  findAdminCreatedRecruiters,
  getAdminCreatedRecruiterStats,
} from "../repositories/admin-created-recruiter.repository.js";

const formatAdminCreatedRecruiterRow = (recruiter, accessOf) => {
  const access = accessOf(recruiter._id);
  return {
    id: recruiter._id,
    recruiterId:
      recruiter.recruiterUniqueId || buildPrefixedId(recruiter._id, "HSR"),
    recruiterName: `${recruiter.firstName || ""} ${recruiter.lastName || ""}`.trim(),
    companyName: recruiter.companyName || "",
    joiningDate: recruiter.joiningDate || recruiter.createdAt || null,
    accountCreated: recruiter.createdAt || null,
    ...toListProfile(recruiter),
    companyEmail: recruiter.userId?.email || recruiter.companyEmail || null,
    personalEmail: recruiter.personalEmail || null,
    contactNumber: recruiter.contactNumber || null,
    lastLogin: recruiter.userId?.lastLogin || null,
    accountStatus: recruiter.accountStatus || "approved",
    isCompanyVerified: Boolean(recruiter.isCompanyVerified),
    isAdminCreated: Boolean(recruiter.isAdminCreated),
    createdByAdmin: recruiter.createdByAdminId
      ? {
          id: recruiter.createdByAdminId._id || recruiter.createdByAdminId,
          email: recruiter.createdByAdminId.email || "",
          fullName: recruiter.createdByAdminId.fullName || "",
        }
      : null,
    profileCompleted: Boolean(recruiter.profileCompleted),
    profileCompletionPercentage: toListCompletionPercentage(recruiter),
    accessStatus: access.status,
    accessReason: access.reason,
  };
};

export const assertAdminCreatedRecruiterExists = async (recruiterId) => {
  if (!mongoose.isValidObjectId(recruiterId)) {
    throw new ApiError(400, "A valid recruiter ID is required");
  }
  const recruiter = await findAdminCreatedRecruiterById(recruiterId);
  if (!recruiter) {
    throw new ApiError(404, "Admin-created recruiter not found");
  }
  return recruiter;
};

export const listAdminCreatedRecruitersService = async ({
  search,
  status,
  dateRange,
  page = 1,
  limit = 10,
} = {}) => {
  const [{ recruiters, totalRecords }, stats] = await Promise.all([
    findAdminCreatedRecruiters({ search, status, dateRange, page, limit }),
    getAdminCreatedRecruiterStats(),
  ]);

  const accessOf = await getAccessSummaries(recruiters.map((r) => r._id));
  const totalPages = Math.max(1, Math.ceil(totalRecords / limit));

  return {
    recruiters: recruiters.map((r) =>
      formatAdminCreatedRecruiterRow(r, accessOf),
    ),
    stats,
    pagination: {
      currentPage: page,
      limit,
      totalRecords,
      totalPages,
    },
  };
};

export const createAdminCreatedRecruiterService = async (
  payload,
  adminUserId = null,
) => {
  const normalizedEmail = String(payload.email || "").trim().toLowerCase();
  await assertDeliverableEmailDomain(normalizedEmail);

  const [existingUser, existingRecruiter] = await Promise.all([
    User.findOne({ email: normalizedEmail }).select("_id role").lean(),
    Recruiter.findOne({ personalEmail: normalizedEmail }).select("_id").lean(),
  ]);

  if (existingUser || existingRecruiter) {
    throw new ApiError(
      409,
      `A recruiter or user account with email ${normalizedEmail} already exists.`,
    );
  }

  const contactNumber = String(payload.contactNumber || "").trim();
  const whatsappNumber =
    String(payload.whatsappNumber || "").trim() || contactNumber;
  const designation = String(payload.designation || "").trim() || "HR Recruiter";
  const employeeId = String(payload.employeeId || "").trim();
  const linkedinUrl = String(payload.linkedinUrl || "").trim();
  const workLocation = String(payload.workLocation || "").trim() || "India";
  const resolvedCompanyName = String(payload.companyName || "").trim();
  const resolvedCompanyEmail =
    String(payload.companyEmail || "").trim().toLowerCase() || normalizedEmail;
  const resolvedIndustry = "Technology";
  const resolvedCompanySize =
    String(payload.companySize || "").trim() || "11–50 employees";
  const resolvedWebsite = String(payload.website || "").trim();
  const resolvedRegistrationNumber = String(
    payload.registrationNumber || "",
  ).trim();
  const resolvedHeadquarters =
    String(payload.headquartersLocation || "").trim() || workLocation;
  const resolvedFullAddress =
    String(payload.fullAddress || "").trim() || resolvedHeadquarters;

  const createdUser = await User.create({
    email: normalizedEmail,
    password: payload.password,
    role: ROLES.RECRUITER,
    provider: "LOCAL",
    isEmailVerified: true,
    isActive: true,
  });

  let recruiter = null;
  try {
    recruiter = await Recruiter.createWithRecruiterUniqueId({
      userId: createdUser._id,
      firstName: String(payload.firstName || "").trim(),
      lastName: String(payload.lastName || "").trim(),
      companyName: resolvedCompanyName,
      companyId: null,
      personalEmail: normalizedEmail,
      companyEmail: resolvedCompanyEmail,
      contactNumber,
      contactNo: contactNumber,
      whatsappNumber,
      whatsappNo: whatsappNumber,
      designation,
      employeeId,
      linkedinUrl,
      workLocation,
      location: workLocation,
      industry: resolvedIndustry,
      companySize: resolvedCompanySize,
      website: resolvedWebsite,
      joiningDate: new Date(),
      isAdminManaged: false,
      isManagedHiringHr: false,
      isAdminCreated: true,
      createdByAdminId: adminUserId || null,
      isCompanyVerified: true,
      accountStatus: "approved",
      profileCompleted: true,
    });

    const createdCompany = await Company.create({
      organizationName: resolvedCompanyName,
      industry: resolvedIndustry,
      companySize: resolvedCompanySize,
      officialEmail: resolvedCompanyEmail,
      isEmailVerified: true,
      contactNumber,
      whatsappNumber,
      website: resolvedWebsite,
      registrationNumber: resolvedRegistrationNumber,
      location: workLocation,
      headquartersLocation: resolvedHeadquarters,
      fullAddress: resolvedFullAddress,
      verificationStatus: COMPANY_VERIFICATION_STATUS.VERIFIED,
      createdBy: recruiter._id,
      createdByModel: "Recruiter",
      recruiterId: recruiter._id,
      showOnWebsite: false,
      showInDirectory: false,
    });

    await Recruiter.findByIdAndUpdate(recruiter._id, {
      $set: {
        companyId: createdCompany._id,
        companyName: createdCompany.organizationName,
      },
    });
  } catch (err) {
    if (recruiter?._id) {
      await Recruiter.findByIdAndDelete(recruiter._id).catch(() => {});
    }
    await User.findByIdAndDelete(createdUser._id).catch(() => {});
    throw err;
  }

  try {
    await createWelcomeNotification(createdUser, {
      source: "admin-created-recruiter",
    });
  } catch {
    // Non-fatal: account creation already succeeded.
  }

  const savedRecruiter = await findAdminCreatedRecruiterById(recruiter._id);
  const accessOf = await getAccessSummaries([recruiter._id]);
  return formatAdminCreatedRecruiterRow(savedRecruiter, accessOf);
};
