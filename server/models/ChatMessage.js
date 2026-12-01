import mongoose from "mongoose";

const chatMessageSchema = new mongoose.Schema(
  {
    roomId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Room",
      required: true,
      index: true,
    },

    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // Store a snapshot so historical messages retain
    // the sender's identity if their profile changes.
    senderName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    senderAvatarUrl: {
      type: String,
      default: "",
    },

    content: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 2000,
    },
  },
  {
    timestamps: true,
  }
);

// Efficient chronological message retrieval within a room.
chatMessageSchema.index({
  roomId: 1,
  createdAt: -1,
  _id: -1,
});

const ChatMessage = mongoose.model(
  "ChatMessage",
  chatMessageSchema
);

export default ChatMessage;