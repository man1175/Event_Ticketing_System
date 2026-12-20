
import { canBookTickets } from "./ticket-quantity.js";

export function canBookEvent(requested , availableSeats , startsAt , now){

    const hasNotStarted = startsAt.getTime() > now.getTime();

    return canBookTickets(requested,availableSeats) && hasNotStarted;
}