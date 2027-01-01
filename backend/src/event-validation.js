// Require an explicit timezone so the server's local timezone never changes the event.
const timestamp = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;

export function validateEvent(input) {
  const { name, totalSeats, ticketPrice, startsAt } = input ?? {};
  if (typeof name !== "string" || !name.trim()) {
    return { error: "Event name is required" };
  }
  if (!Number.isSafeInteger(totalSeats) || totalSeats < 1) {
    return { error: "Total seats must be a positive integer" };
  }
  if (!Number.isSafeInteger(ticketPrice) || ticketPrice < 1) {
    return { error: "Ticket price must be a positive integer" };
  }
  if (!Number.isSafeInteger(ticketPrice * totalSeats)) {
    return { error: "Total booking price exceeds the supported range" };
  }
  if (typeof startsAt !== "string" || !timestamp.test(startsAt)) {
    return { error: "Provide an ISO start time with a timezone" };
  }

  // JavaScript can silently roll February 30 into March. Check the original date.
  const day = startsAt.slice(0, 10);
  const date = new Date(day);
  const start = new Date(startsAt);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== day ||
      !Number.isFinite(start.getTime()) || start.getTime() <= Date.now()) {
    return { error: "Event start must be a valid future date" };
  }

  return { value: { name: name.trim(), totalSeats, ticketPrice, startsAt: start } };
}