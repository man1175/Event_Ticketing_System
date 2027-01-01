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
for (const [query, expected] of [
  [{ search: "  MuSiC  " }, ["a", "c", "d", "e"]],
  [{ search: "C++" }, ["b"]],
  [{ search: ".*" }, []],
  [{ minPrice: 30000 }, ["c", "d", "e"]],
  [{ maxPrice: 20000 }, ["a", "b"]],
  [{ minPrice: 30000, maxPrice: 30000 }, ["c", "d"]],
  [{ availableOnly: true }, ["a", "b", "d", "e"]],
  [{ availableOnly: false, minPrice: 0 }, ["a", "b", "c", "d", "e"]],
  [{ search: "music", minPrice: 20000, maxPrice: 30000, availableOnly: true }, ["d"]]
] as const) {
  test("public event filters " + JSON.stringify(query), async (t) => {
    const fixtures = [
      { ...event("past", -30), name: "Music", ticketPrice: 30000 },
      { ...event("a", 10), name: "Live music", ticketPrice: 10000 },
      { ...event("b", 20), name: "C++ Workshop", ticketPrice: 20000 },
      { ...event("c", 30), name: "Music night", ticketPrice: 30000, availableSeats: 0 },
      { ...event("d", 40), name: "Classical MUSIC", ticketPrice: 30000 },
      { ...event("e", 50), name: "Music festival", ticketPrice: 40000 }
    ];
    t.after(async () => { await events.deleteMany({ id: { $in: fixtures.map(e => e.id) } }); });
    await events.insertMany(fixtures);
    const { body } = await request(app).get(path).query(query).expect(200);
    assert.deepEqual(body.events.map((e: { id: string }) => e.id), expected);
    assert.equal(body.pagination.total, expected.length);
  });
}

test("filtering happens before page selection and counting", async (t) => {
  const fixtures = [event("a", 10), event("b", 20), event("c", 30), event("d", 40)];
  fixtures[0].availableSeats = 0;
  t.after(async () => { await events.deleteMany({ id: { $in: fixtures.map(e => e.id) } }); });
  await events.insertMany(fixtures);
  const { body } = await request(app).get(path + "?availableOnly=true&page=2&limit=2").expect(200);
  assert.deepEqual(body.events.map((e: { id: string }) => e.id), ["d"]);
  assert.deepEqual(body.pagination, { page: 2, limit: 2, total: 3, totalPages: 2 });
});

for (const query of [
  "search=%20", "search=a&search=b", "search=%00", "search=" + "x".repeat(101),
  "minPrice=-1", "maxPrice=1.5", "minPrice=", "maxPrice=0abc", "minPrice=2&maxPrice=1",
  "maxPrice=9007199254740992", "minPrice=1&minPrice=2", "availableOnly=yes",
  "availableOnly=true&availableOnly=false"
]) {
  test("event listing rejects invalid filter " + query, async () => {
    await request(app).get(path + "?" + query).expect(400);
  });
}
