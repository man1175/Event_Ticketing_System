import { loginForBooking, removeBookingUser } from "./helpers/booking-auth.ts";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";



import { randomUUID } from "node:crypto";

import app from "../src/app.js";
import mongoose from "mongoose";



// Start of Code

let auth: Awaited<ReturnType<typeof loginForBooking>>;
let events: mongoose.Collection;
let bookings: mongoose.Collection;

before(async () => {
  await mongoose.connect(process.env.MONGODB_URI!, {
    dbName: "event_ticket_booking_test",
  });

  auth = await loginForBooking();
  events = mongoose.connection.collection("events");
  bookings = mongoose.connection.collection("bookings");
});

after(async () => {
  try {
    await removeBookingUser();
  } finally {
    await mongoose.disconnect();
  }
});

 

//// test-1
test("books tickets for an event stored in MongoDB", async (t) => {

    const event = {
    id: randomUUID(),
    availableSeats: 5,
    ticketPrice: 50000,
     startsAt: new Date("2099-06-01T10:00:00Z")
    };

   t.after(async () => {
  try {
    await bookings.deleteMany({ eventId: event.id });
  } finally {
    await events.deleteOne({ id: event.id });
  }
});
    await events.insertOne(event);

    const response = await request(app)
  .post(`/api/events/${event.id}/book`)
  .set("Authorization", auth.authorization)
  .send({ tickets: 2 });

    assert.equal(response.status, 201);
    assert.equal(response.body.remainingSeats, 3);

    const updatedEvent = await events.findOne({
    id: event.id
    });
    assert.ok(updatedEvent);
  assert.equal(updatedEvent.availableSeats, 3);
});


/// test-2
test("creates a booking record after a successful API request", async (t) => {
  const event = {
    id: randomUUID(),
    availableSeats: 5,
    ticketPrice: 50000,
    startsAt: new Date("2099-06-01T10:00:00Z")
  };
  t.after(async () => {
    try {
      await bookings.deleteMany({ eventId: event.id });
    } finally {
      await events.deleteOne({ id: event.id });
    }
  });
  await events.insertOne(event);

  const response = await request(app)
    .post(`/api/events/${event.id}/book`)
    .set("Authorization", auth.authorization)
    .send({ tickets: 2, userId: "someone-else" });

    assert.equal(response.status, 201);

    const storedBooking = await bookings.findOne({
    eventId: event.id
  });
  assert.ok(storedBooking, "Expected a booking record in MongoDB");
  assert.equal(storedBooking.eventId , event.id );
  assert.equal(storedBooking.userId, auth.id);
  assert.equal(storedBooking.tickets, 2);
  assert.equal(storedBooking.unitPrice, 50000);
  assert.equal(storedBooking.totalPrice, 100000);
  assert.equal(storedBooking.status, "confirmed");
});


///test-3
test("rolls back seat deduction when booking creation fails", async (t) => {
    const event = {
    id: randomUUID(),
    availableSeats: 5,
    ticketPrice: 50000,
    startsAt: new Date("2099-06-01T10:00:00Z")
    };  
    t.after(async () => {
    try {
      await bookings.deleteMany({ eventId: event.id });
    } finally {
      await events.deleteOne({ id: event.id });
    }
    });

    await events.insertOne(event);

    t.mock.method(bookings, "insertOne", async () => {
       throw new Error("Simulated booking insertion failure");
    });

    const response = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", auth.authorization)
      .send({ tickets: 2 });

      assert.equal(response.status, 500);
      const updatedEvent = await events.findOne({
          id: event.id
      });

      assert.ok(updatedEvent);

    assert.equal(updatedEvent.availableSeats, 5);

    const storedBooking = await bookings.findOne({
     eventId: event.id
    });

    assert.equal(storedBooking, null);
});
test("prevents overbooking during simultaneous booking requests", async (t) => {
  const event = {
    id: randomUUID(),
    availableSeats: 5,
    ticketPrice: 50000,
    startsAt: new Date("2099-06-01T10:00:00Z")
  };

  t.after(async () => {
    try {
      await bookings.deleteMany({ eventId: event.id });
    } finally {
      await events.deleteOne({ id: event.id });
    }
  });

  await events.insertOne(event);

  const bookFourTickets = () => request(app)
    .post(`/api/events/${event.id}/book`)
    .set("Authorization", auth.authorization)
    .send({ tickets: 4 });

  const responses = await Promise.all([bookFourTickets(), bookFourTickets()]);
  const statuses = responses.map(response => response.status).sort();
  assert.deepEqual(statuses, [201, 409]);

  const updatedEvent = await events.findOne({ id: event.id });
  assert.ok(updatedEvent);
  assert.equal(updatedEvent.availableSeats, 1);

  const bookingCount = await bookings.countDocuments({ eventId: event.id });
  assert.equal(bookingCount, 1);
});
