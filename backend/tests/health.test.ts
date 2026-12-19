import { test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";

test("GET /api/health returns OK", async () => {
  const path: string = "/api/health";
const response = await request(app).get(path);

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, { status: "OK" });
});