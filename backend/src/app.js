import express from "express";
import { isValidTicketQuantity, canBookTickets } from "./ticket-quantity.js";

const app = express();

app.use(express.json());


const events = [{ id: "event-1", availableSeats: 5 }];

app.get("/api/health", (req, res) => {
  res.status(200).json({ status: "OK" });
});



app.post("/api/events/:id/book", (req, res) => {
  const requestedTickets = req.body?.tickets;

  if (!isValidTicketQuantity(requestedTickets)) {
    return res.status(400).json({ message: "Invalid ticket quantity" });
  }

  const eventId = req.params.id;
  const event = events.find((item) => item.id === eventId);
  
  if (!event) {
    return res.status(404).json({ message: "event not found" });
  }
  
  const availableTickets = event.availableSeats;

  if(!canBookTickets(requestedTickets,availableTickets)){
    return res.status(409).json({message: "Not enough seats available"});
  }

  return res.sendStatus(501);
});

















export default app;