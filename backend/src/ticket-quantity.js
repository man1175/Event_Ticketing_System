export function isValidTicketQuantity(quantity) {
  return Number.isInteger(quantity) && quantity>=1;
}

export function canBookTickets(requested, availableSeats) {
  return isValidTicketQuantity(requested) && (requested<=availableSeats);
}
