import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";

import authRoutes from "./routes/authRoutes.js";
import roomRoutes from "./routes/roomRoutes.js";
import roomFileRoutes from "./routes/roomFileRoutes.js";
import collaborationRoutes from "./routes/collaborationRoutes.js";
import chatRoutes from "./routes/chatRoutes.js";
import executionRoutes from "./routes/executionRoutes.js";
const app = express();

app.use(helmet());

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true,
  })
);

app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

app.use("/api/auth", authRoutes);
app.use("/api/rooms", roomRoutes);
app.use("/api/rooms", roomFileRoutes);
app.use("/api/rooms", collaborationRoutes);
app.use("/api/rooms", chatRoutes);
app.use("/api/rooms", executionRoutes);

app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "CodeTogether API is running",
  });
});

export default app;