import archiver from "archiver";

import RoomFile from "../models/RoomFile.js";
import hocuspocus from "../config/hocuspocus.js";

import {
  createDocumentName,
} from "../utils/collaborationDocument.js";

// Prevent unsafe ZIP entry names.
const isSafeFilename = (filename) => {
  return (
    typeof filename === "string" &&
    filename.length > 0 &&
    filename !== "." &&
    filename !== ".." &&
    !/[<>:"/\\|?*\x00-\x1F]/.test(filename) &&
    !/[. ]$/.test(filename) &&
    !/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(filename)
  );
};

// Generate a safe ZIP download filename.
export const getProjectZipName = (roomName) => {
  const safeName = String(roomName || "project")
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return `${safeName || "project"}.zip`;
};

// Retrieve the latest available content for a file.
const getLatestFileContent = (roomId, file) => {
  const documentName = createDocumentName(
    roomId.toString(),
    file._id.toString()
  );

  const liveDocument =
    hocuspocus.hocuspocus.documents.get(documentName);

  // Prefer live collaborative content over MongoDB.
  if (liveDocument) {
    return liveDocument
      .getText("content")
      .toString();
  }

  // Fall back to persisted content.
  return file.content ?? "";
};

// Retrieve all project files and their latest content.
export const getProjectFiles = async (roomId) => {
  const files = await RoomFile.find({ roomId })
    .select("_id name content")
    .sort({ name: 1 })
    .lean();

  const usedNames = new Set();

  return files.map((file) => {
    if (!isSafeFilename(file.name)) {
      throw new Error(
        `Unsafe project filename: ${file.name}`
      );
    }

    const normalizedName = file.name.toLowerCase();

    if (usedNames.has(normalizedName)) {
      throw new Error(
        `Conflicting project filename: ${file.name}`
      );
    }

    usedNames.add(normalizedName);

    return {
      name: file.name,
      content: getLatestFileContent(roomId, file),
    };
  });
};

// Generate and stream the ZIP archive.
export const streamProjectZip = async (
  files,
  response
) => {
  const archive = archiver("zip", {
    zlib: {
      level: 6,
    },
  });

  await new Promise((resolve, reject) => {
    const handleError = (error) => {
      reject(error);
      archive.abort();
    };

    archive.on("error", handleError);
    archive.on("warning", handleError);

    response.once("error", handleError);
    response.once("finish", resolve);

    response.once("close", () => {
      if (!response.writableFinished) {
        handleError(
          new Error("Download connection closed.")
        );
      }
    });

    archive.pipe(response);

    for (const file of files) {
      archive.append(file.content, {
        name: file.name,
      });
    }

    archive.finalize().catch(handleError);
  });
};