import { test } from "node:test";
import assert from "node:assert/strict";
import { isValidEmail } from "../src/user-validation.js";

test("rejects an empty email address", () => {
  assert.equal(isValidEmail(""), false);
});


test("rejects whitespace-only email addresses", () => {
  assert.equal(isValidEmail("   "), false);
});

test("rejects an email without an @ symbol", () => {
  assert.equal(isValidEmail("hello"), false);
});