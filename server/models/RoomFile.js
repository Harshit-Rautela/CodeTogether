
import mongoose from "mongoose";

const roomFileSchema = new mongoose.Schema(
  {
    roomId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Room",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    language: {
      type: String,
      required: true,
      enum: [
        "javascript",
        "typescript",
        "python",
        "java",
        "cpp",
        "html",
        "css",
      ],
    },
    content: {
      type: String,
      default: "",
      maxlength: 1000000,
    },
  },
  { timestamps: true }
);

roomFileSchema.index(
  { roomId: 1, name: 1 },
  { unique: true }
);

const RoomFile = mongoose.model("RoomFile", roomFileSchema);

export default RoomFile;
