import ApiError from "../../../utils/apiError.util.js";
import {
  createEmployerRepository,
  findEmployerByIdRepository,
  findEmployerByEmailRepository,
  getEmployersRepository,
  updateEmployerRepository,
  deleteEmployerRepository,
  getEmployerStatsRepository,
} from "../repositories/employer.repository.js";
import { EMPLOYER_STATUS } from "../models/employer.model.js";
import { buildSafeRegex } from "../../../utils/regex.util.js";

/**
 * Service to create a new Employer
 */
export const createEmployerService = async (employerData, creatorUser = null) => {
  // Check if company email already exists
  const existingEmployer = await findEmployerByEmailRepository(employerData.companyEmail);
  if (existingEmployer) {
    throw new ApiError(400, "Employer with this company email already exists");
  }

  // Set audit metadata if creatorUser is provided
  if (creatorUser) {
    employerData.createdBy = creatorUser?.id || creatorUser?._id;
    employerData.createdByModel = creatorUser.role === "ADMIN" ? "Admin" : "Recruiter";
  }

  // Set initial status based on accountStatus toggle
  if (employerData.accountSettings?.accountStatus !== undefined) {
    employerData.status = employerData.accountSettings.accountStatus
      ? EMPLOYER_STATUS.ACTIVE
      : EMPLOYER_STATUS.INACTIVE;
  }

  const employer = await createEmployerRepository(employerData);

  // If sendWelcomeEmail setting is enabled, welcome email trigger logic can execute here
  if (employer.accountSettings?.sendWelcomeEmail) {
    // Note: Welcome email integration hook (e.g., mailer service)
    console.log(`[Employer Service] Welcome email triggered for: ${employer.companyEmail}`);
  }

  return employer;
};

/**
 * Service to list Employers with pagination, search, and filtering
 */
export const getEmployersService = async (queryParams = {}) => {
  const {
    page = 1,
    limit = 10,
    search,
    industry,
    companySize,
    status,
    accountStatus,
    sortBy = "createdAt",
    sortOrder = "desc",
  } = queryParams;

  const filter = {};

  // Text search on companyName, companyEmail, industry, contactPerson.fullName, address.city
  if (search && search.trim() !== "") {
    const searchRegex = buildSafeRegex(search);
    if (searchRegex) {
      filter.$or = [
        { companyName: searchRegex },
        { companyEmail: searchRegex },
        { industry: searchRegex },
        { "contactPerson.fullName": searchRegex },
        { "contactPerson.workEmail": searchRegex },
        { "address.city": searchRegex },
      ];
    }
  }

  if (industry) {
    const industryRegex = buildSafeRegex(industry, { exact: true });
    if (industryRegex) {
      filter.industry = industryRegex;
    }
  }

  if (companySize) {
    filter.companySize = companySize;
  }

  if (status) {
    filter.status = status;
  }

  if (accountStatus !== undefined) {
    filter["accountSettings.accountStatus"] = accountStatus;
  }

  return await getEmployersRepository({
    filter,
    page,
    limit,
    sortBy,
    sortOrder,
  });
};

/**
 * Service to get single Employer details by ID
 */
export const getEmployerByIdService = async (id) => {
  const employer = await findEmployerByIdRepository(id);
  if (!employer) {
    throw new ApiError(404, "Employer not found");
  }
  return employer;
};

/**
 * Service to update Employer details
 */
export const updateEmployerService = async (id, updateData) => {
  const employer = await findEmployerByIdRepository(id);
  if (!employer) {
    throw new ApiError(404, "Employer not found");
  }

  // Check email uniqueness if companyEmail is updated
  if (
    updateData.companyEmail &&
    updateData.companyEmail.toLowerCase() !== employer.companyEmail.toLowerCase()
  ) {
    const existingEmployer = await findEmployerByEmailRepository(updateData.companyEmail);
    if (existingEmployer) {
      throw new ApiError(400, "Employer with this company email already exists");
    }
  }

  // Sync status with accountStatus toggle if changed
  if (
    updateData.accountSettings?.accountStatus !== undefined
  ) {
    updateData.status = updateData.accountSettings?.accountStatus
      ? EMPLOYER_STATUS.ACTIVE
      : EMPLOYER_STATUS.INACTIVE;
  }

  return await updateEmployerRepository(id, updateData);
};

/**
 * Service to update Employer account status or global status
 */
export const updateEmployerStatusService = async (id, statusData) => {
  const employer = await findEmployerByIdRepository(id);
  if (!employer) {
    throw new ApiError(404, "Employer not found");
  }

  const updateFields = {};

  // accountStatus (the boolean toggle) takes precedence when explicitly provided.
  if (statusData.accountStatus !== undefined) {
    updateFields["accountSettings.accountStatus"] = statusData.accountStatus;
    updateFields.status = statusData.accountStatus
      ? EMPLOYER_STATUS.ACTIVE
      : EMPLOYER_STATUS.INACTIVE;
  } else if (statusData.status) {
    // Only fall back to `status` if accountStatus wasn't sent at all.
    updateFields.status = statusData.status;
    updateFields["accountSettings.accountStatus"] = statusData.status === EMPLOYER_STATUS.ACTIVE;
  }

  return await updateEmployerRepository(id, updateFields);
};

/**
 * Service to delete an Employer
 */
export const deleteEmployerService = async (id) => {
  const employer = await findEmployerByIdRepository(id);
  if (!employer) {
    throw new ApiError(404, "Employer not found");
  }
  await deleteEmployerRepository(id);
  return { id, deleted: true };
};

/**
 * Service to fetch Employer Dashboard statistics
 */
export const getEmployerStatsService = async () => {
  return await getEmployerStatsRepository();
};

/**
 * Service to export Employers data for CSV generation
 */
export const exportEmployersService = async (queryParams = {}) => {
  const { search, industry, status } = queryParams;
  const filter = {};

  if (search && search.trim() !== "") {
    const searchRegex = buildSafeRegex(search);
    if (searchRegex) {
      filter.$or = [
        { companyName: searchRegex },
        { companyEmail: searchRegex },
        { industry: searchRegex },
        { "contactPerson.fullName": searchRegex },
      ];
    }
  }

  if (industry) {
    const industryRegex = buildSafeRegex(industry, { exact: true });
    if (industryRegex) {
      filter.industry = industryRegex;
    }
  }

  if (status) {
    filter.status = status;
  }

  const { employers } = await getEmployersRepository({
    filter,
    page: 1,
    limit: 10000,
    sortBy: "createdAt",
    sortOrder: "desc",
  });

  return employers;
};
