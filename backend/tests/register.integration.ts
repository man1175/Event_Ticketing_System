import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import request from "supertest";
import app from "../src/app.js";
import { hashPassword, verifyPassword } from "../src/services/password.js";
import { saveUser } from "../src/repositories/user-store.js";

before(async () => {
  await mongoose.connect(process.env.MONGODB_URI!, {
    dbName: "event_ticket_booking_test"
  });
});

after(async () => {
  await mongoose.disconnect();
});

test("rejects a registered email without changing the existing account", async (t) => {
  const users = mongoose.connection.collection("users");
  const email = `${randomUUID()}@example.com`;
  t.after(async () => {
    await users.deleteMany({ email });
  });

  await saveUser({
    id: randomUUID(),
    name: "Original User",
    email,
    passwordHash: await hashPassword("Original123"),
    createdAt: new Date()
  });
  const original = await users.findOne({ email });
  assert.ok(original);

  const response = await request(app)
    .post("/api/auth/register")
    .send({ name: "Another User", email, password: "Different123" });

  assert.equal(response.status, 409);
  assert.equal(response.body.message, "Email already registered");
  assert.equal(await users.countDocuments({ email }), 1);
  assert.deepEqual(await users.findOne({ email }), original);
});

test("registers a user with a hashed password and returns only public fields", async (t) => {
  const users = mongoose.connection.collection("users");
  const email = `${randomUUID()}@example.com`;
  const password = " MyPassword123 ";
  t.after(async () => {
    await users.deleteMany({ email });
  });

  const response = await request(app)
    .post("/api/auth/register")
    .send({ name: "New User", email, password });

  assert.equal(response.status, 201);
  const stored = await users.findOne({ email });
  assert.ok(stored);
  assert.ok(stored.id);
  assert.equal(stored.name, "New User");
  assert.ok(stored.createdAt instanceof Date);
  assert.equal(stored.password, undefined);
  assert.equal(await verifyPassword(stored.passwordHash, password), true);
  assert.deepEqual(response.body, { id: stored.id, name: "New User", email, role: "user" });
});

test("allows only one concurrent registration per email", async (t) => {
  const users = mongoose.connection.collection("users");
  const email = `${randomUUID()}@example.com`;
  t.after(async () => {
    await users.deleteMany({ email });
  });

  const register = (name: string) => request(app)
    .post("/api/auth/register")
    .send({ name, email, password: "Example123" });

  const responses = await Promise.all([register("First"), register("Second")]);
  assert.deepEqual(responses.map(response => response.status).sort(), [201, 409]);
  assert.equal(await users.countDocuments({ email }), 1);
});
