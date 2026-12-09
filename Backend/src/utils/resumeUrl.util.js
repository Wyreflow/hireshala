import ApiError from "./apiError.util.js";

export const MAX_RESUME_BYTES = 10 * 1024 * 1024;
export const MAX_REDIRECT_HOPS = 5;
const GOOGLE_DRIVE_HOSTS = new Set(["drive.google.com", "docs.google.com"]);
const GOOGLE_DRIVE_ID_REGEX = /^[a-zA-Z0-9_-]{10,120}$/;
const HTML_ERROR_SNIPPET_REGEX =
  /<!doctype\s+html|<html[\s>]|accounts\.google\.com|servicelogin|you need access|request access|file does not exist|sorry,\s+the file you have requested/i;

export const isPrivateIpv4 = (host) => {
  const parts = host.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
};

export const isPrivateOrLocalHost = (rawHost) => {
  const host = String(rawHost || "").toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return true;
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return true;
  }
  if (isPrivateIpv4(host)) return true;
  if (
    host === "::1" ||
    host === "::" ||
    host.startsWith("fe80:") ||
    host.startsWith("fc") ||
    host.startsWith("fd")
  ) {
    return true;
  }
  const mappedV4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(host);
  if (mappedV4 && isPrivateIpv4(mappedV4[1])) {
    return true;
  }
  const mappedV4Hex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(host);
  if (mappedV4Hex) {
    const hi = Number.parseInt(mappedV4Hex[1], 16);
    const lo = Number.parseInt(mappedV4Hex[2], 16);
    const dotted = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
    if (isPrivateIpv4(dotted)) {
      return true;
    }
  }
  return false;
};

export const assertSafeExternalUrl = (rawUrl, invalidMessage = "Invalid resume URL") => {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new ApiError(400, invalidMessage);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new ApiError(400, "Resume URL must use http:// or https://");
  }
  if (parsed.username || parsed.password || isPrivateOrLocalHost(parsed.hostname)) {
    throw new ApiError(400, "Resume URL host is not allowed");
  }
  return parsed;
};

export const isGoogleDriveHost = (hostname) =>
  GOOGLE_DRIVE_HOSTS.has(String(hostname || "").toLowerCase());

export const extractGoogleDriveFileInfo = (parsedUrl) => {
  const hostname = String(parsedUrl?.hostname || "").toLowerCase();
  const pathname = parsedUrl?.pathname || "";

  if (!isGoogleDriveHost(hostname)) {
    return null;
  }

  if (/\/folders\//i.test(pathname) || /^\/drive\/(u\/\d+\/)?(my-drive|shared-drives|recent|starred|trash)?\/?$/i.test(pathname) || pathname === "/") {
    throw new ApiError(
      400,
      "Please enter a direct Google Drive resume file link, not a folder or Drive homepage."
    );
  }

  let fileId = "";
  let kind = "drive";

  if (hostname === "drive.google.com") {
    const fileMatch = /^\/file\/d\/([^/]+)(?:\/(?:view|edit|preview)?)?\/?$/i.exec(pathname);
    if (fileMatch) {
      fileId = fileMatch[1];
    } else if (/^\/(open|uc)\/?$/i.test(pathname)) {
      fileId = parsedUrl.searchParams.get("id") || "";
    } else {
      throw new ApiError(
        400,
        "Unsupported Google Drive URL. Please share a valid file link (e.g. https://drive.google.com/file/d/FILE_ID/view)."
      );
    }
  } else if (hostname === "docs.google.com") {
    const docMatch = /^\/document\/d\/([^/]+)(?:\/.*)?$/i.exec(pathname);
    if (!docMatch) {
      throw new ApiError(
        400,
        "Unsupported Google Docs URL. Please share a valid Google Docs resume link."
      );
    }
    fileId = docMatch[1];
    kind = "docs";
  }

  if (!GOOGLE_DRIVE_ID_REGEX.test(fileId)) {
    throw new ApiError(
      400,
      "Invalid Google Drive file ID. Please copy the full shareable file link."
    );
  }

  const verificationUrl =
    kind === "docs"
      ? `https://docs.google.com/document/d/${encodeURIComponent(fileId)}/export?format=pdf`
      : `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`;

  return { fileId, kind, verificationUrl };
};

export const cancelResponseBody = async (response) => {
  try {
    if (response?.body && typeof response.body.cancel === "function") {
      await response.body.cancel();
    }
  } catch {
    // Ignore stream cancellation errors
  }
};

export const readBoundedBodyPrefix = async (response, maxBytes = 8192) => {
  if (!response?.body || typeof response.body.getReader !== "function") {
    if (typeof response?.text === "function") {
      const text = await response.text();
      return String(text || "").slice(0, maxBytes);
    }
    return "";
  }

  const reader = response.body.getReader();
  const chunks = [];
  let totalBytes = 0;

  try {
    while (totalBytes < maxBytes) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const remaining = maxBytes - totalBytes;
      const slice = value.byteLength > remaining ? value.subarray(0, remaining) : value;
      chunks.push(slice);
      totalBytes += slice.byteLength;
    }
  } finally {
    try {
      await reader.cancel();
    } catch {
      // Ignore reader cancel errors
    }
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(merged);
};

export const fetchResumeUpstream = async (
  initialUrl,
  failureMessage,
  { fetchImpl = fetch, timeoutMs = 15000, onRedirect } = {}
) => {
  let currentUrl = assertSafeExternalUrl(initialUrl).toString();
  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop += 1) {
    let response;
    try {
      response = await fetchImpl(currentUrl, {
        redirect: "manual",
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw new ApiError(502, failureMessage);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers?.get?.("location");
      await cancelResponseBody(response);
      if (!location || hop === MAX_REDIRECT_HOPS) {
        throw new ApiError(502, failureMessage);
      }
      const nextUrl = new URL(location, currentUrl).toString();
      const nextParsed = assertSafeExternalUrl(nextUrl);
      if (onRedirect) {
        onRedirect(nextParsed);
      }
      currentUrl = nextParsed.toString();
      continue;
    }

    const contentLength = Number(response.headers?.get?.("content-length"));
    if (Number.isFinite(contentLength) && contentLength > MAX_RESUME_BYTES) {
      await cancelResponseBody(response);
      throw new ApiError(413, "Stored resume file exceeds maximum allowed size");
    }
    return response;
  }
  throw new ApiError(502, failureMessage);
};

export const verifyGoogleDriveResumeAccessible = async (
  parsedUrl,
  { fetchImpl = fetch, timeoutMs = 10000 } = {}
) => {
  const driveInfo = extractGoogleDriveFileInfo(parsedUrl);
  if (!driveInfo) {
    return { verified: false, skipped: true };
  }

  const response = await fetchResumeUpstream(
    driveInfo.verificationUrl,
    "Unable to verify Google Drive resume link right now. Please try again.",
    {
      fetchImpl,
      timeoutMs,
      onRedirect: (nextParsed) => {
        if (nextParsed.hostname.toLowerCase() === "accounts.google.com") {
          throw new ApiError(
            400,
            "This Google Drive file is private or requires sign-in. Please set sharing to 'Anyone with the link'."
          );
        }
      },
    }
  );

  if (response.url) {
    try {
      const finalUrl = assertSafeExternalUrl(response.url);
      if (finalUrl.hostname.toLowerCase() === "accounts.google.com") {
        await cancelResponseBody(response);
        throw new ApiError(
          400,
          "This Google Drive file is private or requires sign-in. Please set sharing to 'Anyone with the link'."
        );
      }
    } catch (err) {
      await cancelResponseBody(response);
      throw err;
    }
  }

  if (response.status === 404) {
    await cancelResponseBody(response);
    throw new ApiError(
      400,
      "The Google Drive file was not found. Please check the link and try again."
    );
  }

  if (response.status === 401 || response.status === 403) {
    await cancelResponseBody(response);
    throw new ApiError(
      400,
      "This Google Drive file is private or inaccessible. Please set sharing to 'Anyone with the link'."
    );
  }

  if (!response.ok) {
    await cancelResponseBody(response);
    throw new ApiError(
      400,
      "The Google Drive resume link is not accessible. Please check the link and sharing permissions."
    );
  }

  const contentType = String(response.headers?.get?.("content-type") || "").toLowerCase();
  const contentDisposition = String(response.headers?.get?.("content-disposition") || "").toLowerCase();

  if (contentType.includes("text/html") || contentType.includes("application/xhtml+xml")) {
    await readBoundedBodyPrefix(response, 8192);
    throw new ApiError(
      400,
      "The Google Drive link does not point to an accessible resume file. Please ensure sharing is set to 'Anyone with the link'."
    );
  }

  if (!contentType && !contentDisposition.includes("attachment")) {
    const snippet = await readBoundedBodyPrefix(response, 2048);
    if (HTML_ERROR_SNIPPET_REGEX.test(snippet)) {
      throw new ApiError(
        400,
        "The Google Drive link returned an HTML error or sign-in page instead of a resume file."
      );
    }
  } else {
    await cancelResponseBody(response);
  }

  return { verified: true, fileId: driveInfo.fileId, kind: driveInfo.kind };
};
