import { canBookTickets } from "./ticket-quantity";

export function canBookEvent(requested , availableSeats , startsAt , now){
    return canBookTickets(requested,availableSeats);
}