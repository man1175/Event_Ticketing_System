import { validateEventPatch } from "../validators/event-validation.js";
import { findEventById, saveEvent, updateEventIfUnchanged } from "../repositories/event-store.js";
import { randomUUID } from "node:crypto";
import { hasEventStarted } from "./event-booking.js";

export async function addEvent(value) {
  const event = { id: randomUUID(), ...value, availableSeats: value.totalSeats };
  // insertOne can add MongoDB's internal _id to the object it receives.
  await saveEvent({ ...event });
  return event;
}

export async function modifyEvent(eventId, input) {
  const current = await findEventById(eventId);
  if (!current) return { status: 404, error: "Event not found" };
  if (hasEventStarted(current.startsAt, new Date())) {
    return { status: 409, error: "Cannot edit an event that has started" };
  }

  const { value, error } = validateEventPatch(input, current);
  if (error) return { status: 400, error: error };

  const booked = current.totalSeats - current.availableSeats;
  if (value.totalSeats < booked) {
    return { status: 409, error: "Capacity cannot be lower than booked seats" };
  }

  const updated = await updateEventIfUnchanged(current, {
    ...value,
    availableSeats: value.totalSeats - booked
  });
  if (!updated) {
    return { status: 409, error: "Event changed or started. Refresh before editing." };
  }
  return { event: updated };
}
