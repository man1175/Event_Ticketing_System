import mongoose from "mongoose";
import { isValidTicketQuantity, canBookTickets } from "../validators/ticket-quantity.js";
import { findEventById, reserveSeats } from "../repositories/event-store.js";
import { randomUUID } from "node:crypto";
import { calculateBookingPrice } from "./booking-price.js";
import { saveBooking } from "../repositories/booking-store.js";
import { hasEventStarted } from "./event-booking.js";

export async function createBooking(eventId, userId, requestedTickets) {

  if (!isValidTicketQuantity(requestedTickets)) {
    return { status: 400, error: "Invalid ticket quantity" };
  }

  const event = await findEventById(eventId);

  if (!event) {
    return { status: 404, error: "event not found" };
  }

  const availableTickets = event.availableSeats;

  if (!canBookTickets(requestedTickets, availableTickets)) {
    return { status: 409, error: "Not enough seats available" };
  }

  const now = new Date();

  if (hasEventStarted(event.startsAt, now)) {
    return { status: 409, error: "Event has already started" };
  }

  const session = await mongoose.startSession();
  try {
    const updatedEvent = await session.withTransaction(async () => {
      const reserved = await reserveSeats(eventId, requestedTickets, session);
      if (!reserved) return null;

      const booking = {
        id: randomUUID(),
        userId,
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
      return { status: 409, error: "Not enough seats available" };
    }

    return { remainingSeats: updatedEvent.availableSeats };
  } finally {
    await session.endSession();
  }
}
