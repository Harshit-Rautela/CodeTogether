import { randomBytes } from "crypto";
import mongoose from "mongoose";
import { z } from "zod";

import Room from "../models/Room.js";
import RoomMember from "../models/RoomMember.js";
import RoomFile from "../models/RoomFile.js";
import RoomDocument from "../models/RoomDocument.js";
import {
  getProjectFiles,
  getProjectZipName,
  streamProjectZip,
} from "../services/projectExportService.js";

import { closeRoomConnections } from "../services/roomConnectionService.js";

const createRoomSchema = z.object({
  name: z.string().trim().min(3).max(60),
  description: z.string().trim().max(300).optional().default(""),
  language: z.enum([
    "javascript",
    "typescript",
    "python",
    "java",
    "cpp",
    "html",
    "css",
  ]).optional().default("javascript"),
});

const joinRoomSchema = z.object({
  inviteCode: z.string().trim().toUpperCase().min(1).max(30),
});

const generateInviteCode = () =>
  `CT-${randomBytes(4).toString("hex").toUpperCase()}`;

const validateRoomId = (roomId, res) => {
  if (mongoose.isValidObjectId(roomId)) return true;

  res.status(400).json({
    success: false,
    message: "Invalid room ID.",
  });

  return false;
};

const getOwnerRoom = async (roomId, userId) => {
  return Room.findOne({
    _id: roomId,
    ownerId: userId,
  });
};

// Create a room.
export const createRoom = async (req, res) => {
  try {
    const validation = createRoomSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid room details.",
        errors: validation.error.flatten().fieldErrors,
      });
    }

    const { name, description, language } = validation.data;

    const room = await Room.create({
      name,
      description,
      language,
      ownerId: req.user._id,
      inviteCode: generateInviteCode(),
      lastActivityAt: new Date(),
    });

    try {
      await RoomMember.create({
        roomId: room._id,
        userId: req.user._id,
        role: "owner",
      });
    } catch (error) {
      await Room.deleteOne({ _id: room._id });
      throw error;
    }

    return res.status(201).json({
      success: true,
      message: "Room created successfully.",
      room,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "A room with this invitation code already exists. Please try again.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to create room.",
    });
  }
};

// Get all rooms the logged-in user belongs to.
export const getUserRooms = async (req, res) => {
  try {
    const memberships = await RoomMember.find({
      userId: req.user._id,
    })
      .populate({
        path: "roomId",
        select: "name description ownerId inviteCode language status createdAt updatedAt lastActivityAt archivedAt",
      })
      .sort({ joinedAt: -1 })
      .lean();

    const rooms = memberships
      .filter((membership) => membership.roomId)
      .map((membership) => ({
        ...membership.roomId,
        role: membership.role,
        joinedAt: membership.joinedAt,
      }));

    return res.status(200).json({
      success: true,
      count: rooms.length,
      rooms,
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve your rooms.",
    });
  }
};

// Join an active room.
export const joinRoom = async (req, res) => {
  try {
    const validation = joinRoomSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "A valid invitation code is required.",
      });
    }

    const room = await Room.findOne({
      inviteCode: validation.data.inviteCode,
      status: "active",
    });

    if (!room) {
      return res.status(404).json({
        success: false,
        message: "Room not found or no longer active.",
      });
    }

    const existingMembership = await RoomMember.findOne({
      roomId: room._id,
      userId: req.user._id,
    });

    if (existingMembership) {
      return res.status(409).json({
        success: false,
        message: "You are already a member of this room.",
      });
    }

    try {
      await RoomMember.create({
        roomId: room._id,
        userId: req.user._id,
        role: "member",
      });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({
          success: false,
          message: "You are already a member of this room.",
        });
      }

      throw error;
    }

    return res.status(200).json({
      success: true,
      message: "You joined the room successfully.",
      room,
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Unable to join room.",
    });
  }
};

// Get a room's details, but only if the user belongs to it.
export const getRoomById = async (req, res) => {
  try {
    const { roomId } = req.params;

    if (!validateRoomId(roomId, res)) return;

    const membership = await RoomMember.findOne({
      roomId,
      userId: req.user._id,
    });

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to this room.",
      });
    }

    const room = await Room.findById(roomId)
      .populate("ownerId", "name email")
      .lean();

    if (!room) {
      return res.status(404).json({
        success: false,
        message: "Room not found.",
      });
    }

    return res.status(200).json({
      success: true,
      room: {
        ...room,
        role: membership.role,
      },
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve room details.",
    });
  }
};

// Archive a room. Only its owner can do this.
export const archiveRoom = async (req, res) => {
  try {
    const { roomId } = req.params;

    if (!validateRoomId(roomId, res)) return;

    const room = await getOwnerRoom(roomId, req.user._id);

    if (!room) {
      return res.status(404).json({
        success: false,
        message: "Room not found or you are not its owner.",
      });
    }

    if (room.status === "archived") {
      return res.status(409).json({
        success: false,
        message: "This room is already archived.",
      });
    }

    const updatedRoom = await Room.findOneAndUpdate(
      {
        _id: roomId,
        ownerId: req.user._id,
        status: "active",
      },
      {
        $set: {
          status: "archived",
          archivedAt: new Date(),
        },
      },
      { new: true }
    );

    if (!updatedRoom) {
      return res.status(409).json({
        success: false,
        message: "The room's status changed. Please refresh and try again.",
      });
    }

    await closeRoomConnections(roomId);

    return res.status(200).json({
      success: true,
      message: "Room archived successfully.",
      room: updatedRoom,
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Unable to archive room.",
    });
  }
};

// Restore an archived room. Only its owner can do this.
export const restoreRoom = async (req, res) => {
  try {
    const { roomId } = req.params;

    if (!validateRoomId(roomId, res)) return;

    const updatedRoom = await Room.findOneAndUpdate(
      {
        _id: roomId,
        ownerId: req.user._id,
        status: "archived",
      },
      {
        $set: {
          status: "active",
          lastActivityAt: new Date(),
          archivedAt: null,
        },
      },
      { new: true }
    );

    if (!updatedRoom) {
      const room = await Room.findById(roomId).select("ownerId status").lean();

      if (!room || room.ownerId.toString() !== req.user._id.toString()) {
        return res.status(404).json({
          success: false,
          message: "Room not found or you are not its owner.",
        });
      }

      return res.status(409).json({
        success: false,
        message: "This room is not archived.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Room restored successfully.",
      room: updatedRoom,
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Unable to restore room.",
    });
  }
};

// Permanently delete a room and its dependent records.
// Only its owner can do this.
export const permanentlyDeleteRoom = async (req, res) => {
  const session = await mongoose.startSession();

  try {
    const { roomId } = req.params;

    if (!validateRoomId(roomId, res)) return;

    const room = await getOwnerRoom(roomId, req.user._id);

    if (!room) {
      return res.status(404).json({
        success: false,
        message: "Room not found or you are not its owner.",
      });
    }

    const files = await RoomFile.find({ roomId })
      .select("_id")
      .lean();

    const fileIds = files.map((file) => file._id);

    await session.withTransaction(async () => {
      await RoomDocument.deleteMany({ roomId }, { session });
      await RoomFile.deleteMany({ roomId }, { session });
      await RoomMember.deleteMany({ roomId }, { session });

      const deletion = await Room.deleteOne(
        {
          _id: roomId,
          ownerId: req.user._id,
        },
        { session }
      );

      if (deletion.deletedCount !== 1) {
        throw new Error("ROOM_DELETION_FAILED");
      }
    });

    // Close live connections only after the database deletion commits.
    await closeRoomConnections(roomId, fileIds);

    return res.status(200).json({
      success: true,
      message: "Room and its associated data permanently deleted.",
    });
  } catch (error) {
    process.stderr.write(
      `Permanent room deletion error: ${error.message}\n`
    );

    return res.status(500).json({
      success: false,
      message: "Unable to permanently delete room. No partial deletion was committed.",
    });
  } finally {
    await session.endSession();
  }
};

// Download all files belonging to a room.
export const downloadRoomProject = async (req, res) => {
  try {
    const { roomId } = req.params;

    if (!validateRoomId(roomId, res)) return;

    // Verify that the authenticated user belongs to the room.
    const membership = await RoomMember.findOne({
      roomId,
      userId: req.user._id,
    })
      .select("_id")
      .lean();

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to this room.",
      });
    }

    const room = await Room.findById(roomId)
      .select("name status")
      .lean();

    if (!room) {
      return res.status(404).json({
        success: false,
        message: "Room not found.",
      });
    }

    // Retrieve files before sending response headers.
    const files = await getProjectFiles(roomId);

    const zipName = getProjectZipName(room.name);

    res.status(200);

    res.setHeader(
      "Content-Type",
      "application/zip"
    );

    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${zipName}"`
    );

    res.setHeader(
      "Cache-Control",
      "private, no-store"
    );

    await streamProjectZip(files, res);
  } catch (error) {
    console.error("Project download failed:", error);

    // Once streaming starts, we cannot send a JSON response.
    if (res.headersSent || res.destroyed) {
      if (!res.destroyed) {
        res.destroy();
      }

      return;
    }

    res.removeHeader("Content-Disposition");
    res.removeHeader("Content-Type");

    return res.status(500).json({
      success: false,
      message: "Unable to download the project.",
    });
  }
};