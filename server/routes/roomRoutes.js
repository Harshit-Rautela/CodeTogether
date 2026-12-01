import express from "express";

import authMiddleware from "../middleware/authMiddleware.js";

import {
  createRoom,
  getUserRooms,
  joinRoom,
  getRoomById,
  archiveRoom,
  restoreRoom,
  permanentlyDeleteRoom,
} from "../controllers/roomController.js";

const router = express.Router();

router.use(authMiddleware);

router.post("/", createRoom);
router.get("/", getUserRooms);
router.post("/join", joinRoom);

// Lifecycle routes.
router.patch("/:roomId/archive", archiveRoom);
router.patch("/:roomId/restore", restoreRoom);
router.delete("/:roomId/permanent", permanentlyDeleteRoom);

// Keep the parameterized detail route after the specific routes.
router.get("/:roomId", getRoomById);

export default router;