import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { hashPassword } from "../src/password.js";
import { saveUser, findUserByEmail } from "../src/user-store.js";

let users: mongoose.Collection;

before(async () => {
  await mongoose.connect(process.env.MONGODB_URI!, {
    dbName: "event_ticket_booking_test",
  });

  users = mongoose.connection.collection("users");
});

after(async () => {
  await mongoose.disconnect();
});

test("stores a user with a hashed password in MongoDB", async (t) => {
    const user = {
        id: randomUUID(),
        name: "Man Patel",
        email: `${randomUUID()}@example.com`,
        passwordHash: await hashPassword("Hello123"),
        createdAt: new Date()
    };

    t.after(async () => {
        await users.deleteOne({ id: user.id });
    });

    await saveUser(user);
    const storedUser = await users.findOne({
     id: user.id
    });

    assert.ok(storedUser, "Expected to find the saved user");

    assert.equal(storedUser.name, user.name);
    assert.equal(storedUser.email, user.email);
    assert.equal(storedUser.passwordHash, user.passwordHash);
    assert.equal(storedUser.password, undefined);
});


test("retrieves a user by email", async (t) => {
    const user = {
  id: randomUUID(),
  name: "Man Patel",
  email: `${randomUUID()}@example.com`,
  passwordHash: await hashPassword("Hello123"),
  createdAt: new Date()
};
t.after(async () => {
  await users.deleteOne({ id: user.id });
});
await users.insertOne(user);
const result = await findUserByEmail(user.email);
assert.ok(result, "Expected to find the registered user");
assert.equal(result.id, user.id);
assert.equal(result.email, user.email);
assert.equal(result.passwordHash, user.passwordHash);
});

test("returns null for an unregistered email", async () => {
  const email = `${randomUUID()}@example.com`;
  const result = await findUserByEmail(email);
  assert.equal(result, null);
  test("returns null for an unregistered email", async () => {
  const email = `${randomUUID()}@example.com`;

  const result = await findUserByEmail(email);

  assert.equal(result, null);
});
});