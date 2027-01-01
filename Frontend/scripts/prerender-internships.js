
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
import {
  escapeHtml,
  sanitizeText,
  sanitizeLogValue,
} from "./prerender-common.js";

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

const INTERNSHIPS_API_URL =
  process.env.VITE_INTERNSHIPS_API_URL ||
  `${trimTrailingSlashes(BASE_API_URL)}/internship`;

// Change this if your actual frontend internship/share route is different.
const INTERNSHIP_ROUTE = "/internships";

const OG_IMAGE_PATH = "/favicon.png";



function getInternshipIdentifier(internship) {
  const identifier =
    internship.slug ||
    internship.internshipSlug ||
    internship.id ||
    internship._id;

  if (!identifier) {
    return null;
  }

  const value = String(identifier);

  if (!/^[a-zA-Z0-9_-]+$/.test(value)) {
    return null;
  }

  return value;
}

function createInternshipUrl(internship) {
  const identifier = getInternshipIdentifier(internship);

  if (!identifier) {
    return null;
  }

  return `${SITE_ORIGIN}${INTERNSHIP_ROUTE}/${encodeURIComponent(
    identifier
  )}`;
}

function getCompanyName(internship) {
  return (
    internship.companyId?.organizationName ||
    internship.company?.organizationName ||
    internship.company?.name ||
    internship.companyName ||
    "Hireshala"
  );
}

function getLocation(internship) {
  const location = internship.location;

  if (!location) {
    return "";
  }

  if (typeof location === "string") {
    return location;
  }

  return [
    location.city,
    location.state,
    location.country,
  ]
    .filter(Boolean)
    .join(", ");
}

function getStipend(internship) {
  const stipend = internship.stipend;

  if (!stipend) {
    return "";
  }

  if (typeof stipend === "string") {
    return stipend;
  }

  if (stipend.isNotDisclosed) {
    return "Stipend not disclosed";
  }

  if (stipend.min && stipend.max) {
    return `₹${stipend.min} - ₹${stipend.max}`;
  }

  if (stipend.min) {
    return `₹${stipend.min}+`;
  }

  if (stipend.max) {
    return `Up to ₹${stipend.max}`;
  }

  if (stipend.amount) {
    return `₹${stipend.amount}`;
  }

  return "";
}

function getDescription(internship) {
  return (
    internship.description ||
    internship.about ||
    internship.aboutTheRole ||
    internship.roleDescription ||
    internship.summary ||
    ""
  );
}

function createInternshipMeta(internship) {
  const title = sanitizeText(
    internship.title ||
      internship.internshipTitle ||
      "Internship Opportunity"
  );

  const company = sanitizeText(getCompanyName(internship));
  const location = sanitizeText(getLocation(internship));
  const stipend = sanitizeText(getStipend(internship));

  const workMode = sanitizeText(
    internship.workMode ||
      internship.mode ||
      internship.jobType ||
      ""
  );

  const duration = sanitizeText(
    internship.internshipDuration ||
      internship.duration ||
      ""
  );

  let description = sanitizeText(
    getDescription(internship)
  );

  const details = [
    company,
    location,
    stipend,
    workMode,
    duration,
  ].filter(Boolean);

  if (!description) {
    description =
      `${title}` +
      `${company ? ` at ${company}` : ""}` +
      `${location ? ` in ${location}` : ""}` +
      `${workMode ? ` | ${workMode}` : ""}` +
      `${duration ? ` | ${duration}` : ""}` +
      `. View this internship opportunity on Hireshala.`;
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

function createInternshipMetaTags(internship) {
  const url = createInternshipUrl(internship);

  if (!url) {
    return "";
  }

  const meta = createInternshipMeta(internship);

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
    <meta property="og:url" content="${escapeHtml(url)}" />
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
    <meta property="og:site_name" content="Hireshala" />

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

async function getInternships() {
  const internships = [];

  let page = 1;
  const limit = 10;

  while (true) {
    const url = new URL(INTERNSHIPS_API_URL);

    url.searchParams.set("page", page);
    url.searchParams.set("limit", limit);

    console.log(
      `Fetching internships page ${page}...`
    );

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(
        `Internship API failed: ${response.status} ${response.statusText}`
      );
    }

    const data = await response.json();

    const items =
      data?.data?.internships ||
      data?.data?.items ||
      data?.data ||
      data?.internships ||
      data?.items ||
      [];

    if (!Array.isArray(items) || items.length === 0) {
      break;
    }

    internships.push(...items);

    if (items.length < limit) {
      break;
    }

    page++;
  }

  return internships;
}

async function prerenderInternships() {
  if (
    process.env.SKIP_PRERENDER === "true" ||
    process.env.SKIP_PRERENDER === "1"
  ) {
    console.log("SKIP_PRERENDER is set. Skipping internship prerendering.");
    return;
  }

  console.log(
    "Starting internship prerender..."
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

  const internships = await getInternships();

  console.log(
    `Found ${internships.length} internships.`
  );

  let generated = 0;
  let skipped = 0;
  let duplicates = 0;

  const generatedIdentifiers = new Set();

  for (const internship of internships) {
    const identifier =
      getInternshipIdentifier(internship);

    if (!identifier) {
      skipped++;

      console.warn(
        "Skipping internship without valid identifier"
      );

      continue;
    }

    if (generatedIdentifiers.has(identifier)) {
      duplicates++;
      continue;
    }

    generatedIdentifiers.add(identifier);

    const internshipUrl =
      createInternshipUrl(internship);

    if (!internshipUrl) {
      skipped++;
      continue;
    }

    const outputDir = path.join(
      distDir,
      INTERNSHIP_ROUTE.replace(/^\/+/, ""),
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
      createInternshipMetaTags(internship);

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
        INTERNSHIP_ROUTE
      )}/${sanitizeLogValue(identifier)}`
    );
  }

  console.log(
    "\nInternship prerender complete."
  );
  console.log(`Generated: ${generated}`);
  console.log(`Skipped: ${skipped}`);
  console.log(`Duplicates: ${duplicates}`);
}

prerenderInternships().catch((error) => {
  console.warn(
    "⚠️ Warning: Internship prerender could not complete (API unreachable or offline):",
    error?.message || error
  );
  console.warn(
    "Continuing build without static internship prerender (client-side SPA fallback will handle routes)."
  );
});
