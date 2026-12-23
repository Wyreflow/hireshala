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

export default ROLES;