import mongoose from "mongoose";
import { countVisibleEvents } from "../repositories/event-store.js";

export async function getStats(req, res) {
  const [events, bookings] = await Promise.all([
    countVisibleEvents(),
    mongoose.connection.collection("bookings").countDocuments({})
  ]);
  return res.set("Cache-Control", "no-store").json({ events, bookings });
}
