import mongoose from "mongoose";
import Company, {
  COMPANY_VERIFICATION_STATUS,
} from "../models/company.model.js";

import Job, { JOB_STATUS } from "../../job/models/job.model.js";

import Internship, {
  INTERNSHIP_STATUS,
} from "../../internship/models/internship.model.js";
import { escapeRegExp, escapeSearchTerm } from "../../../utils/regex.util.js";

/* ========================================================================== */
/*                         RECRUITER COMPANY APIs                             */
/* ========================================================================== */

/* -------------------------------------------------------------------------- */
/* Create Company                                                             */
/* -------------------------------------------------------------------------- */

/*
 * Recruiter/Admin dono company create kar sakte hain.
 *
 * Repository ka kaam sirf database mein company create karna hai.
 *
 * createdBy aur createdByModel service layer se set honge.
 */
export const createCompany = async (companyData) => {
  return await Company.create(companyData);
};

/* -------------------------------------------------------------------------- */
/* Find Company By ID                                                         */
/* -------------------------------------------------------------------------- */

/*
 * MongoDB _id ke through company find karta hai.
 *
 * Used for:
 *
 * - Get company
 * - Update company
 * - Delete company
 * - Ownership validation
 */
export const findCompanyById = async (companyId) => {
  return await Company.findById(companyId);
};

/* -------------------------------------------------------------------------- */
/* Find Company By Email                                                      */
/* -------------------------------------------------------------------------- */

/*
 * Official email ke through company find karta hai.
 *
 * Duplicate email checking ke liye use hoga.
 */
export const findCompanyByEmail = async (officialEmail) => {
  return await Company.findOne({
    officialEmail,
  });
};

/* -------------------------------------------------------------------------- */
/* Find Company By Recruiter ID                                               */
/* -------------------------------------------------------------------------- */

/*
 * Current recruiter ki company find karta hai.
 *
 * Important:
 *
 * Same organizationName / officialEmail different recruiters
 * use kar sakte hain.
 *
 * Isliye recruiter ki company createdBy + createdByModel
 * ke basis par identify hogi.
 */
export const findCompanyByRecruiterId = async (recruiterIdOrUserId) => {
  if (!recruiterIdOrUserId) return null;

  let recruiterId = recruiterIdOrUserId;
  let recruiterEmail = null;

  try {
    const Recruiter = (await import("../../recruiter/models/recruiter.model.js")).default;
    const isValidObjId = mongoose.Types.ObjectId.isValid(recruiterIdOrUserId);

    // Deterministic lookup: First resolve by the authenticated userId
    let rec = await Recruiter.findOne({
      userId: isValidObjId ? new mongoose.Types.ObjectId(recruiterIdOrUserId) : recruiterIdOrUserId,
    }).select("_id personalEmail companyId");

    // Fall back to recruiter _id only if not found by userId
    if (!rec && isValidObjId) {
      rec = await Recruiter.findById(recruiterIdOrUserId).select("_id personalEmail companyId");
    }

    if (rec) {
      if (rec.companyId) {
        const linkedCompany = await Company.findById(rec.companyId);
        if (linkedCompany) {
          return linkedCompany;
        }
      }

      recruiterId = rec._id;
      recruiterEmail = rec.personalEmail;
    }
  } catch {}

  const ids = [];
  if (mongoose.Types.ObjectId.isValid(recruiterId)) {
    ids.push(new mongoose.Types.ObjectId(recruiterId));
  }
  if (mongoose.Types.ObjectId.isValid(recruiterIdOrUserId)) {
    ids.push(new mongoose.Types.ObjectId(recruiterIdOrUserId));
  }

  const orConditions = [
    { createdBy: { $in: ids } },
    { recruiterId: { $in: ids } },
  ];

  if (recruiterEmail) {
    orConditions.push({ officialEmail: recruiterEmail.toLowerCase() });
  }

  let company = await Company.findOne({
    $or: orConditions,
  });

  if (!company) {
    try {
      const Recruiter = (await import("../../recruiter/models/recruiter.model.js")).default;
      const isValidObjId = mongoose.Types.ObjectId.isValid(recruiterIdOrUserId);
      const rec = await Recruiter.findOne({
        $or: [
          { userId: isValidObjId ? new mongoose.Types.ObjectId(recruiterIdOrUserId) : recruiterIdOrUserId },
          { _id: isValidObjId ? new mongoose.Types.ObjectId(recruiterIdOrUserId) : null },
        ],
      });

      const { isManagedHiringRecruiter } = await import(
        "../../recruiter/services/managedHiringLimits.service.js"
      );

      if (
        rec &&
        (rec.isAdminManaged ||
          rec.isManagedHiringHr ||
          isManagedHiringRecruiter(rec, rec.personalEmail || rec.companyEmail))
      ) {
        company = await Company.findOne({
          $or: [
            { organizationName: "HireShala Managed Hiring" },
            { organizationName: "HireShala" },
            { officialEmail: "recruiter@hireshala.com" },
          ],
        });

        if (!company) {
          company = await Company.create({
            organizationName: rec.companyName || "HireShala Managed Hiring",
            industry: "Human Resources / Staffing",
            companySize: "51-200",
            officialEmail: rec.personalEmail || "recruiter@hireshala.com",
            contactNumber: rec.contactNumber || "9876543210",
            location: "India",
            headquartersLocation: "India",
            fullAddress: "India",
            verificationStatus: "VERIFIED",
            showInDirectory: false,
            createdBy: rec._id,
            createdByModel: "Recruiter",
            recruiterId: rec._id,
          });
        }
      }
    } catch (autoErr) {
      console.warn("Auto-company lookup fallback error:", autoErr?.message);
    }
  }

  if (!company) {
    company = await findCompanyByRecruiterCompanyName(recruiterIdOrUserId);
  }

  return company;
};

/*
 * Last resort for a recruiter who joined an existing company but was never linked to
 * its record: use the company name on their profile. A verified company is preferred
 * over a pending one; rejected companies are never matched. Read-only.
 */
const escapeNameForRegex = (value) =>
  escapeRegExp(String(value || "").slice(0, 200));

const findCompanyByRecruiterCompanyName = async (recruiterIdOrUserId) => {
  try {
    const Recruiter = (await import("../../recruiter/models/recruiter.model.js")).default;
    const isValidObjId = mongoose.Types.ObjectId.isValid(recruiterIdOrUserId);
    const id = isValidObjId ? new mongoose.Types.ObjectId(recruiterIdOrUserId) : recruiterIdOrUserId;

    const recruiter = await Recruiter.findOne({ $or: [{ userId: id }, { _id: id }] });
    const name = String(recruiter?.companyName || "").trim();
    if (!name) return null;

    const nameMatch = { $regex: new RegExp(`^${escapeNameForRegex(name)}$`, "i") };

    const verified = await Company.findOne({
      organizationName: nameMatch,
      verificationStatus: COMPANY_VERIFICATION_STATUS.VERIFIED,
    });
    if (verified) return verified;

    return await Company.findOne({
      organizationName: nameMatch,
      verificationStatus: COMPANY_VERIFICATION_STATUS.PENDING,
    });
  } catch {
    return null;
  }
};

/* -------------------------------------------------------------------------- */
/* Update Company                                                             */
/* -------------------------------------------------------------------------- */

/*
 * Existing company ko update karta hai.
 *
 * new: true
 * -> Updated company return karega.
 *
 * runValidators: true
 * -> Mongoose validators update ke time bhi run honge.
 */
export const updateCompany = async (companyId, updateData) => {
  return await Company.findByIdAndUpdate(companyId, updateData, {
    new: true,
    runValidators: true,
  });
};

/* -------------------------------------------------------------------------- */
/* Delete Company                                                             */
/* -------------------------------------------------------------------------- */

/*
 * Company ko database se delete karta hai.
 */
export const deleteCompany = async (companyId) => {
  return await Company.findByIdAndDelete(companyId);
};

/* ========================================================================== */
/*                         PUBLIC COMPANY APIs                                */
/* ========================================================================== */

/* -------------------------------------------------------------------------- */
/* Get All Verified Company Logos                                             */
/* -------------------------------------------------------------------------- */

/*
 * Landing page par verified companies ke logos
 * show karne ke liye.
 *
 * Sirf VERIFIED companies return hongi.
 */
export const getAllCompanyLogos = async () => {
  return await Company.find({
    verificationStatus: COMPANY_VERIFICATION_STATUS.VERIFIED,
  })
    .select("organizationName logo")
    .lean();
};

/*
 * Public Homepage logos API.
 * Returns ONLY companies that belong to the Website Logo section (isWebsiteLogo: true)
 * and have showOnWebsite: true with a valid logo or logoKey.
 */
export const getHomepageLogos = async (limit = 30) => {
  return await Company.find({
    isWebsiteLogo: true,
    showOnWebsite: true,
    $or: [
      { logo: { $exists: true, $ne: "" } },
      { logoKey: { $exists: true, $ne: "" } },
    ],
  })
    .select("organizationName logo website industry logoKey showOnWebsite")
    .limit(limit)
    .lean();
};

/*
 * Get all Website Logo section records for Admin (both Visible and Hidden).
 */
export const getAdminWebsiteLogos = async () => {
  return await Company.find({ isWebsiteLogo: true })
    .sort({ createdAt: -1 })
    .lean();
};

/*
 * Create new Website Logo record.
 */
export const createWebsiteLogoRepo = async (data, adminId = null) => {
  return await Company.create({
    organizationName: data.name || data.organizationName,
    website: data.website || "",
    logo: data.logoUrl || data.logo || "",
    logoKey: data.logoKey || (data.name ? data.name.toLowerCase().trim() : ""),
    showOnWebsite: data.visible !== undefined ? Boolean(data.visible) : (data.showOnWebsite !== undefined ? Boolean(data.showOnWebsite) : true),
    isWebsiteLogo: true,
    verificationStatus: COMPANY_VERIFICATION_STATUS.VERIFIED,
    createdBy: adminId || null,
    createdByModel: "Admin",
    industry: data.industry || "Technology",
    location: data.location || "Global",
  });
};

/*
 * Update existing Website Logo record.
 */
export const updateWebsiteLogoRepo = async (id, data) => {
  const update = {};
  if (data.name !== undefined) update.organizationName = String(data.name).trim();
  if (data.organizationName !== undefined) update.organizationName = String(data.organizationName).trim();
  if (data.website !== undefined) update.website = data.website ? String(data.website).trim() : "";
  if (data.logoUrl !== undefined) update.logo = data.logoUrl ? String(data.logoUrl).trim() : "";
  if (data.logo !== undefined) update.logo = data.logo ? String(data.logo).trim() : "";
  if (data.logoKey !== undefined) update.logoKey = String(data.logoKey).trim();
  else if (data.name) update.logoKey = String(data.name).toLowerCase().trim();
  if (data.visible !== undefined) update.showOnWebsite = Boolean(data.visible);
  if (data.showOnWebsite !== undefined) update.showOnWebsite = Boolean(data.showOnWebsite);

  return await Company.findOneAndUpdate(
    { _id: id, isWebsiteLogo: true },
    { $set: update },
    { new: true, returnDocument: 'after', runValidators: true }
  ).lean();
};

/*
 * Delete Website Logo record.
 */
export const deleteWebsiteLogoRepo = async (id) => {
  return await Company.findOneAndDelete({ _id: id, isWebsiteLogo: true }).lean();
};

/*
 * Update Website Logo visibility.
 */
export const updateWebsiteLogoVisibilityRepo = async (id, showOnWebsite) => {
  return await Company.findOneAndUpdate(
    { _id: id, isWebsiteLogo: true },
    { $set: { showOnWebsite: Boolean(showOnWebsite) } },
    { new: true, runValidators: true }
  ).lean();
};

/*
 * Update company homepage logo visibility (Admin).
 */
export const updateCompanyHomepageVisibility = async (
  companyId,
  showOnWebsite,
) => {
  return await Company.findByIdAndUpdate(
    companyId,
    {
      $set: {
        showOnWebsite: Boolean(showOnWebsite),
      },
    },
    {
      new: true,
      runValidators: true,
    },
  )
    .select("_id organizationName showOnWebsite updatedAt")
    .lean();
};

/*
 * Update company directory / partner-list visibility (Admin).
 */
export const updateCompanyDirectoryVisibility = async (
  companyId,
  showInDirectory,
) => {
  return await Company.findByIdAndUpdate(
    companyId,
    {
      $set: {
        showInDirectory: Boolean(showInDirectory),
      },
    },
    {
      returnDocument: "after",
      runValidators: true,
    },
  ).lean();
};

/* ========================================================================== */
/*                         ADMIN COMPANY APIs                                 */
/* ========================================================================== */

/* -------------------------------------------------------------------------- */
/* Admin Company Dashboard                                                    */
/* -------------------------------------------------------------------------- */

/*
 * Admin Dashboard ke main GET API ke liye.
 *
 * Ye table ka data return karega:
 *
 * - S.No frontend handle karega
 * - Logo
 * - Company
 * - Industry
 * - Recruiters
 * - Active Jobs
 * - Applications
 * - Verification Status
 * - Last Activity
 *
 * Location yahan intentionally nahi li ja rahi
 * kyunki Admin Dashboard table mein location nahi hai.
 *
 *
 * Same organization ke multiple recruiters ho sakte hain.
 *
 * Example:
 *
 * Google -> Recruiter 1
 * Google -> Recruiter 2
 * Google -> Recruiter 3
 *
 * Database:
 * 3 Company documents
 *
 * Dashboard:
 * Google -> Recruiters: 3
 *
 * Isliye organizationName ke basis par group karenge.
 */
export const getAdminCompanies = async ({
  page = 1,
  limit = 10,
  search,
  verificationStatus,
} = {}) => {
  const matchStage = {};

  /* ------------------------------------------------------------------------ */
  /* Search Filter                                                            */
  /* ------------------------------------------------------------------------ */

  const escapedSearch = escapeSearchTerm(search);
  if (escapedSearch) {
    matchStage.organizationName = {
      $regex: escapedSearch,
      $options: "i",
    };
  }

  /* ------------------------------------------------------------------------ */
  /* Verification Status Filter                                               */
  /* ------------------------------------------------------------------------ */

  if (verificationStatus) {
    matchStage.verificationStatus = verificationStatus;
  }

  return await Company.aggregate([
    /* ---------------------------------------------------------------------- */
    /* 1. Filter Companies                                                    */
    /* ---------------------------------------------------------------------- */

    {
      $match: matchStage,
    },

    /* ---------------------------------------------------------------------- */
    /* 2. Group Same Organization                                              */
    /* ---------------------------------------------------------------------- */

    {
      $group: {
        _id: "$organizationName",

        organizationName: {
          $first: "$organizationName",
        },

        industry: {
          $first: "$industry",
        },

        logo: {
          $first: "$logo",
        },

        website: {
          $first: "$website",
        },

        showOnWebsite: {
          $first: "$showOnWebsite",
        },

        createdAt: {
          $first: "$createdAt",
        },

        verificationStatus: {
          $first: "$verificationStatus",
        },

        recruiterCount: {
          $sum: 1,
        },

        /*
         * Same organization ke saare company IDs
         * ek array mein collect kar rahe hain.
         *
         * In IDs ko Jobs aur Internships ke
         * companyId ke saath match karenge.
         */
        companyIds: {
          $push: "$_id",
        },

        lastActivity: {
          $max: "$updatedAt",
        },
      },
    },

    /* ---------------------------------------------------------------------- */
    /* 3. Sort & Paginate Before Lookups                                      */
    /* ---------------------------------------------------------------------- */

    {
      $sort: {
        lastActivity: -1,
      },
    },

    {
      $skip: (page - 1) * limit,
    },

    {
      $limit: limit,
    },

    /* ---------------------------------------------------------------------- */
    /* 4. Get Related Jobs (ID & status only for current page)                */
    /* ---------------------------------------------------------------------- */

    {
      $lookup: {
        from: "jobs",
        localField: "companyIds",
        foreignField: "companyId",
        pipeline: [{ $project: { _id: 1, status: 1 } }],
        as: "jobs",
      },
    },

    /* ---------------------------------------------------------------------- */
    /* 5. Calculate Active Jobs                                               */
    /* ---------------------------------------------------------------------- */

    {
      $set: {
        activeJobs: {
          $size: {
            $filter: {
              input: "$jobs",
              as: "job",
              cond: {
                $eq: ["$$job.status", JOB_STATUS.PUBLISHED],
              },
            },
          },
        },
      },
    },

    /* ---------------------------------------------------------------------- */
    /* 6. Get Related Internships (ID only for current page)                  */
    /* ---------------------------------------------------------------------- */

    {
      $lookup: {
        from: "internships",
        localField: "companyIds",
        foreignField: "companyId",
        pipeline: [{ $project: { _id: 1 } }],
        as: "internships",
      },
    },

    /* ---------------------------------------------------------------------- */
    /* 7. Count Job & Internship Applications (current page only)             */
    /* ---------------------------------------------------------------------- */

    {
      $lookup: {
        from: "applications",
        localField: "jobs._id",
        foreignField: "jobId",
        pipeline: [{ $count: "count" }],
        as: "jobApplicationCounts",
      },
    },

    {
      $lookup: {
        from: "applications",
        localField: "internships._id",
        foreignField: "internshipId",
        pipeline: [{ $count: "count" }],
        as: "internshipApplicationCounts",
      },
    },

    /* ---------------------------------------------------------------------- */
    /* 8. Calculate Application Counts                                        */
    /* ---------------------------------------------------------------------- */

    {
      $set: {
        jobApplicationCount: {
          $ifNull: [{ $arrayElemAt: ["$jobApplicationCounts.count", 0] }, 0],
        },

        internshipApplicationCount: {
          $ifNull: [{ $arrayElemAt: ["$internshipApplicationCounts.count", 0] }, 0],
        },
      },
    },

    /* ---------------------------------------------------------------------- */
    /* 9. Calculate Total Applications                                        */
    /* ---------------------------------------------------------------------- */

    {
      $set: {
        applications: {
          $add: ["$jobApplicationCount", "$internshipApplicationCount"],
        },
      },
    },

    /* ---------------------------------------------------------------------- */
    /* 10. Final Response                                                     */
    /* ---------------------------------------------------------------------- */

    {
      $project: {
        _id: { $arrayElemAt: ["$companyIds", 0] },

        id: { $arrayElemAt: ["$companyIds", 0] },

        organizationName: 1,

        companyName: "$organizationName",

        name: "$organizationName",

        industry: 1,

        logo: 1,

        logoUrl: "$logo",

        companyIcon: "$logo",

        website: 1,

        companyWebsite: "$website",

        showOnWebsite: { $ifNull: ["$showOnWebsite", false] },

        recruiterCount: 1,

        activeJobs: 1,

        applications: 1,

        verificationStatus: 1,

        lastActivity: 1,

        createdAt: 1,
      },
    },
  ]);
};

/* -------------------------------------------------------------------------- */
/* Admin Company Count                                                         */
/* -------------------------------------------------------------------------- */

/*
 * Admin Dashboard ke pagination ke liye
 * total matching companies count karta hai.
 *
 * Important:
 * getAdminCompanies() mein jo search aur
 * verificationStatus filters hain,
 * wahi filters yahan bhi use honge.
 *
 * Pagination yahan nahi lagegi.
 *
 * Example:
 *
 * search = "google"
 * verificationStatus = "VERIFIED"
 *
 * to sirf matching companies ka total count milega.
 */

export const getAdminCompaniesCount = async ({
  search,
  verificationStatus,
} = {}) => {
  const matchStage = {};

  /* ------------------------------------------------------------------------ */
  /* Search Filter                                                            */
  /* ------------------------------------------------------------------------ */

  const escapedSearch = escapeSearchTerm(search);
  if (escapedSearch) {
    matchStage.organizationName = {
      $regex: escapedSearch,
      $options: "i",
    };
  }

  /* ------------------------------------------------------------------------ */
  /* Verification Status Filter                                               */
  /* ------------------------------------------------------------------------ */

  if (verificationStatus) {
    matchStage.verificationStatus = verificationStatus;
  }

  /* ------------------------------------------------------------------------ */
  /* Count Unique Organizations                                               */
  /* ------------------------------------------------------------------------ */

  const result = await Company.aggregate([
    {
      $match: matchStage,
    },

    /*
     * Same organization ko ek company count karo.
     */
    {
      $group: {
        _id: "$organizationName",
      },
    },

    /*
     * Ab unique organizations count karo.
     */
    {
      $count: "total",
    },
  ]);

  return result[0]?.total || 0;
};

/* -------------------------------------------------------------------------- */
/* Admin Company Dashboard Stats                                              */
/* -------------------------------------------------------------------------- */

/*
 * Screenshot ke top cards ke liye EXACT stats:
 *
 * 1. Total Companies
 * 2. Verified Companies
 * 3. Pending Verifications
 * 4. Active Hiring Companies
 * 5. Total Recruiters
 * 6. Active Job Postings
 *
 * Rejected Companies yahan nahi hai.
 */
export const getAdminCompanyStats = async () => {
  const result = await Company.aggregate([
    /* ---------------------------------------------------------------------- */
    /* 1. Group Companies By Organization                                    */
    /* ---------------------------------------------------------------------- */

    /*
     * Same organization ke multiple recruiter records
     * ko ek organization maana jayega.
     */
    {
      $group: {
        _id: "$organizationName",

        verificationStatus: {
          $first: "$verificationStatus",
        },

        /*
         * Is organization ke total recruiter records.
         */
        recruiterCount: {
          $sum: 1,
        },

        /*
         * Related company IDs.
         */
        companyIds: {
          $push: "$_id",
        },
      },
    },

    /* ---------------------------------------------------------------------- */
    /* 2. Get Jobs (published IDs + status only)                              */
    /* ---------------------------------------------------------------------- */

    {
      $lookup: {
        from: "jobs",
        localField: "companyIds",
        foreignField: "companyId",
        pipeline: [
          { $match: { status: JOB_STATUS.PUBLISHED } },
          { $project: { _id: 1, status: 1 } },
        ],
        as: "jobs",
      },
    },

    /* ---------------------------------------------------------------------- */
    /* 3. Get Internships (published IDs + status only)                       */
    /* ---------------------------------------------------------------------- */

    {
      $lookup: {
        from: "internships",
        localField: "companyIds",
        foreignField: "companyId",
        pipeline: [
          { $match: { status: INTERNSHIP_STATUS.PUBLISHED } },
          { $project: { _id: 1, status: 1 } },
        ],
        as: "internships",
      },
    },

    /* ---------------------------------------------------------------------- */
    /* 4. Calculate Organization Hiring Status                                */
    /* ---------------------------------------------------------------------- */

    /*
     * Active Hiring Company:
     *
     * Organization ke paas at least ek
     * PUBLISHED Job ya PUBLISHED Internship hai.
     *
     * Isliye active hiring company ko
     * organization level par count karenge.
     */
    {
      $set: {
        isActiveHiringCompany: {
          $or: [
            {
              $gt: [
                {
                  $size: {
                    $filter: {
                      input: "$jobs",
                      as: "job",
                      cond: {
                        $eq: ["$$job.status", JOB_STATUS.PUBLISHED],
                      },
                    },
                  },
                },
                0,
              ],
            },

            {
              $gt: [
                {
                  $size: {
                    $filter: {
                      input: "$internships",
                      as: "internship",
                      cond: {
                        $eq: [
                          "$$internship.status",
                          INTERNSHIP_STATUS.PUBLISHED,
                        ],
                      },
                    },
                  },
                },
                0,
              ],
            },
          ],
        },

        /* ------------------------------------------------------------------ */
        /* Active Job Postings                                                */
        /* ------------------------------------------------------------------ */

        /*
         * Active Job Postings mein sirf Job module count hoga.
         *
         * Internship yahan count nahi hogi.
         */
        activeJobCount: {
          $size: {
            $filter: {
              input: "$jobs",
              as: "job",
              cond: {
                $eq: ["$$job.status", JOB_STATUS.PUBLISHED],
              },
            },
          },
        },
      },
    },

    /* ---------------------------------------------------------------------- */
    /* 5. Calculate Final Dashboard Stats                                     */
    /* ---------------------------------------------------------------------- */

    {
      $group: {
        _id: null,

        /* ------------------------- Total Companies ------------------------ */

        /*
         * Total unique organizations.
         */
        totalCompanies: {
          $sum: 1,
        },

        /* ----------------------- Verified Companies ----------------------- */

        verifiedCompanies: {
          $sum: {
            $cond: [
              {
                $eq: [
                  "$verificationStatus",
                  COMPANY_VERIFICATION_STATUS.VERIFIED,
                ],
              },
              1,
              0,
            ],
          },
        },

        /* ------------------------ Pending Companies ----------------------- */

        pendingVerifications: {
          $sum: {
            $cond: [
              {
                $eq: [
                  "$verificationStatus",
                  COMPANY_VERIFICATION_STATUS.PENDING,
                ],
              },
              1,
              0,
            ],
          },
        },

        /* --------------------- Active Hiring Companies -------------------- */

        /*
         * Sirf organizations jinke paas
         * active Job ya Internship hai.
         */
        activeHiringCompanies: {
          $sum: {
            $cond: ["$isActiveHiringCompany", 1, 0],
          },
        },

        /* -------------------------- Recruiters ---------------------------- */

        /*
         * Saare company recruiter records ka total.
         */
        totalRecruiters: {
          $sum: "$recruiterCount",
        },

        /* ----------------------- Active Job Postings ----------------------- */

        /*
         * Sirf published Jobs.
         *
         * Internships ko include nahi kar rahe.
         */
        activeJobPostings: {
          $sum: "$activeJobCount",
        },
      },
    },

    /* ---------------------------------------------------------------------- */
    /* 6. Final Stats Response                                                */
    /* ---------------------------------------------------------------------- */

    {
      $project: {
        _id: 0,

        totalCompanies: 1,
        verifiedCompanies: 1,
        pendingVerifications: 1,

        activeHiringCompanies: 1,
        totalRecruiters: 1,
        activeJobPostings: 1,
      },
    },
  ]);

  /* ------------------------------------------------------------------------ */
  /* Default Stats                                                            */
  /* ------------------------------------------------------------------------ */

  /*
   * Agar database mein koi company nahi hai,
   * to saare dashboard stats 0 return honge.
   */
  return (
    result[0] || {
      totalCompanies: 0,
      verifiedCompanies: 0,
      pendingVerifications: 0,

      activeHiringCompanies: 0,
      totalRecruiters: 0,
      activeJobPostings: 0,
    }
  );
};

/* ========================================================================== */
/*                         ADMIN ADD COMPANY                                  */
/* ========================================================================== */

/* -------------------------------------------------------------------------- */
/* Create Admin Company                                                       */
/* -------------------------------------------------------------------------- */

/*
 * Admin Dashboard ke "Add Company" button se
 * company create hogi.
 *
 * Service layer:
 *
 * createdBy      -> Admin ID
 * createdByModel -> "Admin"
 *
 * set karegi.
 *
 * Repository ka kaam sirf database mein document create karna hai.
 */
export const createAdminCompany = async (companyData) => {
  return await Company.create(companyData);
};

/* ========================================================================== */
/*                         ADMIN EXPORT COMPANY                               */
/* ========================================================================== */

/* -------------------------------------------------------------------------- */
/* Get Companies For Export                                                   */
/* -------------------------------------------------------------------------- */

/*
 * Admin "Export CSV" button click karega.
 *
 * Ye function complete matching company records
 * database se fetch karega.
 *
 * Pagination nahi hogi,
 * kyunki export mein saare matching records chahiye.
 *
 * CSV/Excel conversion service layer mein hoga.
 */
export const getCompaniesForExport = async ({
  search,
  verificationStatus,
} = {}) => {
  const matchStage = {};

  /* ------------------------------------------------------------------------ */
  /* Search Filter                                                            */
  /* ------------------------------------------------------------------------ */

  const escapedSearch = escapeSearchTerm(search);
  if (escapedSearch) {
    matchStage.organizationName = {
      $regex: escapedSearch,
      $options: "i",
    };
  }

  /* ------------------------------------------------------------------------ */
  /* Verification Status Filter                                               */
  /* ------------------------------------------------------------------------ */

  if (verificationStatus) {
    matchStage.verificationStatus = verificationStatus;
  }

  /* ------------------------------------------------------------------------ */
  /* Fetch Export Data                                                        */
  /* ------------------------------------------------------------------------ */

  /*
   * Export mein company ke relevant fields.
   *
   * Location include ki ja rahi hai because
   * export file table se alag complete company data ho sakta hai.
   */
  return await Company.find(matchStage)
    .select(
      "organizationName industry officialEmail " +
        "isEmailVerified companyDescription contactNumber " +
        "location linkedin instagram twitter facebook website " +
        "registrationDate logo verificationStatus " +
        "createdBy createdByModel",
    )
    .sort({
      organizationName: 1,
    })
    .lean();
};

/* ========================================================================== */
/*                         ADMIN IMPORT COMPANY                               */
/* ========================================================================== */

/* -------------------------------------------------------------------------- */
/* Import Companies                                                           */
/* -------------------------------------------------------------------------- */

/*
 * Admin "Import Companies" button se CSV/Excel file upload karega.
 *
 * File parsing:
 *
 * Controller
 *     ↓
 * Service
 *     ↓
 * CSV / Excel data parse
 *     ↓
 * companies[]
 *     ↓
 * Repository
 *     ↓
 * MongoDB
 *
 * Repository ko already parsed JavaScript objects milenge.
 *
 * File parsing repository ka kaam nahi hai.
 */
export const importCompanies = async (companies) => {
  return await Company.insertMany(companies, {
    ordered: false,
  });
};

/* ========================================================================== */
/*                    DIRECTORY & NOT LISTED REPOSITORY APIS                  */
/* ========================================================================== */

/* -------------------------------------------------------------------------- */
/* Get Directory Companies                                                    */
/* -------------------------------------------------------------------------- */

export const getDirectoryCompanies = async ({
  page = 1,
  limit = 10,
  search,
  companyType,
  industry,
} = {}) => {
  const matchStage = {
    verificationStatus: COMPANY_VERIFICATION_STATUS.VERIFIED,
    showInDirectory: { $ne: false },
  };

  const escapedSearch = escapeSearchTerm(search);
  if (escapedSearch) {
    matchStage.organizationName = {
      $regex: escapedSearch,
      $options: "i",
    };
  }

  const escapedCompanyType = escapeSearchTerm(companyType);
  if (escapedCompanyType && companyType.trim().toLowerCase() !== "all") {
    matchStage.companyType = {
      $regex: `^${escapedCompanyType}$`,
      $options: "i",
    };
  }

  const escapedIndustry = escapeSearchTerm(industry);
  if (escapedIndustry && industry.trim().toLowerCase() !== "all") {
    matchStage.industry = {
      $regex: `^${escapedIndustry}$`,
      $options: "i",
    };
  }

  const pipeline = [
    { $match: matchStage },
    { $sort: { organizationName: 1 } },
    { $skip: (page - 1) * limit },
    { $limit: limit },

    // Calculate totalRecruiters
    {
      $lookup: {
        from: "recruiters",
        let: {
          compId: "$_id",
          creatorId: "$createdBy",
          creatorModel: "$createdByModel",
        },
        pipeline: [
          {
            $match: {
              $expr: {
                $or: [
                  { $eq: ["$companyId", "$$compId"] },
                  {
                    $and: [
                      { $eq: ["$_id", "$$creatorId"] },
                      { $eq: ["$$creatorModel", "Recruiter"] },
                      { $in: ["$companyId", [null, "$$compId"]] },
                    ],
                  },
                ],
              },
            },
          },
          { $count: "count" },
        ],
        as: "recruitersLookup",
      },
    },

    // Lookup jobs (active/published posts only)
    {
      $lookup: {
        from: "jobs",
        let: { compId: "$_id" },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ["$companyId", "$$compId"] },
                  { $ne: ["$status", "DRAFT"] },
                  { $ne: ["$status", "REJECTED"] },
                ],
              },
            },
          },
        ],
        as: "jobsList",
      },
    },

    // Lookup internships (active/published posts only)
    {
      $lookup: {
        from: "internships",
        let: { compId: "$_id" },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ["$companyId", "$$compId"] },
                  { $ne: ["$status", "DRAFT"] },
                  { $ne: ["$status", "REJECTED"] },
                ],
              },
            },
          },
        ],
        as: "internshipsList",
      },
    },

    // Lookup applications for totalSelections
    {
      $lookup: {
        from: "applications",
        let: { jobIds: "$jobsList._id", internIds: "$internshipsList._id" },
        pipeline: [
          {
            $match: {
              $expr: {
                $or: [
                  { $in: ["$jobId", { $ifNull: ["$$jobIds", []] }] },
                  { $in: ["$internshipId", { $ifNull: ["$$internIds", []] }] },
                ],
              },
            },
          },
          { $count: "count" },
        ],
        as: "applicationsLookup",
      },
    },

    // Compute metrics
    {
      $set: {
        totalRecruiters: {
          $ifNull: [{ $arrayElemAt: ["$recruitersLookup.count", 0] }, 0],
        },
        totalPost: {
          $add: [
            { $size: { $ifNull: ["$jobsList", []] } },
            { $size: { $ifNull: ["$internshipsList", []] } },
          ],
        },
        totalSelections: {
          $ifNull: [{ $arrayElemAt: ["$applicationsLookup.count", 0] }, 0],
        },
      },
    },

    // Project public fields (alias companyIcon in JS to avoid transferring $logo twice in BSON)
    {
      $project: {
        _id: 1,
        id: "$_id",
        organizationName: 1,
        companyName: "$organizationName",
        logo: { $ifNull: ["$logo", ""] },
        website: { $ifNull: ["$website", ""] },
        companyWebsite: { $ifNull: ["$website", ""] },
        officialEmail: { $ifNull: ["$officialEmail", ""] },
        contactEmail: { $ifNull: ["$officialEmail", ""] },
        yearFounded: { $ifNull: ["$yearFounded", ""] },
        establishedYear: { $ifNull: ["$yearFounded", ""] },
        fullAddress: { $ifNull: ["$fullAddress", ""] },
        industry: { $ifNull: ["$industry", "Technology"] },
        companyType: { $ifNull: ["$companyType", ""] },
        location: { $ifNull: ["$location", ""] },
        verificationStatus: 1,
        totalRecruiters: 1,
        totalPost: 1,
        totalSelections: 1,
        createdAt: 1,
      },
    },
  ];

  const rows = await Company.aggregate(pipeline);
  return rows.map((row) => ({
    ...row,
    companyIcon: row.logo ?? "",
  }));
};

/* -------------------------------------------------------------------------- */
/* Get Directory Companies Count                                              */
/* -------------------------------------------------------------------------- */

export const getDirectoryCompaniesCount = async ({
  search,
  companyType,
  industry,
} = {}) => {
  const matchStage = {
    verificationStatus: COMPANY_VERIFICATION_STATUS.VERIFIED,
    showInDirectory: { $ne: false },
  };

  const escapedSearch = escapeSearchTerm(search);
  if (escapedSearch) {
    matchStage.organizationName = {
      $regex: escapedSearch,
      $options: "i",
    };
  }

  const escapedCompanyType = escapeSearchTerm(companyType);
  if (escapedCompanyType && companyType.trim().toLowerCase() !== "all") {
    matchStage.companyType = {
      $regex: `^${escapedCompanyType}$`,
      $options: "i",
    };
  }

  const escapedIndustry = escapeSearchTerm(industry);
  if (escapedIndustry && industry.trim().toLowerCase() !== "all") {
    matchStage.industry = {
      $regex: `^${escapedIndustry}$`,
      $options: "i",
    };
  }

  return await Company.countDocuments(matchStage);
};

/* -------------------------------------------------------------------------- */
/* Get Not Listed Companies                                                   */
/* -------------------------------------------------------------------------- */

export const getNotListedCompanies = async ({
  page = 1,
  limit = 10,
  search,
} = {}) => {
  const matchStage = {
    verificationStatus: COMPANY_VERIFICATION_STATUS.PENDING,
    showInDirectory: { $ne: false },
  };

  const escapedNotListedSearch = escapeSearchTerm(search);
  if (escapedNotListedSearch) {
    matchStage.organizationName = {
      $regex: escapedNotListedSearch,
      $options: "i",
    };
  }

  const pipeline = [
    { $match: matchStage },
    { $sort: { createdAt: -1 } },
    { $skip: (page - 1) * limit },
    { $limit: limit },

    // Lookup recruiter submitter
    {
      $lookup: {
        from: "recruiters",
        let: { compId: "$_id", creatorId: "$createdBy", recId: "$recruiterId" },
        pipeline: [
          {
            $match: {
              $expr: {
                $or: [
                  { $eq: ["$_id", "$$creatorId"] },
                  { $eq: ["$_id", "$$recId"] },
                  { $eq: ["$companyId", "$$compId"] },
                ],
              },
            },
          },
          { $limit: 1 },
        ],
        as: "recruiterDoc",
      },
    },

    {
      $set: {
        recruiter: { $arrayElemAt: ["$recruiterDoc", 0] },
      },
    },

    {
      $project: {
        _id: 1,
        id: "$_id",
        organizationName: 1,
        companyName: "$organizationName",
        recruiterName: {
          $ifNull: [
            {
              $concat: [
                { $ifNull: ["$recruiter.firstName", ""] },
                " ",
                { $ifNull: ["$recruiter.lastName", ""] },
              ],
            },
            "Not Available",
          ],
        },
        workEmail: {
          $ifNull: [
            "$recruiter.companyEmail",
            { $ifNull: ["$recruiter.personalEmail", { $ifNull: ["$officialEmail", ""] }] },
          ],
        },
        contactEmail: {
          $ifNull: [
            "$recruiter.companyEmail",
            { $ifNull: ["$recruiter.personalEmail", { $ifNull: ["$officialEmail", ""] }] },
          ],
        },
        mobileNo: {
          $ifNull: [
            "$recruiter.contactNumber",
            { $ifNull: ["$recruiter.contactNo", { $ifNull: ["$contactNumber", ""] }] },
          ],
        },
        website: { $ifNull: ["$website", ""] },
        companyWebsite: { $ifNull: ["$website", ""] },
        companyType: { $ifNull: ["$companyType", ""] },
        location: { $ifNull: ["$location", ""] },
        industry: { $ifNull: ["$industry", ""] },
        logo: { $ifNull: ["$logo", ""] },
        status: { $literal: "Pending Approval" },
        verificationStatus: 1,
        requestedAt: "$createdAt",
        createdAt: 1,
        totalRecruiters: { $literal: 1 },
        totalPost: { $literal: 0 },
        totalSelections: { $literal: 0 },
      },
    },
  ];

  const rows = await Company.aggregate(pipeline);
  return rows.map((row) => ({
    ...row,
    companyIcon: row.logo ?? "",
  }));
};

/* -------------------------------------------------------------------------- */
/* Get Not Listed Companies Count                                             */
/* -------------------------------------------------------------------------- */

export const getNotListedCompaniesCount = async ({ search } = {}) => {
  const matchStage = {
    verificationStatus: COMPANY_VERIFICATION_STATUS.PENDING,
    showInDirectory: { $ne: false },
  };

  const escapedSearch = escapeSearchTerm(search);
  if (escapedSearch) {
    matchStage.organizationName = {
      $regex: escapedSearch,
      $options: "i",
    };
  }

  return await Company.countDocuments(matchStage);
};

/* -------------------------------------------------------------------------- */
/* Find Company By Normalized Name                                            */
/* -------------------------------------------------------------------------- */

export const findCompanyByNormalizedName = async (name, status = null) => {
  if (!name || typeof name !== "string") return null;
  const normalized = name.trim().replace(/\s+/g, " ");
  const escaped = normalized.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const query = {
    organizationName: { $regex: new RegExp(`^${escaped}$`, "i") },
  };
  if (status) {
    query.verificationStatus = status;
  }
  return await Company.findOne(query);
};

/* -------------------------------------------------------------------------- */
/* Count Protected Records for Company                                         */
/* -------------------------------------------------------------------------- */

export const countProtectedRecordsForCompany = async (companyId) => {
  const [jobCount, internshipCount] = await Promise.all([
    Job.countDocuments({ companyId }),
    Internship.countDocuments({ companyId }),
  ]);
  return {
    jobCount,
    internshipCount,
    total: jobCount + internshipCount,
  };
};
