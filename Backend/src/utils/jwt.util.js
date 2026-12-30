import jwt from "jsonwebtoken";
import jwtConfig from "../config/jwt.config.js";
import { STUDENT_ROLES } from "../constants/roles.constant.js";

const PERSISTENT_STUDENT_ACCESS_EXPIRY = "400d";

// Generate Access Token

export const generateAccessToken = (user, sessionId) => {
  const expiresIn = STUDENT_ROLES.includes(user.role)
    ? PERSISTENT_STUDENT_ACCESS_EXPIRY
    : jwtConfig.accessTokenExpiry;

  return jwt.sign(
    {
      id: user._id,
      email: user.email,
      role: user.role,
      sessionId: sessionId,
      tv: Number(user?.tokenVersion ?? 0),
    },
    jwtConfig.secret,
    {
      expiresIn,
      algorithm: "HS256",
    },
  );
};

// Generate Refresh Token

export const generateRefreshToken = (user, sessionId) => {
  const options = STUDENT_ROLES.includes(user.role)
    ? { algorithm: "HS256" }
    : { expiresIn: jwtConfig.refreshTokenExpiry, algorithm: "HS256" };

  return jwt.sign(
    {
      id: user._id,
      sessionId: sessionId,
      tv: Number(user?.tokenVersion ?? 0),
    },
    jwtConfig.secret,
    options,
  );
};

// Verify Token

export const verifyToken = (token) => {
  return jwt.verify(token, jwtConfig.secret, { algorithms: ["HS256"] });
};
