
import assert from "node:assert/strict";


import mongoose from "mongoose";
import { randomUUID } from "node:crypto";

import { saveEvent, findEventById } from "../src/event-store.js";

import { test, before, after, beforeEach, afterEach } from "node:test";


let events: mongoose.Collection;

let event: {
  id: string;
  availableSeats: number;
};

before(async () => {
  await mongoose.connect(process.env.MONGODB_URI!, {
    dbName: "event_ticket_booking_test",
  });

  events = mongoose.connection.collection("events");
});

beforeEach(() => {
  event = {
    id: randomUUID(),
    availableSeats: 5
  };
});

afterEach(async () => {
  await events.deleteOne({ id: event.id });
});

test("stores an event with its available seats", async()=>{
//    t.after(async () => {
//   try {
//     await events.deleteOne({ id: event.id });
//   } finally {
//     await mongoose.disconnect();
//   }
//     });
    await saveEvent(event);

    const stored = await events.findOne({ id: event.id });
    assert.ok(stored, "Expected to find the saved event");
    assert.equal(stored.availableSeats, 5);
    });


test("retrieves an event by its ID", async () => {
//    t.after(async () => {
//   try {
//     await events.deleteOne({ id: event.id });
//   } finally {
//     await mongoose.disconnect();
//   }
//     });

    await events.insertOne(event);
    const result = await findEventById(event.id);

    assert.ok(result,"returned event exists");
    assert.equal( result.id , event.id );
    assert.equal( result.availableSeats , 5 );
});
