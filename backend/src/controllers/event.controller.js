import { addEvent, modifyEvent } from "../services/event.service.js";
import { validateEvent, validateEventFilters } from "../validators/event-validation.js";
import { softDeleteEvent, findEventById, listUpcomingEvents } from "../repositories/event-store.js";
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

  const event = await addEvent(value);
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
  const result = await modifyEvent(req.params.id, req.body);
  if (result.error) return res.status(result.status).json({ message: result.error });
  return res.status(200).json(result.event);
}
