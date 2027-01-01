import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import request from "supertest";
import app from "../src/app.js";
import { loginForBooking, removeBookingUser } from "./helpers/booking-auth.ts";

const path = "/api/bookings/me";
let auth: Awaited<ReturnType<typeof loginForBooking>>;
let bookings: mongoose.Collection;

before(async () => {
  await mongoose.connect(process.env.MONGODB_URI!, { dbName: "event_ticket_booking_test" });
  bookings = mongoose.connection.collection("bookings");
  auth = await loginForBooking();
});

after(async () => {
  try {
    if (mongoose.connection.readyState === 1) await removeBookingUser();
  } finally {
    await mongoose.disconnect();
  }
});

function history() {
  return request(app).get(path).set("Authorization", auth.authorization);
}

function booking(userId: string, date: string) {
  return {
    id: randomUUID(), userId, eventId: randomUUID(), tickets: 2,
    unitPrice: 50000, totalPrice: 100000, status: "confirmed", bookedAt: new Date(date)
  };
}

test("booking history requires authentication", async () => {
  await request(app).get(path).expect(401);
});

test("booking history rejects an invalid token", async () => {
  await request(app).get(path).set("Authorization", "Bearer invalid").expect(401);
});

test("booking history returns an empty array for a new user", async () => {
  const response = await history().expect(200);
  assert.deepEqual(response.body, []);
});

test("booking history ignores a supplied user ID and only returns the caller's bookings", async (t) => {
  const own = booking(auth.id, "2026-01-01");
  const other = booking(randomUUID(), "2026-01-02");
  t.after(async () => {
    await bookings.deleteMany({ id: { $in: [own.id, other.id] } });
  });
  await bookings.insertMany([own, other]);

  const response = await history().query({ userId: other.userId }).expect(200);
  assert.deepEqual(response.body, [{
    id: own.id, eventId: own.eventId, tickets: 2, unitPrice: 50000,
    totalPrice: 100000, status: "confirmed", bookedAt: own.bookedAt.toISOString()
  }]);
});

test("booking history lists all statuses newest first", async (t) => {
  const older = booking(auth.id, "2026-01-01");
  const newer = { ...booking(auth.id, "2026-01-02"), status: "cancelled" };
  t.after(async () => {
    await bookings.deleteMany({ id: { $in: [older.id, newer.id] } });
  });
  await bookings.insertMany([older, newer]);

  const response = await history().expect(200);
  assert.deepEqual(response.body.map((item: { id: string }) => item.id), [newer.id, older.id]);
});