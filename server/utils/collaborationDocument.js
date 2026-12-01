import mongoose from "mongoose";

export const createDocumentName = (roomId, fileId) => {
  return `${roomId}:${fileId}`;
};

export const createPresenceDocumentName = (roomId) => {
  return `room-presence:${roomId}`;
};

export const parsePresenceDocumentName = (documentName) => {
  if (typeof documentName !== "string") {
    throw new Error("Invalid presence document name.");
  }

  const prefix = "room-presence:";

  if (!documentName.startsWith(prefix)) {
    throw new Error("Invalid presence document name.");
  }

  const roomId = documentName.slice(prefix.length);

  if (!mongoose.isValidObjectId(roomId)) {
    throw new Error("Invalid presence room identifier.");
  }

  return { roomId };
};

export const parseDocumentName = (documentName) => {
  if (typeof documentName !== "string") {
    throw new Error("Invalid collaboration document name.");
  }

  const parts = documentName.split(":");

  if (parts.length !== 2) {
    throw new Error("Invalid collaboration document name.");
  }

  const [roomId, fileId] = parts;

  if (
    !mongoose.isValidObjectId(roomId) ||
    !mongoose.isValidObjectId(fileId)
  ) {
    throw new Error("Invalid collaboration document identifiers.");
  }

  return { roomId, fileId };
};