import mongoose from "mongoose";





export async function saveEvent(event) {
  const events = mongoose.connection.collection("events");
    await events.insertOne(event);
}

export async function findEventById(eventId) {
    
}