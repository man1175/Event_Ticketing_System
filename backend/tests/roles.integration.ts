import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";
import { randomUUID } from "node:crypto";
import app from "../src/app.js";
import { loginForBooking, removeBookingUser } from "./helpers/booking-auth.ts";

let users: mongoose.Collection;
let auth: Awaited<ReturnType<typeof loginForBooking>>;
const adminPath = "/api/admin/stats";
const history = "/api/bookings/me";
const get = (path: string) => request(app).get(path).set("Authorization", auth.authorization);

before(async () => {
  await mongoose.connect(process.env.MONGODB_URI!, { dbName: "event_ticket_booking_test" });
  users = mongoose.connection.collection("users");
  auth = await loginForBooking();
});

beforeEach(async () => {
  await users.updateOne({ id: auth.id }, { $set: { role: "user" } });
});

after(async () => {
  try {
    if (mongoose.connection.readyState === 1) await removeBookingUser();
  } finally {
    await mongoose.disconnect();
  }
});

test("registration ignores an attempted admin role assignment", async (t) => {
  const email = `${randomUUID()}@example.com`;
  t.after(async () => { await users.deleteOne({ email }); });
  const response = await request(app).post("/api/auth/register")
    .send({ name: "New User", email, password: "Example123", role: "admin" }).expect(201);
  assert.equal((await users.findOne({ email }))?.role, "user");
  assert.equal(response.body.role, "user");
});

test("admin stats require authentication", async () => {
  await request(app).get(adminPath).expect(401);
});

test("a user cannot claim admin privileges through headers or query parameters", async () => {
  await get(adminPath).set("X-Role", "admin").query({ role: "admin" }).expect(403);
});

test("an admin can see aggregate stats but loses access immediately after demotion", async () => {
  await users.updateOne({ id: auth.id }, { $set: { role: "admin" } });
  const response = await get(adminPath).expect(200);
  assert.deepEqual(Object.keys(response.body).sort(), ["bookings", "events"]);
  assert.ok(Number.isInteger(response.body.events));
  assert.ok(Number.isInteger(response.body.bookings));
  await users.updateOne({ id: auth.id }, { $set: { role: "user" } });
  await get(adminPath).expect(403);
});

test("admin history remains limited to the admin's own bookings", async (t) => {
  await users.updateOne({ id: auth.id }, { $set: { role: "admin" } });
  const bookings = mongoose.connection.collection("bookings");
  const id = randomUUID();
  t.after(async () => { await bookings.deleteOne({ id }); });
  await bookings.insertOne({ id, userId: randomUUID(), status: "confirmed" });
  await get(history).expect(200, []);
  await request(app).patch(`/api/bookings/${id}/cancel`)
    .set("Authorization", auth.authorization).expect(404);
});

test("legacy accounts without a role retain only user access", async () => {
  await users.updateOne({ id: auth.id }, { $unset: { role: "" } });
  await get(history).expect(200);
  await get(adminPath).expect(403);
});

test("unknown roles are denied on protected routes", async () => {
  await users.updateOne({ id: auth.id }, { $set: { role: "unknown" } });
  await get(history).expect(403);
  await get(adminPath).expect(403);
});

test("a token for a deleted account no longer grants access", async (t) => {
  const account = await users.findOne({ id: auth.id });
  assert.ok(account);
  await users.deleteOne({ id: auth.id });
  t.after(async () => { await users.insertOne(account); });
  await get(history).expect(401);
});