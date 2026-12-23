import assert from "node:assert/strict";
import test, { mock } from "node:test";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const state = {
  isStudent: true,
  latest: [],
  findCalls: [],
  deleteCalls: [],
};

mock.module(
  new URL("../src/modules/auth/models/user.model.js", import.meta.url).href,
  {
    defaultExport: {
      exists: async (query) => {
        assert.deepEqual(query.role.$in, ["student", "candidate"]);
        return state.isStudent ? { _id: query._id } : null;
      },
    },
  },
);

mock.module(
  new URL("../src/modules/notification/models/notification.model.js", import.meta.url).href,
  {
    defaultExport: {
      find: (query) => {
        state.findCalls.push(query);
        const cursor = {
          sort(options) {
            state.sortOptions = options;
            return this;
          },
          select(fields) {
            state.selectedFields = fields;
            return this;
          },
          limit(limit) {
            state.limit = limit;
            return this;
          },
          lean: async () => state.latest,
        };
        return cursor;
      },
      deleteMany: async (query) => {
        state.deleteCalls.push(query);
        return { deletedCount: 3 };
      },
    },
  },
);

const { pruneStudentNotifications } = await import(
  "../src/modules/notification/repositories/notification.repository.js"
);

test.beforeEach(() => {
  state.isStudent = true;
  state.latest = [
    { _id: "n1" },
    { _id: "n2" },
    { _id: "n3" },
    { _id: "n4" },
    { _id: "n5" },
  ];
  state.findCalls = [];
  state.deleteCalls = [];
  state.sortOptions = null;
  state.selectedFields = null;
  state.limit = null;
});

test("prunes notifications beyond the newest five for student recipients", async () => {
  const deletedCount = await pruneStudentNotifications("student-1");

  assert.equal(deletedCount, 3);
  assert.deepEqual(state.findCalls, [{ recipient: "student-1" }]);
  assert.deepEqual(state.sortOptions, { createdAt: -1, _id: -1 });
  assert.equal(state.selectedFields, "_id");
  assert.equal(state.limit, 5);
  assert.deepEqual(state.deleteCalls, [
    {
      recipient: "student-1",
      _id: { $nin: ["n1", "n2", "n3", "n4", "n5"] },
    },
  ]);
});

test("does not prune notifications for non-student recipients", async () => {
  state.isStudent = false;

  assert.equal(await pruneStudentNotifications("recruiter-1"), 0);
  assert.equal(state.findCalls.length, 0);
  assert.equal(state.deleteCalls.length, 0);
});

test("does not delete anything when a student has five or fewer notifications", async () => {
  state.latest = [{ _id: "n1" }, { _id: "n2" }];

  assert.equal(await pruneStudentNotifications("student-1"), 0);
  assert.equal(state.deleteCalls.length, 0);
});
