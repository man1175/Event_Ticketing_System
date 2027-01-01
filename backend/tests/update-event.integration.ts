import { test, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import request from "supertest";
import app from "../src/app.js";
import { loginForBooking, removeBookingUser } from "./helpers/booking-auth.ts";

let auth: Awaited<ReturnType<typeof loginForBooking>>;
let events: mongoose.Collection;
let bookings: mongoose.Collection;
let id: string;

async function role(value: string) {
  await mongoose.connection.collection("users").updateOne({ id: auth.id }, { $set: { role: value } });
}

before(async () => {
  await mongoose.connect(process.env.MONGODB_URI!, { dbName: "event_ticket_booking_test" });
  events = mongoose.connection.collection("events");
  bookings = mongoose.connection.collection("bookings");
  auth = await loginForBooking();
  await role("admin");
});

beforeEach(async () => {
  id = randomUUID();
  await events.insertOne({
    id, name: "Jazz", totalSeats: 100, availableSeats: 40, ticketPrice: 50000,
    startsAt: new Date(Date.now() + 86400000), internalNote: "private"
  });
  await bookings.insertOne({
    id: randomUUID(), eventId: id, userId: auth.id, tickets: 60, unitPrice: 50000,
    totalPrice: 3000000, status: "confirmed", bookedAt: new Date()
  });
});

afterEach(async () => {
  await bookings.deleteMany({ eventId: id });
  await events.deleteOne({ id });
});

after(async () => {
  try {
    if (mongoose.connection.readyState === 1) await removeBookingUser();
  } finally {
    await mongoose.disconnect();
  }
});

function patch(body: object, eventId = id) {
  return request(app).patch(`/api/events/${eventId}`).set("Authorization", auth.authorization).send(body);
}

test("editing an event requires authentication", async () => {
  await request(app).patch(`/api/events/${id}`).send({ name: "New" }).expect(401);
});

test("ordinary users cannot edit events", async (t) => {
  t.after(() => role("admin"));
  await role("user");
  await patch({ name: "New" }).expect(403);
  assert.equal((await events.findOne({ id }))?.name, "Jazz");
});

test("missing event returns a JSON 404", async () => {
  const response = await patch({ name: "New" }, randomUUID()).expect(404);
  assert.deepEqual(response.body, { message: "Event not found" });
});

test("an event that has started cannot be reopened by rescheduling", async () => {
  await events.updateOne({ id }, { $set: { startsAt: new Date() } });
  await patch({ startsAt: new Date(Date.now() + 86400000).toISOString() }).expect(409);
});

for (const [scenario, body] of [
  ["empty patch", {}], ["array", []], ["blank name", { name: "  " }],
  ["zero price", { ticketPrice: 0 }], ["null price", { ticketPrice: null }],
  ["unsafe total", { ticketPrice: Number.MAX_SAFE_INTEGER }],
  ["fractional capacity", { totalSeats: 2.5 }], ["past date", { startsAt: "2000-01-01T00:00:00Z" }],
  ["invalid start", { startsAt: "tomorrow" }], ["changed ID", { id: "other" }],
  ["direct availability edit", { availableSeats: 99 }], ["unknown field", { name: "New", extra: true }]
] as const) {
  test("event update rejects " + scenario, async () => {
    const original = await events.findOne({ id });
    await patch(body).expect(400);
    assert.deepEqual(await events.findOne({ id }), original);
  });
}

test("partial edits preserve omitted fields, private data and existing booking prices", async () => {
  const original = await events.findOne({ id });
  assert.ok(original);
  const booking = await bookings.findOne({ eventId: id });
  const response = await patch({ name: " Jazz Night ", ticketPrice: 65000 }).expect(200);
  assert.deepEqual(response.body, {
    id, name: "Jazz Night", ticketPrice: 65000, totalSeats: 100, availableSeats: 40,
    startsAt: original.startsAt.toISOString()
  });
  assert.deepEqual(await events.findOne({ id }), { ...original, name: "Jazz Night", ticketPrice: 65000 });
  assert.deepEqual(await bookings.findOne({ eventId: id }), booking);
});

test("admin can reschedule an upcoming event", async () => {
  const startsAt = new Date(Date.now() + 172800000).toISOString();
  await patch({ startsAt }).expect(200);
  assert.deepEqual((await events.findOne({ id }))?.startsAt, new Date(startsAt));
});

for (const [totalSeats, availableSeats] of [[150, 90], [80, 20], [60, 0]]) {
  test(`changing capacity to ${totalSeats} preserves all 60 booked seats`, async () => {
    const response = await patch({ totalSeats }).expect(200);
    assert.equal(response.body.availableSeats, availableSeats);
    const stored = await events.findOne({ id });
    assert.equal(stored?.totalSeats, totalSeats);
    assert.equal(stored?.availableSeats, availableSeats);
  });
}

test("capacity below booked seats rejects the entire edit", async () => {
  const original = await events.findOne({ id });
  await patch({ name: "New", totalSeats: 50 }).expect(409);
  assert.deepEqual(await events.findOne({ id }), original);
});

test("a capacity cut and a conflicting booking cannot both succeed", async () => {
  const results = await Promise.all([
    patch({ totalSeats: 65 }),
    request(app).post(`/api/events/${id}/book`).set("Authorization", auth.authorization).send({ tickets: 10 })
  ]);
  assert.deepEqual(results.map(r => r.status), results[0].status === 200 ? [200, 409] : [409, 201]);
  const stored = await events.findOne({ id });
  assert.ok(stored);
  const records = await bookings.find({ eventId: id }).toArray();
  assert.equal(stored.totalSeats, results[0].status === 200 ? 65 : 100);
  assert.equal(stored.availableSeats, stored.totalSeats - records.reduce((n, b) => n + b.tickets, 0));
  assert.ok(stored.availableSeats >= 0);
});
test("an edit based on stale seat counts cannot overwrite a newer reservation", async (t) => {
  const read = events.findOne.bind(events);
  t.mock.method(events, "findOne", async (...args: Parameters<typeof read>) => {
    const snapshot = await read(...args);
    await events.updateOne({ id }, { $inc: { availableSeats: -10 } });
    return snapshot;
  }, { times: 1 });

  await patch({ totalSeats: 65 }).expect(409);
  const stored = await events.findOne({ id });
  assert.equal(stored?.totalSeats, 100);
  assert.equal(stored?.availableSeats, 30);
});
