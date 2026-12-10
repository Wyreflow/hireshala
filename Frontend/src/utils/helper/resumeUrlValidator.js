const INVALID_FILE_EXTS = new Set([
  "pdf", "doc", "docx", "txt", "rtf", "odt", "png", "jpg", "jpeg", "gif", "zip", "rar", "tar", "gz"
]);
const GOOGLE_DRIVE_HOSTS = new Set(["drive.google.com", "docs.google.com"]);
const GOOGLE_DRIVE_ID_REGEX = /^[a-zA-Z0-9_-]{10,120}$/;

export const isGoogleDriveUrl = (urlStr) => {
  if (!urlStr || typeof urlStr !== "string") return false;
  let trimmed = urlStr.trim();
  if (!trimmed) return false;
  if (!/^https?:\/\//i.test(trimmed)) {
    trimmed = `https://${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    return GOOGLE_DRIVE_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
};

const validateGoogleDriveUrl = (parsed) => {
  const hostname = parsed.hostname.toLowerCase();
  const pathname = parsed.pathname || "";

  if (!GOOGLE_DRIVE_HOSTS.has(hostname)) {
    return null;
  }

  if (
    /\/folders\//i.test(pathname) ||
    /^\/drive\/(u\/\d+\/)?(my-drive|shared-drives|recent|starred|trash)?\/?$/i.test(pathname) ||
    pathname === "/"
  ) {
    return {
      isValid: false,
      formatted: parsed.href,
      message: "Please enter a direct Google Drive resume file link, not a folder or Drive homepage.",
    };
  }

  let fileId = "";
  if (hostname === "drive.google.com") {
    const fileMatch = /^\/file\/d\/([^/]+)(?:\/(?:view|edit|preview)?)?\/?$/i.exec(pathname);
    if (fileMatch) {
      fileId = fileMatch[1];
    } else if (/^\/(open|uc)\/?$/i.test(pathname)) {
      fileId = parsed.searchParams.get("id") || "";
    } else {
      return {
        isValid: false,
        formatted: parsed.href,
        message: "Unsupported Google Drive URL. Please share a valid file link (e.g. https://drive.google.com/file/d/FILE_ID/view).",
      };
    }
  } else if (hostname === "docs.google.com") {
    const docMatch = /^\/document\/d\/([^/]+)(?:\/.*)?$/i.exec(pathname);
    if (!docMatch) {
      return {
        isValid: false,
        formatted: parsed.href,
        message: "Unsupported Google Docs URL. Please share a valid Google Docs resume link.",
      };
    }
    fileId = docMatch[1];
  }

  if (!GOOGLE_DRIVE_ID_REGEX.test(fileId)) {
    return {
      isValid: false,
      formatted: parsed.href,
      message: "Invalid Google Drive file ID. Please copy the full shareable file link.",
    };
  }

  return { isValid: true, formatted: parsed.href, message: "" };
};

export const isIpOrLocalhost = (urlStr) => {
  if (!urlStr || typeof urlStr !== "string") return false;
  const clean = urlStr.trim().replace(/^https?:\/\//i, "");
  return (
    /^(\d{1,3}\.){3}\d{1,3}(:\d+)?(\/.*)?$/i.test(clean) ||
    /^(localhost|127\.0\.0\.1)(:\d+)?(\/.*)?$/i.test(clean)
  );
};

export const sanitizeAndValidateUrl = (urlStr) => {
  if (!urlStr || typeof urlStr !== "string") {
    return { isValid: false, formatted: "", message: "Please enter your resume URL." };
  }
  let trimmed = urlStr.trim();
  if (!trimmed) {
    return { isValid: false, formatted: "", message: "Please enter your resume URL." };
  }

  // Reject local file paths (e.g., C:\..., /Users/..., file://)
  if (/^[a-zA-Z]:[\\/]/i.test(trimmed) || /^\/[a-zA-Z0-9_-]/i.test(trimmed) || /^file:\/\//i.test(trimmed)) {
    return {
      isValid: false,
      formatted: trimmed,
      message: "File paths are not supported. Only public web links (e.g. Google Drive, OneDrive) are accepted."
    };
  }

  // Reject plain file names (e.g., my_resume.pdf, resume.docx)
  const plainFileMatch = trimmed.match(/^([a-zA-Z0-9_\-\s]+)\.([a-zA-Z0-9]+)$/i);
  if (plainFileMatch) {
    const ext = plainFileMatch[2].toLowerCase();
    if (INVALID_FILE_EXTS.has(ext)) {
      return {
        isValid: false,
        formatted: trimmed,
        message: "Only resume URLs are accepted (e.g. Google Drive link), not local file names."
      };
    }
  }

  // Normalize protocol
  if (!/^https?:\/\//i.test(trimmed)) {
    trimmed = `https://${trimmed}`;
  }

  try {
    const parsed = new URL(trimmed);
    const isHttp = parsed.protocol === "http:" || parsed.protocol === "https:";
    const hostname = parsed.hostname.toLowerCase();

    if (!isHttp) {
      return {
        isValid: false,
        formatted: trimmed,
        message: "Only http:// or https:// URLs are accepted."
      };
    }

    if (isIpOrLocalhost(trimmed) || isIpOrLocalhost(hostname)) {
      return {
        isValid: false,
        formatted: trimmed,
        message: "Please enter a public web link (e.g. Google Drive), not an IP address."
      };
    }

    const hostParts = hostname.split(".");
    if (hostParts.length < 2) {
      return {
        isValid: false,
        formatted: trimmed,
        message: "Please enter a valid resume link (e.g. https://drive.google.com/...)."
      };
    }

    const tld = hostParts[hostParts.length - 1];
    if (INVALID_FILE_EXTS.has(tld)) {
      return {
        isValid: false,
        formatted: trimmed,
        message: "Please enter a valid resume link (e.g. Google Drive / OneDrive), not a file name."
      };
    }

    if (!/^[a-z]{2,24}$/i.test(tld)) {
      return {
        isValid: false,
        formatted: trimmed,
        message: "Please enter a valid website URL."
      };
    }

    const driveCheck = validateGoogleDriveUrl(parsed);
    if (driveCheck) {
      return driveCheck;
    }

    return { isValid: true, formatted: parsed.href, message: "" };
  } catch (e) {
    console.debug("Invalid resume URL:", e);
  }

  return {
    isValid: false,
    formatted: trimmed,
    message: "Please enter a valid resume URL (e.g. https://drive.google.com/...)."
  };
};
