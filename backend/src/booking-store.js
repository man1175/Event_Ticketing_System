import mongoose from "mongoose";


export async function saveBooking(booking, session) {
    const bookings = mongoose.connection.collection("bookings");
    await bookings.insertOne(booking, { session });
}