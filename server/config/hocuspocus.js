import jwt from "jsonwebtoken";
import * as Y from "yjs";

import { Server } from "@hocuspocus/server";

import User from "../models/User.js";
import Room from "../models/Room.js";
import RoomMember from "../models/RoomMember.js";
import RoomFile from "../models/RoomFile.js";
import RoomDocument from "../models/RoomDocument.js";
import {
  parseDocumentName,
  parsePresenceDocumentName,
} from "../utils/collaborationDocument.js";

const MAX_FILE_CONTENT_LENGTH = 1000000;

// --------------------------------------------------
// ROOM AND FILE ACCESS VALIDATION
// --------------------------------------------------

const validateDocumentAccess = async (roomId, fileId, userId) => {
  if (!userId) {
    throw new Error("Authentication required.");
  }

  const [room, membership, file] = await Promise.all([
    Room.findById(roomId).select("_id status").lean(),

    RoomMember.findOne({ roomId, userId }).select("_id").lean(),

    RoomFile.findOne({ _id: fileId, roomId }).select("_id").lean(),
  ]);

  if (!room || room.status !== "active" || !membership || !file) {
    throw new Error("You are not authorized to access this document.");
  }
};

const isPresenceDocument = (documentName) => {
  return (
    typeof documentName === "string" &&
    documentName.startsWith("room-presence:")
  );
};

const validateRoomPresenceAccess = async (roomId, userId) => {
  if (!userId) {
    throw new Error("Authentication required.");
  }

  const [room, membership] = await Promise.all([
    Room.findById(roomId)
      .select("_id status")
      .lean(),

    RoomMember.findOne({
      roomId,
      userId,
    })
      .select("_id")
      .lean(),
  ]);

  if (!room || !membership) {
    throw new Error(
      "You are not authorized to access this room's presence."
    );
  }
};

// --------------------------------------------------
// MONGODB BINARY STATE HANDLING
// --------------------------------------------------

const getStoredState = (state) => {
  if (!state) return Buffer.alloc(0);

  if (Buffer.isBuffer(state)) return state;

  if (
    state._bsontype === "Binary" &&
    typeof state.value === "function"
  ) {
    const binaryValue = state.value();

    return Buffer.isBuffer(binaryValue)
      ? binaryValue
      : Buffer.from(binaryValue);
  }

  if (
    state._bsontype === "Binary" &&
    Buffer.isBuffer(state.buffer)
  ) {
    return state.buffer.subarray(
      0,
      state.position ?? state.buffer.length
    );
  }

  if (state instanceof Uint8Array || ArrayBuffer.isView(state)) {
    return Buffer.from(
      state.buffer,
      state.byteOffset,
      state.byteLength
    );
  }

  if (state instanceof ArrayBuffer) {
    return Buffer.from(state);
  }

  return Buffer.from(state);
};

// --------------------------------------------------
// YJS DOCUMENT CREATION AND RECOVERY
// --------------------------------------------------

const createDocumentFromFile = (document, content) => {
  const text = content || "";
  const sharedText = document.getText("content");

  if (text.length > 0 && sharedText.length === 0) {
    sharedText.insert(0, text);
  }

  return document;
};

const loadStoredState = (document, state) => {
  const storedState = getStoredState(state);

  if (storedState.length === 0) {
    throw new Error("Stored Yjs state is empty.");
  }

  Y.decodeUpdate(storedState);
  Y.applyUpdate(document, storedState);

  return document;
};

// --------------------------------------------------
// CONTRIBUTION TRACKING
// --------------------------------------------------

const shadowDocuments = new Map();
const contributionQueues = new Map();

const CONTRIBUTOR_COLORS = [
  "#A78BFA",
  "#38BDF8",
  "#34D399",
  "#FBBF24",
  "#FB7185",
  "#F472B6",
  "#818CF8",
  "#2DD4BF",
];

const getContributorColor = (userId) => {
  const id = String(userId);
  let hash = 0;

  for (let index = 0; index < id.length; index += 1) {
    hash = (hash * 31 + id.charCodeAt(index)) | 0;
  }

  return CONTRIBUTOR_COLORS[
    (hash >>> 0) % CONTRIBUTOR_COLORS.length
  ];
};

// Create a shadow document containing exactly the same Yjs state
// as the Hocuspocus-managed document.
//
// Incoming updates are applied to this shadow document so that we
// can inspect the exact text delta produced by each update.
const rememberDocument = (documentName, document) => {
  const previousShadow = shadowDocuments.get(documentName);

  if (previousShadow) {
    previousShadow.destroy();
  }

  const shadowDocument = new Y.Doc();

  const state = Y.encodeStateAsUpdate(document);
  Y.applyUpdate(shadowDocument, state);

  shadowDocuments.set(documentName, shadowDocument);

  return document;
};

// Extract inserted text ranges from a Y.Text delta.
//
// Delta operations look like:
//   { retain: 10 }
//   { delete: 4 }
//   { insert: "hello" }
//
// The index advances for retained and inserted text.
// Deleted text does not advance the resulting document index.
const getInsertedRangesFromDelta = (delta) => {
  const ranges = [];
  let index = 0;

  for (const operation of delta) {
    if (typeof operation.retain === "number") {
      index += operation.retain;
      continue;
    }

    if (typeof operation.delete === "number") {
      continue;
    }

    if (typeof operation.insert === "string") {
      const length = operation.insert.length;

      if (length > 0) {
        ranges.push({
          start: index,
          end: index + length,
        });

        index += length;
      }

      continue;
    }

    // This application stores plain text in Y.Text.
    // Non-string inserts are deliberately not attributed.
  }

  return ranges;
};

// Apply one incoming Yjs update to the shadow document and
// collect the exact inserted ranges.
//
// This function is synchronous. It must run before any database
// await so that updates are processed against the correct state.
const prepareContributionRanges = ({
  documentName,
  document,
  update,
}) => {
  if (!update || !(update instanceof Uint8Array)) {
    return [];
  }

  const shadowDocument = shadowDocuments.get(documentName);

  if (!shadowDocument) {
    process.stderr.write(
      `[Contribution] Shadow document not found for ${documentName}\n`
    );

    return [];
  }

  const shadowText = shadowDocument.getText("content");
  const liveText = document.getText("content");

  let insertedRanges = [];

  const handleTextChange = (event) => {
    insertedRanges = getInsertedRangesFromDelta(event.delta);
  };

  shadowText.observe(handleTextChange);

  try {
    Y.applyUpdate(shadowDocument, update);
  } finally {
    shadowText.unobserve(handleTextChange);
  }

  // Both documents should now contain the same text.
  // If they do not, the indexes cannot safely be used to create
  // relative positions in the live document.
  if (shadowText.toString() !== liveText.toString()) {
    process.stderr.write(
      `[Contribution] Shadow/live document mismatch for ${documentName}. Skipping attribution for this update.\n`
    );

    return [];
  }

  const contributions = [];

  for (const range of insertedRanges) {
    if (
      range.start < 0 ||
      range.end <= range.start ||
      range.end > liveText.length
    ) {
      continue;
    }

    const startPosition =
      Y.createRelativePositionFromTypeIndex(
        liveText,
        range.start
      );

    const endPosition =
      Y.createRelativePositionFromTypeIndex(
        liveText,
        range.end
      );

    contributions.push({
      start: Buffer.from(
        Y.encodeRelativePosition(startPosition)
      ).toString("base64"),

      end: Buffer.from(
        Y.encodeRelativePosition(endPosition)
      ).toString("base64"),
    });
  }

  return contributions;
};

// Serialize MongoDB contribution writes per document.
const enqueueContribution = (documentName, task) => {
  const previousTask =
    contributionQueues.get(documentName) || Promise.resolve();

  const currentTask = previousTask
    .catch(() => {
      // Continue the queue if an earlier write failed.
    })
    .then(task);

  contributionQueues.set(documentName, currentTask);

  return currentTask.finally(() => {
    if (contributionQueues.get(documentName) === currentTask) {
      contributionQueues.delete(documentName);
    }
  });
};

// --------------------------------------------------
// PERSIST CONTRIBUTIONS
// --------------------------------------------------

const saveContributions = async ({
  documentName,
  userId,
  ranges,
}) => {
  if (!userId || ranges.length === 0) {
    return;
  }

  const { roomId, fileId } = parseDocumentName(documentName);

  const [room, membership, file, user] = await Promise.all([
    Room.findOne({
      _id: roomId,
      status: "active",
    })
      .select("_id")
      .lean(),

    RoomMember.findOne({
      roomId,
      userId,
    })
      .select("_id")
      .lean(),

    RoomFile.findOne({
      _id: fileId,
      roomId,
    })
      .select("_id")
      .lean(),

    User.findById(userId)
      .select("_id name")
      .lean(),
  ]);

  if (!room || !membership || !file || !user) {
    process.stderr.write(
      `[Contribution] Validation failed for user ${userId}, file ${fileId}\n`
    );

    return;
  }

  const color = getContributorColor(user._id.toString());

  const contributions = ranges.map((range) => ({
    userId: user._id,
    userName: user.name,
    color,
    start: range.start,
    end: range.end,
    createdAt: new Date(),
  }));

  const result = await RoomDocument.updateOne(
    {
      roomId,
      fileId,
    },
    {
      $push: {
        contributions: {
          $each: contributions,
        },
      },
    }
  );

  if (result.matchedCount === 0) {
    process.stderr.write(
      `[Contribution] RoomDocument not found for file ${fileId}\n`
    );

    return;
  }

  process.stdout.write(
    `[Contribution] Saved ${contributions.length} range(s) for ${user.name} in file ${fileId}\n`
  );
};

// --------------------------------------------------
// HOCUSPOCUS SERVER
// --------------------------------------------------

const hocuspocus = new Server({
  port: Number(process.env.COLLAB_PORT) || 1234,
  address: "0.0.0.0",
  name: "CodeTogether Collaboration Server",

  debounce: 2000,
  maxDebounce: 10000,

  // ------------------------------------------------
  // MESSAGE AUTHORIZATION
  // ------------------------------------------------

  async beforeHandleMessage({
    documentName,
    context,
  }) {
    if (isPresenceDocument(documentName)) {
      const { roomId } = parsePresenceDocumentName(documentName);

      await validateRoomPresenceAccess(
        roomId,
        context?.userId
      );

      return;
    }

    const { roomId, fileId } = parseDocumentName(documentName);

    await validateDocumentAccess(
      roomId,
      fileId,
      context?.userId
    );
  },
  // ------------------------------------------------
  // COLLABORATION AUTHENTICATION
  // ------------------------------------------------

  async onAuthenticate({
    documentName,
    token,
  }) {
    if (!token || !process.env.COLLAB_JWT_SECRET) {
      throw new Error(
        "Collaboration authentication required."
      );
    }

    const decoded = jwt.verify(
      token,
      process.env.COLLAB_JWT_SECRET,
      {
        issuer: "codetogether",
        audience: "codetogether-collaboration",
      }
    );

    // ----------------------------------------------
    // ROOM PRESENCE AUTHENTICATION
    // ----------------------------------------------

    if (isPresenceDocument(documentName)) {
      const { roomId } = parsePresenceDocumentName(documentName);

      if (
        decoded.purpose !== "room-presence" ||
        decoded.roomId !== roomId ||
        !decoded.sub
      ) {
        throw new Error("Invalid room presence token.");
      }

      await validateRoomPresenceAccess(
        roomId,
        decoded.sub
      );

      return {
        userId: decoded.sub,
        roomId,
        purpose: "room-presence",
      };
    }

    // ----------------------------------------------
    // FILE COLLABORATION AUTHENTICATION
    // ----------------------------------------------

    const { roomId, fileId } = parseDocumentName(documentName);

    if (
      decoded.purpose !== "collaboration" ||
      decoded.roomId !== roomId ||
      decoded.fileId !== fileId ||
      !decoded.sub
    ) {
      throw new Error("Invalid collaboration token.");
    }

    await validateDocumentAccess(
      roomId,
      fileId,
      decoded.sub
    );

    return {
      userId: decoded.sub,
      roomId,
      fileId,
      purpose: "collaboration",
    };
  },

  // ------------------------------------------------
  // DOCUMENT LOADING
  // ------------------------------------------------

  async onLoadDocument({
    documentName,
    document,
  }) {
    if (isPresenceDocument(documentName)) {
      const { roomId } = parsePresenceDocumentName(documentName);

      process.stdout.write(
        `[onLoadDocument] Initialized room presence for ${roomId}.\n`
      );

      return document;
    }

    const { roomId, fileId } = parseDocumentName(documentName);

    const [room, file, existingDocument] = await Promise.all([
      Room.findById(roomId)
        .select("_id status")
        .lean(),

      RoomFile.findOne({
        _id: fileId,
        roomId,
      })
        .select("content")
        .lean(),

      RoomDocument.findOne({
        roomId,
        fileId,
      }).lean(),
    ]);

    if (!room || room.status !== "active") {
      throw new Error(
        "This room is not available for editing."
      );
    }

    if (!file) {
      throw new Error("Room file no longer exists.");
    }

    // CASE 1: Existing document with a non-empty Yjs state.
    if (existingDocument) {
      const storedState = getStoredState(
        existingDocument.state
      );

      if (storedState.length > 0) {
        try {
          loadStoredState(document, storedState);

          process.stdout.write(
            `[onLoadDocument] Successfully loaded document ${fileId}.\n`
          );

          return rememberDocument(documentName, document);
        } catch (error) {
          process.stderr.write(
            `[onLoadDocument] Invalid Yjs state for ${fileId}: ${error.stack || error.message}\n`
          );

          throw error;
        }
      }

      // CASE 2: Existing record with an empty state.
      // Recover from RoomFile.content.
      process.stdout.write(
        `[onLoadDocument] Empty existing state detected for ${fileId}. Attempting recovery.\n`
      );

      createDocumentFromFile(document, file.content);

      const recoveredState = Buffer.from(
        Y.encodeStateAsUpdate(document)
      );

      const recoveryResult = await RoomDocument.updateOne(
        {
          _id: existingDocument._id,
          state: existingDocument.state,
        },
        {
          $set: {
            state: recoveredState,
          },
        }
      );

      if (recoveryResult.modifiedCount === 1) {
        process.stdout.write(
          `[onLoadDocument] Successfully recovered document ${fileId}.\n`
        );

        return rememberDocument(documentName, document);
      }

      // Another connection may have repaired the state first.
      const latestDocument = await RoomDocument.findOne({
        roomId,
        fileId,
      }).lean();

      if (!latestDocument) {
        throw new Error(
          "Document disappeared during recovery."
        );
      }

      const latestState = getStoredState(latestDocument.state);

      if (latestState.length === 0) {
        throw new Error(
          "Document recovery was superseded by another empty state."
        );
      }

      try {
        loadStoredState(document, latestState);

        process.stdout.write(
          `[onLoadDocument] Loaded document after concurrent recovery ${fileId}.\n`
        );

        return rememberDocument(documentName, document);
      } catch (error) {
        process.stderr.write(
          `[onLoadDocument] Failed concurrent recovery for ${fileId}: ${error.stack || error.message}\n`
        );

        throw error;
      }
    }

    // CASE 3: No RoomDocument record exists.
    createDocumentFromFile(document, file.content);

    const initialState = Buffer.from(
      Y.encodeStateAsUpdate(document)
    );

    try {
      await RoomDocument.create({
        roomId,
        fileId,
        state: initialState,
      });

      process.stdout.write(
        `[onLoadDocument] Initialized new document ${fileId}.\n`
      );

      return rememberDocument(documentName, document);
    } catch (error) {
      if (error.code !== 11000) {
        throw error;
      }

      // Another connection initialized the document first.
      process.stdout.write(
        `[onLoadDocument] Concurrent initialization detected for ${fileId}.\n`
      );

      const latestDocument = await RoomDocument.findOne({
        roomId,
        fileId,
      }).lean();

      if (!latestDocument) {
        throw new Error(
          "Unable to retrieve the concurrently initialized document."
        );
      }

      const concurrentState = getStoredState(
        latestDocument.state
      );

      if (concurrentState.length === 0) {
        const recoveredDocument = createDocumentFromFile(
          new Y.Doc(),
          file.content
        );

        const recoveredState = Buffer.from(
          Y.encodeStateAsUpdate(recoveredDocument)
        );

        const recoveryResult = await RoomDocument.updateOne(
          {
            _id: latestDocument._id,
            state: latestDocument.state,
          },
          {
            $set: {
              state: recoveredState,
            },
          }
        );

        if (recoveryResult.modifiedCount === 1) {
          Y.applyUpdate(document, recoveredState);
          recoveredDocument.destroy();

          process.stdout.write(
            `[onLoadDocument] Successfully recovered concurrent document ${fileId}.\n`
          );

          return rememberDocument(documentName, document);
        }

        recoveredDocument.destroy();

        const refreshedDocument = await RoomDocument.findOne({
          roomId,
          fileId,
        }).lean();

        if (!refreshedDocument) {
          throw new Error(
            "Unable to retrieve the recovered document."
          );
        }

        const refreshedState = getStoredState(
          refreshedDocument.state
        );

        if (refreshedState.length === 0) {
          throw new Error(
            "Concurrent document recovery was superseded. Retry loading the document."
          );
        }

        loadStoredState(document, refreshedState);

        return rememberDocument(documentName, document);
      }

      try {
        loadStoredState(document, concurrentState);

        process.stdout.write(
          `[onLoadDocument] Successfully loaded concurrent document ${fileId}.\n`
        );

        return rememberDocument(documentName, document);
      } catch (decodeError) {
        process.stderr.write(
          `[onLoadDocument] Invalid concurrent state for ${fileId}: ${decodeError.stack || decodeError.message}\n`
        );

        throw decodeError;
      }
    }
  },

  // ------------------------------------------------
  // CONTRIBUTION RECORDING
  // ------------------------------------------------

  async onChange({
    documentName,
    document,
    update,
    transactionOrigin,
    connection,
  }) {
    if (isPresenceDocument(documentName)) {
      return;
    }
    try {
      // Every update must be applied to the shadow document,
      // including server-originated updates that we do not attribute.
      //
      // Only a genuine client connection can establish the author.

      const isClientUpdate =
        transactionOrigin?.source === "connection";

      const userId = isClientUpdate
        ? connection?.context?.userId
        : null;

      // Apply the update and calculate its inserted ranges
      // synchronously, before waiting for MongoDB.
      const ranges = prepareContributionRanges({
        documentName,
        document,
        update,
      });

      if (!isClientUpdate || !userId || ranges.length === 0) {
        return;
      }

      // Queue only the database operation.
      // Relative positions have already been prepared.
      await enqueueContribution(
        documentName,
        async () => {
          await saveContributions({
            documentName,
            userId,
            ranges,
          });
        }
      );
    } catch (error) {
      process.stderr.write(
        `[onChange] Contribution recording failed: ${error.stack || error.message}\n`
      );
    }
  },

  // ------------------------------------------------
  // DOCUMENT PERSISTENCE
  // ------------------------------------------------

  async onStoreDocument({
    documentName,
    document,
  }) {
    if (isPresenceDocument(documentName)) {
      return;
    }
    const { roomId, fileId } = parseDocumentName(documentName);

    const content = document
      .getText("content")
      .toString();

    if (content.length > MAX_FILE_CONTENT_LENGTH) {
      throw new Error(
        "Document exceeds the maximum allowed file size."
      );
    }

    const state = Buffer.from(
      Y.encodeStateAsUpdate(document)
    );

    const room = await Room.findOne({
      _id: roomId,
      status: "active",
    })
      .select("_id")
      .lean();

    if (!room) {
      return;
    }

    const fileUpdate = await RoomFile.updateOne(
      {
        _id: fileId,
        roomId,
      },
      {
        $set: {
          content,
        },
      }
    );

    if (fileUpdate.matchedCount === 0) {
      return;
    }

    await RoomDocument.findOneAndUpdate(
      {
        roomId,
        fileId,
      },
      {
        $set: {
          state,
        },
      },
      {
        upsert: true,
        new: true,
        runValidators: true,
      }
    );

    await Room.updateOne(
      {
        _id: roomId,
        status: "active",
      },
      {
        $set: {
          lastActivityAt: new Date(),
        },
      }
    );
  },

  // ------------------------------------------------
  // DOCUMENT CLEANUP
  // ------------------------------------------------

  afterUnloadDocument({
    documentName,
  }) {
    const shadowDocument = shadowDocuments.get(documentName);

    if (shadowDocument) {
      shadowDocument.destroy();
      shadowDocuments.delete(documentName);
    }

    // Do not clear a pending contribution queue.
    // Its database operations must be allowed to finish.
  },
});

export default hocuspocus;