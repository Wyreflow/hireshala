import assert from "node:assert/strict";
import test, { mock } from "node:test";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const state = {
  subAdminCanExportCsv: false,
  createdProfilePayload: null,
  updatedProfilePayload: null,
  roleDoc: {
    _id: "role-1",
    name: "Operations Admin",
    permissions: [{ module: "dashboard", actions: ["view"] }],
  },
  profileDoc: {
    _id: "profile-1",
    fullName: "Asha Sharma",
    user: { _id: "user-1", email: "asha@example.com", lastLogin: null },
    role: { _id: "role-1", name: "Operations Admin" },
    permissions: [{ module: "dashboard", actions: ["view"] }],
    expiryDate: null,
    isActive: true,
    canExportCsv: true,
    createdAt: new Date("2026-12-04T00:00:00.000Z"),
    createdBy: "admin-1",
  },
  loginUserDoc: null,
  currentUserDoc: null,
  selectedProjection: null,
};

await mock.module("../src/modules/admin/access-management/models/adminProfile.model.js", {
  defaultExport: {
    findOne: (query = {}) => ({
      select: (proj) => {
        state.selectedProjection = proj;
        return {
          lean: async () => {
            // Full admins have no sub-admin profile; only the sub-admin
            // user-1 resolves here.
            if (query.user && String(query.user) !== "user-1") return null;
            return {
              isActive: true,
              expiryDate: null,
              role: "role-1",
              permissions: [],
              canExportCsv: state.subAdminCanExportCsv,
            };
          },
        };
      },
    }),
    create: async (payload) => {
      state.createdProfilePayload = payload;
      return { _id: "profile-1", ...payload };
    },
    findById: () => ({
      populate: () => ({
        populate: async () => ({
          ...state.profileDoc,
          canExportCsv: state.createdProfilePayload?.canExportCsv ?? state.profileDoc.canExportCsv,
        }),
      }),
    }),
    findByIdAndUpdate: (_id, payload) => {
      state.updatedProfilePayload = payload;
      return {
        populate: () => ({
          populate: async () => ({
            ...state.profileDoc,
            ...payload,
          }),
        }),
      };
    },
    countDocuments: async () => 0,
    find: () => ({
      populate: () => ({
        populate: () => ({
          sort: () => ({
            skip: () => ({
              limit: async () => [],
            }),
          }),
        }),
      }),
    }),
  },
});

await mock.module("../src/modules/auth/repositories/auth.repository.js", {
  namedExports: {
    findUserByEmail: async () => state.loginUserDoc,
    findUserById: async () => state.currentUserDoc,
  },
});

await mock.module("../src/modules/auth/models/user.model.js", {
  defaultExport: {
    updateOne: async () => ({}),
    findOne: () => {
      const chain = {
        sort: () => chain,
        select: () => chain,
        lean: async () => null,
        then: (resolve, reject) => Promise.resolve(null).then(resolve, reject),
      };
      return chain;
    },
    create: async (doc) => ({ _id: "user-1", ...doc }),
    findById: async () => null,
    findByIdAndUpdate: async () => null,
    findByIdAndDelete: async () => null,
  },
});

await mock.module("../src/modules/admin/settings/models/session.model.js", {
  defaultExport: {
    findOne: () => {
      const chain = {
        sort: () => chain,
        select: () => chain,
        lean: async () => null,
        then: (resolve, reject) => Promise.resolve(null).then(resolve, reject),
      };
      return chain;
    },
    create: async (doc) => ({
      _id: "session-1",
      ...doc,
      save: async () => ({}),
    }),
    updateMany: async () => ({}),
  },
});

await mock.module("../src/modules/recruiter/models/recruiter.model.js", {
  defaultExport: {
    findOne: () => ({ lean: async () => null }),
  },
});

await mock.module("../src/modules/admin/hrmanager-management/models/manager.model.js", {
  defaultExport: {
    findOne: () => ({ lean: async () => null }),
  },
});

await mock.module("../src/modules/admin/recruiter-management/services/recruiter-access.service.js", {
  namedExports: {
    getAccessBlockMessage: async () => null,
  },
});

await mock.module("../src/utils/refreshTokenRedis.util.js", {
  namedExports: {
    storeRefreshToken: async () => {},
  },
});

await mock.module("../src/modules/admin/access-management/models/role.model.js", {
  defaultExport: {
    findOne: async () => state.roleDoc,
    findById: async () => state.roleDoc,
    findByIdAndUpdate: async () => state.roleDoc,
    find: () => ({
      sort: async () => [state.roleDoc],
    }),
    create: async (doc) => doc,
  },
});

const {
  createSubAdminSchema,
  updateSubAdminSchema,
} = await import("../src/modules/admin/access-management/validations/access-management.validation.js");
const { findProfileByUserId } = await import(
  "../src/modules/admin/access-management/repositories/access-management.repository.js"
);
const {
  addSubAdmin,
  editSubAdmin,
  getSubAdmin,
} = await import("../src/modules/admin/access-management/services/access-management.service.js");
const { loginUser } = await import("../src/modules/auth/services/login.service.js");
const { getCurrentUser } = await import("../src/modules/auth/services/getcurrentuser.service.js");

test("validation schemas accept optional boolean canExportCsv", () => {
  const createParsed = createSubAdminSchema.safeParse({
    fullName: "Asha Sharma",
    email: "asha@example.com",
    password: "secure-password",
    confirmPassword: "secure-password",
    roleId: "507f1f77bcf86cd799439011",
    permissions: [{ module: "dashboard", actions: ["view"] }],
    canExportCsv: true,
  });
  assert.equal(createParsed.success, true);
  assert.equal(createParsed.data.canExportCsv, true);

  const updateParsed = updateSubAdminSchema.safeParse({ canExportCsv: false });
  assert.equal(updateParsed.success, true);
  assert.equal(updateParsed.data.canExportCsv, false);
});

test("findProfileByUserId selects canExportCsv", async () => {
  state.subAdminCanExportCsv = true;
  const profile = await findProfileByUserId("user-1");
  assert.equal(profile.canExportCsv, true);
  assert.match(state.selectedProjection, /\bcanExportCsv\b/);
});

test("addSubAdmin, editSubAdmin, and getSubAdmin persist and return canExportCsv", async () => {
  const created = await addSubAdmin(
    {
      fullName: "Asha Sharma",
      email: "asha@example.com",
      password: "secure-password",
      roleId: "role-1",
      permissions: [{ module: "dashboard", actions: ["view"] }],
      canExportCsv: true,
    },
    "admin-1",
  );
  assert.equal(state.createdProfilePayload.canExportCsv, true);
  assert.equal(created.canExportCsv, true);

  const updated = await editSubAdmin("profile-1", { canExportCsv: false });
  assert.equal(state.updatedProfilePayload.canExportCsv, false);
  assert.equal(updated.canExportCsv, false);

  const fetched = await getSubAdmin("profile-1");
  assert.equal(fetched.canExportCsv, true);
});

test("loginUser returns canExportCsv for subadmin and omits it for admin", async () => {
  state.subAdminCanExportCsv = true;
  state.loginUserDoc = {
    _id: "user-1",
    email: "subadmin@example.com",
    role: "subadmin",
    provider: "LOCAL",
    isActive: true,
    isEmailVerified: true,
    comparePassword: async () => true,
  };

  const subAdminLogin = await loginUser({
    email: "subadmin@example.com",
    password: "Password@123",
  });
  assert.equal(subAdminLogin.user.canExportCsv, true);

  state.subAdminCanExportCsv = false;
  const restrictedLogin = await loginUser({
    email: "subadmin@example.com",
    password: "Password@123",
  });
  assert.equal(restrictedLogin.user.canExportCsv, false);

  state.loginUserDoc = {
    ...state.loginUserDoc,
    role: "admin",
  };
  const adminLogin = await loginUser({
    email: "admin@example.com",
    password: "Password@123",
  });
  assert.equal("canExportCsv" in adminLogin.user, false);
});

test("getCurrentUser returns canExportCsv for subadmin and omits it for admin", async () => {
  state.currentUserDoc = {
    _id: "user-1",
    email: "subadmin@example.com",
    role: "subadmin",
    isEmailVerified: true,
    isActive: true,
    createdAt: new Date("2026-12-04T00:00:00.000Z"),
  };

  state.subAdminCanExportCsv = true;
  const allowedUser = await getCurrentUser("user-1");
  assert.equal(allowedUser.canExportCsv, true);

  state.subAdminCanExportCsv = false;
  const restrictedUser = await getCurrentUser("user-1");
  assert.equal(restrictedUser.canExportCsv, false);

  state.currentUserDoc = { ...state.currentUserDoc, role: "admin" };
  const adminUser = await getCurrentUser("user-1");
  assert.equal("canExportCsv" in adminUser, false);
});
