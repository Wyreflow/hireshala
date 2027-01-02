import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import Recruiter from "../src/modules/recruiter/models/recruiter.model.js";
import User from "../src/modules/auth/models/user.model.js";
import Session from "../src/modules/admin/settings/models/session.model.js";
import {
  storeRefreshToken,
  getRefreshToken,
  isRefreshTokenRevoked,
} from "../src/utils/refreshTokenRedis.util.js";
import {
  resetManagedHrPassword,
  updateManagedHrAccount,
} from "../src/modules/admin/recruiter-management/repositories/managed-hr-management.repository.js";

test("resetManagedHrPassword revokes tokens, increments tokenVersion, clears refresh token, and deactivates sessions", async (t) => {
  const origRecruiterFindById = Recruiter.findById;
  const origSessionUpdateMany = Session.updateMany;
  const origDbDescriptor = Object.getOwnPropertyDescriptor(
    mongoose.connection,
    "db"
  );

  t.after(() => {
    Recruiter.findById = origRecruiterFindById;
    Session.updateMany = origSessionUpdateMany;
    if (origDbDescriptor) {
      Object.defineProperty(mongoose.connection, "db", origDbDescriptor);
    }
  });

  const userId = new mongoose.Types.ObjectId();
  const recruiterId = new mongoose.Types.ObjectId();

  await storeRefreshToken(String(userId), "old-refresh-token-value", { persistent: true });
  assert.equal(await getRefreshToken(String(userId)), "old-refresh-token-value");

  let capturedFilter = null;
  let capturedUpdate = null;
  let sessionFilter = null;
  let sessionUpdate = null;

  Recruiter.findById = () => ({
    lean: async () => ({
      _id: recruiterId,
      userId,
      personalEmail: "hr.test@hireshala.in",
    }),
  });

  Object.defineProperty(mongoose.connection, "db", {
    configurable: true,
    value: {
      collection: (name) => {
        assert.equal(name, "users");
        return {
          updateOne: async (filter, update) => {
            capturedFilter = filter;
            capturedUpdate = update;
            return { matchedCount: 1, modifiedCount: 1 };
          },
        };
      },
    },
  });

  Session.updateMany = async (filter, update) => {
    sessionFilter = filter;
    sessionUpdate = update;
    return { modifiedCount: 1 };
  };

  const result = await resetManagedHrPassword(String(recruiterId), "NewPass#123");

  assert.equal(result.success, true);
  assert.deepEqual(capturedFilter, { _id: userId });
  assert.equal(typeof capturedUpdate.$set.password, "string");
  assert.notEqual(capturedUpdate.$set.password, "NewPass#123");
  assert.ok(capturedUpdate.$set.passwordChangedAt instanceof Date);
  assert.ok(capturedUpdate.$set.tokensRevokedAt instanceof Date);
  assert.deepEqual(capturedUpdate.$inc, { tokenVersion: 1 });

  assert.equal(await getRefreshToken(String(userId)), null);
  const oldIssuedAtSec = Math.floor(Date.now() / 1000) - 60;
  assert.equal(await isRefreshTokenRevoked(String(userId), oldIssuedAtSec), true);

  assert.deepEqual(sessionFilter, { userId, isActive: true });
  assert.equal(sessionUpdate.$set.isActive, false);
  assert.ok(sessionUpdate.$set.loggedOutAt instanceof Date);
});

test("updateManagedHrAccount with password resolves user by email and revokes active tokens and sessions", async (t) => {
  const origRecruiterFindById = Recruiter.findById;
  const origUserFindOne = User.findOne;
  const origUserFindById = User.findById;
  const origSessionUpdateMany = Session.updateMany;
  const origDbDescriptor = Object.getOwnPropertyDescriptor(
    mongoose.connection,
    "db"
  );

  t.after(() => {
    Recruiter.findById = origRecruiterFindById;
    User.findOne = origUserFindOne;
    User.findById = origUserFindById;
    Session.updateMany = origSessionUpdateMany;
    if (origDbDescriptor) {
      Object.defineProperty(mongoose.connection, "db", origDbDescriptor);
    }
  });

  const userId = new mongoose.Types.ObjectId();
  const recruiterId = new mongoose.Types.ObjectId();

  await storeRefreshToken(String(userId), "old-refresh-by-email", { persistent: true });

  let capturedUpdate = null;
  let sessionDeactivated = false;

  const mockRecruiterDoc = {
    _id: recruiterId,
    userId: null,
    personalEmail: "hr.email@hireshala.in",
    save: async () => mockRecruiterDoc,
    toObject: () => ({
      _id: recruiterId,
      personalEmail: "hr.email@hireshala.in",
    }),
  };

  Recruiter.findById = async () => mockRecruiterDoc;
  User.findOne = () => ({
    select: () => ({
      lean: async () => ({ _id: userId }),
    }),
  });
  User.findById = () => ({
    lean: async () => ({ _id: userId }),
  });

  Object.defineProperty(mongoose.connection, "db", {
    configurable: true,
    value: {
      collection: () => ({
        updateOne: async (_filter, update) => {
          capturedUpdate = update;
          return { matchedCount: 1, modifiedCount: 1 };
        },
      }),
    },
  });

  Session.updateMany = async () => {
    sessionDeactivated = true;
    return { modifiedCount: 1 };
  };

  await updateManagedHrAccount(String(recruiterId), {
    password: "UpdatedPass#456",
  });

  assert.ok(capturedUpdate.$set.passwordChangedAt instanceof Date);
  assert.ok(capturedUpdate.$set.tokensRevokedAt instanceof Date);
  assert.deepEqual(capturedUpdate.$inc, { tokenVersion: 1 });
  assert.equal(await getRefreshToken(String(userId)), null);
  assert.equal(sessionDeactivated, true);
});
