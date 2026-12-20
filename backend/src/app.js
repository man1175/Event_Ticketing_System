import express from "express";
import { isValidTicketQuantity } from "./ticket-quantity.js";

const app = express();

app.use(express.json());




app.get("/api/health", (req, res) => {
  res.status(200).json({status: "OK"});
});



app.post("/api/events/:id/book", (req, res) => {
  const tickets = req.body?.tickets;

if (!isValidTicketQuantity(tickets)) {
  return res.status(400).json({ message: "Invalid ticket quantity" });
}

return res.sendStatus(501);
});

















export default app;