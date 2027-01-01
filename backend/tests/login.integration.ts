import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import request from "supertest";
import app from "../src/app.js";
import { hashPassword } from "../src/password.js";
import { saveUser } from "../src/user-store.js";

const user = { id: randomUUID(), name: "Login Test", email: `${randomUUID()}@example.com` };
const password = " Example123 ";
const login = (body: object) => request(app).post("/api/auth/login").send(body);

before(async () => {
  await mongoose.connect(process.env.MONGODB_URI!, { dbName: "event_ticket_booking_test" });
  await saveUser({ ...user, passwordHash: await hashPassword(password), createdAt: new Date() });
});

after(async () => {
  try {
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.collection("users").deleteOne({ id: user.id });
    }
  } finally {
    await mongoose.disconnect();
  }
});

for (const [scenario, body] of [
  ["a missing email", { password }],
  ["an invalid email", { email: "invalid", password }],
  ["a missing password", { email: user.email }],
  ["an empty password", { email: user.email, password: "" }],
  ["a non-string password", { email: user.email, password: 123 }]
] as const) {
  test(`login rejects ${scenario}`, async () => {
    const response = await login(body);
    assert.equal(response.status, 400);
  });
}

test("login rejects unknown emails with a generic error", async () => {
  const response = await login({ email: `${randomUUID()}@example.com`, password });
  assert.equal(response.status, 401);
  assert.deepEqual(response.body, { message: "Invalid email or password" });
});

test("login rejects wrong passwords without revealing whether the email exists", async () => {
  const response = await login({ email: user.email, password: password.trim() });
  assert.equal(response.status, 401);
  assert.deepEqual(response.body, { message: "Invalid email or password" });
});

test("login accepts correct credentials and returns only public fields", async () => {
  const response = await login({ email: ` ${user.email} `, password });
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, user);
});