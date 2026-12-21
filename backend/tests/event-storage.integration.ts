import { test } from "node:test";
import assert from "node:assert/strict";


import mongoose from "mongoose";
import { randomUUID } from "node:crypto";

import { saveEvent } from "../src/event-store.js";


test("stores an event with its available seats", async(t)=>{
    await mongoose.connect(process.env.MONGODB_URI!, {
    dbName: "event_ticket_booking_test",
    });

    const event = { id: randomUUID(), availableSeats: 5 };
    const events = mongoose.connection.collection("events");


   t.after(async () => {
  try {
    await events.deleteOne({ id: event.id });
  } finally {
    await mongoose.disconnect();
  }
    });
    await saveEvent(event);

    const stored = await events.findOne({ id: event.id });
    assert.ok(stored, "Expected to find the saved event");
    assert.equal(stored.availableSeats, 5);
    });
