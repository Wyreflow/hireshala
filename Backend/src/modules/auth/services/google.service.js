import { OAuth2Client } from "google-auth-library";

import {
  findUserByGoogleId,
  findUserByEmail,
  createGoogleUser,
} from "../repositories/auth.repository.js";

import candidateRepository from "../../candidate/repositories/candidate.repository.js";

import {
  generateAccessToken,
  generateRefreshToken,
} from "../../../utils/jwt.util.js";

import ApiError from "../../../utils/apiError.util.js";
import User from "../models/user.model.js";
import {
  assertSubAdminLoginAllowed,
  attachManagerLoginMeta,
  attachRecruiterLoginMeta,
  createAdminSession,
  persistRefreshToken,
  recordUserLogin,
  throwDisabledAccountError,
} from "./login.service.js";

import { ROLES, STUDENT_ROLES } from "../../../constants/roles.constant.js";
import { createWelcomeNotification } from "../../notification/services/welcome-notification.service.js";
import { sendWelcomeEmail } from "../../../services/email.service.js";
import logger from "../../../config/logger.config.js";
import { detectAuthContextAnomalies } from "../../security/services/authContextAnomaly.service.js";

const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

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

const verifyGoogleToken = async (token) => {
  try {
    return await client.verifyIdToken({
      idToken: token,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
  } catch (error) {
    throw new ApiError(400, "Invalid Google token");
  }
};

const saveGoogleLink = async (user, googleId) => {
  user.googleId = googleId;
  if ([ROLES.STUDENT, ROLES.CANDIDATE].includes(user.role) && !user.studentId) {
    await User.saveStudentAccount(user);
    return;
  }
  await user.save();
};

const findOrCreateGoogleUser = async ({ sub, email }) => {
  let user = await findUserByGoogleId(sub);
  if (user) {
    if (user.isActive === false) {
      await throwDisabledAccountError(user);
    }
    if ([ROLES.STUDENT, ROLES.CANDIDATE].includes(user.role) && !user.studentId) {
      user = await User.saveStudentAccount(user);
    }
    return { user, isNewUser: false };
  }

  user = await findUserByEmail(email);
  if (user) {
    if (user.isActive === false) {
      await throwDisabledAccountError(user);
    }
    if (user.provider === "LOCAL") {
      await saveGoogleLink(user, sub);
    }
    return { user, isNewUser: false };
  }

  return {
    user: await createGoogleUser({
      email,
      googleId: sub,
      provider: "GOOGLE",
      role: ROLES.STUDENT,
      isEmailVerified: true,
    }),
    isNewUser: true,
  };
};

const getCandidateNames = ({ given_name, family_name, name }) => {
  let firstName = given_name || name?.split(" ")[0] || "User";
  let lastName = family_name || name?.split(" ").slice(1).join(" ") || firstName;

  if (firstName.length < 2) firstName += " ";
  if (lastName.length < 2) lastName = firstName;

  return { firstName, lastName };
};

const createGoogleCandidate = async (user, payload) => {
  try {
    const names = getCandidateNames(payload);
    await candidateRepository.createCandidate({
      userId: user._id,
      firstName: names.firstName,
      lastName: names.lastName,
      personal: {},
      academics: {
        higherEducation: {},
      },
      experience: {
        hasInternshipExperience: false,
        internshipExperiences: [],
        hasFullTimeExperience: false,
        fullTimeExperiences: [],
      },
      preferences: {},
    });

    await sendSignupWelcomeEmail(user, names.firstName, names.lastName);
    await createWelcomeNotification(user, { source: "google-signup", provider: "GOOGLE" });
    return names;
  } catch (error) {
    console.error("Error creating candidate profile:", error);
    throw error;
  }
};

const getExistingCandidateNames = async (userId) => {
  try {
    const candidate = await candidateRepository.findCandidateByUserId(userId);
    return {
      firstName: candidate?.firstName || "",
      lastName: candidate?.lastName || "",
    };
  } catch (error) {
    console.error("Error fetching candidate profile:", error);
    return { firstName: "", lastName: "" };
  }
};

export const googleLoginService = async (token, requestMeta = {}) => {
  const ticket = await verifyGoogleToken(token);
  const payload = ticket.getPayload();
  if (!payload?.email || payload.email_verified !== true) {
    throw new ApiError(403, "Google email is not verified", "EMAIL_NOT_VERIFIED");
  }

  const { sub, email } = payload;
  const normalizedEmail = String(email).toLowerCase().trim();
  const { user, isNewUser } = await findOrCreateGoogleUser({ sub, email: normalizedEmail });
  if (user.isActive === false) {
    await throwDisabledAccountError(user);
  }

  const subAdminProfile = await assertSubAdminLoginAllowed(user);
  const userResponse = {
    id: user._id,
    email: user.email,
    role: user.role,
    provider: user.provider,
  };
  if (user.role === ROLES.SUB_ADMIN) {
    userResponse.canExportCsv = Boolean(subAdminProfile?.canExportCsv);
    if (subAdminProfile) {
      userResponse.fullName = subAdminProfile.fullName;
      userResponse.permissions = subAdminProfile.permissions || [];
      userResponse.expiryDate = subAdminProfile.expiryDate || null;
    }
  }
  await attachRecruiterLoginMeta(user, normalizedEmail, userResponse);
  await attachManagerLoginMeta(user, userResponse);

  const names = isNewUser
    ? await createGoogleCandidate(user, payload)
    : await getExistingCandidateNames(user._id);

  userResponse.firstName = names.firstName;
  userResponse.lastName = names.lastName;

  const session = await createAdminSession(user, requestMeta);
  const accessToken = generateAccessToken(user, session?._id);
  const refreshToken = generateRefreshToken(user, session?._id);

  await Promise.all([
    persistRefreshToken(user._id, refreshToken, session, {
      persistent: STUDENT_ROLES.includes(user.role),
    }),
    recordUserLogin(user),
  ]);

  void Promise.resolve(
    detectAuthContextAnomalies({
      user,
      extraPortalMeta: userResponse,
      requestMeta,
    }),
  ).catch(() => {});

  return {
    user: userResponse,
    accessToken,
    refreshToken,
  };
};
