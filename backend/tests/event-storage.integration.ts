
import assert from "node:assert/strict";


import mongoose from "mongoose";
import { randomUUID } from "node:crypto";

import {reserveSeats} from "../src/repositories/event-store.js";

import { saveEvent, findEventById } from "../src/repositories/event-store.js";

import { test, before, after, beforeEach, afterEach } from "node:test";


export let events: mongoose.Collection;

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
after(async () => {
  await mongoose.disconnect();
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


test("reduces available seats after a booking", async () => {
    await events.insertOne(event);
   const updatedEvent  = await reserveSeats(event.id, 2);

    const response = await events.findOne({id : event.id});
    assert.ok(updatedEvent);
    assert.equal(updatedEvent.id, event.id);
    assert.equal(updatedEvent.availableSeats, 3);
});


test("prevents booking more tickets than available", async () => {
    await events.insertOne(event);
    const updatedEvent  = await reserveSeats(event.id, 8);

    const response = await events.findOne({ id: event.id });
    assert.ok(response , "The requested event exists");
    assert.equal(updatedEvent, null);
    assert.equal(response.availableSeats, 5);
});
