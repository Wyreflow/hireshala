// src/constants/roles.js

export const ROLES = Object.freeze({
  ADMIN: "admin",
  SUB_ADMIN: "subadmin",
  MANAGER: "manager",
  RECRUITER: "recruiter",
  CANDIDATE: "candidate",
  STUDENT: "student",
});

export const PUBLIC_ROLES = Object.freeze([
  ROLES.STUDENT,
  ROLES.CANDIDATE,
  ROLES.RECRUITER,
]);

export const STUDENT_ROLES = Object.freeze([
  ROLES.STUDENT,
  ROLES.CANDIDATE,
]);

export const PROTECTED_ROLES = Object.freeze([
  ROLES.ADMIN,
  ROLES.SUB_ADMIN,
  ROLES.MANAGER,
]);

export const ALL_ROLES = Object.freeze([
  ...PUBLIC_ROLES,
  ...PROTECTED_ROLES,
]);

export const AUTH_PORTALS = Object.freeze(["candidate", "recruiter", "admin"]);

const PORTAL_ALLOWED_ROLES = Object.freeze({
  candidate: new Set(STUDENT_ROLES),
  recruiter: new Set([ROLES.RECRUITER]),
  admin: new Set([...PROTECTED_ROLES, ROLES.RECRUITER]),
});

/** Returns true when a user role is permitted to sign in through the given portal. */
export const isRoleAllowedForPortal = (role, portal) => {
  if (!portal) return true;
  const allowed = PORTAL_ALLOWED_ROLES[portal];
  return allowed ? allowed.has(role) : true;
};

export default ROLES;