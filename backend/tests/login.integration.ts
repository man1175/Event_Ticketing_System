import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { jwtVerify } from "jose";
import mongoose from "mongoose";
import request from "supertest";
import app from "../src/app.js";
import { hashPassword } from "../src/services/password.js";
import { saveUser } from "../src/repositories/user-store.js";

const signingKey = randomBytes(32);
const user = { id: randomUUID(), name: "Login Test", email: `${randomUUID()}@example.com` };
const password = " Example123 ";
const login = (body: object) => request(app).post("/api/auth/login").send(body);

before(async () => {
  process.env.JWT_SECRET = signingKey.toString("hex");
  await mongoose.connect(process.env.MONGODB_URI!, { dbName: "event_ticket_booking_test" });
  await saveUser({ ...user, passwordHash: await hashPassword(password), createdAt: new Date() });
});

after(async () => {
  try {
    if (mongoose.connection.readyState === 1) {
      process.env.JWT_SECRET = signingKey.toString("hex");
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
    assert.equal(response.body.token, undefined);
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

test("login returns public user fields and a token", async () => {
  const response = await login({ email: ` ${user.email} `, password });
  assert.equal(response.status, 200);
  const { token, ...profile } = response.body;
  assert.deepEqual(profile, { ...user, role: "user" });
  assert.equal(typeof token, "string");
});

test("login signs a 15-minute JWT containing only the user ID and timestamps", async () => {
  const response = await login({ email: user.email, password });
  assert.equal(response.status, 200);
  const { token } = response.body;
  assert.equal(typeof token, "string");

  const { payload } = await jwtVerify(token, signingKey, { algorithms: ["HS256"] });
  assert.equal(payload.sub, user.id);
  assert.deepEqual(Object.keys(payload).sort(), ["exp", "iat", "sub"]);
  assert.ok(typeof payload.exp === "number" && typeof payload.iat === "number");
  assert.equal(payload.exp - payload.iat, 900);
  await assert.rejects(jwtVerify(token, signingKey, {
    algorithms: ["HS256"],
    currentDate: new Date(payload.exp * 1000)
  }), { code: "ERR_JWT_EXPIRED" });
});

test("login refuses to issue a token without a signing secret", async () => {
  delete process.env.JWT_SECRET;
  try {
    const response = await login({ email: user.email, password });
    assert.equal(response.status, 500);
    assert.deepEqual(response.body, { message: "Login unavailable" });
  } finally {
    process.env.JWT_SECRET = signingKey.toString("hex");
  }
});
