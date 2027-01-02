import mongoose from "mongoose";
import { pathToFileURL } from "node:url";
import connectDB from "../src/config/db.config.js";
import Recruiter from "../src/modules/recruiter/models/recruiter.model.js";
import Company, {
  COMPANY_VERIFICATION_STATUS,
} from "../src/modules/company/models/company.model.js";
import Job from "../src/modules/job/models/job.model.js";
import Internship from "../src/modules/internship/models/internship.model.js";
import {
  normalizeEmailValue,
  resolveRecruiterCompanyEmail,
} from "../src/modules/recruiter/helper/recruiterEmail.helper.js";

const isManagedRecruiter = (recruiter) =>
  Boolean(
    recruiter?.isManagedHiringHr === true ||
      recruiter?.isAdminManaged === true ||
      recruiter?.managedHiringHrId
  );

export const backfillRecruiterCompanyEmails = async ({
  dryRun = !process.argv.includes("--apply"),
  connect = connectDB,
  close = () => mongoose.connection.close(),
  log = console.log,
  RecruiterModel = Recruiter,
  CompanyModel = Company,
  JobModel = Job,
  InternshipModel = Internship,
} = {}) => {
  await connect();

  try {
    const recruiters = [];
    const cursor = RecruiterModel.find({})
      .select(
        "_id userId companyId companyName companyEmail corporateEmail personalEmail contactNumber contactNo location workLocation accountStatus isManagedHiringHr isAdminManaged managedHiringHrId"
      )
      .populate("userId", "email")
      .populate(
        "companyId",
        "_id organizationName industry officialEmail createdBy createdByModel recruiterId verificationStatus"
      )
      .lean()
      .cursor();

    for await (const recruiter of cursor) {
      recruiters.push(recruiter);
    }

    const companyUsageCounts = new Map();
    for (const recruiter of recruiters) {
      if (isManagedRecruiter(recruiter)) continue;
      const compId =
        recruiter.companyId && typeof recruiter.companyId === "object"
          ? recruiter.companyId._id
          : recruiter.companyId;
      if (!compId) continue;
      const key = String(compId);
      companyUsageCounts.set(key, (companyUsageCounts.get(key) || 0) + 1);
    }

    let updatedCount = 0;
    let isolatedCompaniesCount = 0;
    let syncedCompanyEmailsCount = 0;

    for (const recruiter of recruiters) {
      const company =
        recruiter.companyId && typeof recruiter.companyId === "object"
          ? recruiter.companyId
          : null;
      const targetEmail = resolveRecruiterCompanyEmail({
        recruiter,
        company,
      });
      const currentCompanyEmail = normalizeEmailValue(recruiter.companyEmail);

      const recruiterUpdates = {};
      if (targetEmail && currentCompanyEmail !== targetEmail) {
        recruiterUpdates.companyEmail = targetEmail;
      }

      if (company && !isManagedRecruiter(recruiter) && targetEmail) {
        const companyIdStr = String(company._id);
        const usageCount = companyUsageCounts.get(companyIdStr) || 1;
        const ownedByAnotherRecruiter = Boolean(
          company.createdByModel === "Recruiter" &&
            company.createdBy &&
            String(company.createdBy) !== String(recruiter._id)
        );
        const sharedCreatedByRecruiter = Boolean(
          company.createdByModel === "Recruiter" &&
            usageCount > 1 &&
            normalizeEmailValue(company.officialEmail) !== targetEmail
        );

        if (ownedByAnotherRecruiter || sharedCreatedByRecruiter) {
          if (dryRun) {
            isolatedCompaniesCount += 1;
          } else {
            const isolatedCompany = await CompanyModel.create({
              organizationName:
                recruiter.companyName || company.organizationName || "Company",
              industry: company.industry || "Technology",
              officialEmail: targetEmail,
              contactNumber:
                recruiter.contactNumber || recruiter.contactNo || "0000000000",
              location: recruiter.workLocation || recruiter.location || "India",
              verificationStatus:
                String(recruiter.accountStatus || "").toLowerCase() === "approved"
                  ? COMPANY_VERIFICATION_STATUS.VERIFIED
                  : COMPANY_VERIFICATION_STATUS.PENDING,
              showInDirectory: false,
              showOnWebsite: false,
              createdBy: recruiter._id,
              createdByModel: "Recruiter",
              recruiterId: recruiter._id,
            });
            recruiterUpdates.companyId = isolatedCompany._id;
            recruiterUpdates.companyName = isolatedCompany.organizationName;

            if (typeof JobModel?.updateMany === "function") {
              await JobModel.updateMany(
                { recruiterId: recruiter._id, companyId: company._id },
                { $set: { companyId: isolatedCompany._id } }
              );
            }
            if (typeof InternshipModel?.updateMany === "function") {
              await InternshipModel.updateMany(
                { recruiterId: recruiter._id, companyId: company._id },
                { $set: { companyId: isolatedCompany._id } }
              );
            }
            isolatedCompaniesCount += 1;
          }
        } else if (
          (!company.createdByModel || company.createdByModel === "Recruiter") &&
          !ownedByAnotherRecruiter &&
          usageCount === 1 &&
          company.showInDirectory !== true &&
          normalizeEmailValue(company.officialEmail) !== targetEmail
        ) {
          if (dryRun) {
            syncedCompanyEmailsCount += 1;
          } else if (typeof CompanyModel?.updateOne === "function") {
            const compRes = await CompanyModel.updateOne(
              { _id: company._id },
              { $set: { officialEmail: targetEmail } }
            );
            if ((compRes?.modifiedCount ?? compRes?.matchedCount ?? 0) > 0) {
              syncedCompanyEmailsCount += 1;
            }
          }
        }
      }

      if (Object.keys(recruiterUpdates).length > 0) {
        if (dryRun) {
          updatedCount += 1;
        } else {
          const res = await RecruiterModel.updateOne(
            { _id: recruiter._id },
            { $set: recruiterUpdates }
          );
          if ((res?.modifiedCount ?? res?.matchedCount ?? 0) > 0) {
            updatedCount += 1;
          }
        }
      }
    }

    log(
      dryRun
        ? `Dry run: ${updatedCount} recruiter profiles, ${isolatedCompaniesCount} shared/polluted company links, and ${syncedCompanyEmailsCount} owned company officialEmails would be updated. Use --apply to persist them.`
        : `Backfilled ${updatedCount} recruiter profiles, isolated ${isolatedCompaniesCount} shared/polluted company links, and synced ${syncedCompanyEmailsCount} owned company officialEmails.`
    );

    return updatedCount + isolatedCompaniesCount + syncedCompanyEmailsCount;
  } finally {
    await close();
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await backfillRecruiterCompanyEmails();
  } catch (error) {
    console.error("Recruiter companyEmail backfill failed:", error);
    process.exitCode = 1;
  }
}
