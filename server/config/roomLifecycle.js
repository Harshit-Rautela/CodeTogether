import Room from "../models/Room.js";
import { closeRoomConnections } from "../services/roomConnectionService.js";

const INACTIVITY_DAYS = 90;
const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

let scheduler = null;

export const archiveInactiveRooms = async () => {
  const cutoff = new Date(
    Date.now() - INACTIVITY_DAYS * 24 * 60 * 60 * 1000
  );

  // The second condition also handles older rooms created before
  // lastActivityAt was introduced.
  const inactiveRooms = await Room.find({
    status: "active",
    $or: [
      { lastActivityAt: { $lte: cutoff } },
      {
        lastActivityAt: { $exists: false },
        createdAt: { $lte: cutoff },
      },
    ],
  })
    .select("_id")
    .lean();

  let archivedCount = 0;

  for (const candidate of inactiveRooms) {
    try {
      const room = await Room.findOneAndUpdate(
        {
          _id: candidate._id,
          status: "active",
          $or: [
            { lastActivityAt: { $lte: cutoff } },
            {
              lastActivityAt: { $exists: false },
              createdAt: { $lte: cutoff },
            },
          ],
        },
        {
          $set: {
            status: "archived",
            archivedAt: new Date(),
          },
        },
        { new: true }
      ).select("_id").lean();

      // Another request may have updated the room while this
      // scheduler was running.
      if (!room) continue;

      await closeRoomConnections(room._id);
      archivedCount += 1;
    } catch (error) {
      process.stderr.write(
        `Unable to auto-archive room ${candidate._id}: ${error.message}\n`
      );
    }
  }

  if (archivedCount > 0) {
    process.stdout.write(
      `Automatically archived ${archivedCount} inactive room(s).\n`
    );
  }

  return archivedCount;
};

export const startRoomLifecycleScheduler = () => {
  if (scheduler) return;

  // Run once on startup, then once every 24 hours.
  archiveInactiveRooms().catch((error) => {
    process.stderr.write(
      `Room lifecycle check failed: ${error.message}\n`
    );
  });

  scheduler = setInterval(() => {
    archiveInactiveRooms().catch((error) => {
      process.stderr.write(
        `Room lifecycle check failed: ${error.message}\n`
      );
    });
  }, CHECK_INTERVAL_MS);

  // The timer should not prevent Node from shutting down.
  scheduler.unref();
};

export const stopRoomLifecycleScheduler = () => {
  if (!scheduler) return;

  clearInterval(scheduler);
  scheduler = null;
};