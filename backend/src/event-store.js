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
export async function listUpcomingEvents(offset, limit, filters = {}) {
  const { search, minPrice, maxPrice, availableOnly } = filters;
  const match = { startsAt: { $gt: new Date() } };

  if (search) {
    // Treat the visitor's search as literal text, including punctuation such as C++.
    const literal = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    match.name = { $regex: literal, $options: "i" };
  }
  if (minPrice !== undefined || maxPrice !== undefined) {
    match.ticketPrice = {};
    if (minPrice !== undefined) match.ticketPrice.$gte = minPrice;
    if (maxPrice !== undefined) match.ticketPrice.$lte = maxPrice;
  }
  if (availableOnly) match.availableSeats = { $gt: 0 };

  const events = mongoose.connection.collection("events");
  const [result] = await events.aggregate([
    { $match: match },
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

export async function updateEventIfUnchanged(current, changes) {
  const events = mongoose.connection.collection("events");
  // Match the snapshot used for validation and seat arithmetic in the write itself.
  return events.findOneAndUpdate(
    {
      _id: current._id,
      id: current.id,
      name: current.name,
      ticketPrice: current.ticketPrice,
      totalSeats: current.totalSeats,
      availableSeats: current.availableSeats,
      startsAt: { $eq: current.startsAt, $gt: new Date() }
    },
    { $set: changes },
    {
      returnDocument: "after",
      includeResultMetadata: false,
      projection: { _id: 0, id: 1, name: 1, startsAt: 1, ticketPrice: 1, totalSeats: 1, availableSeats: 1 }
    }
  );
}
