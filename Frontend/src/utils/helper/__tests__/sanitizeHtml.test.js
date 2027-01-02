import { describe, it, expect } from "vitest";
import { sanitizeHtml, stripHtmlTags } from "../sanitizeHtml";
import { cleanText } from "../detailsDataHelper";
import {
  sanitizeHtml as sanitizePostingHtml,
  cleanSingleText,
  cleanArrayText,
  hasRichTextContent,
  cleanItemStr,
} from "../../../pages/recruiter/PostOpportunity/postingHelpers";

describe("F-07: sanitizeHtml & cleanText XSS protection", () => {
  it("strips <script>, <iframe>, <svg onload>, and <img onerror> payloads", () => {
    const dirty = [
      '<p>Hello</p>',
      '<script>alert("xss")</script>',
      '<iframe src="https://evil.com"></iframe>',
      '<img src="x" onerror="alert(1)" />',
      '<svg onload="alert(2)"><circle /></svg>',
      '<div onclick="alert(3)">Click</div>',
    ].join("");

    const result = sanitizeHtml(dirty);

    expect(result).toContain("<p>Hello</p>");
    expect(result).toContain("<div>Click</div>");
    expect(result).not.toMatch(/<script/i);
    expect(result).not.toMatch(/<iframe/i);
    expect(result).not.toMatch(/<svg/i);
    expect(result).not.toMatch(/onerror/i);
    expect(result).not.toMatch(/onload/i);
    expect(result).not.toMatch(/onclick/i);
  });

  it("blocks javascript: and data: URI schemes in anchor tags while allowing https/mailto", () => {
    const dirty =
      '<a href="javascript:alert(1)">Bad</a>' +
      '<a href="data:text/html,<script>alert(1)</script>">Bad2</a>' +
      '<a href="https://hireshala.com" target="_blank" rel="noopener noreferrer">Good</a>' +
      '<a href="mailto:hr@hireshala.com">Email</a>';

    const result = sanitizeHtml(dirty);

    expect(result).not.toMatch(/javascript:/i);
    expect(result).not.toMatch(/data:text\/html/i);
    expect(result).toContain('href="https://hireshala.com"');
    expect(result).toContain('href="mailto:hr@hireshala.com"');
  });

  it("preserves safe rich-text formatting tags", () => {
    const safe =
      "<h2>Role</h2><p><strong>React</strong> &amp; <em>Node.js</em></p><ul><li>API design</li></ul>";

    expect(sanitizeHtml(safe)).toBe(safe);
  });

  it("cleanText delegates to sanitizeHtml and normalizes empty TipTap markup", () => {
    expect(cleanText("")).toBe("");
    expect(cleanText("<p></p>")).toBe("");
    expect(cleanText("<p><br></p>")).toBe("");

    const cleaned = cleanText('<p>Role</p><img src=x onerror="alert(1)">');
    expect(cleaned).toContain("<p>Role</p>");
    expect(cleaned).not.toMatch(/onerror/i);
  });

  it("postingHelpers.sanitizeHtml strips event handlers, SVG, and javascript: links via DOMPurify", () => {
    expect(sanitizePostingHtml("")).toBe("");
    expect(sanitizePostingHtml("<p></p>")).toBe("");
    expect(sanitizePostingHtml("<p><br></p>")).toBe("");

    const payload =
      '<p onclick="alert(1)">Role</p>' +
      '<img src="x" onerror="alert(2)">' +
      '<svg onload="alert(3)"></svg>' +
      '<a href="javascript:alert(4)">Apply</a>';

    const cleaned = sanitizePostingHtml(payload);
    expect(cleaned).toContain("<p>Role</p>");
    expect(cleaned).not.toMatch(/onclick|onerror|onload|javascript:|<svg|<img/i);

    expect(cleanSingleText('<p><strong>About</strong><script>alert(1)</script></p>')).toBe(
      "<p><strong>About</strong></p>"
    );
    expect(cleanArrayText(['<p onfocus="alert(1)">Skill</p>', "<p></p>"], "Default")).toEqual([
      "<p>Skill</p>",
    ]);
  });

  it("stripHtmlTags, hasRichTextContent, and cleanItemStr handle tags and malformed input in linear time", () => {
    expect(
      stripHtmlTags("<style>body{}</style><p>Hello</p><br/><div>World</div>", {
        replacement: " ",
        stripScriptStyle: true,
        newlineTags: new Set(["p", "div"]),
      }).trim()
    ).toBe("Hello\n\n World");

    expect(hasRichTextContent("<p><br></p>")).toBe(false);
    expect(hasRichTextContent("<p>Role details</p>")).toBe(true);
    expect(cleanItemStr("<ul><li>React</li><li>Node.js</li></ul>")).toBe("React\nNode.js");

    const malicious = "<".repeat(50000);
    const start = performance.now();
    expect(stripHtmlTags(malicious)).toBe(malicious);
    expect(performance.now() - start).toBeLessThan(200);
  });
});
