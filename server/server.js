import "dotenv/config";

import { createServer } from "node:http";

import app from "./app.js";
import connectDB from "./config/db.js";
import hocuspocus from "./config/hocuspocus.js";
import initializeSocketServer from "./config/socket.js";

import {
  startRoomLifecycleScheduler,
  stopRoomLifecycleScheduler,
} from "./config/roomLifecycle.js";

const PORT = Number(process.env.PORT) || 5000;
const COLLAB_PORT = Number(process.env.COLLAB_PORT) || 1234;

let httpServer;
let io;
let isShuttingDown = false;

const closeHttpServer = async () => {
  if (!httpServer?.listening) return;

  await new Promise((resolve, reject) => {
    httpServer.close((error) => {
      if (error) {
        reject(error);
      } else {
        resolve();
      }
    });
  });
};

const closeSocketServer = async () => {
  if (!io) {
    await closeHttpServer();
    return;
  }

  await new Promise((resolve) => {
    io.close(resolve);
  });

  io = null;
};

const startServer = async () => {
  try {
    if (!process.env.COLLAB_JWT_SECRET) {
      throw new Error("COLLAB_JWT_SECRET must be configured.");
    }

    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET must be configured.");
    }

    await connectDB();

    // Start the existing collaboration server.
    await hocuspocus.listen();

    // Create one HTTP server for Express and Socket.IO.
    httpServer = createServer(app);

    io = initializeSocketServer(httpServer);

    // Make Socket.IO accessible to Express controllers.
    app.set("io", io);

    await new Promise((resolve, reject) => {
      httpServer.once("error", reject);

      httpServer.listen(PORT, () => {
        httpServer.removeListener("error", reject);
        resolve();
      });
    });

    process.stdout.write(
      `CodeTogether API running on port ${PORT}\n`
    );

    process.stdout.write(
      `CodeTogether Socket.IO server running on port ${PORT}\n`
    );

    process.stdout.write(
      `CodeTogether collaboration server running on port ${COLLAB_PORT}\n`
    );

    startRoomLifecycleScheduler();
  } catch (error) {
    process.stderr.write(
      `Server startup failed: ${error.message}\n`
    );

    stopRoomLifecycleScheduler();

    try {
      if (io) {
        await closeSocketServer();
      } else {
        await closeHttpServer();
      }
    } catch {
      // Continue shutting down the remaining services.
    }

    try {
      await hocuspocus.destroy();
    } catch {
      // The collaboration server may not have started.
    }

    process.exit(1);
  }
};

const shutdown = async (signal) => {
  if (isShuttingDown) return;

  isShuttingDown = true;

  process.stdout.write(
    `${signal} received. Shutting down servers...\n`
  );

  stopRoomLifecycleScheduler();

  try {
    await hocuspocus.destroy();
    await closeSocketServer();

    process.exit(0);
  } catch (error) {
    process.stderr.write(
      `Shutdown failed: ${error.message}\n`
    );

    process.exit(1);
  }
};

process.once("SIGINT", () => shutdown("SIGINT"));
process.once("SIGTERM", () => shutdown("SIGTERM"));

startServer();