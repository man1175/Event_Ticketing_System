import express from "express";
import { isValidTicketQuantity, canBookTickets } from "./ticket-quantity.js";
import { canBookEvent } from "./event-booking.js";

import { findEventById, reserveSeats } from "./event-store.js";

import { randomUUID } from "node:crypto";
import { calculateBookingPrice } from "./booking-price.js";
import { saveBooking } from "./booking-store.js";

const app = express();

app.use(express.json());


app.get("/api/health", (req, res) => {
  res.status(200).json({ status: "OK" });
});



app.post("/api/events/:id/book", async(req, res) => {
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

  if (!canBookEvent(requestedTickets, availableTickets, event.startsAt, now)) {
    return res.status(409).json({ message: "Event has already started" });
  }

  const isReserved = await reserveSeats(eventId, requestedTickets);
  if (!isReserved) {
  return res.status(409).json({
    message: "Not enough seats available"
  });
}

  const totalPrice = calculateBookingPrice(
  event.ticketPrice,
  requestedTickets
);
const booking = {
  id: randomUUID(),
  eventId: eventId,
  tickets: requestedTickets,
  unitPrice: event.ticketPrice,
  totalPrice: totalPrice,
  status: "confirmed",
  bookedAt: new Date()
};
await saveBooking(booking);

  const updatedEvent = await findEventById(eventId);
  return res.status(201).json({
  remainingSeats: updatedEvent.availableSeats
  });

  return res.status(201).json({ remainingSeats: event.availableSeats });
});


export default app;


