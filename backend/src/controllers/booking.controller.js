import mongoose from "mongoose";
import { isValidTicketQuantity, canBookTickets } from "../validators/ticket-quantity.js";
import { findEventById, reserveSeats } from "../repositories/event-store.js";
import { randomUUID } from "node:crypto";
import { calculateBookingPrice } from "../services/booking-price.js";
import { cancelBooking, findBookingsByUserId, saveBooking } from "../repositories/booking-store.js";
import { hasEventStarted } from "../services/event-booking.js";

export async function getHistory(req, res) {
  const bookings = await findBookingsByUserId(req.userId);
  return res.set("Cache-Control", "no-store").status(200).json(bookings);
}

export async function cancel(req, res) {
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
}

export async function book(req, res) {
  const requestedTickets = req.body?.tickets;

  if (!isValidTicketQuantity(requestedTickets)) {
    return res.status(400).json({ message: "Invalid ticket quantity" });
  }

  const eventId = req.params.id;
  const event = await findEventById(eventId);

  if (!event) {
    return res.status(404).json({ message: "event not found" });
  }

  const availableTickets = event.availableSeats;

  if (!canBookTickets(requestedTickets, availableTickets)) {
    return res.status(409).json({ message: "Not enough seats available" });
  }

  const now = new Date();

  if (hasEventStarted(event.startsAt, now)) {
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
}
