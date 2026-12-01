import { Server } from "socket.io";
import {parseCookie} from "cookie";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

import User from "../models/User.js";
import Room from "../models/Room.js";
import RoomMember from "../models/RoomMember.js";

const initializeSocketServer = (httpServer) => {
  const io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL || "http://localhost:5173",
      credentials: true,
    },
  });

  // Authenticate every incoming socket connection.
  io.use(async (socket, next) => {
    try {
      const cookieHeader = socket.handshake.headers.cookie;

      if (!cookieHeader) {
        return next(new Error("Authentication required."));
      }

      const cookies = parseCookie(cookieHeader);
      const token = cookies.token;

      if (!token) {
        return next(new Error("Authentication required."));
      }

      const decoded = jwt.verify(
        token,
        process.env.JWT_SECRET
      );

      const user = await User.findById(decoded.userId)
        .select("_id name email avatarUrl")
        .lean();

      if (!user) {
        return next(new Error("User account not found."));
      }

      socket.data.user = user;

      next();
    } catch (error) {
      process.stderr.write(
        `[Socket Authentication Error]
    Name: ${error.name}
    Message: ${error.message}
    JWT_SECRET configured: ${Boolean(process.env.JWT_SECRET)}
    \n`
      );

      next(new Error("Invalid or expired authentication token."));
    }
  });

  io.on("connection", (socket) => {
    const user = socket.data.user;

    process.stdout.write(
      `Socket connected: ${user.name} (${socket.id})\n`
    );

    // Join a room's chat channel after checking membership.
    socket.on("room:join", async (payload, acknowledge) => {
      const respond =
        typeof acknowledge === "function"
          ? acknowledge
          : () => { };

      try {
        const roomId =
          typeof payload === "string"
            ? payload
            : payload?.roomId;

        if (!mongoose.isValidObjectId(roomId)) {
          return respond({
            success: false,
            message: "Invalid room ID.",
          });
        }

        const [room, membership] = await Promise.all([
          Room.exists({ _id: roomId }),
          RoomMember.exists({
            roomId,
            userId: user._id,
          }),
        ]);

        if (!room) {
          return respond({
            success: false,
            message: "Room not found.",
          });
        }

        if (!membership) {
          return respond({
            success: false,
            message: "You do not have access to this room.",
          });
        }

        const channel = `room:${roomId}`;

        await socket.join(channel);

        respond({
          success: true,
          message: "Joined room successfully.",
          roomId,
        });
      } catch (error) {
        process.stderr.write(
          `Socket room join error: ${error.message}\n`
        );

        respond({
          success: false,
          message: "Unable to join room.",
        });
      }
    });

    // Leave a room's chat channel.
    socket.on("room:leave", async (payload, acknowledge) => {
      const respond =
        typeof acknowledge === "function"
          ? acknowledge
          : () => { };

      try {
        const roomId =
          typeof payload === "string"
            ? payload
            : payload?.roomId;

        if (!mongoose.isValidObjectId(roomId)) {
          return respond({
            success: false,
            message: "Invalid room ID.",
          });
        }

        await socket.leave(`room:${roomId}`);

        respond({
          success: true,
          message: "Left room successfully.",
          roomId,
        });
      } catch (error) {
        process.stderr.write(
          `Socket room leave error: ${error.message}\n`
        );

        respond({
          success: false,
          message: "Unable to leave room.",
        });
      }
    });

    socket.on("disconnect", (reason) => {
      process.stdout.write(
        `Socket disconnected: ${user.name} (${reason})\n`
      );
    });
  });

  return io;
};

export default initializeSocketServer;