import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";



import { randomUUID } from "node:crypto";

import app from "../src/app.js";
import mongoose from "mongoose";



// Start of Code

let events: mongoose.Collection;
before(async () => {
  await mongoose.connect(process.env.MONGODB_URI!, {
    dbName: "event_ticket_booking_test",
  });

  events = mongoose.connection.collection("events");
});

after(async () => {
  await mongoose.disconnect();
});




test("books tickets for an event stored in MongoDB", async (t) => {

    const event = {
    id: randomUUID(),
    availableSeats: 5,
     startsAt: new Date("2099-06-01T10:00:00Z")
    };

    t.after(async () => {
    await events.deleteOne({ id: event.id });
    });

    await events.insertOne(event);

    const response = await request(app)
  .post(`/api/events/${event.id}/book`)
  .send({ tickets: 2 });

    assert.equal(response.status, 201);
    assert.equal(response.body.remainingSeats, 3);

    const updatedEvent = await events.findOne({
    id: event.id
    });
});