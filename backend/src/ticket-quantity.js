export function isValidTicketQuantity(quantity) {
  return Number.isInteger(quantity) && quantity>=1;
}