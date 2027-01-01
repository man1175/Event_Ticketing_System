import { createBooking } from "../services/booking.service.js";
import { cancelBooking, findBookingsByUserId } from "../repositories/booking-store.js";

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
  const result = await createBooking(req.params.id, req.userId, req.body?.tickets);
  if (result.error) return res.status(result.status).json({ message: result.error });
  return res.status(201).json({ remainingSeats: result.remainingSeats });
}
