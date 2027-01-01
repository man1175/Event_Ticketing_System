import { test } from "node:test";
import assert from "node:assert/strict";

import { hashPassword, verifyPassword } from "../src/services/password.js";

test("generates an Argon2id password hash", async () => {
  const password = "Hello123";

  const hashedPassword = await hashPassword(password);

  assert.equal(typeof hashedPassword, "string");
  assert.notEqual(hashedPassword, password);
  assert.match(hashedPassword, /^\$argon2id\$/);
});


test("generates different hashes for the same password", async () => {
  const password = "Hello123";

  const firstHash = await hashPassword(password);
  const secondHash = await hashPassword(password);

  assert.notEqual(firstHash, secondHash);
});


test("accepts the correct password during verification", async () => {
  const password = "Hello123";

  const hashedPassword = await hashPassword(password);

  const result = await verifyPassword(hashedPassword, password);

  assert.equal(result, true);
});
