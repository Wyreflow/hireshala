import assert from "node:assert/strict";
import test, { mock } from "node:test";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const state = {};
const resetState = () => {
  state.roleById = new Map();
  state.profilesById = new Map();
  state.createdProfile = null;
  state.userUpdates = [];
  state.profileUpdates = [];
  state.userByEmail = null;
  state.actorProfile = null;
  state.sessionRevocations = [];
  state.deletedProfileIds = [];
  state.deletedUserIds = [];
};

resetState();

const roleDoc = ({ id, name = "Operations Admin", permissions = [] }) => ({
  _id: id,
  name,
  permissions,
});

mock.module(
  new URL(
    "../src/modules/admin/access-management/repositories/access-management.repository.js",
    import.meta.url
  ).href,
  {
    namedExports: {
      findRoleByName: async () => null,
      createRole: async (payload) => ({ _id: `role-${payload.name}`, ...payload }),
      findRoleById: async (id) => state.roleById.get(String(id)) || null,
      updateRoleById: async (id, payload) => ({
        ...(state.roleById.get(String(id)) || { _id: id }),
        ...payload,
      }),
      deleteRoleById: async () => {},
      countProfilesByRole: async () => 0,
      getAccessStats: async () => ({}),
      createUser: async (payload) => ({ _id: "user-new", ...payload }),
      findUserByEmail: async () => state.userByEmail,
      updateUserById: async (id, payload) => {
        state.userUpdates.push({ id: String(id), payload });
        return { _id: id, ...payload };
      },
      deleteUserById: async (id) => {
        state.deletedUserIds.push(String(id));
      },
      createProfile: async (payload) => {
        state.createdProfile = payload;
        const stored = {
          _id: "profile-new",
          ...payload,
          user: {
            _id: "user-new",
            email: "created@example.com",
            isActive: true,
            canExportCsv: true,
          },
          role: { _id: payload.role, name: "Operations Admin" },
        };
        state.profilesById.set("profile-new", stored);
        return stored;
      },
      findProfileById: async (id) => state.profilesById.get(String(id)) || null,
      findProfileByUserId: async () => state.actorProfile,
      updateProfileById: async (id, payload) => {
        state.profileUpdates.push(payload);
        const base = state.profilesById.get(String(id)) || { _id: id };
        return { ...base, ...payload };
      },
      deleteProfileById: async (id) => {
        state.deletedProfileIds.push(String(id));
      },
      findProfiles: async () => ({ profiles: [], total: 0 }),
      updateProfilesPermissionsByRole: async () => ({ modifiedCount: 0 }),
    },
  }
);

mock.module(
  new URL(
    "../src/modules/admin/settings/models/session.model.js",
    import.meta.url
  ).href,
  {
    defaultExport: {
      updateMany: async (filter, update) => {
        state.sessionRevocations.push({ filter, update });
        return { modifiedCount: 1 };
      },
    },
  }
);

const { addSubAdmin, addRole, editSubAdmin, setSubAdminStatus, removeSubAdmin } = await import(
  "../src/modules/admin/access-management/services/access-management.service.js"
);

const baseCreatePayload = {
  fullName: "Asha Sharma",
  email: "asha@example.com",
  password: "secure-password",
  confirmPassword: "secure-password",
  roleId: "role-1",
};

test.beforeEach(() => {
  resetState();
  state.roleById.set(
    "role-1",
    roleDoc({
      id: "role-1",
      permissions: [
        { module: "dashboard", actions: ["view"] },
        { module: "payment-management", actions: ["view", "edit"] },
      ],
    })
  );
});

test("creating a sub-admin without permissions inherits the role template", async () => {
  const created = await addSubAdmin(
    { ...baseCreatePayload, canExportCsv: true },
    "admin-1"
  );

  assert.deepEqual(state.createdProfile.permissions, [
    { module: "dashboard", actions: ["view"] },
    { module: "payment-management", actions: ["view", "edit"] },
  ]);
  assert.equal(state.createdProfile.permissionsOverridden, false);
  // canExportCsv lives on the profile and must survive formatting.
  assert.equal(state.createdProfile.canExportCsv, true);
  assert.equal(created.canExportCsv, true);
});

test("creating a sub-admin with custom permissions marks them as overridden", async () => {
  await addSubAdmin(
    {
      ...baseCreatePayload,
      permissions: [{ module: "dashboard", actions: ["view", "edit"] }],
    },
    "admin-1"
  );

  assert.deepEqual(state.createdProfile.permissions, [
    { module: "dashboard", actions: ["view", "edit"] },
  ]);
  assert.equal(state.createdProfile.permissionsOverridden, true);
});

test("saving a sub-admin with permissions equal to its role keeps the role inheritance", async () => {
  state.profilesById.set("profile-1", {
    _id: "profile-1",
    fullName: "Asha Sharma",
    user: { _id: "user-1", email: "asha@example.com" },
    role: { _id: "role-1", name: "Operations Admin" },
    permissions: [{ module: "dashboard", actions: ["view"] }],
    permissionsOverridden: false,
    isActive: true,
  });

  await editSubAdmin(
    "profile-1",
    {
      permissions: [
        { module: "payment-management", actions: ["edit", "view"] },
        { module: "dashboard", actions: ["view"] },
      ],
    },
    "admin-1"
  );

  assert.equal(state.profileUpdates.at(-1).permissionsOverridden, false);
});

test("saving a sub-admin with permissions that differ from its role keeps them overridden", async () => {
  state.profilesById.set("profile-1", {
    _id: "profile-1",
    fullName: "Asha Sharma",
    user: { _id: "user-1", email: "asha@example.com" },
    role: { _id: "role-1", name: "Operations Admin" },
    permissions: [],
    permissionsOverridden: false,
    isActive: true,
  });

  await editSubAdmin(
    "profile-1",
    { permissions: [{ module: "dashboard", actions: ["view"] }] },
    "admin-1"
  );

  assert.equal(state.profileUpdates.at(-1).permissionsOverridden, true);
});

test("editing a sub-admin writes all user-level changes in a single update", async () => {
  state.profilesById.set("profile-1", {
    _id: "profile-1",
    fullName: "Asha Sharma",
    user: { _id: "user-1", email: "asha@example.com" },
    role: { _id: "role-1", name: "Operations Admin" },
    permissions: [],
    permissionsOverridden: true,
    isActive: true,
  });

  await editSubAdmin(
    "profile-1",
    { password: "new-password-123", isActive: false, canExportCsv: true },
    "admin-1"
  );

  assert.equal(state.userUpdates.length, 1);
  assert.deepEqual(state.userUpdates[0].payload, {
    password: "new-password-123",
    isActive: false,
  });
  assert.equal(state.sessionRevocations.length, 1);
  assert.equal(state.profileUpdates.at(-1).isActive, false);
  // canExportCsv is a profile field, not a user field.
  assert.equal(state.profileUpdates.at(-1).canExportCsv, true);
});

test("a sub-admin cannot grant permissions they do not hold", async () => {
  state.actorProfile = {
    permissions: [{ module: "dashboard", actions: ["view"] }],
    canExportCsv: false,
  };

  await assert.rejects(
    () =>
      addSubAdmin(
        {
          ...baseCreatePayload,
          permissions: [
            { module: "dashboard", actions: ["view"] },
            { module: "payment-management", actions: ["view"] },
          ],
        },
        "subadmin-actor"
      ),
    { statusCode: 403, message: "You cannot grant permissions you do not have" }
  );
  assert.equal(state.createdProfile, null);

  // Granting within their own permissions is allowed.
  await addSubAdmin(
    { ...baseCreatePayload, permissions: [{ module: "dashboard", actions: ["view"] }] },
    "subadmin-actor"
  );
  assert.deepEqual(state.createdProfile.permissions, [
    { module: "dashboard", actions: ["view"] },
  ]);
});

test("a sub-admin cannot grant CSV export access they do not hold", async () => {
  state.actorProfile = {
    permissions: [{ module: "dashboard", actions: ["view"] }],
    canExportCsv: false,
  };

  await assert.rejects(
    () =>
      addSubAdmin(
        {
          ...baseCreatePayload,
          canExportCsv: true,
          permissions: [{ module: "dashboard", actions: ["view"] }],
        },
        "subadmin-actor"
      ),
    {
      statusCode: 403,
      message: "You cannot grant CSV export access you do not have",
    }
  );

  state.actorProfile.canExportCsv = true;
  await addSubAdmin(
    {
      ...baseCreatePayload,
      canExportCsv: true,
      permissions: [{ module: "dashboard", actions: ["view"] }],
    },
    "subadmin-actor"
  );
  assert.equal(state.createdProfile.canExportCsv, true);
});

test("a sub-admin cannot create a role with permissions beyond their own", async () => {
  state.actorProfile = {
    permissions: [{ module: "dashboard", actions: ["view"] }],
    canExportCsv: false,
  };

  await assert.rejects(
    () =>
      addRole(
        {
          name: "Escalated Role",
          permissions: [{ module: "payment-management", actions: ["view"] }],
        },
        "subadmin-actor"
      ),
    { statusCode: 403, message: "You cannot grant permissions you do not have" }
  );
});

test("a sub-admin cannot edit or disable their own account", async () => {
  state.profilesById.set("profile-1", {
    _id: "profile-1",
    fullName: "Asha Sharma",
    user: { _id: "user-1", email: "asha@example.com" },
    role: { _id: "role-1", name: "Operations Admin" },
    permissions: [],
    permissionsOverridden: false,
    isActive: true,
  });

  await assert.rejects(
    () => editSubAdmin("profile-1", { isActive: false }, "user-1"),
    { statusCode: 400, message: "You cannot modify your own sub-admin account" }
  );
  assert.equal(state.userUpdates.length, 0);
});

test("a sub-admin cannot edit credentials, disable, or delete a higher-privileged sub-admin", async () => {
  state.actorProfile = {
    permissions: [{ module: "roles-and-permissions", actions: ["view", "edit", "delete"] }],
    canExportCsv: false,
  };
  state.profilesById.set("profile-high", {
    _id: "profile-high",
    fullName: "Finance Lead",
    user: { _id: "user-high", email: "finance@example.com" },
    role: { _id: "role-1", name: "Finance Admin" },
    permissions: [{ module: "payment-management", actions: ["view", "edit"] }],
    permissionsOverridden: false,
    canExportCsv: false,
    isActive: true,
  });

  await assert.rejects(
    () =>
      editSubAdmin(
        "profile-high",
        { email: "attacker@example.com", password: "NewPassword123" },
        "subadmin-actor"
      ),
    { statusCode: 403, message: "You cannot grant permissions you do not have" }
  );
  await assert.rejects(
    () => setSubAdminStatus("profile-high", false, "subadmin-actor"),
    { statusCode: 403, message: "You cannot grant permissions you do not have" }
  );
  await assert.rejects(
    () => removeSubAdmin("profile-high", "subadmin-actor"),
    { statusCode: 403, message: "You cannot grant permissions you do not have" }
  );

  assert.equal(state.userUpdates.length, 0);
  assert.equal(state.profileUpdates.length, 0);
  assert.equal(state.sessionRevocations.length, 0);
  assert.equal(state.deletedProfileIds.length, 0);
  assert.equal(state.deletedUserIds.length, 0);
});

test("a sub-admin without canExportCsv cannot edit, disable, or delete a sub-admin with canExportCsv", async () => {
  state.actorProfile = {
    permissions: [{ module: "dashboard", actions: ["view"] }],
    canExportCsv: false,
  };
  state.profilesById.set("profile-csv", {
    _id: "profile-csv",
    fullName: "Export Admin",
    user: { _id: "user-csv", email: "export@example.com" },
    role: { _id: "role-1", name: "Operations Admin" },
    permissions: [{ module: "dashboard", actions: ["view"] }],
    permissionsOverridden: false,
    canExportCsv: true,
    isActive: true,
  });

  await assert.rejects(
    () => editSubAdmin("profile-csv", { password: "NewPassword123" }, "subadmin-actor"),
    { statusCode: 403, message: "You cannot grant CSV export access you do not have" }
  );
  await assert.rejects(
    () => setSubAdminStatus("profile-csv", false, "subadmin-actor"),
    { statusCode: 403, message: "You cannot grant CSV export access you do not have" }
  );
  await assert.rejects(
    () => removeSubAdmin("profile-csv", "subadmin-actor"),
    { statusCode: 403, message: "You cannot grant CSV export access you do not have" }
  );
});

test("a sub-admin can edit, disable, and delete a sub-admin within their own privileges", async () => {
  state.actorProfile = {
    permissions: [
      { module: "roles-and-permissions", actions: ["view", "edit", "delete"] },
      { module: "dashboard", actions: ["view"] },
    ],
    canExportCsv: true,
  };
  state.profilesById.set("profile-peer", {
    _id: "profile-peer",
    fullName: "Junior Admin",
    user: { _id: "user-peer", email: "junior@example.com" },
    role: { _id: "role-1", name: "Operations Admin" },
    permissions: [{ module: "dashboard", actions: ["view"] }],
    permissionsOverridden: false,
    canExportCsv: true,
    isActive: true,
  });

  await editSubAdmin("profile-peer", { fullName: "Junior Admin Updated" }, "subadmin-actor");
  assert.equal(state.profileUpdates.at(-1).fullName, "Junior Admin Updated");

  await setSubAdminStatus("profile-peer", false, "subadmin-actor");
  assert.equal(state.userUpdates.at(-1).payload.isActive, false);

  await removeSubAdmin("profile-peer", "subadmin-actor");
  assert.deepEqual(state.deletedProfileIds, ["profile-peer"]);
  assert.deepEqual(state.deletedUserIds, ["user-peer"]);
});
