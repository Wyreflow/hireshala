import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  escapeHtml,
  sanitizeText,
  sanitizeLogValue,
} from "./prerender-common.js";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const projectRoot = path.resolve(__dirname, "..");
const distDir = path.join(projectRoot, "dist");
const indexPath = path.join(distDir, "index.html");
// Trusted fixed website origin
const SITE_ORIGIN = (process.env.VITE_SITE_URL || "https://hireshala.com").replace(/\/+$/, "");
const OG_IMAGE_PATH = "/favicon.png";

// Jobs API
const BASE_API_URL =
  process.env.VITE_BASE_URL ||
  process.env.VITE_API_URL ||
  "https://hireshala-202.onrender.com/api/v1";

function trimTrailingSlashes(value) {
  let result = String(value);
  while (result.endsWith("/")) {
    result = result.slice(0, -1);
  }
  return result;
}

const JOBS_API_URL =
  process.env.VITE_JOBS_API_URL ||
  `${trimTrailingSlashes(BASE_API_URL)}/jobs`;



/**
 * Get a valid job identifier.
 *
 * Supports:
 * - slug
 * - jobSlug
 * - id
 * - _id
 */
function getJobIdentifier(job) {
  const value =
    job?.slug ??
    job?.jobSlug ??
    job?.id ??
    job?._id;

  if (value === undefined || value === null) {
    return null;
  }

  const identifier = String(value).trim();

  if (!identifier) {
    return null;
  }

  // Only allow safe URL identifier characters.
  if (!/^[a-zA-Z0-9_-]+$/.test(identifier)) {
    return null;
  }

  return identifier;
}

/**
 * Create a safe job URL.
 */
function createJobUrl(job) {
  const identifier = getJobIdentifier(job);

  if (!identifier) {
    return null;
  }

  const encodedIdentifier =
    encodeURIComponent(identifier);

  return `${SITE_ORIGIN}/jobs/${encodedIdentifier}`;
}

/**
 * Create SEO metadata for a job.
 */
function createJobMeta(job) {
  const url = createJobUrl(job);

  if (!url) {
    throw new TypeError(
      "Job does not contain a valid slug or ID."
    );
  }

  const titleText = sanitizeText(
    job?.title || "Job Opportunity",
    100
  );

  const companyText = sanitizeText(
    job?.companyId?.organizationName || "HireShala",
    80
  );

  const locationParts = [
    job?.location?.city,
    job?.location?.state,
    job?.location?.country,
  ].filter(Boolean);

  const locationText = sanitizeText(
    locationParts.join(", "),
    100
  );

  let packageText = "";

  if (job?.package?.isNotDisclosed === true) {
    packageText = "Salary not disclosed";
  } else if (
    job?.package?.minCTC !== null &&
    job?.package?.minCTC !== undefined &&
    job?.package?.maxCTC !== null &&
    job?.package?.maxCTC !== undefined
  ) {
    const minCTC = Number(job.package.minCTC);
    const maxCTC = Number(job.package.maxCTC);

    if (
      Number.isFinite(minCTC) &&
      Number.isFinite(maxCTC)
    ) {
      if (minCTC === maxCTC) {
        packageText = `₹${minCTC.toLocaleString("en-IN")}`;
      } else {
        packageText =
          `₹${minCTC.toLocaleString("en-IN")} - ` +
          `₹${maxCTC.toLocaleString("en-IN")}`;
      }
    }
  }

  const workModeText = sanitizeText(
    job?.workMode || "",
    50
  );

  const descriptionText = sanitizeText(
    job?.description || "",
    1000
  );

  const title = `${titleText} at ${companyText} | HireShala`;

  const descriptionParts = [];

  if (descriptionText) {
    descriptionParts.push(descriptionText);
  }

  if (locationText) {
    descriptionParts.push(`Location: ${locationText}.`);
  }

  if (packageText) {
    descriptionParts.push(`Package: ${packageText}.`);
  }

  if (workModeText) {
    descriptionParts.push(`Work mode: ${workModeText}.`);
  }

  const description = sanitizeText(
    descriptionParts.join(" "),
    160
  );

  const ogTitle = `${titleText} at ${companyText}`;

  const ogDescriptionParts = [
    `${titleText} at ${companyText}.`,
  ];

  if (packageText) {
    ogDescriptionParts.push(`${packageText}.`);
  }

  if (locationText) {
    ogDescriptionParts.push(`${locationText}.`);
  }

  if (workModeText) {
    ogDescriptionParts.push(`${workModeText}.`);
  }

  const ogDescription = sanitizeText(
    ogDescriptionParts.join(" "),
    160
  );

  return {
    url,
    title,
    description,
    ogTitle,
    ogDescription,
  };
}

/**
 * Generate meta tags for a job.
 */
function createJobMetaTags(job) {
  const {
    url,
    title,
    description,
    ogTitle,
    ogDescription,
  } = createJobMeta(job);

  const ogImage =
    SITE_ORIGIN + OG_IMAGE_PATH;

  return `
    <title>${escapeHtml(title)}</title>

    <meta
      name="description"
      content="${escapeHtml(description)}"
    />

    <link
      rel="canonical"
      href="${escapeHtml(url)}"
    />

    <!-- Open Graph -->

    <meta
      property="og:type"
      content="website"
    />

    <meta
      property="og:title"
      content="${escapeHtml(ogTitle)}"
    />

    <meta
      property="og:description"
      content="${escapeHtml(ogDescription)}"
    />

    <meta
      property="og:url"
      content="${escapeHtml(url)}"
    />

    <meta
      property="og:site_name"
      content="HireShala"
    />

    <meta
      property="og:image"
      content="${escapeHtml(ogImage)}"
    />

    <meta
      property="og:image:type"
      content="image/png"
    />

    <meta
      property="og:image:width"
      content="1200"
    />

    <meta
      property="og:image:height"
      content="630"
    />

    <meta
      property="og:image:alt"
      content="${escapeHtml(ogTitle)}"
    />

    <!-- Twitter / X -->

    <meta
      name="twitter:card"
      content="summary_large_image"
    />

    <meta
      name="twitter:title"
      content="${escapeHtml(ogTitle)}"
    />

    <meta
      name="twitter:description"
      content="${escapeHtml(ogDescription)}"
    />

    <meta
      name="twitter:image"
      content="${escapeHtml(ogImage)}"
    />
  `;
}

/**
 * Fetch jobs from the backend API.
 */
async function getJobs() {
  console.log("Fetching all jobs from API.");

  const allJobs = [];
  const pageSize = 10;
  let page = 1;

  while (true) {
    const separator = JOBS_API_URL.includes("?")
      ? "&"
      : "?";

    const pageUrl =
      JOBS_API_URL +
      separator +
      "page=" +
      page +
      "&limit=" +
      pageSize;

    console.log(
      "Fetching jobs page " +
        sanitizeLogValue(page)
    );

    const response = await fetch(
      pageUrl,
      {
        method: "GET",
        headers: {
          Accept: "application/json",
        },
      }
    );

    if (!response.ok) {
      throw new TypeError(
        "Jobs API request failed with status " +
          response.status +
          " " +
          sanitizeLogValue(
            response.statusText
          )
      );
    }

    const result = await response.json();

    let jobs;

    if (Array.isArray(result)) {
      jobs = result;
    } else if (Array.isArray(result?.jobs)) {
      jobs = result.jobs;
    } else if (Array.isArray(result?.data)) {
      jobs = result.data;
    } else if (
      Array.isArray(result?.data?.jobs)
    ) {
      jobs = result.data.jobs;
    } else if (
      Array.isArray(result?.results)
    ) {
      jobs = result.results;
    } else {
      throw new TypeError(
        "Jobs API returned an unsupported response format."
      );
    }

    allJobs.push(...jobs);

    console.log(
      "Page " +
        sanitizeLogValue(page) +
        ": fetched " +
        sanitizeLogValue(jobs.length) +
        " jobs."
    );

    /*
     * If fewer than 10 jobs are returned,
     * this is the final page.
     */
    if (jobs.length < pageSize) {
      break;
    }

    page += 1;
  }

  console.log(
    "Total jobs fetched: " +
      sanitizeLogValue(allJobs.length)
  );

  return allJobs;
}
function removeExistingMetaTags(html) {
  return html
    .replace(
      /<title>[\s\S]*?<\/title>/gi,
      ""
    )
    .replace(
      /<meta\s+name=["']description["'][^>]*>/gi,
      ""
    )
    .replace(
      /<link\s+rel=["']canonical["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+property=["']og:[^"']+["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+name=["']twitter:[^"']+["'][^>]*>/gi,
      ""
    );
}

/**
 * Generate static HTML pages for every job.
 */
async function prerenderJobs() {
  if (
    process.env.SKIP_PRERENDER === "true" ||
    process.env.SKIP_PRERENDER === "1"
  ) {
    console.log("SKIP_PRERENDER is set. Skipping job prerendering.");
    return;
  }

  console.log(
    "Starting job prerendering."
  );

  /*
   * Check that Vite has already generated
   * dist/index.html.
   */
  try {
    await fs.access(indexPath);
  } catch {
    throw new TypeError(
      "Could not find the generated index.html. " +
        "Run the Vite build before prerendering."
    );
  }

  const template = await fs.readFile(
    indexPath,
    "utf8"
  );

  const jobs = await getJobs();

  if (!Array.isArray(jobs)) {
    throw new TypeError(
      "Jobs API did not return an array."
    );
  }

  console.log(
    "Found " +
      sanitizeLogValue(jobs.length) +
      " jobs."
  );

  const processedIdentifiers =
    new Set();

  let generatedCount = 0;
  let skippedCount = 0;
  let duplicateCount = 0;

  for (const job of jobs) {
    const identifier =
      getJobIdentifier(job);

    if (!identifier) {
      skippedCount += 1;

      console.warn(
        "Skipping job: missing or invalid slug/ID. " +
          sanitizeLogValue(
            job?.title || "unknown job"
          )
      );

      continue;
    }

    /*
     * Prevent duplicate records from
     * generating the same page.
     */
    if (
      processedIdentifiers.has(
        identifier
      )
    ) {
      duplicateCount += 1;

      console.log(
        "Skipped duplicate job: " +
          sanitizeLogValue(identifier)
      );

      continue;
    }

    processedIdentifiers.add(
      identifier
    );

    const jobUrl =
      createJobUrl(job);

    if (!jobUrl) {
      skippedCount += 1;

      console.warn(
        "Skipping job with invalid URL: " +
          sanitizeLogValue(identifier)
      );

      continue;
    }

    const jobDirectory =
      path.join(
        distDir,
        "jobs",
        identifier
      );

    const outputPath =
      path.join(
        jobDirectory,
        "index.html"
      );

    await fs.mkdir(
      jobDirectory,
      {
        recursive: true,
      }
    );

    let html =
      removeExistingMetaTags(
        template
      );

    const metadata =
      createJobMetaTags(job);

    if (!html.includes("</head>")) {
      throw new TypeError(
        "dist/index.html does not contain a closing </head> tag."
      );
    }

    html = html.replace(
      "</head>",
      metadata + "\n  </head>"
    );

    await fs.writeFile(
      outputPath,
      html,
      "utf8"
    );

    generatedCount += 1;

    console.log(
      "Generated job page: /jobs/" +
        sanitizeLogValue(identifier)
    );
  }

  console.log("");
  console.log(
    "========================================"
  );
  console.log(
    "Job prerendering completed."
  );
  console.log(
    "========================================"
  );
  console.log(
    "API jobs: " +
      sanitizeLogValue(jobs.length)
  );
  console.log(
    "Generated: " +
      sanitizeLogValue(generatedCount)
  );
  console.log(
    "Duplicates: " +
      sanitizeLogValue(duplicateCount)
  );
  console.log(
    "Skipped: " +
      sanitizeLogValue(skippedCount)
  );
  console.log(
    "========================================"
  );
}

prerenderJobs().catch((error) => {
  console.error(
    "Job prerendering failed."
  );

  console.error(
    sanitizeLogValue(
      error instanceof Error
        ? error.message
        : "Unknown prerendering error."
    )
  );

  console.warn(
    "Continuing build without static job prerender (client-side SPA fallback will handle routes)."
  );
});