import { test, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { saveBooking } from "../src/repositories/booking-store.js";




interface Booking {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  unitPrice: number;
  totalPrice: number;
  status: "confirmed" | "cancelled";
  bookedAt: Date;
}
let booking: Booking;
let bookings: mongoose.Collection;

before(async () => {
  await mongoose.connect(process.env.MONGODB_URI!, {
    dbName: "event_ticket_booking_test",
  });

  bookings = mongoose.connection.collection("bookings");
});
beforeEach(() => {
  booking = {
    id: randomUUID(),
    userId: randomUUID(),
    eventId: randomUUID(),
    tickets: 2,
    unitPrice: 50000,
    totalPrice: 100000,
    status: "confirmed",
    bookedAt: new Date()
  };
});
afterEach(async () => {
  await bookings.deleteOne({ id: booking.id });
});
after(async () => {
  await mongoose.disconnect();
});


test("stores a confirmed booking in MongoDB", async () => {
    await saveBooking(booking);
    const stored = await bookings.findOne({
        id: booking.id
    });
    assert.ok(stored, "Expected to find the saved booking");
    assert.equal(stored.id ,booking.id);
});
