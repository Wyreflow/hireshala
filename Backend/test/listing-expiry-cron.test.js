import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

process.env.SKIP_DB_CONNECTION = "true";
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret-cron";

const cronModule = await import("../src/cron/listingExpiry.cron.js");

test("startListingExpiryCron returns null in test or SKIP_DB_CONNECTION mode", () => {
  const prevEnv = process.env.NODE_ENV;
  const prevSkip = process.env.SKIP_DB_CONNECTION;

  try {
    process.env.NODE_ENV = "test";
    process.env.SKIP_DB_CONNECTION = "false";
    assert.equal(cronModule.startListingExpiryCron(), null);

    process.env.NODE_ENV = "production";
    process.env.SKIP_DB_CONNECTION = "true";
    assert.equal(cronModule.startListingExpiryCron(), null);
  } finally {
    process.env.NODE_ENV = prevEnv;
    process.env.SKIP_DB_CONNECTION = prevSkip;
  }
});

test("startListingExpiryCron schedules idempotently outside test/skip-db and stopListingExpiryCron cleans up", () => {
  const prevEnv = process.env.NODE_ENV;
  const prevSkip = process.env.SKIP_DB_CONNECTION;

  try {
    process.env.NODE_ENV = "production";
    process.env.SKIP_DB_CONNECTION = "false";
    const task1 = cronModule.startListingExpiryCron();
    const task2 = cronModule.startListingExpiryCron();
    assert.ok(task1, "Expected cron task to be scheduled in production mode");
    assert.equal(task1, task2);
  } finally {
    cronModule.stopListingExpiryCron();
    process.env.NODE_ENV = prevEnv;
    process.env.SKIP_DB_CONNECTION = prevSkip;
  }
});

test("importing app.js and listingExpiry.cron.js in test mode exits cleanly without open cron timers", () => {
  const appUrl = pathToFileURL(path.resolve("src/app.js")).href;
  const cronUrl = pathToFileURL(path.resolve("src/cron/listingExpiry.cron.js")).href;

  const cleanEnv = {
    ...process.env,
    NODE_ENV: "test",
    SKIP_DB_CONNECTION: "true",
    REDIS_ENABLED: "false",
    JWT_SECRET: "test-secret-cron",
  };
  delete cleanEnv.SMTP_HOST;
  delete cleanEnv.SMTP_USER;
  delete cleanEnv.SMTP_PASS;

  const res = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
        await import(${JSON.stringify(appUrl)});
        const { startListingExpiryCron } = await import(${JSON.stringify(cronUrl)});
        if (startListingExpiryCron() !== null) {
          throw new Error("Expected startListingExpiryCron() to be skipped in test mode");
        }
      `,
    ],
    {
      cwd: os.tmpdir(),
      env: cleanEnv,
      encoding: "utf8",
      timeout: 15000,
    },
  );

  assert.equal(res.status, 0, res.stderr || res.stdout);
});
