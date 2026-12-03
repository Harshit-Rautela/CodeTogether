
import mongoose from "mongoose";
import { z } from "zod";

import Room from "../models/Room.js";
import RoomMember from "../models/RoomMember.js";

const COMPILER_IDS = {
  python: "python-3.14",
  cpp: "g++-15",
  java: "openjdk-25",
};

const executeCodeSchema = z.object({
  language: z.enum(["python", "cpp", "java"]),
  code: z.string().min(1).max(100 * 1024),
  input: z.string().max(100 * 1024).optional().default(""),
});

export const executeCode = async (req, res) => {
  try {
    const { roomId } = req.params;

    // Validate room ID.
    if (!mongoose.isValidObjectId(roomId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid room ID.",
      });
    }

    // Validate request body.
    const validation = executeCodeSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid execution request.",
        errors: validation.error.flatten().fieldErrors,
      });
    }

    const { language, code, input } = validation.data;

    // Select compiler based on language.
    const compiler = COMPILER_IDS[language];

    // Verify room membership.
    const membership = await RoomMember.findOne({
      roomId,
      userId: req.user._id,
    }).lean();

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to this room.",
      });
    }

    // Only active rooms can execute code.
    const room = await Room.findOne({
      _id: roomId,
      status: "active",
    });

    if (!room) {
      return res.status(404).json({
        success: false,
        message: "Room not found or is archived.",
      });
    }

    // Check server configuration.
    if (!process.env.ONLINECOMPILER_API_KEY) {
      return res.status(500).json({
        success: false,
        message: "Code execution service is not configured.",
      });
    }

    // Execute code through OnlineCompiler.
    const compilerResponse = await fetch(
      process.env.ONLINECOMPILER_API_URL ||
        "https://api.onlinecompiler.io/api/run-code-sync/",
      {
        method: "POST",
        headers: {
          Authorization: process.env.ONLINECOMPILER_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          compiler,
          code,
          input,
          time_limit: 10,
        }),
        signal: AbortSignal.timeout(35000),
      }
    );

    const result = await compilerResponse.json();

    if (!compilerResponse.ok) {
      if (compilerResponse.status === 429) {
        return res.status(429).json({
          success: false,
          message:
            "Execution limit reached. Please wait a moment and try again.",
        });
      }

      process.stderr.write(
        `OnlineCompiler API error: ${compilerResponse.status}\n`
      );

      return res.status(502).json({
        success: false,
        message: "The code execution service could not process your request.",
      });
    }

    // Update room activity after a successful API response.
    await Room.updateOne(
      { _id: roomId, status: "active" },
      { $set: { lastActivityAt: new Date() } }
    );

    return res.status(200).json({
      success: true,
      result: {
        output: result.output || "",
        error: result.error || "",
        status: result.status || "unknown",
        exitCode: result.exit_code ?? null,
        time: result.time || null,
        memory: result.memory || null,
        truncated: result.truncated || false,
      },
    });
  } catch (error) {
    if (
      error.name === "TimeoutError" ||
      error.name === "AbortError"
    ) {
      return res.status(504).json({
        success: false,
        message: "The execution service took too long to respond.",
      });
    }

    process.stderr.write(
      `Code execution error: ${error.message}\n`
    );

    return res.status(500).json({
      success: false,
      message: "Unable to execute code.",
    });
  }
};
