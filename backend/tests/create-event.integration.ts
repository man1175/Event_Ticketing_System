import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import request from "supertest";
import app from "../src/app.js";
import { loginForBooking, removeBookingUser } from "./helpers/booking-auth.ts";

let auth: Awaited<ReturnType<typeof loginForBooking>>;
const name = `Concert ${randomUUID()}`;
const event = {
  name, totalSeats: 5, ticketPrice: 50000,
  startsAt: new Date(Date.now() + 86400000).toISOString()
};

before(async () => {
  await mongoose.connect(process.env.MONGODB_URI!, { dbName: "event_ticket_booking_test" });
  auth = await loginForBooking();
  await setRole("admin");
});

async function setRole(role: "user" | "admin") {
  await mongoose.connection.collection("users").updateOne({ id: auth.id }, { $set: { role } });
}

after(async () => {
  try {
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.collection("events").deleteMany({ name });
      await removeBookingUser();
    }
  } finally {
    await mongoose.disconnect();
  }
});

function create(body: object) {
  return request(app).post("/api/events").set("Authorization", auth.authorization).send(body);
}

test("event creation requires authentication", async () => {
  await request(app).post("/api/events").send(event).expect(401);
});

test("ordinary users cannot create events", async (t) => {
  t.after(() => setRole("admin"));
  await setRole("user");
  await create({ ...event, role: "admin" }).expect(403);
});

for (const [scenario, changes] of [
  ["missing name", { name: undefined }],
  ["blank name", { name: "  " }],
  ["non-string name", { name: 123 }],
  ["missing price", { ticketPrice: undefined }],
  ["zero price", { ticketPrice: 0 }],
  ["negative price", { ticketPrice: -1 }],
  ["fractional price", { ticketPrice: 1.5 }],
  ["string price", { ticketPrice: "100" }],
  ["missing capacity", { totalSeats: undefined }],
  ["zero capacity", { totalSeats: 0 }],
  ["negative capacity", { totalSeats: -3 }],
  ["fractional capacity", { totalSeats: 2.5 }],
  ["unsafe total price", { totalSeats: Number.MAX_SAFE_INTEGER }],
  ["missing start", { startsAt: undefined }],
  ["invalid start", { startsAt: "not-a-date" }],
  ["impossible date", { startsAt: "2099-02-30T12:00:00Z" }],
  ["missing timezone", { startsAt: "2099-01-01T10:00:00" }],
  ["past start", { startsAt: "2000-01-01T00:00:00Z" }]
] as const) {
  test(`event creation rejects ${scenario}`, async () => {
    await create({ ...event, ...changes }).expect(400);
  });
}

test("admin creates a bookable event with server-controlled ID and availability", async (t) => {
  const response = await create({ ...event, name: ` ${name} `, id: "fake", availableSeats: 99 })
    .expect(201);
  const { id } = response.body;
  assert.ok(typeof id === "string" && id.length > 0);
  assert.notEqual(id, "fake");
  t.after(async () => {
    await mongoose.connection.collection("bookings").deleteMany({ eventId: id });
    await mongoose.connection.collection("events").deleteOne({ id });
  });
  assert.deepEqual(response.body, { ...event, id, availableSeats: 5 });
  const stored = await mongoose.connection.collection("events").findOne({ id });
  assert.ok(stored);
  assert.deepEqual(stored.startsAt, new Date(event.startsAt));
  assert.equal(stored.totalSeats, 5);
  assert.equal(stored.ticketPrice, 50000);
  assert.equal(stored.availableSeats, 5);

  t.after(() => setRole("admin"));
  await setRole("user");
  const booking = await request(app).post(`/api/events/${id}/book`)
    .set("Authorization", auth.authorization).send({ tickets: 2 }).expect(201);
  assert.equal(booking.body.remainingSeats, 3);
});