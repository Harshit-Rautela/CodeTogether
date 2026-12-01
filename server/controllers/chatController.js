import mongoose from "mongoose";
import { z } from "zod";

import Room from "../models/Room.js";
import RoomMember from "../models/RoomMember.js";
import ChatMessage from "../models/ChatMessage.js";

const sendMessageSchema = z.object({
    content: z.string().trim().min(1).max(2000),
});

const validateRoomId = (roomId) => {
    return mongoose.isValidObjectId(roomId);
};

const getRoomMembership = async (roomId, userId) => {
    return RoomMember.findOne({
        roomId,
        userId,
    }).lean();
};

// Send a message to an active room.
export const sendMessage = async (req, res) => {
    try {
        const { roomId } = req.params;

        if (!validateRoomId(roomId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid room ID.",
            });
        }

        const validation = sendMessageSchema.safeParse(req.body);

        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: "Invalid message content.",
                errors: validation.error.flatten().fieldErrors,
            });
        }

        // Verify that the user belongs to this room.
        const membership = await getRoomMembership(
            roomId,
            req.user._id
        );

        if (!membership) {
            return res.status(403).json({
                success: false,
                message: "You do not have access to this room.",
            });
        }

        // Atomically check that the room is active and update
        // its activity timestamp.
        const room = await Room.findOneAndUpdate(
            {
                _id: roomId,
                status: "active",
            },
            {
                $set: {
                    lastActivityAt: new Date(),
                },
            },
            {
                new: true,
            }
        ).select("_id");

        if (!room) {
            const existingRoom = await Room.exists({
                _id: roomId,
            });

            return res.status(existingRoom ? 403 : 404).json({
                success: false,
                message: existingRoom
                    ? "This room is archived. You cannot send messages."
                    : "Room not found.",
            });
        }

        const message = await ChatMessage.create({
            roomId,
            senderId: req.user._id,
            senderName: req.user.name,
            senderAvatarUrl: req.user.avatarUrl || "",
            content: validation.data.content,
        });
        // Broadcast the saved message to everyone in this room.
        const io = req.app.get("io");

        io?.to(`room:${roomId}`).emit(
            "chat:message",
            message.toObject()
        );

        return res.status(201).json({
            success: true,
            message: "Message sent successfully.",
            data: message,
        });
    } catch (error) {
        process.stderr.write(
            `Send chat message error: ${error.message}\n`
        );

        return res.status(500).json({
            success: false,
            message: "Unable to send message.",
        });
    }
};

// Retrieve paginated chat history.
// Archived rooms can still retrieve their previous messages.
export const getRoomMessages = async (req, res) => {
    try {
        const { roomId } = req.params;

        if (!validateRoomId(roomId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid room ID.",
            });
        }

        const membership = await getRoomMembership(
            roomId,
            req.user._id
        );

        if (!membership) {
            return res.status(403).json({
                success: false,
                message: "You do not have access to this room.",
            });
        }

        const roomExists = await Room.exists({
            _id: roomId,
        });

        if (!roomExists) {
            return res.status(404).json({
                success: false,
                message: "Room not found.",
            });
        }

        const parsedPage = Number.parseInt(req.query.page, 10);
        const parsedLimit = Number.parseInt(req.query.limit, 10);

        const page =
            Number.isInteger(parsedPage) && parsedPage > 0
                ? parsedPage
                : 1;

        const limit =
            Number.isInteger(parsedLimit) && parsedLimit > 0
                ? Math.min(parsedLimit, 100)
                : 50;

        const skip = (page - 1) * limit;

        const [messages, total] = await Promise.all([
            ChatMessage.find({ roomId })
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),

            ChatMessage.countDocuments({ roomId }),
        ]);

        // Return messages in chronological order for display.
        messages.reverse();

        return res.status(200).json({
            success: true,
            messages,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
                hasMore: skip + messages.length < total,
            },
        });
    } catch (error) {
        process.stderr.write(
            `Get chat messages error: ${error.message}\n`
        );

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve chat messages.",
        });
    }
};