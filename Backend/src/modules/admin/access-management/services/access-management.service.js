import ApiError from "../../../../utils/apiError.util.js";
import { ROLES } from "../../../../constants/roles.constant.js";
import * as repository from "../repositories/access-management.repository.js";
import Session from "../../settings/models/session.model.js";
import { detectRbacViolation } from "../../../security/services/accessControlThreatDetection.service.js";
import { dispatchPassiveTelemetry } from "../../../security/utils/passiveTelemetry.util.js";

export const ACCESS_MODULES = [
  ["dashboard", "Dashboard"],
  ["industry-partners", "Industry Partners"],
  ["content-management", "Content Management"],
  ["career-guidance", "Career Guidance"],
  ["recruiter-account-status", "Recruiter Account Status"],
  ["admin-created-recruiters", "Admin Created Recruiters"],
  ["internship-posted-list", "Internship Posted List"],
  ["job-posted-list", "Job Posted List"],
  ["under-review", "Under Review"],
  ["premium-opportunities", "Premium Opportunities"],
  ["premium-internship-program", "Premium Internship Program"],
  ["corporate-launchpad-enquiry", "Corporate Launchpad Enquiries"],
  ["student-contact-us-enquiry", "Student Contact Us Enquiry"],
  ["tpo-college-list", "TPO / College List"],
  ["enroll-internship-program", "Enroll Internship Program"],
  ["corporate-launchpad-program", "Corporate Launchpad Program"],
  ["enroll-launchpad-program", "Enroll Launchpad Program"],
  ["internship-profiles", "Internship Profiles"],
  ["launchpad-profiles", "Corporate Launchpad Profiles"],
  ["student-account-status", "Account Status (Student)"],
  ["selected-students", "Selected Students"],
  ["payment-management", "Payment Management"],
  ["recruiter-account-management", "Recruiter Account Management"],
  ["managed-hiring-enquiry", "Managed Hiring Enquiry"],
  ["recruiter-plan-management", "Recruiter Plan Management"],
  ["roles-and-permissions", "Roles and Permission"],
  ["settings", "Settings"],
  ["audit-logs", "Audit Logs"],
  ["reports", "Reports"],
  ["support-management", "Support Management"],
  ["interview-management", "Interview Management"],
  ["industry-partner-management", "Industry Partner Management"],
  ["subscription-management", "Subscription Management"],
  ["manager-management", "Manager Management"],
  ["total-vacancies", "Total Vacancies"],
  ["coupon-management", "Coupon Management"],
].map(([key, label]) => (
  {
    key, label,
    actions: ["view", "create", "edit", "delete"]
  }));

const rolePermission = (module) => ({
  module,
  actions: ["view", "create", "edit", "delete"],
});

// Reusable access templates used when the administrator creates a sub-admin.
// The account may still be narrowed by supplying an explicit permissions list.
const DEFAULT_ROLE_TEMPLATES = {
  "Operations Admin": ["dashboard", "industry-partners", "content-management", "recruiter-account-status", "admin-created-recruiters", "internship-posted-list", "job-posted-list", "enroll-internship-program", "student-account-status", "recruiter-account-management"],
  "Recruiter Admin": ["dashboard", "industry-partners", "recruiter-account-status", "admin-created-recruiters", "internship-posted-list", "job-posted-list", "recruiter-account-management"],
  "Candidate Support Admin": ["dashboard", "career-guidance", "enroll-internship-program", "enroll-launchpad-program", "student-account-status"],
  "Finance Admin": ["dashboard", "payment-management"],
  "Program Admin": ["dashboard", "career-guidance", "internship-posted-list", "premium-internship-program", "enroll-internship-program", "corporate-launchpad-program", "enroll-launchpad-program"],
  "Compliance Admin": ["dashboard", "recruiter-account-status", "student-account-status", "recruiter-account-management", "settings"],
  "Technical Admin": ["dashboard", "content-management", "roles-and-permissions", "settings"],
};
const DEFAULT_ROLES = Object.keys(DEFAULT_ROLE_TEMPLATES);
const moduleKeys = new Set(ACCESS_MODULES.map(({ key }) => key));
const accessActions = new Set(ACCESS_MODULES.flatMap(({ actions }) => actions));

export const DEFAULT_ADMIN_ROLES = DEFAULT_ROLES;
export const DEFAULT_ROLE_PERMISSIONS = Object.freeze(
  Object.fromEntries(DEFAULT_ROLES.map((name) => [name, DEFAULT_ROLE_TEMPLATES[name].map(rolePermission)])),
);

// Canonical form so two permission lists can be compared regardless of order.
const compareStrings = (a, b) => a.localeCompare(b);

const permissionsKey = (permissions = []) =>
  (Array.isArray(permissions) ? permissions : [])
    .map(({ module, actions } = {}) =>
      `${module}:${[...(actions || [])].sort(compareStrings).join(",")}`)
    .sort(compareStrings)
    .join("|");

const hasCustomPermissions = (permissions, rolePermissions) =>
  permissionsKey(permissions) !== permissionsKey(rolePermissions);

const normalisePermissions = (permissions) => {
  const seen = new Set();
  return permissions.map(({ module, actions }) => {
    if (!moduleKeys.has(module))
      throw new ApiError(400, `Unsupported permission module: ${module}`);
    if (seen.has(module))
      throw new ApiError(400, `Permission module '${module}' was supplied more than once`);
    seen.add(module);
    const uniqueActions = [...new Set(actions)];
    uniqueActions.forEach((action) => {
      if (!accessActions.has(action)) {
        throw new ApiError(400, `Unsupported permission action: ${action}`);
      }
    });
    return { module, actions: uniqueActions };
  });
};

const ensureDefaultRoles = async () => Promise.all(DEFAULT_ROLES.map(async (name) => {
  const existing = await repository.findRoleByName(name);
  if (existing) return existing;
  try {
    return await repository.createRole({
      name,
      isSystemRole: true,
      permissions: DEFAULT_ROLE_TEMPLATES[name].map(rolePermission),
    });
  } catch (error) {
    // Two cold requests can race to seed the same default role.
    if (error?.code === 11000) return repository.findRoleByName(name);
    throw error;
  }
}));

const ensureRole = async (roleId) => {
  const role = await repository.findRoleById(roleId);
  if (!role) throw new ApiError(404, "Role not found");
  return role;
};

const formatProfile = (profile) => ({
  id: profile._id,
  fullName: profile.fullName,
  email: profile.user?.email,
  role: profile.role ? {
    id: profile.role._id,
    name: profile.role.name
  } : null,
  permissions: profile.permissions,
  expiryDate: profile.expiryDate,
  isActive: profile.isActive,
  canExportCsv: Boolean(profile.canExportCsv),
  lastLogin: profile.user?.lastLogin || null,
  createdAt: profile.createdAt,
  createdBy: profile.createdBy,
});

export const getAccessModules = () => ACCESS_MODULES;
export const assertSubAdminAccessState = (profile) => {
  if (!profile?.isActive) {
    throw new ApiError(403, "Sub-admin account is inactive");
  }

  if (profile.expiryDate && new Date(profile.expiryDate) <= new Date()) {
    throw new ApiError(403, "Sub-admin account has expired");
  }

  return profile;
};

export const getSubAdminAuthState = async (userId) =>
  assertSubAdminAccessState(await repository.findProfileByUserId(userId));

// Legacy role templates granted "industry-partners" while the partner APIs
// are mounted under "industry-partner-management". Treat the pair as one
// module so existing grants keep working instead of silently losing access.
const EQUIVALENT_MODULES = {
  "industry-partners": "industry-partner-management",
  "industry-partner-management": "industry-partners",
};

export const assertSubAdminPermission = (profile, module, action) => {
  if (!moduleKeys.has(module)) {
    throw new ApiError(400, `Unsupported permission module: ${module}`);
  }
  if (!accessActions.has(action)) {
    throw new ApiError(400, `Unsupported permission action: ${action}`);
  }

  assertSubAdminAccessState(profile);
  const acceptedModules = [module, EQUIVALENT_MODULES[module]].filter(Boolean);
  const permission = profile.permissions?.find((item) =>
    acceptedModules.includes(item.module)
  );
  if (!permission?.actions?.includes(action)) {
    throw new ApiError(403, "You do not have permission to perform this action");
  }

  return profile;
};

// A sub-admin may never hand out access they do not hold themselves - that
// would let anyone with roles-and-permissions escalate their own privileges.
// Full admins have no sub-admin profile and are unrestricted.
const assertCanGrantAccess = async (actorId, permissions, canExportCsv) => {
  if (!actorId) return;
  const actorProfile = await repository.findProfileByUserId(actorId);
  if (!actorProfile) return;

  const owned = new Set(
    (actorProfile.permissions || []).flatMap(({ module, actions }) =>
      (actions || []).flatMap((action) =>
        [module, EQUIVALENT_MODULES[module]]
          .filter(Boolean)
          .map((acceptedModule) => `${acceptedModule}:${action}`)
      )
    )
  );
  const denied = (permissions || []).find(({ module, actions }) =>
    (actions || []).some((action) => !owned.has(`${module}:${action}`))
  );
  if (denied) {
    dispatchPassiveTelemetry(
      () =>
        detectRbacViolation({
          user: { id: actorId, role: ROLES.SUB_ADMIN },
          requiredModule: "roles-and-permissions",
          requiredAction: "grant",
          decisionSource: "assertCanGrantAccess",
          reason: "PRIVILEGE_ESCALATION_ATTEMPT",
        }),
      "assertCanGrantAccess.grant",
    );
    throw new ApiError(403, "You cannot grant permissions you do not have");
  }
  if (canExportCsv === true && !actorProfile.canExportCsv) {
    dispatchPassiveTelemetry(
      () =>
        detectRbacViolation({
          user: { id: actorId, role: ROLES.SUB_ADMIN },
          requiredModule: "roles-and-permissions",
          requiredAction: "grant_export_csv",
          decisionSource: "assertCanGrantAccess",
          reason: "PRIVILEGE_ESCALATION_ATTEMPT",
        }),
      "assertCanGrantAccess.grant_export_csv",
    );
    throw new ApiError(403, "You cannot grant CSV export access you do not have");
  }
};

export const getRoles = async () => {
  await ensureDefaultRoles();
  return repository.findRoles();
};

export const getAccessStats = async () => {
  await ensureDefaultRoles();
  return repository.getAccessStats();
};

export const addRole = async (payload, actorId) => {
  await ensureDefaultRoles();
  if (DEFAULT_ROLES.includes(payload.name)) {
    throw new ApiError(409, "A default role with this name already exists");
  }
  if (await repository.findRoleByName(payload.name))
    throw new ApiError(409, "A role with this name already exists");
  const permissions = normalisePermissions(payload.permissions || []);
  await assertCanGrantAccess(actorId, permissions);
  return repository.createRole({
    ...payload,
    permissions,
  });
};

export const editRole = async (id, payload, actorId) => {
  const targetRole = await ensureRole(id);
  await assertCanGrantAccess(actorId, targetRole.permissions || []);
  const existing = payload.name && await repository.findRoleByName(payload.name);
  if (existing && existing._id.toString() !== id)
    throw new ApiError(409, "A role with this name already exists");
  const normalised = payload.permissions ? normalisePermissions(payload.permissions) : undefined;
  if (normalised) await assertCanGrantAccess(actorId, normalised);
  const role = await repository.updateRoleById(id, {
    ...payload,
    ...(normalised ? { permissions: normalised } : {}),
  });
  if (normalised) await repository.updateProfilesPermissionsByRole(id, normalised);
  return role;
};

export const removeRole = async (id) => {
  const role = await ensureRole(id);
  if (role.isSystemRole) throw new ApiError(400, "Default roles cannot be deleted");
  if (await repository.countProfilesByRole(id))
    throw new ApiError(409, "This role is assigned to one or more sub-admins");
  await repository.deleteRoleById(id);
};

const revokeUserSessions = async (userId) => {
  if (!userId) return;
  await Session.updateMany(
    { userId, userType: ROLES.SUB_ADMIN, isActive: true },
    { $set: { isActive: false, loggedOutAt: new Date(), expiresAt: new Date(Date.now() + 60_000) } },
  );
};

export const addSubAdmin = async (payload, createdBy) => {
  await ensureDefaultRoles();
  const role = await ensureRole(payload.roleId);
  const email = String(payload.email || "").trim().toLowerCase();
  if (await repository.findUserByEmail(email))
    throw new ApiError(409, "An account with this email already exists");
  const permissions = normalisePermissions(
    payload.permissions !== undefined ? payload.permissions : role.permissions || []
  );
  // Check before creating anything so a rejected grant leaves no user behind.
  await assertCanGrantAccess(createdBy, permissions, payload.canExportCsv);
  let user;
  try {
    user = await repository.createUser({
      email,
      password: payload.password,
      role: ROLES.SUB_ADMIN,
      isActive: payload.isActive ?? true,
      isEmailVerified: true
    });
  } catch (error) {
    // Concurrent creates can pass the findUserByEmail check together; the
    // unique email index is the real guard.
    if (error?.code === 11000)
      throw new ApiError(409, "An account with this email already exists");
    throw error;
  }

  try {
    const profile = await repository.createProfile({
      fullName: payload.fullName,
      user: user._id,
      role: payload.roleId,
      permissions,
      // Only a permissions list that differs from the role is an override;
      // otherwise future role edits should still propagate to this account.
      permissionsOverridden: hasCustomPermissions(permissions, role.permissions || []),
      expiryDate: payload.expiryDate || null,
      isActive: payload.isActive ?? true,
      canExportCsv: Boolean(payload.canExportCsv),
      createdBy
    });

    return formatProfile(await repository.findProfileById(profile._id));
  } catch (error) { await repository.deleteUserById(user._id); throw error; }
};
export const getSubAdmins = async ({
  search, role, status, page, limit }) => {
  if (role) await ensureRole(role);

  const { profiles, total } = await repository.findProfiles({ search, role, status, page, limit });
  return {
    subAdmins: profiles.map(formatProfile),
    pagination: {
      currentPage: page, limit,
      totalRecords: total,
      totalPages: Math.ceil(total / limit)
    }
  };
};

export const getSubAdminsForExport = async ({ search, role, status } = {}) => {
  if (role) await ensureRole(role);

  const { profiles } = await repository.findProfiles({
    search,
    role,
    status,
    page: 1,
    limit: 10000,
  });
  return profiles.map(formatProfile);
};

export const getSubAdmin = async (id) => {
  const profile = await repository.findProfileById(id);
  if (!profile)
    throw new ApiError(404, "Sub-admin not found");
  return formatProfile(profile);
};

const assertNotSelf = (profile, actorId) => {
  if (actorId && profile.user && String(profile.user._id || profile.user) === String(actorId)) {
    throw new ApiError(400, "You cannot modify your own sub-admin account");
  }
};

export const editSubAdmin = async (id, payload, actorId) => {
  const profile = await repository.findProfileById(id);
  if (!profile)
    throw new ApiError(404, "Sub-admin not found");
  assertNotSelf(profile, actorId);
  await assertCanGrantAccess(actorId, profile.permissions || [], Boolean(profile.canExportCsv));
  const nextRole = payload.roleId ? await ensureRole(payload.roleId) : null;

  // Work out the permissions this account will end up with before writing
  // anything, so an over-grant is rejected without partial updates.
  const explicitPermissions = payload.permissions !== undefined
    ? normalisePermissions(payload.permissions)
    : undefined;
  const inheritedPermissions =
    explicitPermissions === undefined && payload.roleId && !profile.permissionsOverridden
      ? normalisePermissions(nextRole.permissions || [])
      : undefined;
  const permissionsUpdate = explicitPermissions ?? inheritedPermissions;
  if (permissionsUpdate !== undefined || payload.canExportCsv === true) {
    await assertCanGrantAccess(actorId, permissionsUpdate || [], payload.canExportCsv);
  }

  // Apply all user-level changes in one write. Multiple independent
  // find/save calls can lose updates when two admins edit the same account.
  const userUpdates = {};
  let revokeSessions = false;

  if (payload.email && profile.user) {
    const email = String(payload.email).trim().toLowerCase();
    if (email !== profile.user.email) {
      if (await repository.findUserByEmail(email))
        throw new ApiError(409, "An account with this email already exists");
      userUpdates.email = email;
    }
  }
  if (payload.password) {
    userUpdates.password = payload.password;
    revokeSessions = true;
  }
  if (payload.isActive !== undefined) {
    userUpdates.isActive = payload.isActive;
    if (!payload.isActive) revokeSessions = true;
  }
  const userId = profile.user?._id || profile.user;
  if (Object.keys(userUpdates).length > 0 && userId) {
    await repository.updateUserById(userId, userUpdates);
  }
  if (revokeSessions && userId) await revokeUserSessions(userId);

  const updates = {};

  ["fullName", "expiryDate", "isActive", "canExportCsv"].forEach((key) => {
    if (payload[key] !== undefined)
      updates[key] = payload[key];
  });

  if (payload.roleId) updates.role = payload.roleId;
  if (inheritedPermissions !== undefined) {
    // Moving to another role carries its permissions along unless the
    // account's permissions were customised independently.
    updates.permissions = inheritedPermissions;
  }
  if (explicitPermissions !== undefined) {
    updates.permissions = explicitPermissions;
    // Re-evaluate the override flag against the role the account will have,
    // so saving unrelated fields does not silently detach it from its role.
    const roleForPermissions =
      nextRole || await ensureRole(profile.role?._id || profile.role);
    updates.permissionsOverridden = hasCustomPermissions(
      explicitPermissions,
      roleForPermissions.permissions || []
    );
  }
  return formatProfile(await repository.updateProfileById(id, updates));
};
export const setSubAdminStatus = (id, isActive, actorId) =>
  editSubAdmin(id, { isActive }, actorId);
export const removeSubAdmin = async (id, actorId) => {
  const profile = await repository.findProfileById(id);
  if (!profile) throw new ApiError(404, "Sub-admin not found");
  assertNotSelf(profile, actorId);
  await assertCanGrantAccess(actorId, profile.permissions || [], Boolean(profile.canExportCsv));

  const userId = profile.user?._id || profile.user;
  if (userId) await revokeUserSessions(userId);
  await repository.deleteProfileById(id);
  if (userId) await repository.deleteUserById(userId);
};
