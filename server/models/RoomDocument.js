import mongoose from "mongoose";

const contributionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    userName: {
      type: String,
      required: true,
    },
    color: {
      type: String,
      required: true,
    },
    // Base64-encoded Yjs RelativePosition values.
    start: {
      type: String,
      required: true,
    },
    end: {
      type: String,
      required: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const roomDocumentSchema = new mongoose.Schema(
  {
    roomId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Room",
      required: true,
    },
    fileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "RoomFile",
      required: true,
    },
    state: {
      type: Buffer,
      required: true,
    },
    contributions: {
      type: [contributionSchema],
      default: [],
    },
  },
  { timestamps: true }
);

roomDocumentSchema.index(
  { roomId: 1, fileId: 1 },
  { unique: true }
);

const RoomDocument = mongoose.model(
  "RoomDocument",
  roomDocumentSchema
);

export default RoomDocument;