import express from "express";

import authMiddleware from "../middleware/authMiddleware.js";

import {
  sendMessage,
  getRoomMessages,
} from "../controllers/chatController.js";

const router = express.Router();

router.use(authMiddleware);

router.post("/:roomId/messages", sendMessage);
router.get("/:roomId/messages", getRoomMessages);

export default router;