import mongoose from "mongoose";

import Room from "../models/Room.js";
import RoomMember from "../models/RoomMember.js";
import RoomFile from "../models/RoomFile.js";
import RoomDocument from "../models/RoomDocument.js";

export const getFileContributions = async (req, res) => {
  try {
    const { roomId, fileId } = req.params;
    const userId = req.user?._id;

    if (
      !mongoose.isValidObjectId(roomId) ||
      !mongoose.isValidObjectId(fileId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid room or file ID.",
      });
    }

    const [room, membership, file] = await Promise.all([
      Room.findById(roomId)
        .select("_id status")
        .lean(),

      RoomMember.findOne({
        roomId,
        userId,
      })
        .select("_id")
        .lean(),

      RoomFile.findOne({
        _id: fileId,
        roomId,
      })
        .select("_id")
        .lean(),
    ]);

    if (!room) {
      return res.status(404).json({
        success: false,
        message: "Room not found.",
      });
    }

    if (!membership || !file) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to this file.",
      });
    }

    const document = await RoomDocument.findOne({
      roomId,
      fileId,
    })
      .select("contributions")
      .lean();

    return res.status(200).json({
      success: true,
      contributions: document?.contributions || [],
    });
  } catch (error) {
    process.stderr.write(
      `Contribution retrieval error: ${error.message}\n`
    );

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve code contributions.",
    });
  }
};