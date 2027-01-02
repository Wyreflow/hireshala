import ApiResponse from "../../../utils/apiResponse.util.js";
import asyncHandler from "../../../utils/asyncHandler.util.js";
import ApiError from "../../../utils/apiError.util.js";

import { parse } from "csv-parse/sync";
import { Parser } from "json2csv";

import {
  createCompanyService,
  getMyCompanyService,
  getCompanyByIdService,
  getAllCompanyLogosService,
  getHomepageLogosService,
  updateCompanyHomepageVisibilityService,
  updateCompanyDirectoryVisibilityService,
  getWebsiteLogosService,
  createWebsiteLogoService,
  updateWebsiteLogoService,
  deleteWebsiteLogoService,
  updateWebsiteLogoVisibilityService,
  updateCompanyService,
  uploadCompanyLogoService,
  verifyCompanyService,
  deleteCompanyService,
  getAdminCompanyByIdService,
  getDirectoryCompaniesService,
  getNotListedCompaniesService,
  promoteCompanyService,

  /* ---------------------------------------------------------------------- */
  /* Admin Company Services                                                 */
  /* ---------------------------------------------------------------------- */
  getAdminCompaniesService,
  createAdminCompanyService,
  importCompaniesService,
  exportCompaniesService,
} from "../services/company.service.js";

/* ========================================================================== */
/*                     Temporary Mock Users                                   */
/* ========================================================================== */

/*
 * Temporary mock recruiter for testing.
 *
 * Authentication middleware connect hone ke baad:
 *
 * recruiter.id → req.user.id
 */
// const recruiter = {
//   id: "687f0d2d9d4c5b1234567891",
//   role: "RECRUITER",
// };

/*
 * Temporary mock Admin for testing.
 *
 * Authentication middleware connect hone ke baad:
 *
 * admin.id → req.user.id
 */
// const admin = {
//   id: "687f0d2d9d4c5b1234567891",
//   role: "ADMIN",
// };

/* ========================================================================== */
/*                         RECRUITER CONTROLLERS                              */
/* ========================================================================== */

/* -------------------------------------------------------------------------- */
/*                             Create Company                                 */
/* -------------------------------------------------------------------------- */

export const createCompanyController = asyncHandler(async (req, res) => {
  const data = req.validatedBody || req.body;
  const isAdmin = String(req.user?.role || "").toLowerCase() === "admin";
  const company = isAdmin
    ? await createAdminCompanyService(data, req.user.id)
    : await createCompanyService(data, req.user.id, req.user?.email);

  return res
    .status(201)
    .json(new ApiResponse(201, company, "Company created successfully."));
});

export const getMyCompanyController = asyncHandler(async (req, res) => {
  const company = await getMyCompanyService(req.user.id, req.user?.email);

  return res
    .status(200)
    .json(new ApiResponse(200, company, "Company fetched successfully."));
});

export const updateMyCompanyController = asyncHandler(async (req, res) => {
  const existingCompany = await getMyCompanyService(req.user.id, req.user?.email);
  const data = req.validatedBody || req.body;
  if (!existingCompany) {
    const created = await createCompanyService(data, req.user.id, req.user?.email);
    return res
      .status(200)
      .json(new ApiResponse(200, created, "Company saved successfully."));
  }
  const shouldCreateOwnedPending =
    existingCompany.isCompanyLocked !== true &&
    existingCompany.verificationStatus === "VERIFIED";
  if (shouldCreateOwnedPending) {
    const created = await createCompanyService(data, req.user.id, req.user?.email);
    return res
      .status(200)
      .json(new ApiResponse(200, created, "Company saved successfully."));
  }
  try {
    const updated = await updateCompanyService(
      existingCompany._id,
      req.user.id,
      data,
      req.user?.email,
    );
    return res
      .status(200)
      .json(new ApiResponse(200, updated, "Company updated successfully."));
  } catch (err) {
    if (err?.statusCode === 403 && err?.code !== "COMPANY_LOCKED" && err?.code !== "COMPANY_PROTECTED_FIELD") {
      const created = await createCompanyService(data, req.user.id, req.user?.email);
      return res
        .status(200)
        .json(new ApiResponse(200, created, "Company saved successfully."));
    }
    throw err;
  }
});


/* -------------------------------------------------------------------------- */
/*                           Get Company By Id                                */
/* -------------------------------------------------------------------------- */

export const getCompanyByIdController = asyncHandler(async (req, res) => {
  const isAdmin = String(req.user?.role || "").toLowerCase() === "admin";
  const company = isAdmin
    ? await getAdminCompanyByIdService(req.validatedParams.id)
    : await getCompanyByIdService(req.validatedParams.id, req.user.id);

  return res
    .status(200)
    .json(new ApiResponse(200, company, "Company fetched successfully."));
});

/* -------------------------------------------------------------------------- */
/*                             Update Company                                 */
/* -------------------------------------------------------------------------- */

export const updateCompanyController = asyncHandler(async (req, res) => {
  const isAdmin = String(req.user?.role || "").toLowerCase() === "admin";
  const company = await updateCompanyService(
    req.validatedParams.id,
    req.user.id,
    req.validatedBody,
    isAdmin ? null : req.user?.email,
  );

  return res
    .status(200)
    .json(new ApiResponse(200, company, "Company updated successfully."));
});

/* -------------------------------------------------------------------------- */
/*                           Upload Company Logo                              */
/* -------------------------------------------------------------------------- */

export const uploadCompanyLogoController = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, "Company logo is required.");
  }

  const company = await uploadCompanyLogoService(
    req.validatedParams.id,
    req.user.id,
    req.file.path,
  );

  return res
    .status(200)
    .json(new ApiResponse(200, company, "Company logo uploaded successfully."));
});

/* -------------------------------------------------------------------------- */
/*                             Verify Company                                 */
/* -------------------------------------------------------------------------- */

export const verifyCompanyController = asyncHandler(async (req, res) => {
  const data = req.validatedBody || req.body || {};
  const company = await verifyCompanyService(req.validatedParams.id, req.user?.id, data);

  return res
    .status(200)
    .json(new ApiResponse(200, company, "Company verified successfully."));
});

/* -------------------------------------------------------------------------- */
/*                             Promote Company                                */
/* -------------------------------------------------------------------------- */

export const promoteCompanyController = asyncHandler(async (req, res) => {
  const data = req.validatedBody || req.body || {};
  const company = await promoteCompanyService(req.validatedParams.id, data, req.user?.id);

  return res
    .status(200)
    .json(new ApiResponse(200, company, "Company promoted to directory successfully."));
});

/* -------------------------------------------------------------------------- */
/*                             Delete Company                                 */
/* -------------------------------------------------------------------------- */

export const deleteCompanyController = asyncHandler(async (req, res) => {
  const result = await deleteCompanyService(req.validatedParams.id, req.user);

  return res
    .status(200)
    .json(new ApiResponse(200, result, "Company deleted successfully."));
});

/* -------------------------------------------------------------------------- */
/*                       Get Directory Companies                              */
/* -------------------------------------------------------------------------- */

export const getDirectoryCompaniesController = asyncHandler(async (req, res) => {
  const query = req.validatedQuery || req.query;
  const result = await getDirectoryCompaniesService(query);

  return res
    .status(200)
    .json(new ApiResponse(200, result, "Directory companies fetched successfully."));
});

/* -------------------------------------------------------------------------- */
/*                       Get Not Listed Companies                             */
/* -------------------------------------------------------------------------- */

export const getNotListedCompaniesController = asyncHandler(async (req, res) => {
  const query = req.validatedQuery || req.query;
  const result = await getNotListedCompaniesService(query);

  return res
    .status(200)
    .json(new ApiResponse(200, result, "Not listed companies fetched successfully."));
});

/* -------------------------------------------------------------------------- */
/*                     Get All Verified Company Logos                         */
/* -------------------------------------------------------------------------- */

export const getAllCompanyLogosController = asyncHandler(async (req, res) => {
  const companies = await getAllCompanyLogosService();

  return res
    .status(200)
    .json(
      new ApiResponse(200, companies, "Company logos fetched successfully."),
    );
});

/* -------------------------------------------------------------------------- */
/*                     Get Homepage Visible Company Logos                     */
/* -------------------------------------------------------------------------- */

export const getHomepageLogosController = asyncHandler(async (req, res) => {
  const companies = await getHomepageLogosService();

  res.set("Cache-Control", "no-store");

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        companies,
        "Homepage company logos fetched successfully.",
      ),
    );
});

/* -------------------------------------------------------------------------- */
/*                 Update Company Homepage Visibility (Admin)                 */
/* -------------------------------------------------------------------------- */

export const updateCompanyHomepageVisibilityController = asyncHandler(
  async (req, res) => {
    const companyId =
      req.validatedParams?.id ||
      req.validatedParams?.companyId ||
      req.params.id ||
      req.params.companyId;

    const { showOnWebsite } = req.validatedBody;

    const company = await updateCompanyHomepageVisibilityService(
      companyId,
      showOnWebsite,
    );

    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          company,
          "Company homepage visibility updated successfully.",
        ),
      );
  },
);

/* -------------------------------------------------------------------------- */
/*                 Update Company Directory Visibility (Admin)                */
/* -------------------------------------------------------------------------- */

export const updateCompanyDirectoryVisibilityController = asyncHandler(
  async (req, res) => {
    const companyId =
      req.validatedParams?.id ||
      req.validatedParams?.companyId ||
      req.params.id ||
      req.params.companyId;

    const { showInDirectory } = req.validatedBody;
    const adminId = req.user?.id || req.user?._id || null;

    const company = await updateCompanyDirectoryVisibilityService(
      companyId,
      showInDirectory,
      adminId,
    );

    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          company,
          showInDirectory
            ? "Company added to directory list successfully."
            : "Company removed from directory list successfully.",
        ),
      );
  },
);

/* -------------------------------------------------------------------------- */
/*                 Website Logo Management Controllers (Admin)                 */
/* -------------------------------------------------------------------------- */

export const getWebsiteLogosController = asyncHandler(async (req, res) => {
  const companies = await getWebsiteLogosService();
  res.set("Cache-Control", "no-store");
  return res.status(200).json(
    new ApiResponse(200, companies, "Website logos fetched successfully.")
  );
});

export const createWebsiteLogoController = asyncHandler(async (req, res) => {
  const adminId = req.user?.id || req.user?._id || null;
  const company = await createWebsiteLogoService(req.body, adminId);
  return res.status(201).json(
    new ApiResponse(201, company, "Website logo created successfully.")
  );
});

export const updateWebsiteLogoController = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const company = await updateWebsiteLogoService(id, req.body);
  return res.status(200).json(
    new ApiResponse(200, company, "Website logo updated successfully.")
  );
});

export const deleteWebsiteLogoController = asyncHandler(async (req, res) => {
  const { id } = req.params;
  await deleteWebsiteLogoService(id);
  return res.status(200).json(
    new ApiResponse(200, null, "Website logo deleted successfully.")
  );
});

export const updateWebsiteLogoVisibilityController = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const showOnWebsite = req.body.showOnWebsite !== undefined ? req.body.showOnWebsite : req.body.visible;
  const company = await updateWebsiteLogoVisibilityService(id, showOnWebsite);
  return res.status(200).json(
    new ApiResponse(200, company, "Website logo visibility updated successfully.")
  );
});

/* ========================================================================== */
/*                           ADMIN CONTROLLERS                                */
/* ========================================================================== */

/* -------------------------------------------------------------------------- */
/* 1. Get Admin Companies                                                    */
/* -------------------------------------------------------------------------- */

/*
 * Admin Dashboard ki main GET API.
 *
 * Ek hi API se:
 *
 * ┌─────────────────────────────────────┐
 * │ Stats                               │
 * │                                     │
 * │ Total Companies                     │
 * │ Verified                            │
 * │ Pending                             │
 * │ Rejected                            │
 * └─────────────────────────────────────┘
 *
 * + Company Table
 * + Pagination
 *
 * sab frontend ko milega.
 *
 * Example:
 *
 * GET /api/v1/companies?page=1&limit=10
 *
 * Search:
 *
 * GET /api/v1/companies?page=1&limit=10&search=Google
 *
 * Filter:
 *
 * GET /api/v1/companies?verificationStatus=VERIFIED
 */

export const getAdminCompaniesController = asyncHandler(async (req, res) => {
  if (req.user && (req.user.role === "recruiter" || req.user.role === "employer")) {
    const company = await getMyCompanyService(req.user.id);
    return res
      .status(200)
      .json(new ApiResponse(200, company, "Company fetched successfully."));
  }

  const result = await getAdminCompaniesService(req.validatedQuery);

  return res
    .status(200)
    .json(new ApiResponse(200, result, "Companies fetched successfully."));
});

/* -------------------------------------------------------------------------- */
/* 2. Admin Add Company                                                      */
/* -------------------------------------------------------------------------- */

/*
 * Admin Dashboard:
 *
 * Industry Partners
 *        ↓
 * Add Company
 *        ↓
 * Company Registration Form
 *        ↓
 * POST /companies/admin
 *
 * Admin company create karega.
 *
 * Service automatically:
 *
 * createdBy      = admin.id
 * createdByModel = "Admin"
 */

export const createAdminCompanyController = asyncHandler(async (req, res) => {
  const company = await createAdminCompanyService(req.validatedBody, req.user.id);

  return res
    .status(201)
    .json(new ApiResponse(201, company, "Company added successfully."));
});

/* -------------------------------------------------------------------------- */
/* 3. Import Companies                                                       */
/* -------------------------------------------------------------------------- */

/*
 * Admin CSV file upload karega.
 *
 * Example:
 *
 * POST /api/v1/companies/import
 *
 * Content-Type:
 *
 * multipart/form-data
 *
 * Field name:
 *
 * file
 *
 * Flow:
 *
 * CSV file
 *    ↓
 * multer
 *    ↓
 * req.file.buffer
 *    ↓
 * CSV → JSON
 *    ↓
 * importCompaniesService()
 *    ↓
 * MongoDB
 *
 * CSV example:
 *
 * organizationName,industry,officialEmail,contactNumber,location
 * Google,Technology,google@gmail.com,9876543210,Delhi
 * Microsoft,Technology,microsoft@gmail.com,9876543211,Noida
 */

export const importCompaniesController = asyncHandler(async (req, res) => {
  /* ---------------------------------------------------------------------- */
  /* Check CSV file                                                         */
  /* ---------------------------------------------------------------------- */

  if (!req.file) {
    throw new ApiError(400, "CSV file is required.");
  }

  /* ---------------------------------------------------------------------- */
  /* Convert CSV → JSON                                                     */
  /* ---------------------------------------------------------------------- */

  let companiesData;

  try {
    companiesData = parse(req.file.buffer.toString("utf-8"), {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });
  } catch (error) {
    throw new ApiError(400, "Invalid CSV file.");
  }

  /* ---------------------------------------------------------------------- */
  /* Validate parsed data                                                   */
  /* ---------------------------------------------------------------------- */

  if (!Array.isArray(companiesData) || companiesData.length === 0) {
    throw new ApiError(400, "No companies found in CSV file.");
  }

  /* ---------------------------------------------------------------------- */
  /* Import Companies                                                       */
  /* ---------------------------------------------------------------------- */

  const result = await importCompaniesService(companiesData, req.user.id);

  /* ---------------------------------------------------------------------- */
  /* Response                                                               */
  /* ---------------------------------------------------------------------- */

  return res
    .status(201)
    .json(new ApiResponse(201, result, "Companies imported successfully."));
});

/* -------------------------------------------------------------------------- */
/* 4. Export Companies                                                       */
/* -------------------------------------------------------------------------- */

/*
 * Admin Export button click karega.
 *
 * Example:
 *
 * GET /api/v1/companies/export
 *
 * Optional filters:
 *
 * ?search=Google
 *
 * ?verificationStatus=VERIFIED
 *
 *
 * Flow:
 *
 * MongoDB
 *    ↓
 * Service
 *    ↓
 * Companies JSON
 *    ↓
 * JSON → CSV
 *    ↓
 * CSV file download
 */

export const exportCompaniesController = asyncHandler(async (req, res) => {
  /* ---------------------------------------------------------------------- */
  /* Get companies from service                                             */
  /* ---------------------------------------------------------------------- */

  const companies = await exportCompaniesService(req.validatedQuery);

  /* ---------------------------------------------------------------------- */
  /* Convert MongoDB data → CSV                                             */
  /* ---------------------------------------------------------------------- */

  const fields = [
    "organizationName",
    "industry",
    "officialEmail",
    "contactNumber",
    "location",
    "companyDescription",
    "linkedin",
    "instagram",
    "twitter",
    "facebook",
    "website",
    "registrationDate",
    "verificationStatus",
    "createdBy",
    "createdByModel",
    "createdAt",
  ];

  const parser = new Parser({
    fields,
  });

  const csv = parser.parse(
    companies.map((company) => ({
      organizationName: company.organizationName || "",

      industry: company.industry || "",

      officialEmail: company.officialEmail || "",

      contactNumber: company.contactNumber || "",

      location: company.location || "",

      companyDescription: company.companyDescription || "",

      linkedin: company.linkedin || "",

      instagram: company.instagram || "",

      twitter: company.twitter || "",

      facebook: company.facebook || "",

      website: company.website || "",

      registrationDate: company.registrationDate
        ? new Date(company.registrationDate).toISOString().split("T")[0]
        : "",

      verificationStatus: company.verificationStatus || "",

      createdBy: company.createdBy || "",

      createdByModel: company.createdByModel || "",

      createdAt: company.createdAt
        ? new Date(company.createdAt).toISOString()
        : "",
    })),
  );

  /* ---------------------------------------------------------------------- */
  /* Send CSV file to browser                                               */
  /* ---------------------------------------------------------------------- */

  res.setHeader("Content-Type", "text/csv; charset=utf-8");

  res.setHeader("Content-Disposition", 'attachment; filename="companies.csv"');

  return res.status(200).send(csv);
});


/* -------------------------------------------------------------------------- */
/* 5. Get Admin Company By Id                                                 */
/* -------------------------------------------------------------------------- */

/*
 * Admin company details ke liye.
 *
 * Admin kisi bhi company ko dekh sakta hai.
 * Isliye recruiter ownership validation nahi lagega.
 *
 * Example:
 *
 * GET /api/v1/companies/:id
 */

export const getAdminCompanyByIdController = asyncHandler(
  async (req, res) => {
    const company = await getAdminCompanyByIdService(
      req.validatedParams.id
    );

    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          company,
          "Company details fetched successfully."
        )
      );
  }
);
