import { SignJWT } from "jose";
import { loginForBooking, removeBookingUser, signingKey } from "./helpers/booking-auth.ts";
import { test, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";

import mongoose from "mongoose";


let auth: Awaited<ReturnType<typeof loginForBooking>>;
let events: mongoose.Collection;
let bookings: mongoose.Collection;

const sampleEvents = [
  { id: "event-1", 
    availableSeats: 5, 
    ticketPrice: 50000,
    startsAt: new Date("2020-01-01T10:00:00Z")},
  {
  id: "future-event",
  availableSeats: 5,
  ticketPrice: 50000,
  startsAt: new Date("2099-06-01T10:00:00Z"),
  },
  {
  id: "repeat-booking-event",
  availableSeats: 15,
  ticketPrice: 50000,
  startsAt: new Date("2099-06-01T10:00:00Z"),
  }
];

beforeEach(async () => {
  await events.insertMany(
    sampleEvents.map(event => ({ ...event }))
  );
});

afterEach(async () => {
  await events.deleteMany({
    id: { $in: sampleEvents.map(event => event.id) }
  });
  await bookings.deleteMany({
  eventId: { $in: sampleEvents.map(event => event.id) }
});
});

before(async () => {
  bookings = mongoose.connection.collection("bookings");
  await mongoose.connect(process.env.MONGODB_URI!, {
    dbName: "event_ticket_booking_test",
  });

  auth = await loginForBooking();
  events = mongoose.connection.collection("events");
});

after(async () => {
  try {
    await removeBookingUser();
  } finally {
    await mongoose.disconnect();
  }
});

test("rejects a booking request for zero tickets", async () => {

    const response = await request(app)
    .post("/api/events/event-1/book")
    .set("Authorization", auth.authorization)
    .send({ tickets: 0 });

    assert.equal(response.status, 400);
});

test("returns 404 when the event does not exist", async () => {

    const response = await request(app)
    .post("/api/events/unknown-event/book")
    .set("Authorization", auth.authorization)
    .send({ tickets: 2 });

    assert.equal(response.status, 404);
});

test("rejects the api request : booking of more seats than available",async ()=>{

    const response = await request(app)
    .post("/api/events/event-1/book")
    .set("Authorization", auth.authorization)
    .send({ tickets: 10 });

    assert.equal(response.status, 409);

});

test("reject API request : reject request after event starts" , async ()=>{
    const response = await request(app)
    .post("/api/events/event-1/book")
    .set("Authorization", auth.authorization)
    .send({tickets : 2});
    
    assert.equal(response.status, 409);
    assert.equal(response.body.message, "Event has already started");
});

test("book 2 tickets for an upcoming event", async()=>{
    const response = await request(app)
    .post("/api/events/future-event/book")
    .set("Authorization", auth.authorization)
    .send({tickets : 2});
    
    assert.equal(response.status, 201);
    assert.equal(response.body.remainingSeats, 3);
});

test("uses the updated seat count for the next booking", async ()=>{
    const response1 = await request(app)
    .post("/api/events/repeat-booking-event/book")
    .set("Authorization", auth.authorization)
    .send({tickets : 5});

    assert.equal(response1.status, 201);

    const response2 = await request(app)
    .post("/api/events/repeat-booking-event/book")
    .set("Authorization", auth.authorization)
    .send({tickets : 11});

    assert.equal(response2.status, 409);
})
for (const scenario of ["missing", "malformed", "expired", "wrong key", "missing subject", "missing expiry"]) {
  test(`booking rejects a token that is ${scenario} without reserving seats`, async () => {
    const booking = request(app).post("/api/events/future-event/book");
    if (scenario === "malformed") {
      booking.set("Authorization", "Bearer invalid");
    } else if (scenario !== "missing") {
      const jwt = new SignJWT().setProtectedHeader({ alg: "HS256", typ: "JWT" }).setIssuedAt();
      if (scenario !== "missing subject") jwt.setSubject(auth.id);
      if (scenario !== "missing expiry") jwt.setExpirationTime(scenario === "expired" ? 1 : "15m");
      const key = scenario === "wrong key" ? new Uint8Array(32) : signingKey;
      booking.set("Authorization", `Bearer ${await jwt.sign(key)}`);
    }

    const response = await booking.send({ tickets: 2 });
    assert.equal(response.status, 401);
    assert.equal(response.headers["www-authenticate"], "Bearer");
    const event = await events.findOne({ id: "future-event" });
    assert.equal(event?.availableSeats, 5);
    assert.equal(await bookings.countDocuments({ eventId: "future-event" }), 0);
  });
}
