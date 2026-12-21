import User from "../../auth/models/user.model.js";
import candidateRepository from "../repositories/candidate.repository.js";
import ApiError from "../../../utils/apiError.util.js";
import { calculateProfileCompletion } from "../helper/profileCompletion.helper.js";
import { createWelcomeNotification } from "../../notification/services/welcome-notification.service.js";
import { ROLES } from "../../../constants/roles.constant.js";
import { OTP_PURPOSE } from "../../../constants/otp.constant.js";
import { sendOtp } from "../../auth/services/otp.service.js";
import { sendWelcomeEmail } from "../../../services/email.service.js";
import logger from "../../../config/logger.config.js";
import {
  assertSafeExternalUrl,
  extractGoogleDriveFileInfo,
  isGoogleDriveHost,
  verifyGoogleDriveResumeAccessible,
} from "../../../utils/resumeUrl.util.js";

const sendSignupWelcomeEmail = async (user, firstName, lastName) => {
  try {
    const name = [firstName, lastName]
      .filter((part) => typeof part === "string")
      .map((part) => part.trim())
      .filter(Boolean)
      .join(" ");
    await sendWelcomeEmail(user.email, name);
  } catch (error) {
    logger.error("Failed to send student welcome email", {
      userId: String(user._id),
      message: error instanceof Error ? error.message : String(error),
    });
  }
};

// Register Candidate
const registerCandidate = async (data) => {
  const { firstName, lastName, email, password } = data;
  const normalizedEmail = String(email || "").trim().toLowerCase();

  // Reject any verified or non-candidate account so privileged/existing accounts cannot be overwritten.
  const existingUser = await User.findOne({
    email: normalizedEmail,
  });

  if (existingUser) {
    const isUnverifiedCandidate =
      !existingUser.isEmailVerified &&
      [ROLES.CANDIDATE, ROLES.STUDENT].includes(existingUser.role);

    if (!isUnverifiedCandidate) {
      throw new ApiError(409, "Email already exists");
    }

    existingUser.password = password;
    await User.saveStudentAccount(existingUser);

    let candidate = await candidateRepository.findCandidateByUserId(existingUser._id);
    if (!candidate) {
      candidate = await candidateRepository.createCandidate({
        userId: existingUser._id,
        firstName,
        lastName,
      });
    }

    await sendOtp({ email: normalizedEmail, purpose: OTP_PURPOSE.REGISTER });

    return {
      user: {
        id: existingUser._id,
        email: existingUser.email,
        role: existingUser.role,
        isEmailVerified: existingUser.isEmailVerified,
        isActive: existingUser.isActive,
      },
      candidate,
    };
  }

  let createdUser;
  try {
    createdUser = await User.createStudentAccount({
      email: normalizedEmail,
      password,
      role: ROLES.CANDIDATE,
      isEmailVerified: false,
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError(409, "Email already exists");
    }
    throw error;
  }

  let candidate;
  try {
    candidate = await candidateRepository.createCandidate({
      userId: createdUser._id,
      firstName,
      lastName,
    });
  } catch (error) {
    // Roll back the User record if profile creation fails so the email is not left orphaned.
    try {
      await User.deleteOne({ _id: createdUser._id });
    } catch (rollbackError) {
      logger.error("Failed to roll back User after candidate profile creation error", {
        userId: String(createdUser._id),
        email: normalizedEmail,
        message: rollbackError?.message,
      });
    }
    throw error;
  }

  await sendOtp({ email: normalizedEmail, purpose: OTP_PURPOSE.REGISTER });
  await sendSignupWelcomeEmail(createdUser, firstName, lastName);
  await createWelcomeNotification(createdUser, {
    source: "candidate-signup",
  });

  return {
    user: {
      id: createdUser._id,
      email: createdUser.email,
      role: createdUser.role,
      isEmailVerified: createdUser.isEmailVerified,
      isActive: createdUser.isActive,
    },
    candidate,
  };
};

const normalizeExperienceSummary = (exp = {}, legacyCandidate = {}) => {
  const rawWorking = typeof exp.workingExperience === "string" ? exp.workingExperience.trim() : "";
  const rawTotal = typeof exp.totalExperience === "string" ? exp.totalExperience.trim() : "";
  const resolvedExp =
    [rawWorking, rawTotal, legacyCandidate.workingExperience, legacyCandidate.totalExp, legacyCandidate.totalExperience]
      .map((val) => (typeof val === "string" ? val.trim() : ""))
      .find((val) => val.length > 0) || "";

  return {
    ...exp,
    candidateType: exp.candidateType || "",
    workingExperience: rawWorking || resolvedExp,
    totalExperience: rawTotal || resolvedExp,
    hasInternshipExperience: Boolean(exp.hasInternshipExperience),
    internshipExperiences: Array.isArray(exp.internshipExperiences) ? exp.internshipExperiences : [],
    studentExperiences: Array.isArray(exp.studentExperiences) ? exp.studentExperiences : [],
    fresherExperiences: Array.isArray(exp.fresherExperiences) ? exp.fresherExperiences : [],
    hasFullTimeExperience: Boolean(exp.hasFullTimeExperience),
    fullTimeExperiences: Array.isArray(exp.fullTimeExperiences) ? exp.fullTimeExperiences : [],
  };
};

const normalizeExperienceItems = (items) =>
  items.map((exp) => {
    const currentlyWorking = Boolean(exp.currentlyWorking);
    return {
      ...exp,
      currentlyWorking,
      startDate: safeDate(exp.startDate),
      endDate: currentlyWorking ? null : safeDate(exp.endDate),
    };
  });

const safeDate = (d) => {
  if (!d) return null;
  const parsed = new Date(d);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

// Get Profile
const getCandidateProfile = async (userId) => {
  const candidate = await candidateRepository.getProfile(userId);

  if (!candidate) {
    throw new ApiError(404, "Candidate profile not found");
  }

  let populatedUser = candidate.userId;
  if (
    populatedUser &&
    [ROLES.STUDENT, ROLES.CANDIDATE].includes(populatedUser.role) &&
    !populatedUser.studentId
  ) {
    populatedUser = await User.saveStudentAccount(populatedUser);
  }

  const candidateObj = candidate.toObject ? candidate.toObject() : { ...candidate };
  if (populatedUser) {
    candidateObj.userId = populatedUser.toObject
      ? populatedUser.toObject()
      : { ...populatedUser };
  }

  // Attach email from populated user
  if (!candidateObj.email && candidateObj.userId?.email) {
    candidateObj.email = candidateObj.userId.email;
  }
  candidateObj.studentId = candidateObj.userId?.studentId;

  // Ensure full experience subdocument is always returned with synced working/total fields
  candidateObj.experience = normalizeExperienceSummary(candidateObj.experience, candidateObj);

  // Ensure permanentAddress fields are easily accessible to frontend
  if (candidateObj.personal?.permanentAddress) {
    const perm = candidateObj.personal.permanentAddress;
    const addr = perm.address || {};
    candidateObj.personal.permanentAddress = {
      ...perm,
      addressLine1: addr.addressLine1 || perm.addressLine1 || "",
      addressLine2: addr.addressLine2 || perm.addressLine2 || "",
      city: addr.city || perm.city || "",
      state: addr.state || perm.state || "",
      country: addr.country || perm.country || "India",
      pincode: addr.pincode || perm.pincode || "",
      sameAsCurrent: perm.sameAsCurrent || false,
    };
  }

  return candidateObj;
};

const normalizeSkillsList = (skills) => {
  if (!Array.isArray(skills)) return [];
  const seenSkills = new Set();
  return skills
    .map((skill) => String(skill || "").trim())
    .filter((skill) => {
      if (!skill) return false;
      const key = skill.toLowerCase();
      if (seenSkills.has(key)) return false;
      seenSkills.add(key);
      return true;
    });
};

// Update Profile Section
export const updateCandidateSection = async (userId, section, data) => {
  let profile = await candidateRepository.getProfile(userId);

  if (!profile) {
    throw new ApiError(404, "Candidate profile not found");
  }

  // Personal section normalization
  if (section === "personal") {
    if (data.permanentAddress && typeof data.permanentAddress === "object") {
      const p = data.permanentAddress;
      const sameAsCurrent = Boolean(p.sameAsCurrent);
      const isNested = p.address && typeof p.address === "object";
      const addrFields = isNested
        ? p.address
        : {
            addressLine1: p.addressLine1 || "",
            addressLine2: p.addressLine2 || "",
            city: p.city || "",
            state: p.state || "",
            country: p.country || "India",
            pincode: p.pincode || "",
          };

      data.permanentAddress = {
        sameAsCurrent,
        address: sameAsCurrent && data.currentAddress ? { ...data.currentAddress } : addrFields,
      };
    }

    if (data.dateOfBirth) {
      data.dateOfBirth = safeDate(data.dateOfBirth);
    }
  }

  // Experience section business logic
  if (section === "experience") {
    const hasSummaryInput =
      data.workingExperience !== undefined ||
      data.totalExperience !== undefined ||
      data.totalExp !== undefined;

    if (hasSummaryInput) {
      const resolvedExp =
        [data.workingExperience, data.totalExperience, data.totalExp]
          .map((val) => (val === undefined || val === null ? "" : String(val).trim()))
          .find((val) => val.length > 0) ?? "";

      data.workingExperience = resolvedExp;
      data.totalExperience = resolvedExp;
      delete data.totalExp;
    }

    if (data.hasInternshipExperience === false) {
      data.internshipExperiences = [];
    }

    if (data.hasFullTimeExperience === false) {
      data.fullTimeExperiences = [];
    }

    // Convert ISO date strings to Date objects and clear endDate when currentlyWorking is true
    if (
      data.internshipExperiences &&
      Array.isArray(data.internshipExperiences)
    ) {
      data.internshipExperiences = normalizeExperienceItems(data.internshipExperiences);
    }

    if (Array.isArray(data.studentExperiences)) {
      data.studentExperiences = normalizeExperienceItems(data.studentExperiences);
    }

    if (Array.isArray(data.fresherExperiences)) {
      data.fresherExperiences = normalizeExperienceItems(data.fresherExperiences);
    }

    // Convert ISO date strings to Date objects and clear endDate when currentlyWorking is true
    if (
      data.fullTimeExperiences &&
      Array.isArray(data.fullTimeExperiences)
    ) {
      data.fullTimeExperiences = normalizeExperienceItems(data.fullTimeExperiences);
    }
  }

  if (section === "experience" && data.hasExperience === false) {
    data.experiences = [];
  }

  if (section === "preferences") {
    // Normalize opportunity -> preferredJobTypes
    if (!data.preferredJobTypes && data.opportunity) {
      data.preferredJobTypes = Array.isArray(data.opportunity) ? data.opportunity : [data.opportunity];
    } else if (typeof data.preferredJobTypes === "string") {
      data.preferredJobTypes = [data.preferredJobTypes];
    }

    // Normalize location -> preferredLocations
    if (!data.preferredLocations) {
      const loc = data.location || data.cities || data.city;
      if (loc) {
        data.preferredLocations = Array.isArray(loc) ? loc : [loc];
      }
    } else if (typeof data.preferredLocations === "string") {
      data.preferredLocations = [data.preferredLocations];
    }

    // Normalize role -> preferredRoles & preferredDomains
    if (!data.preferredRoles) {
      const r = data.role || data.roles || data.preferredDomains;
      if (r) {
        data.preferredRoles = Array.isArray(r) ? r : [r];
      }
    } else if (typeof data.preferredRoles === "string") {
      data.preferredRoles = [data.preferredRoles];
    }

    if (!data.preferredDomains && data.preferredRoles) {
      data.preferredDomains = data.preferredRoles;
    }

    // Standardize workMode
    if (data.workMode && typeof data.workMode === "string") {
      const wmLower = data.workMode.toLowerCase();
      if (wmLower.includes("open") || wmLower.includes("all")) data.workMode = "Open to all";
      else if (wmLower.includes("hybrid")) data.workMode = "Hybrid";
      else if (wmLower.includes("onsite") || wmLower.includes("on-site")) data.workMode = "On-site";
      else if (wmLower.includes("remote")) data.workMode = "Remote";
    }

    // Normalize skills (trim, filter blanks, deduplicate case-insensitively)
    if (Array.isArray(data.skills)) {
      data.skills = normalizeSkillsList(data.skills);
    }

    // Standardize availabilityToJoin aliases while preserving custom strings
    if (data.availabilityToJoin !== undefined && typeof data.availabilityToJoin === "string") {
      const availTrimmed = data.availabilityToJoin.trim();
      const availLower = availTrimmed.toLowerCase();
      if (availLower === "immediate" || availLower === "immediately") {
        data.availabilityToJoin = "Immediate";
      } else if (
        availLower === "within 15 days" ||
        availLower === "within 15 day" ||
        availLower === "15-days" ||
        availLower === "15 days"
      ) {
        data.availabilityToJoin = "Within 15 Days";
      } else if (availLower === "1-month" || availLower === "within a month" || availLower === "within 1 month") {
        data.availabilityToJoin = "Within a Month";
      } else if (availLower === "2-months" || availLower === "3-months" || availLower === "2-3 months") {
        data.availabilityToJoin = "2-3 Months";
      } else if (availTrimmed) {
        data.availabilityToJoin = availTrimmed;
      }
    }
  }

  // Update profile
  profile = await candidateRepository.updateSection(userId, section, data);

  if (!profile) {
    throw new ApiError(404, "Candidate profile not found");
  }

  // Recalculate profile completion
  const completion = calculateProfileCompletion(profile);

  return await candidateRepository.updateProfileStatus(
    userId,
    completion.percentage,
    completion.incomplete.length === 0,
  );
};

// Update Candidate Skills (stored canonically at preferences.skills)
export const updateCandidateSkills = async (userId, rawSkills) => {
  const skills = normalizeSkillsList(rawSkills);

  const profile = await candidateRepository.updateSection(userId, "preferences", {
    skills,
  });

  if (!profile) {
    throw new ApiError(404, "Candidate profile not found");
  }

  const completion = calculateProfileCompletion(profile);

  return await candidateRepository.updateProfileStatus(
    userId,
    completion.percentage,
    completion.incomplete.length === 0,
  );
};

const INVALID_FILE_EXTS = new Set([
  "pdf", "doc", "docx", "txt", "rtf", "odt", "png", "jpg", "jpeg", "gif", "zip", "rar", "tar", "gz"
]);

const validateAndFormatResumeUrl = (urlStr) => {
  if (!urlStr || typeof urlStr !== "string") {
    throw new ApiError(400, "Resume link is required");
  }

  let trimmed = urlStr.trim();
  if (!trimmed) {
    throw new ApiError(400, "Resume link cannot be empty");
  }

  if (/^[a-zA-Z]:[\\\/]/i.test(trimmed) || /^\/[a-zA-Z0-9_\-]/i.test(trimmed) || /^file:\/\//i.test(trimmed)) {
    throw new ApiError(400, "File paths are not supported. Only public web links (e.g. Google Drive, OneDrive) are accepted.");
  }

  const plainFileMatch = trimmed.match(/^([a-zA-Z0-9_\-\s]+)\.([a-zA-Z0-9]+)$/i);
  if (plainFileMatch) {
    const ext = plainFileMatch[2].toLowerCase();
    if (INVALID_FILE_EXTS.has(ext)) {
      throw new ApiError(400, "Only resume URLs are accepted (e.g. Google Drive link), not local file names.");
    }
  }

  if (!/^https?:\/\//i.test(trimmed)) {
    trimmed = `https://${trimmed}`;
  }

  try {
    const parsed = assertSafeExternalUrl(
      trimmed,
      "Please enter a valid resume URL (e.g. https://drive.google.com/...)"
    );
    const hostname = parsed.hostname.toLowerCase();

    const hostParts = hostname.split(".");
    if (hostParts.length < 2) {
      throw new ApiError(400, "Please enter a valid website link (e.g. https://drive.google.com/...).");
    }

    const tld = hostParts[hostParts.length - 1];
    if (INVALID_FILE_EXTS.has(tld)) {
      throw new ApiError(400, "Please enter a valid web link (e.g. Google Drive / OneDrive), not a file name.");
    }

    if (!/^[a-z]{2,24}$/i.test(tld)) {
      throw new ApiError(400, "Please enter a valid website URL.");
    }

    if (isGoogleDriveHost(hostname)) {
      extractGoogleDriveFileInfo(parsed);
    }

    return parsed.href;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(400, "Please enter a valid resume URL (e.g. https://drive.google.com/...)");
  }
};

// Update Resume Link
const updateCandidateResume = async (userId, resumeUrl, options = {}) => {
  const formattedUrl = validateAndFormatResumeUrl(resumeUrl);
  const parsedUrl = new URL(formattedUrl);

  if (isGoogleDriveHost(parsedUrl.hostname)) {
    await verifyGoogleDriveResumeAccessible(parsedUrl, options);
  }

  const profile = await candidateRepository.getProfile(userId);

  if (!profile) {
    throw new ApiError(404, "Candidate profile not found");
  }

  const resume = {
    url: formattedUrl,
  };

  const updatedProfile = await candidateRepository.updateResume(
    userId,
    resume,
  );

  if (!updatedProfile) {
    throw new ApiError(404, "Candidate profile not found");
  }

  // Recalculate profile completion
  const completion = calculateProfileCompletion(updatedProfile);

  return await candidateRepository.updateProfileStatus(
    userId,
    completion.percentage,
    completion.incomplete.length === 0,
  );
};

// Delete Resume
const deleteCandidateResume = async (userId) => {
  const profile = await candidateRepository.getProfile(userId);

  if (!profile) {
    throw new ApiError(404, "Candidate profile not found");
  }

  if (!profile.resume) {
    throw new ApiError(404, "No resume found");
  }

  const updatedProfile = await candidateRepository.removeResume(userId);

  if (!updatedProfile) {
    throw new ApiError(404, "Candidate profile not found");
  }

  // Recalculate profile completion
  const completion = calculateProfileCompletion(updatedProfile);

  return await candidateRepository.updateProfileStatus(
    userId,
    completion.percentage,
    completion.incomplete.length === 0,
  );
};

// Candidate Dashboard
const getCandidateDashboard = async (userId) => {
  const [profile] = await Promise.all([
    candidateRepository.getDashboardData(userId),
    User.updateOne({ _id: userId }, { $set: { lastLogin: new Date() } }),
  ]);

  if (!profile) {
    throw new ApiError(404, "Candidate profile not found");
  }

  const completion = calculateProfileCompletion(profile);

  return {
    profileCompletionPercentage: completion.percentage,

    profileCompleted: completion.incomplete.length === 0,

    sections: {
      completed: completion.completed,
      incomplete: completion.incomplete,
    },
  };
};

const INDIAN_PIN_REGEX = /^[1-9]\d{5}$/;
const PINCODE_CACHE_LIMIT = 500;
const pincodeLookupCache = new Map();

/** Resolves Indian PIN code state, districts, and cities via India Post API with caching. */
const lookupPincode = async (pincode, fetchImpl = fetch) => {
  const cleanPin = String(pincode || "").trim();
  if (!INDIAN_PIN_REGEX.test(cleanPin)) {
    return { valid: false, state: null, districts: [], cities: [] };
  }

  if (pincodeLookupCache.has(cleanPin)) {
    return pincodeLookupCache.get(cleanPin);
  }

  try {
    const response = await fetchImpl(`https://api.postalpincode.in/pincode/${cleanPin}`, {
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) {
      return { valid: null, state: null, districts: [], cities: [] };
    }

    const body = await response.json();
    const entry = Array.isArray(body) ? body[0] : null;
    if (entry?.Status === "Success" && Array.isArray(entry.PostOffice) && entry.PostOffice.length > 0) {
      const result = {
        valid: true,
        state: entry.PostOffice[0]?.State || "",
        districts: [...new Set(entry.PostOffice.map((po) => po?.District).filter(Boolean))],
        cities: [
          ...new Set(
            entry.PostOffice.flatMap((po) => [po?.Block, po?.Name, po?.Division]).filter(
              (val) => val && val !== "NA",
            ),
          ),
        ],
      };
      if (pincodeLookupCache.size >= PINCODE_CACHE_LIMIT) {
        pincodeLookupCache.clear();
      }
      pincodeLookupCache.set(cleanPin, result);
      return result;
    }

    // External India Post API can omit valid PIN codes (e.g. 462021), so treat not-found as unverified rather than invalid.
    if (entry?.Status === "Error" || entry?.Status === "404") {
      return { valid: null, state: null, districts: [], cities: [] };
    }

    return { valid: null, state: null, districts: [], cities: [] };
  } catch {
    return { valid: null, state: null, districts: [], cities: [] };
  }
};

export default {
  registerCandidate,
  getCandidateProfile,
  updateCandidateSection,
  updateCandidateSkills,
  updateCandidateResume,
  deleteCandidateResume,
  getCandidateDashboard,
  lookupPincode,
};