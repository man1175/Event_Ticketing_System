import { randomBytes, randomUUID } from "node:crypto";
import request from "supertest";
import mongoose from "mongoose";
import app from "../../src/app.js";

export const signingKey = randomBytes(32);
const email = `${randomUUID()}@example.com`;

export async function loginForBooking() {
  process.env.JWT_SECRET = signingKey.toString("hex");
  const credentials = { email, password: "BookingTest123" };
  const registered = await request(app).post("/api/auth/register")
    .send({ name: "Booking Tester", ...credentials }).expect(201);
  const login = await request(app).post("/api/auth/login").send(credentials).expect(200);
  return { id: registered.body.id as string, authorization: `Bearer ${login.body.token}` };
}

export async function removeBookingUser() {
  await mongoose.connection.collection("users").deleteOne({ email });
}