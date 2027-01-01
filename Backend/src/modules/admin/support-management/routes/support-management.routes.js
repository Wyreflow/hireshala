import express from "express";
import {
  getTicketsController,
  getTicketByIdController,
  replyToTicketController,
  updateTicketStatusController,
  getSupportStatsController,
  deleteTicketController,
} from "../controllers/support-management.controller.js";
import { authMiddleware } from "../../../../middlewares/auth.middleware.js";
import { adminMiddleware } from "../../../../middlewares/admin.middleware.js";
import { validateSupportTicketsQuery } from "../validations/support-management.validation.js";

const router = express.Router();

router.use(authMiddleware, adminMiddleware);

router.get("/stats", getSupportStatsController);

router.get("/tickets", validateSupportTicketsQuery, getTicketsController);
router.get("/tickets/:id", getTicketByIdController);
router.post("/tickets/:id/reply", replyToTicketController);
router.patch("/tickets/:id/status", updateTicketStatusController);
router.put("/tickets/:id/status", updateTicketStatusController);
router.delete("/tickets/:id", deleteTicketController);

router.get("/", validateSupportTicketsQuery, getTicketsController);
router.get("/:id", getTicketByIdController);
router.post("/:id/reply", replyToTicketController);
router.patch("/:id/status", updateTicketStatusController);
router.put("/:id/status", updateTicketStatusController);
router.delete("/:id", deleteTicketController);

export default router;
