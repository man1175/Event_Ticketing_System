import express from "express";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { getHistory, cancel, book } from "../controllers/booking.controller.js";

const router = express.Router();
const allowBooking = requireRole("user", "admin");

router.get("/bookings/me", requireAuth, allowBooking, getHistory);
router.patch("/bookings/:id/cancel", requireAuth, allowBooking, cancel);
router.post("/events/:id/book", requireAuth, allowBooking, book);

export default router;
