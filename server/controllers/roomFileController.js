import mongoose from "mongoose";
import { z } from "zod";

import Room from "../models/Room.js";
import RoomMember from "../models/RoomMember.js";
import RoomFile from "../models/RoomFile.js";

const supportedLanguages = [
  "javascript",
  "typescript",
  "python",
  "java",
  "cpp",
  "html",
  "css",
];

const fileSchema = z.object({
  name: z.string().trim().min(1).max(60),
  language: z.enum(supportedLanguages),
  content: z.string().max(1000000).optional().default(""),
});

const updateFileSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  language: z.enum(supportedLanguages).optional(),
  content: z.string().max(1000000).optional(),
}).refine(
  (data) => Object.keys(data).length > 0,
  { message: "At least one field must be provided." }
);

const hasRoomAccess = async (roomId, userId) => {
  if (!mongoose.isValidObjectId(roomId)) {
    return { error: "INVALID_ID" };
  }

  const [membership, room] = await Promise.all([
    RoomMember.findOne({ roomId, userId }).lean(),
    Room.findById(roomId).select("_id status").lean(),
  ]);

  if (!room) {
    return { error: "NOT_FOUND" };
  }

  if (!membership) {
    return { error: "FORBIDDEN" };
  }

  return { membership, room };
};

const sendAccessError = (res, error) => {
  const responses = {
    INVALID_ID: [400, "Invalid room ID."],
    FORBIDDEN: [403, "You do not have access to this room."],
    NOT_FOUND: [404, "Room not found."],
  };

  const response = responses[error];

  if (!response) return false;

  return res.status(response[0]).json({
    success: false,
    message: response[1],
  });
};

const requireActiveRoom = (res, room) => {
  if (room.status === "active") return false;

  res.status(403).json({
    success: false,
    message: "This room is archived and cannot be modified.",
  });

  return true;
};

const updateRoomActivity = async (roomId) => {
  await Room.updateOne(
    { _id: roomId, status: "active" },
    { $set: { lastActivityAt: new Date() } }
  );
};

// Retrieve every file belonging to a room.
// Archived rooms remain readable.
export const getRoomFiles = async (req, res) => {
  try {
    const access = await hasRoomAccess(
      req.params.roomId,
      req.user._id
    );

    if (sendAccessError(res, access.error)) return;

    const files = await RoomFile.find({
      roomId: req.params.roomId,
    })
      .sort({ createdAt: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: files.length,
      files,
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve room files.",
    });
  }
};

// Create a file in an active room.
export const createRoomFile = async (req, res) => {
  try {
    const access = await hasRoomAccess(
      req.params.roomId,
      req.user._id
    );

    if (sendAccessError(res, access.error)) return;
    if (requireActiveRoom(res, access.room)) return;

    const validation = fileSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid file details.",
        errors: validation.error.flatten().fieldErrors,
      });
    }

    const file = await RoomFile.create({
      roomId: req.params.roomId,
      ...validation.data,
    });

    await updateRoomActivity(req.params.roomId);
    const io = req.app.get("io");

    io?.to(`room:${req.params.roomId}`).emit(
      "file:created",
      {
        file: file.toObject(),
      }
    );

    return res.status(201).json({
      success: true,
      message: "File created successfully.",
      file,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "A file with this name already exists.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to create file.",
    });
  }
};

// Update file content or metadata.
export const updateRoomFile = async (req, res) => {
  try {
    const access = await hasRoomAccess(
      req.params.roomId,
      req.user._id
    );

    if (sendAccessError(res, access.error)) return;
    if (requireActiveRoom(res, access.room)) return;

    if (!mongoose.isValidObjectId(req.params.fileId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid file ID.",
      });
    }

    const validation = updateFileSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid file update.",
        errors: validation.error.flatten().fieldErrors,
      });
    }

    const file = await RoomFile.findOneAndUpdate(
      {
        _id: req.params.fileId,
        roomId: req.params.roomId,
      },
      { $set: validation.data },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!file) {
      return res.status(404).json({
        success: false,
        message: "File not found.",
      });
    }

    await updateRoomActivity(req.params.roomId);
    const io = req.app.get("io");

    io?.to(`room:${req.params.roomId}`).emit(
      "file:updated",
      {
        file: file.toObject(),
      }
    );

    return res.status(200).json({
      success: true,
      message: "File saved successfully.",
      file,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "A file with this name already exists.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to save file.",
    });
  }
};

// Delete a file.
export const deleteRoomFile = async (req, res) => {
  try {
    const access = await hasRoomAccess(
      req.params.roomId,
      req.user._id
    );

    if (sendAccessError(res, access.error)) return;
    if (requireActiveRoom(res, access.room)) return;

    if (!mongoose.isValidObjectId(req.params.fileId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid file ID.",
      });
    }

    const file = await RoomFile.findOneAndDelete({
      _id: req.params.fileId,
      roomId: req.params.roomId,
    });

    if (!file) {
      return res.status(404).json({
        success: false,
        message: "File not found.",
      });
    }

    await RoomDocumentCleanup(req.params.roomId, req.params.fileId);
    await updateRoomActivity(req.params.roomId);
    const io = req.app.get("io");

    io?.to(`room:${req.params.roomId}`).emit(
      "file:deleted",
      {
        fileId: String(file._id),
        roomId: String(req.params.roomId),
      }
    ); 

    return res.status(200).json({
      success: true,
      message: "File deleted successfully.",
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Unable to delete file.",
    });
  }
};

// Remove the collaborative document associated with a deleted file.
const RoomDocumentCleanup = async (roomId, fileId) => {
  const { default: RoomDocument } = await import(
    "../models/RoomDocument.js"
  );

  await RoomDocument.deleteOne({ roomId, fileId });
};