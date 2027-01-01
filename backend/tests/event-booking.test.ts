import { test } from "node:test";
import assert from "node:assert/strict";
import { hasEventStarted } from "../src/services/event-booking.js";

const startsAt = new Date("2030-06-01T10:00:00Z");

test("returns false before the event starts", () => {
  const now = new Date("2030-06-01T09:59:59Z");
  assert.equal(hasEventStarted(startsAt, now), false);
});

test("returns true at the exact event start time", () => {
  const now = new Date("2030-06-01T10:00:00Z");
  assert.equal(hasEventStarted(startsAt, now), true);
});

test("returns true after the event starts", () => {
  const now = new Date("2030-06-01T10:00:01Z");
  assert.equal(hasEventStarted(startsAt, now), true);
});
