import mongoose from "mongoose";





export async function saveEvent(event) {
  const events = mongoose.connection.collection("events");
    await events.insertOne(event);
}

export async function findEventById(eventId) {
    const events = mongoose.connection.collection("events");
    const event = await events.findOne({ id: eventId });
    return event;
}

export async function reserveSeats(eventId, requestedTickets, session) {

  const events = mongoose.connection.collection("events");
  // await collection.updateOne(filter, update);
  return await events.findOneAndUpdate(
  { id: eventId, availableSeats: { $gte: requestedTickets } },
  { $inc: { availableSeats: -requestedTickets } },
  { returnDocument: "after", includeResultMetadata: false, session }
);
}