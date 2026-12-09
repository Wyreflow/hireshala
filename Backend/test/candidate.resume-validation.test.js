import test from "node:test";
import assert from "node:assert/strict";

import candidateService from "../src/modules/candidate/services/candidate.service.js";
import candidateRepository from "../src/modules/candidate/repositories/candidate.repository.js";
import {
  extractGoogleDriveFileInfo,
  verifyGoogleDriveResumeAccessible,
} from "../src/utils/resumeUrl.util.js";

const VALID_FILE_ID = "1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms";

const createMockResponse = ({
  status = 200,
  headers = {},
  url = "",
  chunks = [],
  onCancel,
} = {}) => {
  const normalizedHeaders = new Map(
    Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])
  );
  let idx = 0;
  return {
    status,
    ok: status >= 200 && status < 300,
    url,
    headers: {
      get: (name) => normalizedHeaders.get(String(name).toLowerCase()) ?? null,
    },
    body: {
      getReader: () => ({
        read: async () => {
          if (idx < chunks.length) {
            const value = chunks[idx++];
            return { done: false, value };
          }
          return { done: true, value: undefined };
        },
        cancel: async () => {
          if (onCancel) onCancel();
        },
      }),
      cancel: async () => {
        if (onCancel) onCancel();
      },
    },
  };
};

test("extractGoogleDriveFileInfo parses supported file URL formats", () => {
  const cases = [
    [`https://drive.google.com/file/d/${VALID_FILE_ID}/view`, VALID_FILE_ID, "drive"],
    [`https://docs.google.com/document/d/${VALID_FILE_ID}/edit`, VALID_FILE_ID, "docs"],
    [`https://drive.google.com/open?id=${VALID_FILE_ID}`, VALID_FILE_ID, "drive"],
    [`https://drive.google.com/uc?export=download&id=${VALID_FILE_ID}`, VALID_FILE_ID, "drive"],
  ];

  for (const [url, expectedId, expectedKind] of cases) {
    const info = extractGoogleDriveFileInfo(new URL(url));
    assert.equal(info.fileId, expectedId);
    assert.equal(info.kind, expectedKind);
  }
});

test("extractGoogleDriveFileInfo rejects generic Drive homepage, folders, malformed IDs, and unsupported URLs", () => {
  const invalidUrls = [
    "https://drive.google.com/",
    "https://drive.google.com/drive/my-drive",
    "https://drive.google.com/drive/u/0/folders/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs",
    "https://drive.google.com/file/d/short/view",
    "https://drive.google.com/open?id=bad!id",
    "https://drive.google.com/drive/search?q=resume",
    "https://docs.google.com/forms/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs/viewform",
  ];

  for (const url of invalidUrls) {
    assert.throws(
      () => extractGoogleDriveFileInfo(new URL(url)),
      (err) => err.statusCode === 400
    );
  }
});

test("verifyGoogleDriveResumeAccessible accepts valid accessible public Google Drive file without downloading body", async () => {
  let canceled = false;
  const mockFetch = async () =>
    createMockResponse({
      status: 200,
      headers: {
        "content-type": "application/pdf",
        "content-disposition": 'attachment; filename="resume.pdf"',
        "content-length": "524288",
      },
      chunks: [new TextEncoder().encode("%PDF-1.4")],
      onCancel: () => {
        canceled = true;
      },
    });

  const result = await verifyGoogleDriveResumeAccessible(
    new URL(`https://drive.google.com/file/d/${VALID_FILE_ID}/view`),
    { fetchImpl: mockFetch }
  );
  assert.equal(result.verified, true);
  assert.equal(result.fileId, VALID_FILE_ID);
  assert.equal(canceled, true);
});

test("verifyGoogleDriveResumeAccessible rejects non-existent (404) and private (401/403) files", async () => {
  for (const status of [404, 401, 403]) {
    await assert.rejects(
      () =>
        verifyGoogleDriveResumeAccessible(
          new URL(`https://drive.google.com/file/d/${VALID_FILE_ID}/view`),
          { fetchImpl: async () => createMockResponse({ status }) }
        ),
      (err) => err.statusCode === 400
    );
  }
});

test("verifyGoogleDriveResumeAccessible rejects Google sign-in redirects", async () => {
  const mockFetch = async () =>
    createMockResponse({
      status: 302,
      headers: {
        location: "https://accounts.google.com/ServiceLogin?continue=https://drive.google.com",
      },
    });

  await assert.rejects(
    () =>
      verifyGoogleDriveResumeAccessible(
        new URL(`https://drive.google.com/file/d/${VALID_FILE_ID}/view`),
        { fetchImpl: mockFetch }
      ),
    (err) => err.statusCode === 400 && /private|sign-in/i.test(err.message)
  );
});

test("verifyGoogleDriveResumeAccessible rejects HTML error pages returned with HTTP 200", async () => {
  // Case 1: text/html content-type
  await assert.rejects(
    () =>
      verifyGoogleDriveResumeAccessible(
        new URL(`https://drive.google.com/file/d/${VALID_FILE_ID}/view`),
        {
          fetchImpl: async () =>
            createMockResponse({
              status: 200,
              headers: { "content-type": "text/html; charset=utf-8" },
              chunks: [new TextEncoder().encode("<!DOCTYPE html><html><body>You need access</body></html>")],
            }),
        }
      ),
    (err) => err.statusCode === 400
  );

  // Case 2: missing content-type with HTML body snippet
  await assert.rejects(
    () =>
      verifyGoogleDriveResumeAccessible(
        new URL(`https://drive.google.com/file/d/${VALID_FILE_ID}/view`),
        {
          fetchImpl: async () =>
            createMockResponse({
              status: 200,
              chunks: [new TextEncoder().encode("<html><title>Sign in</title></html>")],
            }),
        }
      ),
    (err) => err.statusCode === 400
  );
});

test("verifyGoogleDriveResumeAccessible blocks unsafe SSRF redirects", async () => {
  const unsafeTargets = [
    "http://127.0.0.1/admin",
    "http://169.254.169.254/latest/meta-data/",
    "http://localhost:8080/internal",
    "http://[::1]/secret",
  ];

  for (const location of unsafeTargets) {
    await assert.rejects(
      () =>
        verifyGoogleDriveResumeAccessible(
          new URL(`https://drive.google.com/file/d/${VALID_FILE_ID}/view`),
          {
            fetchImpl: async () =>
              createMockResponse({
                status: 302,
                headers: { location },
              }),
          }
        ),
      (err) => err.statusCode === 400 && /not allowed/i.test(err.message)
    );
  }
});

test("verifyGoogleDriveResumeAccessible handles network timeouts and upstream failures", async () => {
  await assert.rejects(
    () =>
      verifyGoogleDriveResumeAccessible(
        new URL(`https://drive.google.com/file/d/${VALID_FILE_ID}/view`),
        {
          fetchImpl: async () => {
            const err = new Error("The operation timed out");
            err.name = "TimeoutError";
            throw err;
          },
        }
      ),
    (err) => err.statusCode === 502
  );
});

test("candidateService.updateCandidateResume preserves valid non-Google resume URLs and prevents saving invalid Google Drive URLs", async () => {
  const originalGetProfile = candidateRepository.getProfile;
  const originalUpdateResume = candidateRepository.updateResume;
  const originalUpdateStatus = candidateRepository.updateProfileStatus;

  let savedUrls = [];
  candidateRepository.getProfile = async () => ({ _id: "cand-1" });
  candidateRepository.updateResume = async (_userId, resume) => {
    savedUrls.push(resume.url);
    return {
      firstName: "Asha",
      lastName: "Rao",
      resume,
    };
  };
  candidateRepository.updateProfileStatus = async (_userId, percentage) => ({
    resume: { url: savedUrls[savedUrls.length - 1] },
    profileCompletionPercentage: percentage,
  });

  try {
    // 1. Valid non-Google URL succeeds without Google verification
    const nonGoogleResult = await candidateService.updateCandidateResume(
      "user-1",
      "https://res.cloudinary.com/demo/image/upload/resume.pdf"
    );
    assert.equal(
      nonGoogleResult.resume.url,
      "https://res.cloudinary.com/demo/image/upload/resume.pdf"
    );

    // 2. Invalid generic Google Drive URL is rejected before repository write
    const countBefore = savedUrls.length;
    await assert.rejects(
      () =>
        candidateService.updateCandidateResume(
          "user-1",
          "https://drive.google.com/drive/my-drive"
        ),
      (err) => err.statusCode === 400
    );
    assert.equal(savedUrls.length, countBefore);

    // 3. Valid accessible Google Drive URL (mocked fetch) is saved
    const driveResult = await candidateService.updateCandidateResume(
      "user-1",
      `https://drive.google.com/file/d/${VALID_FILE_ID}/view`,
      {
        fetchImpl: async () =>
          createMockResponse({
            status: 200,
            headers: {
              "content-type": "application/pdf",
              "content-disposition": 'attachment; filename="resume.pdf"',
            },
          }),
      }
    );
    assert.equal(
      driveResult.resume.url,
      `https://drive.google.com/file/d/${VALID_FILE_ID}/view`
    );
  } finally {
    candidateRepository.getProfile = originalGetProfile;
    candidateRepository.updateResume = originalUpdateResume;
    candidateRepository.updateProfileStatus = originalUpdateStatus;
  }
});
