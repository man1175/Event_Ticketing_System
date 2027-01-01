import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import request from "supertest";
import app from "../src/app.js";
import { loginForBooking, removeBookingUser } from "./helpers/booking-auth.ts";

let events: mongoose.Collection;

before(async () => {
  await mongoose.connect(process.env.MONGODB_URI!, { dbName: "event_ticket_booking_test" });
  events = mongoose.connection.collection("events");
});

after(async () => {
  await mongoose.disconnect();
});

function details(id: string) {
  return request(app).get(`/api/events/${id}`);
}

test("unknown event ID returns a JSON 404", async () => {
  const response = await details(randomUUID()).expect(404);
  assert.deepEqual(response.body, { message: "Event not found" });
});

for (const [scenario, availableSeats, hasStarted, isSoldOut, canBook] of [
  ["upcoming with seats", 4, false, false, true],
  ["upcoming and sold out", 0, false, true, false],
  ["started with seats remaining", 4, true, false, false],
  ["started and sold out", 0, true, true, false]
] as const) {
  test(`public event details: ${scenario}`, async (t) => {
    const event = {
      id: randomUUID(), name: "City Concert", ticketPrice: 50000, totalSeats: 10,
      availableSeats, startsAt: new Date(Date.now() + (hasStarted ? -3600000 : 3600000))
    };
    t.after(async () => { await events.deleteOne({ id: event.id }); });
    await events.insertOne({ ...event, internalNote: "private" });

    const response = await details(event.id).expect(200);
    assert.deepEqual(response.body, {
      ...event, startsAt: event.startsAt.toISOString(), hasStarted, isSoldOut, canBook
    });
  });
}

test("public event details follow last-seat booking and cancellation", async (t) => {
  const id = randomUUID();
  const bookings = mongoose.connection.collection("bookings");
  t.after(async () => {
    await bookings.deleteMany({ eventId: id });
    await events.deleteOne({ id });
    await removeBookingUser();
  });
  const auth = await loginForBooking();
  await events.insertOne({
    id, name: "Last seat", totalSeats: 1, availableSeats: 1,
    ticketPrice: 50000, startsAt: new Date(Date.now() + 3600000)
  });

  await request(app).post(`/api/events/${id}/book`)
    .set("Authorization", auth.authorization).send({ tickets: 1 }).expect(201);
  const sold = await details(id).expect(200);
  assert.equal(sold.body.availableSeats, 0);
  assert.equal(sold.body.isSoldOut, true);
  assert.equal(sold.body.canBook, false);

  const booking = await bookings.findOne({ eventId: id });
  assert.ok(booking);
  await request(app).patch(`/api/bookings/${booking.id}/cancel`)
    .set("Authorization", auth.authorization).expect(200);
  const reopened = await details(id).expect(200);
  assert.equal(reopened.body.availableSeats, 1);
  assert.equal(reopened.body.isSoldOut, false);
  assert.equal(reopened.body.canBook, true);
});