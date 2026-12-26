import mongoose from "mongoose";
import User from "../../auth/models/user.model.js";

export const normalizeEmailValue = (value) =>
  typeof value === "string" ? value.trim().toLowerCase() : "";

const canQueryUserModel = () =>
  mongoose.connection?.readyState !== 0 || User.findById !== mongoose.Model.findById;

/**
 * Resolves the authenticated recruiter's login email from explicit auth context,
 * a populated recruiter.userId object, or User.findById when DB/stub is active.
 */
export const resolveUserLoginEmail = async (
  recruiterOrUserId,
  authenticatedEmail = null
) => {
  const explicitEmail = normalizeEmailValue(authenticatedEmail);
  if (explicitEmail) return explicitEmail;

  const isPlainObj =
    recruiterOrUserId &&
    typeof recruiterOrUserId === "object" &&
    !mongoose.Types.ObjectId.isValid(String(recruiterOrUserId));

  const populatedEmail = isPlainObj
    ? normalizeEmailValue(recruiterOrUserId.userId?.email)
    : "";
  if (populatedEmail) return populatedEmail;

  const candidateUserId = isPlainObj
    ? recruiterOrUserId.userId?._id || recruiterOrUserId.userId
    : recruiterOrUserId;

  if (!candidateUserId || !canQueryUserModel()) return "";
  if (
    mongoose.connection?.readyState !== 0 &&
    !mongoose.Types.ObjectId.isValid(candidateUserId)
  ) {
    return "";
  }

  try {
    const query = User.findById(candidateUserId);
    const userDoc =
      query && typeof query.select === "function"
        ? await query.select("email").lean()
        : await query;
    return normalizeEmailValue(userDoc?.email);
  } catch {
    return "";
  }
};

/**
 * Resolves the canonical company/login email separately from personalEmail.
 * Rejects legacy companyEmail values that accidentally duplicated personalEmail
 * whenever a distinct login/company email exists (or avoids leaking personalEmail).
 */
export const resolveRecruiterCompanyEmail = ({
  recruiter = null,
  company = null,
  authenticatedEmail = null,
  userEmail = null,
} = {}) => {
  const loginEmail = normalizeEmailValue(
    authenticatedEmail || userEmail || recruiter?.userId?.email
  );
  if (loginEmail) return loginEmail;

  const companyOfficialEmail = normalizeEmailValue(
    company?.officialEmail || company?.officeEmail || company?.email
  );
  if (companyOfficialEmail) return companyOfficialEmail;

  const personalEmail = normalizeEmailValue(recruiter?.personalEmail);
  const corporateEmail = normalizeEmailValue(recruiter?.corporateEmail);
  if (corporateEmail && corporateEmail !== personalEmail) {
    return corporateEmail;
  }

  const storedCompanyEmail = normalizeEmailValue(recruiter?.companyEmail);
  if (storedCompanyEmail && storedCompanyEmail !== personalEmail) {
    return storedCompanyEmail;
  }

  return "";
};

export const buildRecruiterEmailFields = ({
  recruiter = null,
  company = null,
  authenticatedEmail = null,
  userEmail = null,
} = {}) => {
  const loginEmail = normalizeEmailValue(
    authenticatedEmail || userEmail || recruiter?.userId?.email
  );
  const companyEmail = resolveRecruiterCompanyEmail({
    recruiter,
    company,
    authenticatedEmail,
    userEmail,
  });

  return {
    email: loginEmail || companyEmail,
    companyEmail,
    corporateEmail: companyEmail,
    personalEmail: normalizeEmailValue(recruiter?.personalEmail),
  };
};

/**
 * Normalizes populated companyId & recruiterId email projections on Admin
 * Jobs and Internships responses so company officialEmail and recruiter
 * companyEmail/corporateEmail/email are always exposed alongside personalEmail.
 */
export const enrichOpportunityEmails = (opportunity) => {
  if (!opportunity || typeof opportunity !== "object") return opportunity;

  const company =
    opportunity.companyId &&
    typeof opportunity.companyId === "object" &&
    !opportunity.companyId._bsontype
      ? opportunity.companyId
      : null;

  const recruiter =
    opportunity.recruiterId &&
    typeof opportunity.recruiterId === "object" &&
    !opportunity.recruiterId._bsontype
      ? opportunity.recruiterId
      : null;

  if (!company && !recruiter) return opportunity;

  const resolvedCompanyEmail = resolveRecruiterCompanyEmail({
    recruiter,
    company,
  });
  const loginEmail = normalizeEmailValue(recruiter?.userId?.email);

  const next = { ...opportunity };

  if (company) {
    const companyPlain =
      typeof company.toObject === "function" ? company.toObject() : { ...company };
    const officialEmail =
      normalizeEmailValue(
        companyPlain.officialEmail || companyPlain.officeEmail || companyPlain.email
      ) ||
      resolvedCompanyEmail ||
      loginEmail;
    next.companyId = {
      ...companyPlain,
      officialEmail,
    };
  }

  if (recruiter) {
    const recruiterPlain =
      typeof recruiter.toObject === "function"
        ? recruiter.toObject()
        : { ...recruiter };
    const effectiveCompanyEmail =
      resolvedCompanyEmail ||
      normalizeEmailValue(next.companyId?.officialEmail) ||
      loginEmail;
    next.recruiterId = {
      ...recruiterPlain,
      email: loginEmail || effectiveCompanyEmail,
      companyEmail: effectiveCompanyEmail,
      corporateEmail: effectiveCompanyEmail,
      personalEmail: normalizeEmailValue(recruiterPlain.personalEmail),
    };
  }

  return next;
};
