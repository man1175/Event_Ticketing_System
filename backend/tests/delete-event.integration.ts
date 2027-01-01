import { test, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import request from "supertest";
import app from "../src/app.js";
import { reserveSeats, updateEventIfUnchanged } from "../src/repositories/event-store.js";
import { loginForBooking } from "./helpers/booking-auth.ts";

const dbName = "event_delete_test_" + randomUUID();
let auth: Awaited<ReturnType<typeof loginForBooking>>;
let events: mongoose.Collection;
let bookings: mongoose.Collection;
let id: string;
const path = () => "/api/events/" + id;
const remove = () => request(app).delete(path()).set("Authorization", auth.authorization);
const book = () => request(app).post(path() + "/book").set("Authorization", auth.authorization).send({ tickets: 1 });
const read = (url: string) => request(app).get(url).set("Authorization", auth.authorization);

before(async () => {
  await mongoose.connect(process.env.MONGODB_URI!, { dbName });
  events = mongoose.connection.collection("events");
  bookings = mongoose.connection.collection("bookings");
  auth = await loginForBooking();
});

beforeEach(async () => {
  await mongoose.connection.collection("users").updateOne({ id: auth.id }, { $set: { role: "admin" } });
  id = randomUUID();
  await events.insertOne({ id, name: "Jazz", ticketPrice: 1000, totalSeats: 5,
    availableSeats: 5, startsAt: new Date(Date.now() + 86400000) });
});

afterEach(async () => {
  await bookings.deleteMany({ eventId: id });
  await events.deleteOne({ id });
});

after(async () => {
  try {
    if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
  } finally {
    await mongoose.disconnect();
  }
});

test("deletion requires authentication", async () => {
  await request(app).delete(path()).expect(401);
});

test("ordinary users cannot delete events", async () => {
  await mongoose.connection.collection("users").updateOne({ id: auth.id }, { $set: { role: "user" } });
  await remove().expect(403);
  await request(app).get(path()).expect(200);
});

test("unknown event returns JSON 404", async () => {
  await events.deleteOne({ id });
  await remove().expect(404, { message: "Event not found" });
});

test("started events cannot be deleted", async () => {
  await events.updateOne({ id }, { $set: { startsAt: new Date() } });
  await remove().expect(409);
  await request(app).get(path()).expect(200);
});

test("confirmed bookings block deletion even if seat counts are inconsistent", async () => {
  await bookings.insertOne({ eventId: id, status: "confirmed" });
  await remove().expect(409);
  await request(app).get(path()).expect(200);
});

test("soft deletion records who and when, and cannot be repeated", async () => {
  const response = await remove().send({ deletedBy: "fake" }).expect(204);
  assert.equal(response.text, "");
  const saved = await events.findOne({ id });
  assert.equal(saved?.isDeleted, true);
  assert.equal(saved?.deletedBy, auth.id);
  assert.ok(saved?.deletedAt instanceof Date);
  await remove().expect(404);
  assert.deepEqual(await events.findOne({ id }), saved);
});

test("cancelled bookings survive event deletion in user history", async () => {
  await book().expect(201);
  await remove().expect(409);
  const booking = await bookings.findOne({ eventId: id });
  assert.ok(booking);
  await request(app).patch("/api/bookings/" + booking.id + "/cancel")
    .set("Authorization", auth.authorization).expect(200);
  await remove().expect(204);
  const { body } = await read("/api/bookings/me").expect(200);
  assert.equal(body[0].eventId, id);
  assert.equal(body[0].status, "cancelled");
});

test("deleted events disappear from details, pagination, search and admin totals", async () => {
  await events.updateOne({ id }, { $set: { isDeleted: true } });
  await request(app).get(path()).expect(404);
  for (const url of ["/api/events", "/api/events?search=jazz&availableOnly=true"]) {
    const { body } = await request(app).get(url).expect(200);
    assert.deepEqual(body.events, []);
    assert.equal(body.pagination.total, 0);
  }
  assert.equal((await read("/api/admin/stats")).body.events, 0);
});

test("deleted events reject edits and reservations", async () => {
  await events.updateOne({ id }, { $set: { isDeleted: true } });
  await request(app).patch(path()).set("Authorization", auth.authorization).send({ name: "New" }).expect(404);
  await book().expect(404);
});

test("a stale edit or reservation cannot write after deletion", async () => {
  const original = await events.findOne({ id });
  assert.ok(original);
  await events.updateOne({ id }, { $set: { isDeleted: true } });
  assert.equal(await updateEventIfUnchanged(original, { name: "Changed" }), null);
  assert.equal(await reserveSeats(id, 1), null);
});

test("only one simultaneous deletion succeeds", async () => {
  const responses = await Promise.all([remove(), remove()]);
  assert.deepEqual(responses.map(r => r.status).sort(), [204, 404]);
});

test("booking and deletion cannot both succeed", async () => {
  const [deletion, reservation] = await Promise.all([remove(), book()]);
  const stored = await events.findOne({ id });
  const count = await bookings.countDocuments({ eventId: id });
  if (deletion.status === 204) {
    assert.ok([404, 409].includes(reservation.status));
    assert.equal(stored?.isDeleted, true);
    assert.equal(stored?.availableSeats, 5);
    assert.equal(count, 0);
  } else {
    assert.equal(deletion.status, 409);
    assert.equal(reservation.status, 201);
    assert.ok(!stored?.isDeleted);
    assert.equal(count, 1);
  }
});
