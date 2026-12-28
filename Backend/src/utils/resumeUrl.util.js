import dns from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import { Readable } from "node:stream";
import ApiError from "./apiError.util.js";
import { detectSsrfAttempt } from "../modules/security/services/applicationAttackDetection.service.js";

const NATIVE_FETCH = globalThis.fetch;

export const MAX_RESUME_BYTES = 10 * 1024 * 1024;
export const MAX_REDIRECT_HOPS = 5;
const GOOGLE_DRIVE_HOSTS = new Set(["drive.google.com", "docs.google.com"]);
const GOOGLE_DRIVE_ID_REGEX = /^[a-zA-Z0-9_-]{10,120}$/;
const HTML_ERROR_SNIPPET_REGEX =
  /<!doctype\s+html|<html[\s>]|accounts\.google\.com|servicelogin|you need access|request access|file does not exist|sorry,\s+the file you have requested/i;

export const isPrivateIpv4 = (host) => {
  const parts = String(host || "").split(".");
  if (parts.length !== 4 || parts.some((p) => !/^\d+$/.test(p))) {
    return false;
  }
  const nums = parts.map(Number);
  if (nums.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b, c] = nums;
  return (
    a === 0 || // 0.0.0.0/8 (unspecified)
    a === 10 || // 10.0.0.0/8 (private)
    (a === 100 && b >= 64 && b <= 127) || // 100.64.0.0/10 (CGNAT)
    a === 127 || // 127.0.0.0/8 (loopback)
    (a === 169 && b === 254) || // 169.254.0.0/16 (link-local)
    (a === 172 && b >= 16 && b <= 31) || // 172.16.0.0/12 (private)
    (a === 192 && b === 0 && c === 0) || // 192.0.0.0/24 (IETF protocol)
    (a === 192 && b === 0 && c === 2) || // 192.0.2.0/24 (TEST-NET-1)
    (a === 192 && b === 168) || // 192.168.0.0/16 (private)
    (a === 198 && (b === 18 || b === 19)) || // 198.18.0.0/15 (benchmarking)
    (a === 198 && b === 51 && c === 100) || // 198.51.100.0/24 (TEST-NET-2)
    (a === 203 && b === 0 && c === 113) || // 203.0.113.0/24 (TEST-NET-3)
    a >= 224 // 224.0.0.0/4 (multicast) & 240.0.0.0/4 (reserved/broadcast)
  );
};

const parseIpv6Groups = (rawIp) => {
  const withoutZone = String(rawIp || "").split("%")[0].toLowerCase();
  if (!net.isIPv6(withoutZone)) return null;

  const doubleColonParts = withoutZone.split("::");
  if (doubleColonParts.length > 2) return null;

  const parseSide = (side) => {
    if (!side) return [];
    const tokens = side.split(":");
    const out = [];
    for (let i = 0; i < tokens.length; i += 1) {
      const token = tokens[i];
      if (i === tokens.length - 1 && token.includes(".")) {
        const octets = token.split(".").map(Number);
        if (octets.length !== 4 || octets.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
          return null;
        }
        out.push((octets[0] << 8) | octets[1], (octets[2] << 8) | octets[3]);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(token)) return null;
        out.push(Number.parseInt(token, 16));
      }
    }
    return out;
  };

  const left = parseSide(doubleColonParts[0]);
  const right = doubleColonParts.length === 2 ? parseSide(doubleColonParts[1]) : [];
  if (!left || !right) return null;

  if (doubleColonParts.length === 1) {
    return left.length === 8 ? left : null;
  }
  const missing = 8 - (left.length + right.length);
  if (missing < 1) return null;
  return [...left, ...Array(missing).fill(0), ...right];
};

const embeddedIpv4FromGroups = (g6, g7) =>
  `${(g6 >> 8) & 0xff}.${g6 & 0xff}.${(g7 >> 8) & 0xff}.${g7 & 0xff}`;

export const isRestrictedIpv6 = (rawIp) => {
  const groups = parseIpv6Groups(rawIp);
  if (!groups) return false;
  const [g0, g1, g2, g3, g4, g5, g6, g7] = groups;

  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) {
    if (g6 === 0 && (g7 === 0 || g7 === 1)) return true; // :: and ::1
    return isPrivateIpv4(embeddedIpv4FromGroups(g6, g7)); // ::/96 IPv4-compatible
  }
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0xffff) {
    return isPrivateIpv4(embeddedIpv4FromGroups(g6, g7)); // ::ffff:0:0/96 IPv4-mapped
  }
  if (g0 === 0x0064 && g1 === 0xff9b && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) {
    return isPrivateIpv4(embeddedIpv4FromGroups(g6, g7)); // 64:ff9b::/96 NAT64
  }
  if (g0 === 0x0100 && g1 === 0 && g2 === 0 && g3 === 0) return true; // 100::/64 discard
  if (g0 === 0x2001 && g1 === 0x0db8) return true; // 2001:db8::/32 documentation
  if ((g0 & 0xfe00) === 0xfc00) return true; // fc00::/7 ULA
  if ((g0 & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((g0 & 0xffc0) === 0xfec0) return true; // fec0::/10 deprecated site-local
  if ((g0 & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  return false;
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
  if (isRestrictedIpv6(host)) return true;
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
    void Promise.resolve(
      detectSsrfAttempt({ rawUrl, reason: "disallowed_url_scheme" }),
    ).catch(() => {});
    throw new ApiError(400, "Resume URL must use http:// or https://");
  }
  if (parsed.username || parsed.password || isPrivateOrLocalHost(parsed.hostname)) {
    const reason =
      parsed.username || parsed.password
        ? "url_embedded_credentials"
        : parsed.hostname === "169.254.169.254" || parsed.hostname === "metadata.google.internal"
          ? "metadata_host_targeted"
          : "private_or_local_host_targeted";
    void Promise.resolve(detectSsrfAttempt({ rawUrl, reason })).catch(() => {});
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

export const resolveAndValidateHost = async (hostname, lookupImpl = dns.lookup) => {
  const cleanHost = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "");
  if (!cleanHost) {
    throw new ApiError(400, "Resume URL host is not allowed");
  }

  const ipFamily = net.isIP(cleanHost);
  if (ipFamily === 4 || ipFamily === 6) {
    if (isPrivateOrLocalHost(cleanHost)) {
      throw new ApiError(400, "Resume URL host is not allowed");
    }
    return { address: cleanHost, family: ipFamily };
  }

  let records;
  try {
    records = await lookupImpl(cleanHost, { all: true, verbatim: true });
  } catch {
    throw new ApiError(502, "Unable to resolve resume URL host");
  }

  const list = (Array.isArray(records) ? records : [records]).filter((r) => r?.address);
  if (list.length === 0) {
    throw new ApiError(502, "Unable to resolve resume URL host");
  }

  for (const record of list) {
    if (isPrivateOrLocalHost(record.address)) {
      void Promise.resolve(
        detectSsrfAttempt({
          rawUrl: `https://${cleanHost}`,
          reason: "dns_resolved_private_ip",
        }),
      ).catch(() => {});
      throw new ApiError(400, "Resume URL host is not allowed");
    }
  }

  const first = list[0];
  const family = first.family || net.isIP(first.address) || 4;
  return { address: first.address, family };
};

export const pinnedRequestFetch = (
  targetUrl,
  { signal, resolvedAddress, requestImpl } = {}
) =>
  new Promise((resolve, reject) => {
    const parsed = targetUrl instanceof URL ? targetUrl : new URL(targetUrl);
    const isHttps = parsed.protocol === "https:";
    const transport = requestImpl || (isHttps ? https.request : http.request);
    const cleanHostname = parsed.hostname.replace(/^\[|\]$/g, "");
    const pinnedIp = resolvedAddress?.address;
    const pinnedFamily = resolvedAddress?.family || net.isIP(pinnedIp) || 4;

    const options = {
      protocol: parsed.protocol,
      hostname: cleanHostname,
      port: parsed.port ? Number(parsed.port) : isHttps ? 443 : 80,
      path: `${parsed.pathname}${parsed.search}`,
      method: "GET",
      headers: {
        Host: parsed.host,
      },
      signal,
    };

    if (isHttps && !net.isIP(cleanHostname)) {
      options.servername = cleanHostname;
    }

    if (pinnedIp) {
      options.lookup = (_host, opts, cb) => {
        if (typeof opts === "function") {
          return opts(null, pinnedIp, pinnedFamily);
        }
        if (opts && opts.all) {
          return cb(null, [{ address: pinnedIp, family: pinnedFamily }]);
        }
        return cb(null, pinnedIp, pinnedFamily);
      };
    }

    const req = transport(options, (res) => {
      const status = res.statusCode || 500;
      const webHeaders = new Headers();
      for (const [key, value] of Object.entries(res.headers || {})) {
        if (Array.isArray(value)) {
          for (const item of value) webHeaders.append(key, item);
        } else if (value !== undefined) {
          webHeaders.set(key, String(value));
        }
      }

      resolve({
        status,
        ok: status >= 200 && status < 300,
        url: parsed.toString(),
        headers: webHeaders,
        body: Readable.toWeb(res),
      });
    });

    req.on("error", (err) => reject(err));
    req.end();
  });

export const fetchResumeUpstream = async (
  initialUrl,
  failureMessage,
  { fetchImpl, lookupImpl, timeoutMs = 15000, onRedirect } = {}
) => {
  const activeFetch =
    fetchImpl || (globalThis.fetch !== NATIVE_FETCH ? globalThis.fetch : undefined);
  const shouldResolveDns = Boolean(lookupImpl) || !activeFetch;

  let currentParsed = assertSafeExternalUrl(initialUrl);
  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop += 1) {
    const resolvedAddress = shouldResolveDns
      ? await resolveAndValidateHost(currentParsed.hostname, lookupImpl)
      : undefined;

    let response;
    try {
      const signal = AbortSignal.timeout(timeoutMs);
      response = activeFetch
        ? await activeFetch(currentParsed.toString(), {
            redirect: "manual",
            signal,
          })
        : await pinnedRequestFetch(currentParsed, {
            signal,
            resolvedAddress,
          });
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw new ApiError(502, failureMessage);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers?.get?.("location");
      await cancelResponseBody(response);
      if (!location || hop === MAX_REDIRECT_HOPS) {
        if (hop === MAX_REDIRECT_HOPS) {
          void Promise.resolve(
            detectSsrfAttempt({
              rawUrl: currentParsed.toString(),
              reason: "redirect_limit_exceeded",
              hopCount: hop,
            }),
          ).catch(() => {});
        }
        throw new ApiError(502, failureMessage);
      }
      const nextUrl = new URL(location, currentParsed.toString()).toString();
      const nextParsed = assertSafeExternalUrl(nextUrl);
      if (onRedirect) {
        onRedirect(nextParsed);
      }
      currentParsed = nextParsed;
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
  { fetchImpl, lookupImpl, timeoutMs = 10000 } = {}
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
      lookupImpl,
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
