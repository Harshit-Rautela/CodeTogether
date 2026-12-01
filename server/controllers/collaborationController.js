import mongoose from "mongoose";
import jwt from "jsonwebtoken";

import Room from "../models/Room.js";
import RoomMember from "../models/RoomMember.js";
import RoomFile from "../models/RoomFile.js";
import User from "../models/User.js";

import {
  createDocumentName,
  createPresenceDocumentName,
} from "../utils/collaborationDocument.js";
export const createCollaborationToken = async (req, res) => {
  try {
    const { roomId, fileId } = req.params;
    const userId = req.user._id;

    if (
      !mongoose.isValidObjectId(roomId) ||
      !mongoose.isValidObjectId(fileId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid room or file ID.",
      });
    }

    if (!process.env.COLLAB_JWT_SECRET) {
      process.stderr.write(
        "COLLAB_JWT_SECRET is not configured.\n"
      );

      return res.status(500).json({
        success: false,
        message: "Collaboration authentication is unavailable.",
      });
    }

    const [room, membership, file, user] = await Promise.all([
      Room.findById(roomId)
        .select("_id status")
        .lean(),

      RoomMember.findOne({
        roomId,
        userId,
      })
        .select("_id role")
        .lean(),

      RoomFile.findOne({
        _id: fileId,
        roomId,
      })
        .select("_id")
        .lean(),

      User.findById(userId)
        .select("_id name avatarUrl")
        .lean(),
    ]);

    if (!room) {
      return res.status(404).json({
        success: false,
        message: "Room not found.",
      });
    }

    if (room.status !== "active") {
      return res.status(403).json({
        success: false,
        message: "This room is archived and cannot be edited.",
      });
    }

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to this room.",
      });
    }

    if (!file) {
      return res.status(404).json({
        success: false,
        message: "File not found in this room.",
      });
    }

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Your user account could not be found.",
      });
    }

    const token = jwt.sign(
      {
        purpose: "collaboration",
        roomId: roomId.toString(),
        fileId: fileId.toString(),
      },
      process.env.COLLAB_JWT_SECRET,
      {
        subject: userId.toString(),
        expiresIn: "5m",
        issuer: "codetogether",
        audience: "codetogether-collaboration",
      }
    );

    return res.status(200).json({
      success: true,
      token,
      documentName: createDocumentName(roomId, fileId),
      expiresIn: 300,

      participant: {
        id: user._id.toString(),
        name: user.name,
        avatarUrl: user.avatarUrl || "",
        role: membership.role,
      },
    });
  } catch (error) {
    process.stderr.write(
      `Collaboration token error: ${error.message}\n`
    );

    return res.status(500).json({
      success: false,
      message: "Unable to create collaboration token.",
    });
  }
};
export const createRoomPresenceToken = async (req, res) => {
  try {
    const { roomId } = req.params;
    const userId = req.user._id;

    if (!mongoose.isValidObjectId(roomId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid room ID.",
      });
    }

    if (!process.env.COLLAB_JWT_SECRET) {
      process.stderr.write(
        "COLLAB_JWT_SECRET is not configured.\n"
      );

      return res.status(500).json({
        success: false,
        message: "Collaboration authentication is unavailable.",
      });
    }

    const [room, membership, user] = await Promise.all([
      Room.findById(roomId)
        .select("_id status")
        .lean(),

      RoomMember.findOne({
        roomId,
        userId,
      })
        .select("_id role")
        .lean(),

      User.findById(userId)
        .select("_id name avatarUrl")
        .lean(),
    ]);

    if (!room) {
      return res.status(404).json({
        success: false,
        message: "Room not found.",
      });
    }

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to this room.",
      });
    }

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Your user account could not be found.",
      });
    }

    const token = jwt.sign(
      {
        purpose: "room-presence",
        roomId: roomId.toString(),
      },
      process.env.COLLAB_JWT_SECRET,
      {
        subject: userId.toString(),
        expiresIn: "5m",
        issuer: "codetogether",
        audience: "codetogether-collaboration",
      }
    );

    return res.status(200).json({
      success: true,
      token,
      documentName: createPresenceDocumentName(roomId),
      expiresIn: 300,

      participant: {
        id: user._id.toString(),
        name: user.name,
        avatarUrl: user.avatarUrl || "",
        role: membership.role,
      },

      roomStatus: room.status,
    });
  } catch (error) {
    process.stderr.write(
      `Room presence token error: ${error.message}\n`
    );

    return res.status(500).json({
      success: false,
      message: "Unable to create room presence token.",
    });
  }
};