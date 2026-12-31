import { test, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";

import mongoose from "mongoose";
import { randomUUID } from "node:crypto";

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

  events = mongoose.connection.collection("events");
});

after(async () => {
  await mongoose.disconnect();
});

test("rejects a booking request for zero tickets", async () => {

    const response = await request(app)
    .post("/api/events/event-1/book")
    .send({ tickets: 0 });

    assert.equal(response.status, 400);
});

test("returns 404 when the event does not exist", async () => {

    const response = await request(app)
    .post("/api/events/unknown-event/book")
    .send({ tickets: 2 });

    assert.equal(response.status, 404);
});

test("rejects the api request : booking of more seats than available",async ()=>{

    const response = await request(app)
    .post("/api/events/event-1/book")
    .send({ tickets: 10 });

    assert.equal(response.status, 409);

});

test("reject API request : reject request after event starts" , async ()=>{
    const response = await request(app)
    .post("/api/events/event-1/book")
    .send({tickets : 2});
    
    assert.equal(response.status, 409);
    assert.equal(response.body.message, "Event has already started");
});

test("book 2 tickets for an upcoming event", async()=>{
    const response = await request(app)
    .post("/api/events/future-event/book")
    .send({tickets : 2});
    
    assert.equal(response.status, 201);
    assert.equal(response.body.remainingSeats, 3);
});

test("uses the updated seat count for the next booking", async ()=>{
    const response1 = await request(app)
    .post("/api/events/repeat-booking-event/book")
    .send({tickets : 5});

    assert.equal(response1.status, 201);

    const response2 = await request(app)
    .post("/api/events/repeat-booking-event/book")
    .send({tickets : 11});

    assert.equal(response2.status, 409);
})