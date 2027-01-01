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
