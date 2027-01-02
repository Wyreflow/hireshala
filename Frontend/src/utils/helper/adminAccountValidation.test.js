import test from "node:test";
import assert from "node:assert/strict";

import {
  getStrongPasswordChecklist,
  validateAdminAccountEmail,
  validateAdminAccountFullName,
  validateConfirmPassword,
  validateStrongPassword,
} from "./validation.js";

test("validateAdminAccountFullName accepts valid trimmed alphabetic names and rejects invalid inputs", () => {
  assert.equal(validateAdminAccountFullName("  Ananya Sharma  "), "");
  assert.equal(validateAdminAccountFullName("Mary-Jane O'Connor"), "");

  assert.notEqual(validateAdminAccountFullName(""), "");
  assert.notEqual(validateAdminAccountFullName("   "), "");
  assert.notEqual(validateAdminAccountFullName("A"), "");
  assert.notEqual(validateAdminAccountFullName("A".repeat(101)), "");
  assert.notEqual(validateAdminAccountFullName("Vikram 123"), "");
  assert.notEqual(validateAdminAccountFullName("Vikram@HR"), "");
  assert.notEqual(validateAdminAccountFullName("---"), "");
});

test("validateAdminAccountEmail accepts valid TLDs and rejects malformed, consecutive dots, and overlength emails", () => {
  for (const good of [
    "hr@company.com",
    "hr@company.in",
    "hr@company.org",
    "hr@company.co.in",
    "hr@company.co.uk",
    "hr@startup.io",
    "  User.Name+1@Gmail.com  ",
  ]) {
    assert.equal(validateAdminAccountEmail(good), "", `expected ${good} to pass`);
  }

  for (const bad of [
    "",
    "not-an-email",
    "user@company..com",
    "user@gmial.com",
    "user@domain.invalid",
    `${"a".repeat(245)}@company.com`,
  ]) {
    assert.notEqual(validateAdminAccountEmail(bad), "", `expected ${bad} to fail`);
  }
});

test("validateStrongPassword and getStrongPasswordChecklist enforce 8-128 chars and complexity rules", () => {
  assert.equal(validateStrongPassword("Strong@123"), "");
  assert.equal(getStrongPasswordChecklist("Strong@123").isValid, true);

  assert.notEqual(validateStrongPassword("Short@1"), "");
  assert.notEqual(validateStrongPassword(`Strong@1${"a".repeat(121)}`), "");
  assert.notEqual(validateStrongPassword("alllowercase@1"), "");
  assert.notEqual(validateStrongPassword("ALLUPPERCASE@1"), "");
  assert.notEqual(validateStrongPassword("NoDigits@Here"), "");
  assert.notEqual(validateStrongPassword("NoSpecial123"), "");
  assert.notEqual(validateStrongPassword("Space Pass1A"), "");
  assert.equal(getStrongPasswordChecklist("Space Pass1A").special, false);
});

test("validateConfirmPassword matches exact password without trimming", () => {
  assert.equal(validateConfirmPassword("Strong@123", "Strong@123"), "");
  assert.notEqual(validateConfirmPassword("Strong@123", ""), "");
  assert.notEqual(validateConfirmPassword("Strong@123", "Strong@123 "), "");
  assert.notEqual(validateConfirmPassword("Strong@123", "Different@123"), "");
});
