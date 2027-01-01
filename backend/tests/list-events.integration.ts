import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import request from "supertest";
import app from "../src/app.js";

const path = "/api/events";
let events: mongoose.Collection;

before(async () => {
  // The other integration suites create events in parallel. Isolate global counts.
  await mongoose.connect(process.env.MONGODB_URI!, {
    dbName: "event_listing_test_" + randomUUID()
  });
  events = mongoose.connection.collection("events");
});

after(async () => {
  try {
    if (events) await events.drop();
  } finally {
    await mongoose.disconnect();
  }
});

function event(id: string, minutes: number) {
  return {
    id, name: "Concert " + id, startsAt: new Date(Date.now() + minutes * 60000),
    totalSeats: 50, availableSeats: 12, ticketPrice: 50000
  };
}

test("public listing returns empty results when no events are upcoming", async (t) => {
  await events.insertOne(event("past", -10));
  t.after(async () => { await events.deleteOne({ id: "past" }); });
  const response = await request(app).get(path).expect(200);
  assert.deepEqual(response.body, {
    events: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 }
  });
});

test("anonymous visitors see upcoming public fields in start order including sold-out events", async (t) => {
  const first = { ...event("first", 10), availableSeats: 0 };
  const last = event("last", 20);
  const fixtures = [last, event("started", 0), event("old", -60), first];
  t.after(async () => { await events.deleteMany({ id: { $in: fixtures.map(e => e.id) } }); });
  await events.insertMany(fixtures.map(e => ({ ...e, internalNote: "private" })));
  const response = await request(app).get(path).expect(200);
  assert.deepEqual(response.body.events, [first, last].map(e => ({
    ...e, startsAt: e.startsAt.toISOString()
  })));
  assert.deepEqual(response.body.pagination, { page: 1, limit: 10, total: 2, totalPages: 1 });
});

test("equal start times use event ID order across default, partial and out-of-range pages", async (t) => {
  const base = event("base", 30);
  const ids = Array.from({ length: 11 }, (_, index) => String(index).padStart(2, "0"));
  t.after(async () => { await events.deleteMany({ id: { $in: ids } }); });
  await events.insertMany(ids.map(id => ({ ...base, id })).reverse());
  for (const [query, page, limit, expected] of [
    ["", 1, 10, ids.slice(0, 10)],
    ["?page=2", 2, 10, ids.slice(10)],
    ["?limit=3", 1, 3, ids.slice(0, 3)],
    ["?page=2&limit=3", 2, 3, ids.slice(3, 6)],
    ["?page=5&limit=3", 5, 3, []],
    ["?limit=100", 1, 100, ids]
  ] as const) {
    const { body } = await request(app).get(path + query).expect(200);
    assert.deepEqual(body.events.map((e: { id: string }) => e.id), expected);
    assert.deepEqual(body.pagination, { page, limit, total: 11, totalPages: Math.ceil(11 / limit) });
  }
});

for (const query of [
  "page=0", "page=-1", "page=1.5", "page=abc", "page=1&page=2",
  "page=9007199254740991", "limit=", "limit=0", "limit=101", "limit=2x", "limit=2&limit=3"
]) {
  test("event listing rejects " + query, async () => {
    await request(app).get(path + "?" + query).expect(400);
  });
}