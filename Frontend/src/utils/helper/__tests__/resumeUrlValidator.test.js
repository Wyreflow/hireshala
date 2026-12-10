import { describe, it, expect } from "vitest";
import {
  isGoogleDriveUrl,
  isIpOrLocalhost,
  sanitizeAndValidateUrl,
} from "../resumeUrlValidator";

const VALID_ID = "1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms";

describe("resumeUrlValidator - Google Drive & Resume URL Validation", () => {
  it("accepts legitimate Google Drive and Google Docs file URL formats", () => {
    const validDriveUrls = [
      `https://drive.google.com/file/d/${VALID_ID}/view`,
      `https://drive.google.com/file/d/${VALID_ID}/edit?usp=sharing`,
      `https://docs.google.com/document/d/${VALID_ID}/edit`,
      `https://drive.google.com/open?id=${VALID_ID}`,
      `https://drive.google.com/uc?export=download&id=${VALID_ID}`,
    ];

    for (const url of validDriveUrls) {
      const res = sanitizeAndValidateUrl(url);
      expect(res.isValid).toBe(true);
      expect(isGoogleDriveUrl(url)).toBe(true);
    }
  });

  it("rejects generic Google Drive homepages, folders, malformed IDs, and unsupported Drive URLs", () => {
    const invalidDriveUrls = [
      "https://drive.google.com",
      "https://drive.google.com/",
      "https://drive.google.com/drive/my-drive",
      "https://drive.google.com/drive/u/0/my-drive",
      `https://drive.google.com/drive/folders/${VALID_ID}`,
      `https://drive.google.com/drive/u/0/folders/${VALID_ID}`,
      "https://drive.google.com/file/d/short/view",
      "https://drive.google.com/open?id=bad!id",
      "https://drive.google.com/drive/search?q=resume",
      `https://docs.google.com/forms/d/${VALID_ID}/viewform`,
    ];

    for (const url of invalidDriveUrls) {
      const res = sanitizeAndValidateUrl(url);
      expect(res.isValid).toBe(false);
      expect(res.message.length).toBeGreaterThan(0);
    }
  });

  it("preserves existing non-Google resume URL validation and rejects local/IP paths", () => {
    expect(sanitizeAndValidateUrl("https://res.cloudinary.com/demo/raw/upload/resume.pdf").isValid).toBe(true);
    expect(sanitizeAndValidateUrl("https://onedrive.live.com/view.aspx?resid=123").isValid).toBe(true);
    expect(isGoogleDriveUrl("https://onedrive.live.com/view.aspx?resid=123")).toBe(false);

    expect(sanitizeAndValidateUrl("resume.pdf").isValid).toBe(false);
    expect(sanitizeAndValidateUrl("C:\\Users\\test\\resume.pdf").isValid).toBe(false);
    expect(sanitizeAndValidateUrl("http://127.0.0.1/resume.pdf").isValid).toBe(false);
    expect(isIpOrLocalhost("localhost:3000")).toBe(true);
  });
});
