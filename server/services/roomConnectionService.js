import RoomFile from "../models/RoomFile.js";
import hocuspocus from "../config/hocuspocus.js";
import { createDocumentName } from "../utils/collaborationDocument.js";

export const closeRoomConnections = async (roomId, fileIds = null) => {
  let ids = fileIds;

  if (!ids) {
    const files = await RoomFile.find({ roomId })
      .select("_id")
      .lean();

    ids = files.map((file) => file._id);
  }

  for (const fileId of ids) {
    const documentName = createDocumentName(
      roomId.toString(),
      fileId.toString()
    );

    // The built-in Server exposes the underlying Hocuspocus
    // instance through its .hocuspocus property.
    hocuspocus.hocuspocus.closeConnections(documentName);
  }
};