
import express from "express";

import authMiddleware from "../middleware/authMiddleware.js";

import {
  getRoomFiles,
  createRoomFile,
  updateRoomFile,
  deleteRoomFile,
} from "../controllers/roomFileController.js";

const router = express.Router();

router.use(authMiddleware);

router.get("/:roomId/files", getRoomFiles);
router.post("/:roomId/files", createRoomFile);
router.patch("/:roomId/files/:fileId", updateRoomFile);
router.delete("/:roomId/files/:fileId", deleteRoomFile);

export default router;
