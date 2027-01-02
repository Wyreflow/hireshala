import mongoose from "mongoose";
import ROLES from "../../../../constants/roles.constant.js";
import logger from "../../../../config/logger.config.js";
import User from "../../../auth/models/user.model.js";
import Candidate from "../../../candidate/models/candidate.model.js";

const STUDENT_ROLES = new Set([ROLES.STUDENT, ROLES.CANDIDATE]);

/**
 * Ensures legacy student accounts linked to loaded candidates have a persisted studentId,
 * reusing User.saveStudentAccount when running against a connected database.
 */
export const ensureCandidateStudentIds = async (
  candidates,
  { UserModel = User, isDbConnected = mongoose.connection?.readyState === 1 } = {},
) => {
  if (!isDbConnected || !Array.isArray(candidates) || candidates.length === 0) return candidates;

  const missingUsers = [];
  const seenUserIds = new Set();

  for (const candidate of candidates) {
    const user = candidate?.userId;
    if (!user || typeof user !== "object" || user.studentId) continue;
    const role = user.role;
    if (role && !STUDENT_ROLES.has(role)) continue;
    const id = user._id ? String(user._id) : "";
    if (!id || seenUserIds.has(id)) continue;
    seenUserIds.add(id);
    missingUsers.push(id);
  }

  if (missingUsers.length === 0) return candidates;

  const resolvedById = new Map();
  await Promise.all(
    missingUsers.map(async (userId) => {
      try {
        const userDoc = await UserModel.findById(userId);
        if (!userDoc || !STUDENT_ROLES.has(userDoc.role)) return;
        const savedUser = userDoc.studentId
          ? userDoc
          : await UserModel.saveStudentAccount(userDoc);
        if (savedUser?.studentId) {
          resolvedById.set(userId, savedUser.studentId);
        }
      } catch (error) {
        logger.warn("Unable to backfill studentId during candidate lookup", {
          userId,
          message: error.message,
        });
      }
    }),
  );

  for (const candidate of candidates) {
    const user = candidate?.userId;
    if (!user || typeof user !== "object" || user.studentId) continue;
    const resolvedId = resolvedById.get(String(user._id || ""));
    if (resolvedId) {
      user.studentId = resolvedId;
    }
  }

  return candidates;
};

/**
 * Loads the given students by id, with only the fields asked for, so a screen never pulls
 * in a student's whole profile. Gives back a map from id to student.
 */
export const loadCandidatesById = async (candidateIds, fields, { populateUserStudentId = false } = {}) => {
  const unique = [...new Set((candidateIds || []).filter(Boolean).map(String))];
  if (unique.length === 0) return new Map();

  const filter = populateUserStudentId
    ? { $or: [{ _id: { $in: unique } }, { userId: { $in: unique } }] }
    : { _id: { $in: unique } };

  let query = Candidate.find(filter).select(fields);
  if (populateUserStudentId) {
    query = query.populate({ path: "userId", select: "studentId role" });
  }
  const candidates = await query.lean();

  if (populateUserStudentId) {
    await ensureCandidateStudentIds(candidates);
  }

  const byId = new Map();
  for (const candidate of candidates) {
    if (candidate?._id) {
      byId.set(String(candidate._id), candidate);
    }
    if (populateUserStudentId) {
      const linkedUserId = candidate?.userId?._id || candidate?.userId;
      if (linkedUserId && !byId.has(String(linkedUserId))) {
        byId.set(String(linkedUserId), candidate);
      }
    }
  }

  return byId;
};
