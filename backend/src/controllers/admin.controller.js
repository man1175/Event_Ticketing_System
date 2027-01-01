import { countBookings } from "../repositories/booking-store.js";
import { countVisibleEvents } from "../repositories/event-store.js";

export async function getStats(req, res) {
  const [events, bookings] = await Promise.all([
    countVisibleEvents(),
    countBookings()
  ]);
  return res.set("Cache-Control", "no-store").json({ events, bookings });
}
