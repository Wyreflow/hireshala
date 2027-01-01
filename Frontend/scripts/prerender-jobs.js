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
const SITE_ORIGIN = (process.env.VITE_SITE_URL || "https://hireshala.com").replace(/\/+$/, "");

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

const JOB_ROUTE = "/jobs";
const OG_IMAGE_PATH = "/favicon.png";

function getJobIdentifier(job) {
  // Share URL uses item._id, so prefer _id.
  const identifier =
    job._id ||
    job.id ||
    job.slug;

  if (!identifier) {
    return null;
  }

  const value = String(identifier);

  if (!/^[a-zA-Z0-9_-]+$/.test(value)) {
    return null;
  }

  return value;
}

function createJobUrl(job) {
  const identifier = getJobIdentifier(job);

  if (!identifier) {
    return null;
  }

  return `${SITE_ORIGIN}${JOB_ROUTE}/${encodeURIComponent(
    identifier
  )}`;
}

function getCompanyName(job) {
  return (
    job.companyId?.organizationName ||
    job.companyId?.companyName ||
    job.companyId?.name ||
    job.companyName ||
    (
      job.company !== "HireShala Partner" &&
      job.company !== "HireShala"
        ? job.company
        : null
    ) ||
    job.companyDetails?.organizationName ||
    job.companyDetails?.companyName ||
    job.recruiterId?.organizationName ||
    job.recruiterId?.companyName ||
    job.organizationName ||
    "HireShala"
  );
}

function getLocation(job) {
  const location = job.location;

  if (!location) {
    return "";
  }

  if (typeof location === "string") {
    return location;
  }

  if (Array.isArray(location)) {
    return location
      .map((item) => {
        if (typeof item === "string") {
          return item;
        }

        if (item && typeof item === "object") {
          return (
            item.city ||
            item.name ||
            item.label ||
            ""
          );
        }

        return "";
      })
      .filter(Boolean)
      .join(", ");
  }

  return [
    location.city,
    location.state,
    location.country,
  ]
    .filter(Boolean)
    .join(", ");
}

function getCompensation(job) {
  const compensation =
    job.compensation ||
    job.package ||
    job.salary ||
    "";

  if (!compensation) {
    return "";
  }

  if (typeof compensation === "string") {
    return compensation;
  }

  if (typeof compensation === "number") {
    return `₹${compensation}`;
  }

  if (compensation.isNotDisclosed) {
    return "Compensation not disclosed";
  }

  if (compensation.min && compensation.max) {
    return `₹${compensation.min} - ₹${compensation.max}`;
  }

  if (compensation.min) {
    return `₹${compensation.min}+`;
  }

  if (compensation.max) {
    return `Up to ₹${compensation.max}`;
  }

  if (compensation.amount) {
    return `₹${compensation.amount}`;
  }

  return "";
}

function getDescription(job) {
  return (
    job.about ||
    job.aboutTheRole ||
    job.description ||
    job.roleDescription ||
    job.summary ||
    job.additionalInfo ||
    ""
  );
}

function getWorkMode(job) {
  const mode =
    job.workMode ||
    job.mode ||
    "";

  if (!mode) {
    return "";
  }

  const upperMode = String(mode).toUpperCase();

  if (upperMode === "REMOTE") {
    return "Remote";
  }

  if (upperMode === "HYBRID") {
    return "Hybrid";
  }

  if (
    upperMode === "ONSITE" ||
    upperMode === "WORK_FROM_OFFICE" ||
    upperMode.includes("OFFICE") ||
    upperMode.includes("SITE")
  ) {
    return "On-site";
  }

  if (upperMode === "OPEN_TO_ALL") {
    return "Open to all";
  }

  return sanitizeText(mode);
}

function getExperience(job) {
  return (
    job.experience ||
    ""
  );
}

function getOpenings(job) {
  return (
    job.numberOfOpenings ??
    job.openings ??
    ""
  );
}

function createJobMeta(job) {
  const title = sanitizeText(
    job.title ||
      job.jobTitle ||
      "Job Opportunity"
  );

  const company = sanitizeText(
    getCompanyName(job)
  );

  const location = sanitizeText(
    getLocation(job)
  );

  const compensation = sanitizeText(
    getCompensation(job)
  );

  const workMode = sanitizeText(
    getWorkMode(job)
  );

  const experience = sanitizeText(
    getExperience(job)
  );

  const category = sanitizeText(
    job.jobCategory ||
      job.category ||
      ""
  );

  const department = sanitizeText(
    job.department ||
      ""
  );

  const openings = sanitizeText(
    getOpenings(job)
  );

  let description = sanitizeText(
    getDescription(job)
  );

  const details = [
    company,
    location,
    compensation,
    workMode,
    experience,
    category,
    department,
    openings
      ? `${openings} openings`
      : "",
  ].filter(Boolean);

  if (!description) {
    description =
      `${title}` +
      `${company ? ` at ${company}` : ""}` +
      `${location ? ` in ${location}` : ""}` +
      `${workMode ? ` | ${workMode}` : ""}` +
      `${experience ? ` | ${experience}` : ""}` +
      `${compensation ? ` | ${compensation}` : ""}` +
      `. View this job opportunity on Hireshala.`;
  }

  if (description.length > 160) {
    description = `${description
      .slice(0, 157)
      .trim()}...`;
  }

  const metaTitle =
    `${title}${company ? ` at ${company}` : ""} | Hireshala`;

  return {
    title: metaTitle,
    description,
    keywords: details.join(", "),
  };
}

function createJobMetaTags(job) {
  const url = createJobUrl(job);

  if (!url) {
    return "";
  }

  const meta = createJobMeta(job);
  const imageUrl = `${SITE_ORIGIN}${OG_IMAGE_PATH}`;

  return `
    <title>${escapeHtml(meta.title)}</title>

    <meta
      name="description"
      content="${escapeHtml(meta.description)}"
    />

    ${
      meta.keywords
        ? `<meta
            name="keywords"
            content="${escapeHtml(meta.keywords)}"
          />`
        : ""
    }

    <link
      rel="canonical"
      href="${escapeHtml(url)}"
    />

    <meta property="og:type" content="website" />

    <meta
      property="og:url"
      content="${escapeHtml(url)}"
    />

    <meta
      property="og:title"
      content="${escapeHtml(meta.title)}"
    />

    <meta
      property="og:description"
      content="${escapeHtml(meta.description)}"
    />

    <meta
      property="og:image"
      content="${escapeHtml(imageUrl)}"
    />

    <meta
      property="og:site_name"
      content="Hireshala"
    />

    <meta
      name="twitter:card"
      content="summary_large_image"
    />

    <meta
      name="twitter:url"
      content="${escapeHtml(url)}"
    />

    <meta
      name="twitter:title"
      content="${escapeHtml(meta.title)}"
    />

    <meta
      name="twitter:description"
      content="${escapeHtml(meta.description)}"
    />

    <meta
      name="twitter:image"
      content="${escapeHtml(imageUrl)}"
    />
  `;
}

function removeExistingMetaTags(html) {
  return html
    .replace(
      /<title>[\s\S]*?<\/title>/gi,
      ""
    )
    .replace(
      /<meta[^>]+name=["']description["'][^>]*>\s*/gi,
      ""
    )
    .replace(
      /<meta[^>]+name=["']keywords["'][^>]*>\s*/gi,
      ""
    )
    .replace(
      /<link[^>]+rel=["']canonical["'][^>]*>\s*/gi,
      ""
    )
    .replace(
      /<meta[^>]+property=["']og:[^"']+["'][^>]*>\s*/gi,
      ""
    )
    .replace(
      /<meta[^>]+name=["']twitter:[^"']+["'][^>]*>\s*/gi,
      ""
    );
}

async function getJobs() {
  const jobs = [];

  let page = 1;
  const limit = 10;

  while (true) {
    const url = new URL(JOBS_API_URL);

    url.searchParams.set("page", page);
    url.searchParams.set("limit", limit);

    console.log(
      `Fetching jobs page ${page}...`
    );

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(
        `Jobs API failed: ${response.status} ${response.statusText}`
      );
    }

    const data = await response.json();

    const items =
      data?.data?.jobs ||
      data?.data?.items ||
      data?.data ||
      data?.jobs ||
      data?.items ||
      [];

    if (
      !Array.isArray(items) ||
      items.length === 0
    ) {
      break;
    }

    jobs.push(...items);

    if (items.length < limit) {
      break;
    }

    page++;
  }

  return jobs;
}

async function prerenderJobs() {
  if (
    process.env.SKIP_PRERENDER === "true" ||
    process.env.SKIP_PRERENDER === "1"
  ) {
    console.log("SKIP_PRERENDER is set. Skipping job prerendering.");
    return;
  }

  console.log(
    "Starting job prerender..."
  );

  try {
    await fs.access(indexPath);
  } catch {
    throw new Error(
      `Vite index.html not found: ${indexPath}`
    );
  }

  const template = await fs.readFile(
    indexPath,
    "utf8"
  );

  const jobs = await getJobs();

  console.log(
    `Found ${jobs.length} jobs.`
  );

  let generated = 0;
  let skipped = 0;
  let duplicates = 0;

  const generatedIdentifiers = new Set();

  for (const job of jobs) {
    const identifier =
      getJobIdentifier(job);

    if (!identifier) {
      skipped++;

      console.warn(
        "Skipping job without valid identifier"
      );

      continue;
    }

    if (
      generatedIdentifiers.has(identifier)
    ) {
      duplicates++;
      continue;
    }

    generatedIdentifiers.add(identifier);

    const jobUrl =
      createJobUrl(job);

    if (!jobUrl) {
      skipped++;
      continue;
    }

    const outputDir = path.join(
      distDir,
      JOB_ROUTE.replace(/^\/+/, ""),
      identifier
    );

    const outputPath = path.join(
      outputDir,
      "index.html"
    );

    await fs.mkdir(outputDir, {
      recursive: true,
    });

    let html =
      removeExistingMetaTags(template);

    const metaTags =
      createJobMetaTags(job);

    html = html.replace(
      "</head>",
      `${metaTags}\n</head>`
    );

    await fs.writeFile(
      outputPath,
      html,
      "utf8"
    );

    generated++;

    console.log(
      `Generated: ${sanitizeLogValue(
        JOB_ROUTE
      )}/${sanitizeLogValue(identifier)}`
    );
  }

  console.log(
    "\nJob prerender complete."
  );

  console.log(
    `Generated: ${generated}`
  );

  console.log(
    `Skipped: ${skipped}`
  );

  console.log(
    `Duplicates: ${duplicates}`
  );
}

prerenderJobs().catch((error) => {
  console.warn(
    "⚠️ Warning: Job prerender could not complete (API unreachable or offline):",
    error?.message || error
  );
  console.warn(
    "Continuing build without static job share prerender (client-side SPA fallback will handle routes)."
  );
});