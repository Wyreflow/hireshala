// TODO: Implement
import Candidate from "../models/candidate.model.js";
import { sanitizeMergePayload } from "../../../middlewares/noSqlInjection.middleware.js";

const createCandidate = async (data) => {
  return await Candidate.create(data);
};

export const findCandidateByUserId = async (userId) => {
  return await Candidate.findOne({
    userId,
  });
};
const getProfile = (userId) => {
  return Candidate.findOne({ userId }).populate(
    "userId",
    "email isActive role isEmailVerified studentId",
  );
};

const findCandidateById = async (id) => {
  return await Candidate.findById(id);
};

const getCandidateByUserId = async (userId) => {
  return Candidate.findOne({ userId });
};

// Update complete section
const updateSection = async (userId, section, data) => {
  const candidate = await Candidate.findOne({ userId });

  if (!candidate) {
    return null;
  }

  if (section === "personal") {
    if (data.firstName !== undefined) {
      candidate.firstName = data.firstName;
    }

    if (data.lastName !== undefined) {
      candidate.lastName = data.lastName;
    }
  }

  if (!candidate[section] || typeof candidate[section] !== "object") {
    candidate[section] = {};
  }

  const sanitizedData = sanitizeMergePayload(
    Object.fromEntries(
      Object.entries(data || {}).filter(([, value]) => value !== undefined),
    ),
  );

  if (section === "academics") {
    if (sanitizedData.schoolEducation !== undefined) {
      candidate.academics.schoolEducation = sanitizedData.schoolEducation;
    }
    if (sanitizedData.higherEducation !== undefined) {
      candidate.academics.higherEducation = sanitizedData.higherEducation;
    }
    if (sanitizedData.languages !== undefined) {
      candidate.academics.languages = sanitizedData.languages;
    }
  } else {
    Object.assign(candidate[section], sanitizedData);
  }

  if (section === "experience") {
    if (typeof candidate.set === "function") {
      candidate.set("totalExp", undefined, { strict: false });
      candidate.set("workingExperience", undefined, { strict: false });
      candidate.set("totalExperience", undefined, { strict: false });
    } else {
      delete candidate.totalExp;
      delete candidate.workingExperience;
      delete candidate.totalExperience;
    }
    if (typeof candidate.markModified === "function") {
      candidate.markModified("experience");
    }
  }

  await candidate.save();

  return candidate;
};

const updateProfileStatus = (userId, percentage, isCompleted) => {
  return Candidate.findOneAndUpdate(
    { userId },
    {
      $set: {
        profileCompletionPercentage: percentage,
        profileCompleted: isCompleted,
      },
    },
    {
      new: true,
    },
  );
};

// Update resume
const updateResume = (userId, resume) => {
  return Candidate.findOneAndUpdate(
    { userId },
    {
      $set: {
        resume,
      },
    },
    {
      new: true,
      runValidators: true,
    },
  ).lean();
};

const removeResume = (userId) => {
  return Candidate.findOneAndUpdate(
    { userId },
    {
      $unset: {
        resume: 1,
      },
    },
    {
      new: true,
      runValidators: true,
    },
  ).lean();
};

// Get dashboard data
const getDashboardData = (userId) => {
  return Candidate.findOne(
    { userId },
    {
      firstName: 1,
      lastName: 1,
      profileCompletionPercentage: 1,
      profileCompleted: 1,
      personal: 1,
      academics: 1,
      experience: 1,
      preferences: 1,
      resume: 1,
    },
  ).lean();
};

// Update Premium application personal information
const updatePremiumPersonalInformation = async (userId, data) => {
  const candidate = await Candidate.findOne({ userId });

  if (!candidate) {
    return null;
  }

  if (data.firstName !== undefined) {
    candidate.firstName = data.firstName;
  }

  if (data.lastName !== undefined) {
    candidate.lastName = data.lastName;
  }

  if (data.contactNumber !== undefined) {
    candidate.personal.contactNumber = data.contactNumber;
  }

  if (data.college !== undefined) {
    candidate.academics.higherEducation.collegeName = data.college;
  }

  await candidate.save();

  return candidate;
};

export default {
  createCandidate,
  findCandidateById,
  getProfile,
  updateProfileStatus,
  updateSection,
  updateResume,
  removeResume,
  getDashboardData,
  updatePremiumPersonalInformation,
  findCandidateByUserId,
};
