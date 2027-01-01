import express from "express";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { getStats } from "../controllers/admin.controller.js";

const router = express.Router();

router.get("/admin/stats", requireAuth, requireRole("admin"), getStats);

export default router;
