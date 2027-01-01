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
let eventId: string;
let bookingId: string;

before(async () => {
  await mongoose.connect(process.env.MONGODB_URI!, { dbName: "event_ticket_booking_test" });
  events = mongoose.connection.collection("events");
  bookings = mongoose.connection.collection("bookings");
  auth = await loginForBooking();
});

beforeEach(async () => {
  eventId = randomUUID();
  bookingId = randomUUID();
  await events.insertOne({
    id: eventId, availableSeats: 3, ticketPrice: 50000, startsAt: new Date(Date.now() + 3600000)
  });
  await bookings.insertOne({
    id: bookingId, userId: auth.id, eventId, tickets: 2, unitPrice: 50000,
    totalPrice: 100000, status: "confirmed", bookedAt: new Date()
  });
});

afterEach(async () => {
  try {
    await bookings.deleteOne({ id: bookingId });
  } finally {
    await events.deleteOne({ id: eventId });
  }
});

after(async () => {
  try {
    if (mongoose.connection.readyState === 1) await removeBookingUser();
  } finally {
    await mongoose.disconnect();
  }
});

function cancel(id = bookingId) {
  return request(app).patch(`/api/bookings/${id}/cancel`).set("Authorization", auth.authorization);
}

async function checkState(status: string, seats: number) {
  const booking = await bookings.findOne({ id: bookingId });
  const event = await events.findOne({ id: eventId });
  assert.equal(booking?.status, status);
  assert.equal(event?.availableSeats, seats);
}

test("cancellation requires authentication", async () => {
  await request(app).patch(`/api/bookings/${bookingId}/cancel`).expect(401);
  await checkState("confirmed", 3);
});

test("cancellation returns 404 for a missing booking", async () => {
  const response = await cancel(randomUUID()).expect(404);
  assert.deepEqual(response.body, { message: "Booking not found" });
  await checkState("confirmed", 3);
});

test("cancellation refuses another user's booking even with a supplied owner ID", async () => {
  const owner = randomUUID();
  await bookings.updateOne({ id: bookingId }, { $set: { userId: owner } });
  const response = await cancel().send({ userId: owner }).expect(404);
  assert.deepEqual(response.body, { message: "Booking not found" });
  await checkState("confirmed", 3);
});

test("cancellation restores the stored ticket count and keeps the history record", async () => {
  const response = await cancel().send({ tickets: 99, eventId: randomUUID() }).expect(200);
  assert.deepEqual(response.body, { id: bookingId, status: "cancelled" });
  await checkState("cancelled", 5);
  const history = await request(app).get("/api/bookings/me").set("Authorization", auth.authorization);
  assert.equal(history.body.find((item: { id: string }) => item.id === bookingId)?.status, "cancelled");
});

test("cancellation refuses a second attempt without adding seats again", async () => {
  await cancel().expect(200);
  await cancel().expect(409);
  await checkState("cancelled", 5);
});

test("cancellation closes when the event starts", async () => {
  await events.updateOne({ id: eventId }, { $set: { startsAt: new Date() } });
  await cancel().expect(409);
  await checkState("confirmed", 3);
});

test("cancellation leaves the booking confirmed if its event is missing", async () => {
  await events.deleteOne({ id: eventId });
  await cancel().expect(409);
  assert.equal((await bookings.findOne({ id: bookingId }))?.status, "confirmed");
});

test("cancellation rolls back seat restoration if the booking update fails", async (t) => {
  t.mock.method(bookings, "updateOne", async () => {
    throw new Error("Simulated cancellation write failure");
  });
  await cancel().expect(500);
  await checkState("confirmed", 3);
});

test("concurrent cancellations restore seats exactly once", async () => {
  const results = await Promise.all([cancel(), cancel()]);
  assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
  await checkState("cancelled", 5);
});