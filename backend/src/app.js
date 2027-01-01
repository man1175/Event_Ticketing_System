import { getSigningKey, requireAuth, requireRole } from "./middleware/auth.js";
import mongoose from "mongoose";
import express from "express";
import { SignJWT } from "jose";
import { isValidTicketQuantity, canBookTickets } from "./validators/ticket-quantity.js";

import { validateEvent, validateEventFilters, validateEventPatch } from "./validators/event-validation.js";
import { countVisibleEvents, softDeleteEvent, findEventById, listUpcomingEvents, reserveSeats, saveEvent, updateEventIfUnchanged } from "./repositories/event-store.js";

import { randomUUID } from "node:crypto";
import { calculateBookingPrice } from "./services/booking-price.js";
import { cancelBooking, findBookingsByUserId, saveBooking } from "./repositories/booking-store.js";
import { hasEventStarted } from "./services/event-booking.js";

import { isValidEmail, isValidPassword } from "./validators/user-validation.js";

import { findUserByEmail, saveUser } from "./repositories/user-store.js";

import { hashPassword, verifyPassword } from "./services/password.js";

const app = express();

app.use(express.json());


app.get("/api/health", (req, res) => {
  res.status(200).json({ status: "OK" });
});



const bookingAccess = [requireAuth, requireRole("user", "admin")];

app.get("/api/admin/stats", requireAuth, requireRole("admin"), async (req, res) => {
  const [events, bookings] = await Promise.all([
    countVisibleEvents(),
    mongoose.connection.collection("bookings").countDocuments({})
  ]);
  return res.set("Cache-Control", "no-store").json({ events, bookings });
});

app.get("/api/bookings/me", ...bookingAccess, async (req, res) => {
  const bookings = await findBookingsByUserId(req.userId);
  return res.set("Cache-Control", "no-store").status(200).json(bookings);
});

app.patch("/api/bookings/:id/cancel", ...bookingAccess, async (req, res) => {
  const result = await cancelBooking(req.params.id, req.userId);
  if (result === "not_found") {
    return res.status(404).json({ message: "Booking not found" });
  }
  if (result === "already_cancelled") {
    return res.status(409).json({ message: "Booking already cancelled" });
  }
  if (result === "closed") {
    return res.status(409).json({ message: "Cancellation is closed for this event" });
  }
  return res.status(200).json({ id: req.params.id, status: "cancelled" });
});

function positiveInteger(value) {
  if (typeof value !== "string" || !/^[0-9]+$/.test(value)) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

app.get("/api/events", async (req, res) => {
  const { page: rawPage = "1", limit: rawLimit = "10" } = req.query;
  const page = positiveInteger(rawPage);
  const limit = positiveInteger(rawLimit);
  if (!page || !limit || limit > 100 || !Number.isSafeInteger((page - 1) * limit)) {
    return res.status(400).json({
      message: "Use a positive integer page and a limit between 1 and 100"
    });
  }

  const { filters, error } = validateEventFilters(req.query);
  if (error) return res.status(400).json({ message: error });

  const { events, total } = await listUpcomingEvents((page - 1) * limit, limit, filters);
  return res.json({
    events,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) }
  });
});

app.get("/api/events/:id", async (req, res) => {
  const event = await findEventById(req.params.id);
  if (!event) {
    return res.status(404).json({ message: "Event not found" });
  }

  const { id, name, startsAt, ticketPrice, totalSeats, availableSeats } = event;
  const hasStarted = hasEventStarted(startsAt, new Date());
  const isSoldOut = availableSeats <= 0;

  return res.set("Cache-Control", "no-store").json({
    id, name, startsAt, ticketPrice, totalSeats, availableSeats,
    hasStarted,
    isSoldOut,
    canBook: !hasStarted && !isSoldOut
  });
});

app.post("/api/events", requireAuth, requireRole("admin"), async (req, res) => {
  const { value, error } = validateEvent(req.body);
  if (error) return res.status(400).json({ message: error });

  const event = { id: randomUUID(), ...value, availableSeats: value.totalSeats };
  // insertOne can add MongoDB's internal _id to the object it receives.
  await saveEvent({ ...event });
  return res.status(201).json(event);
});

app.delete("/api/events/:id", requireAuth, requireRole("admin"), async (req, res) => {
  const result = await softDeleteEvent(req.params.id, req.userId);
  if (result === "missing") return res.status(404).json({ message: "Event not found" });
  if (result === "reserved") {
    return res.status(409).json({ message: "Event has active reservations" });
  }
  if (result === "closed") {
    return res.status(409).json({ message: "Cannot delete an event that has started" });
  }
  return res.status(204).end();
});

app.patch("/api/events/:id", requireAuth, requireRole("admin"), async (req, res) => {
  const current = await findEventById(req.params.id);
  if (!current) return res.status(404).json({ message: "Event not found" });
  if (hasEventStarted(current.startsAt, new Date())) {
    return res.status(409).json({ message: "Cannot edit an event that has started" });
  }

  const { value, error } = validateEventPatch(req.body, current);
  if (error) return res.status(400).json({ message: error });

  const booked = current.totalSeats - current.availableSeats;
  if (value.totalSeats < booked) {
    return res.status(409).json({ message: "Capacity cannot be lower than booked seats" });
  }

  const updated = await updateEventIfUnchanged(current, {
    ...value,
    availableSeats: value.totalSeats - booked
  });
  if (!updated) {
    return res.status(409).json({ message: "Event changed or started. Refresh before editing." });
  }
  return res.status(200).json(updated);
});

app.post("/api/events/:id/book", ...bookingAccess, async (req, res) => {
  const requestedTickets = req.body?.tickets;

  if (!isValidTicketQuantity(requestedTickets)) {
    return res.status(400).json({ message: "Invalid ticket quantity" });
  }

  const eventId = req.params.id;
  // const event = events.find((item) => item.id === eventId);(before)
  const event = await findEventById(eventId);
  

  if (!event) {
    return res.status(404).json({ message: "event not found" });
  }

  const availableTickets = event.availableSeats;

  if (!canBookTickets(requestedTickets, availableTickets)) {
    return res.status(409).json({ message: "Not enough seats available" });
  }


  const now = new Date();

  if(hasEventStarted(event.startsAt, now)) {
    return res.status(409).json({ message: "Event has already started" });
  }

  const session = await mongoose.startSession();
  try {
    const updatedEvent = await session.withTransaction(async () => {
      const reserved = await reserveSeats(eventId, requestedTickets, session);
      if (!reserved) return null;

      const booking = {
        id: randomUUID(),
        userId: req.userId,
        eventId,
        tickets: requestedTickets,
        unitPrice: reserved.ticketPrice,
        totalPrice: calculateBookingPrice(reserved.ticketPrice, requestedTickets),
        status: "confirmed",
        bookedAt: new Date()
      };
      await saveBooking(booking, session);
      return reserved;
    });

    if (!updatedEvent) {
      return res.status(409).json({ message: "Not enough seats available" });
    }

    return res.status(201).json({ remainingSeats: updatedEvent.availableSeats });
  } finally {
    await session.endSession();
  }
});

app.post("/api/auth/register", async (req, res) => {
  const email = req.body?.email;

  if (!isValidEmail(email)) {
    return res.status(400).json({
      message: "Invalid email address"
    });
  }

  const password = req.body?.password;

  if (typeof password !== "string" || !isValidPassword(password)) {
    return res.status(400).json({
      message: "Invalid password"
    });
  }

  const name = req.body?.name;

  if (typeof name !== "string" || name.trim() === "") {
    return res.status(400).json({
      message: "Invalid name"
    });
  }

  const existingUser = await findUserByEmail(email.trim());
  if (existingUser) {
    return res.status(409).json({ message: "Email already registered" });
  }

  const user = {
    id: randomUUID(),
    role: "user",
    name: name.trim(),
    email: email.trim(),
    passwordHash: await hashPassword(password),
    createdAt: new Date()
  };

  try {
    await saveUser(user);
  } catch (error) {
    // Another request may have registered this email after our lookup.
    if (error.code === 11000 && error.keyPattern?.email === 1) {
      return res.status(409).json({ message: "Email already registered" });
    }
    throw error;
  }

  return res.status(201).json({
    id: user.id,
    name: user.name,
    role: user.role,
    email: user.email
  });
});


app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body ?? {};
  if (!isValidEmail(email) || typeof password !== "string" || !password.trim()) {
    return res.status(400).json({ message: "Email and password required" });
  }

  const user = await findUserByEmail(email.trim());
  // Do Argon2 work even for an unknown email to avoid a fast failure path.
  if (!user) {
    await hashPassword(password);
  }

  if (!user || !(await verifyPassword(user.passwordHash, password))) {
    return res.status(401).json({ message: "Invalid email or password" });
  }

  // JWT_SECRET is a 32-byte random key encoded as 64 hexadecimal characters.
  const key = getSigningKey();
  if (!key) {
    return res.status(500).json({ message: "Login unavailable" });
  }

  const { role = "user" } = user;
  if (role !== "user" && role !== "admin") {
    return res.status(403).json({ message: "Access denied" });
  }

  const token = await new SignJWT()
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(key);

  res.set("Cache-Control", "no-store");
  return res.status(200).json({ id: user.id, name: user.name, email: user.email, role, token });
});

export default app;
