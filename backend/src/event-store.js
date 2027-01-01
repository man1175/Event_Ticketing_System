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
export async function listUpcomingEvents(offset, limit) {
  const events = mongoose.connection.collection("events");
  const [result] = await events.aggregate([
    { $match: { startsAt: { $gt: new Date() } } },
    { $sort: { startsAt: 1, id: 1 } },
    // Count the full set and paginate the same matching events.
    { $facet: {
      items: [
        { $skip: offset },
        { $limit: limit },
        { $project: {
          _id: 0, id: 1, name: 1, startsAt: 1,
          totalSeats: 1, availableSeats: 1, ticketPrice: 1
        } }
      ],
      counts: [{ $count: "total" }]
    } }
  ]).toArray();

  return { events: result.items, total: result.counts[0]?.total ?? 0 };
}
