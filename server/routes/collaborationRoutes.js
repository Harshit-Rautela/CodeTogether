import express from "express";

import authMiddleware from "../middleware/authMiddleware.js";

import {
  createCollaborationToken,
  createRoomPresenceToken,
} from "../controllers/collaborationController.js";

import {
  getFileContributions,
} from "../controllers/contributionController.js";

const router = express.Router();

router.use(authMiddleware);

router.post(
  "/:roomId/files/:fileId/collaboration-token",
  createCollaborationToken
);

router.get(
  "/:roomId/files/:fileId/contributions",
  getFileContributions
);
router.post(
  "/:roomId/presence-token",
  createRoomPresenceToken
);
export default router;