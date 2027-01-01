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
function parsePrice(value) {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !/^[0-9]+$/.test(value)) return null;
  const price = Number(value);
  return Number.isSafeInteger(price) ? price : null;
}

export function validateEventFilters(query) {
  const { search, availableOnly } = query;
  if (search !== undefined && (typeof search !== "string" || !search.trim() ||
      search.trim().length > 100 || search.includes("\0"))) {
    return { error: "Search must contain 1 to 100 characters" };
  }

  const minPrice = parsePrice(query.minPrice);
  const maxPrice = parsePrice(query.maxPrice);
  if (minPrice === null || maxPrice === null) {
    return { error: "Prices must be non-negative integers" };
  }
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    return { error: "minPrice cannot exceed maxPrice" };
  }
  if (availableOnly !== undefined && !["true", "false"].includes(availableOnly)) {
    return { error: "availableOnly must be true or false" };
  }

  return { filters: { search: search?.trim(), minPrice, maxPrice, availableOnly: availableOnly === "true" } };
}

const editableFields = ["name", "ticketPrice", "totalSeats", "startsAt"];

export function validateEventPatch(input, current) {
  if (!input || typeof input !== "object" || Array.isArray(input) || !Object.keys(input).length) {
    return { error: "Provide at least one event field" };
  }
  if (Object.keys(input).some(field => !editableFields.includes(field))) {
    return { error: "Only name, ticketPrice, totalSeats and startsAt can be changed" };
  }

  // Recheck the complete event, including price and capacity together.
  return validateEvent({
    name: current.name,
    ticketPrice: current.ticketPrice,
    totalSeats: current.totalSeats,
    startsAt: current.startsAt.toISOString(),
    ...input
  });
}
