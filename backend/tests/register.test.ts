import { test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";

test("rejects registration with an invalid email", async () => {
  const response = await request(app)
    .post("/api/auth/register")
    .send({
      name: "Man Patel",
      email: "invalid",
      password: "Hello123"
    });

  assert.equal(response.status, 400);
});
test("rejects registration with a password shorter than 8 characters", async () => {
  const response = await request(app)
    .post("/api/auth/register")
    .send({
      name: "Man Patel",
      email: "man@example.com",
      password: "abc"
    });

  assert.equal(response.status, 400);
});

for (const [scenario, fields] of [
  ["a missing name", {}],
  ["an empty name", { name: "" }],
  ["a whitespace-only name", { name: "   " }],
  ["a non-string name", { name: 123 }]
] as const) {
  test(`rejects registration with ${scenario}`, async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .send({
        ...fields,
        email: "man@example.com",
        password: "Hello123"
      });

    assert.equal(response.status, 400);
    assert.equal(response.body.message, "Invalid name");
  });
}
