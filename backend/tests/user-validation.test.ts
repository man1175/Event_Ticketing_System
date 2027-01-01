import { test } from "node:test";
import assert from "node:assert/strict";
import { isValidEmail, isValidPassword } from "../src/validators/user-validation.js";


test("rejects an empty email address", () => {
  assert.equal(isValidEmail(""), false);
});


test("rejects whitespace-only email addresses", () => {
  assert.equal(isValidEmail("   "), false);
});

test("rejects an email without an @ symbol", () => {
  assert.equal(isValidEmail("hello"), false);
});

test("rejects an email missing the username", () => {
  assert.equal(isValidEmail("@gmail.com"), false);
});
test("rejects an email missing the domain", () => {
  assert.equal(isValidEmail("abc@"), false);
});

test("rejects multiple @ symbols", () => {
  assert.equal(isValidEmail("abc@@gmail.com"), false);
});

test("rejects whitespace inside an email", () => {
  assert.equal(isValidEmail("ab c@gmail.com"), false);
  assert.equal(isValidEmail("abc@g mail.com"), false);
});

test("rejects missing or empty domain parts", () => {
  for (const email of ["abc@gmail", "abc@.com", "abc@gmail.", "abc@gmail..com"]) {
    assert.equal(isValidEmail(email), false, email);
  }
});

test("accepts a valid email address", () => {
  assert.equal(isValidEmail("abc@gmail.com"), true);
});

test("accepts surrounding spaces, plus tags and subdomains", () => {
  assert.equal(isValidEmail("  abc+news@mail.example.com  "), true);
});

test("rejects passwords shorter than 8 characters", () => {
  assert.equal(isValidPassword("abc1234"), false);
});

test("accepts a password with exactly 8 characters", () => {
  assert.equal(isValidPassword("abc12345"), true);
});

test("rejects whitespace-only passwords", () => {
  assert.equal(isValidPassword("        "), false);
});
