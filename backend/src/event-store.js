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

export async function reserveSeats(eventId, requestedTickets) {

}