import mongoose from "mongoose";


export async function saveBooking(booking, session) {
    const bookings = mongoose.connection.collection("bookings");
    await bookings.insertOne(booking, { session });
}
export async function findBookingsByUserId(userId) {
  const bookings = mongoose.connection.collection("bookings");
  return bookings.find({ userId }, {
    projection: {
      _id: 0,
      id: 1,
      eventId: 1,
      tickets: 1,
      unitPrice: 1,
      totalPrice: 1,
      status: 1,
      bookedAt: 1
    }
  }).sort({ bookedAt: -1, id: 1 }).toArray();
}

export async function cancelBooking(bookingId, userId) {
  const bookings = mongoose.connection.collection("bookings");
  const events = mongoose.connection.collection("events");
  const session = await mongoose.startSession();

  try {
    return await session.withTransaction(async () => {
      const booking = await bookings.findOne({ id: bookingId, userId }, { session });
      if (!booking) return "not_found";
      if (booking.status !== "confirmed") return "already_cancelled";

      // Only restore seats while the event exists and has not started.
      const now = new Date();
      const restored = await events.updateOne(
        { id: booking.eventId, isDeleted: { $ne: true }, startsAt: { $gt: now } },
        { $inc: { availableSeats: booking.tickets } },
        { session }
      );
      if (restored.matchedCount === 0) return "closed";

      const changed = await bookings.updateOne(
        { _id: booking._id, userId, status: "confirmed" },
        { $set: { status: "cancelled", cancelledAt: now } },
        { session }
      );
      // Throw after a failed second write so MongoDB rolls back the first.
      if (changed.modifiedCount !== 1) throw new Error("Booking cancellation failed");
      return "cancelled";
    });
  } finally {
    await session.endSession();
  }
}

export function countBookings() {
  return mongoose.connection.collection("bookings").countDocuments({});
}
