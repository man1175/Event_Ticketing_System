import { validateEvent, validateEventFilters, validateEventPatch } from "../validators/event-validation.js";
import { softDeleteEvent, findEventById, listUpcomingEvents, saveEvent, updateEventIfUnchanged } from "../repositories/event-store.js";
import { randomUUID } from "node:crypto";
import { hasEventStarted } from "../services/event-booking.js";

function positiveInteger(value) {
  if (typeof value !== "string" || !/^[0-9]+$/.test(value)) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

export async function listEvents(req, res) {
  const { page: rawPage = "1", limit: rawLimit = "10" } = req.query;
  const page = positiveInteger(rawPage);
  const limit = positiveInteger(rawLimit);
  if (!page || !limit || limit > 100 || !Number.isSafeInteger((page - 1) * limit)) {
    return res.status(400).json({
      message: "Use a positive integer page and a limit between 1 and 100"
    });
  }

  const { filters, error } = validateEventFilters(req.query);
  if (error) return res.status(400).json({ message: error });

  const { events, total } = await listUpcomingEvents((page - 1) * limit, limit, filters);
  return res.json({
    events,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) }
  });
}

export async function getEvent(req, res) {
  const event = await findEventById(req.params.id);
  if (!event) {
    return res.status(404).json({ message: "Event not found" });
  }

  const { id, name, startsAt, ticketPrice, totalSeats, availableSeats } = event;
  const hasStarted = hasEventStarted(startsAt, new Date());
  const isSoldOut = availableSeats <= 0;

  return res.set("Cache-Control", "no-store").json({
    id, name, startsAt, ticketPrice, totalSeats, availableSeats,
    hasStarted,
    isSoldOut,
    canBook: !hasStarted && !isSoldOut
  });
}

export async function createEvent(req, res) {
  const { value, error } = validateEvent(req.body);
  if (error) return res.status(400).json({ message: error });

  const event = { id: randomUUID(), ...value, availableSeats: value.totalSeats };
  // insertOne can add MongoDB's internal _id to the object it receives.
  await saveEvent({ ...event });
  return res.status(201).json(event);
}

export async function deleteEvent(req, res) {
  const result = await softDeleteEvent(req.params.id, req.userId);
  if (result === "missing") return res.status(404).json({ message: "Event not found" });
  if (result === "reserved") {
    return res.status(409).json({ message: "Event has active reservations" });
  }
  if (result === "closed") {
    return res.status(409).json({ message: "Cannot delete an event that has started" });
  }
  return res.status(204).end();
}

export async function editEvent(req, res) {
  const current = await findEventById(req.params.id);
  if (!current) return res.status(404).json({ message: "Event not found" });
  if (hasEventStarted(current.startsAt, new Date())) {
    return res.status(409).json({ message: "Cannot edit an event that has started" });
  }

  const { value, error } = validateEventPatch(req.body, current);
  if (error) return res.status(400).json({ message: error });

  const booked = current.totalSeats - current.availableSeats;
  if (value.totalSeats < booked) {
    return res.status(409).json({ message: "Capacity cannot be lower than booked seats" });
  }

  const updated = await updateEventIfUnchanged(current, {
    ...value,
    availableSeats: value.totalSeats - booked
  });
  if (!updated) {
    return res.status(409).json({ message: "Event changed or started. Refresh before editing." });
  }
  return res.status(200).json(updated);
}
