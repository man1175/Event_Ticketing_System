import express from "express";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { listEvents, getEvent, createEvent, deleteEvent, editEvent } from "../controllers/event.controller.js";

const router = express.Router();

router.get("/events", listEvents);
router.get("/events/:id", getEvent);
router.post("/events", requireAuth, requireRole("admin"), createEvent);
router.delete("/events/:id", requireAuth, requireRole("admin"), deleteEvent);
router.patch("/events/:id", requireAuth, requireRole("admin"), editEvent);

export default router;
