import { test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";


test("rejects a booking request for zero tickets", async () => {

    const response = await request(app)
    .post("/api/events/event-1/book")
    .send({ tickets: 0 });

    assert.equal(response.status, 400);
});