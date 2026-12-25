const express = require("express");
const multer = require("multer");
const mongoose = require("mongoose");
const { EJSON } = mongoose.mongo.BSON;
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();
const MAX_BACKUP_SIZE = 200 * 1024 * 1024;
// const BACKUP_MONGO_URI =
//   process.env.MONGO_BACKUP_URI || "mongodb://127.0.0.1:27018/siddheswari_ayurveda";
const SNAPSHOT_FORMAT = "siddheswari-ayurveda-database";
const SNAPSHOT_VERSION = 1;
const COLLECTIONS = new Set([
  "companies",
  "counters",
  "customers",
  "doctors",
  "expiryreturn",
  "offers",
  "patients",
  "products",
  "purchases",
  "remedies",
  "sales",
  "salesreturn",
  "staff",
  "stocks"
]);
const MERGE_KEYS = {
  companies: "companiesCode",
  customers: "customerCode",
  doctors: "doctorCode",
  expiryreturn: "returnId",
  patients: "patientCode",
  products: "itemCode",
  purchases: "purchaseId",
  sales: "saleId",
  salesreturn: "returnId",
  staff: "username",
  stocks: "stockId",
  counters: "name"
};
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BACKUP_SIZE, files: 1 }
});

const requireAdmin = (req, res, next) => {
  if (req.user?.role?.toLowerCase() !== "admin") {
    return res.status(403).json({ message: "Administrator access is required" });
  }
  return next();
};

router.use(authMiddleware, requireAdmin);

const listAppCollections = async (database) => {
  const collections = await database
    .listCollections({}, { nameOnly: true })
    .toArray();
  return collections
    .map((collection) => collection.name)
    .filter((name) => COLLECTIONS.has(name))
    .sort();
};

const readSnapshot = async (database) => {
  const collectionNames = await listAppCollections(database);
  const collections = {};

  for (const name of collectionNames) {
    collections[name] = await database.collection(name).find({}).toArray();
  }

  return {
    format: SNAPSHOT_FORMAT,
    version: SNAPSHOT_VERSION,
    exportedAt: new Date().toISOString(),
    collections
  };
};

const validateSnapshot = (snapshot) => {
  if (
    !snapshot ||
    snapshot.format !== SNAPSHOT_FORMAT ||
    snapshot.version?.valueOf() !== SNAPSHOT_VERSION ||
    !snapshot.collections ||
    typeof snapshot.collections !== "object" ||
    Array.isArray(snapshot.collections)
  ) {
    throw new Error("This is not a supported Siddheswari Ayurveda database backup");
  }

  for (const [name, documents] of Object.entries(snapshot.collections)) {
    if (!COLLECTIONS.has(name)) {
      throw new Error(`Unsupported database collection: ${name}`);
    }
    if (!Array.isArray(documents)) {
      throw new Error(`Backup collection "${name}" must contain an array`);
    }
    for (const document of documents) {
      if (!document || typeof document !== "object" || Array.isArray(document) || document._id === undefined) {
        throw new Error(`Every document in "${name}" must be an object with an _id`);
      }
    }
  }
};

const clearAppCollections = async (database) => {
  const collectionNames = await listAppCollections(database);
  for (const name of collectionNames) {
    await database.collection(name).deleteMany({});
  }
};

const restoreSnapshot = async (database, snapshot, { replace = false } = {}) => {
  if (replace) await clearAppCollections(database);

  for (const [name, documents] of Object.entries(snapshot.collections)) {
    if (documents.length === 0) continue;

    const collection = database.collection(name);
    if (replace) {
      await collection.insertMany(documents, { ordered: true });
      continue;
    }

    const uniqueKey = MERGE_KEYS[name];
    const operations = documents.map((document) => {
      const { _id, ...fields } = document;
      const filters = [{ _id }];
      if (uniqueKey && document[uniqueKey] !== undefined && document[uniqueKey] !== null) {
        filters.push({ [uniqueKey]: document[uniqueKey] });
      }

      return {
        updateOne: {
          filter: filters.length === 1 ? filters[0] : { $or: filters },
          update: {
            $set: fields,
            $setOnInsert: { _id }
          },
          upsert: true
        }
      };
    });

    for (let index = 0; index < operations.length; index += 500) {
      await collection.bulkWrite(operations.slice(index, index + 500), { ordered: true });
    }
  }
};

router.get("/export", async (req, res) => {
  try {
    const snapshot = await readSnapshot(mongoose.connection.db);
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const json = EJSON.stringify(snapshot, null, 2, { relaxed: false });

    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="siddheswari-backup-${timestamp}.json"`
    );
    return res.send(json);
  } catch (error) {
    console.error("Database export failed:", error);
    return res.status(500).json({ message: "Failed to export database", error: error.message });
  }
});

// router.post("/copy-to-backup", async (req, res) => {
//   if (req.body?.confirmReplace !== true) {
//     return res.status(400).json({ message: "Confirm replacement of the backup database" });
//   }

//   let backupConnection;
//   try {
//     backupConnection = mongoose.createConnection(BACKUP_MONGO_URI);
//     await backupConnection.asPromise();

//     const source = mongoose.connection;
//     const destination = backupConnection;
//     if (
//       source.name === destination.name &&
//       source.host?.toLowerCase() === destination.host?.toLowerCase() &&
//       source.port === destination.port
//     ) {
//       return res.status(400).json({
//         message: "The backup destination must be a different MongoDB database"
//       });
//     }

//     const sourceSnapshot = await readSnapshot(source.db);
//     const destinationSnapshot = await readSnapshot(destination.db);
//     try {
//       await restoreSnapshot(destination.db, sourceSnapshot, { replace: true });
//     } catch (copyError) {
//       try {
//         await restoreSnapshot(destination.db, destinationSnapshot, { replace: true });
//       } catch (rollbackError) {
//         console.error("Database backup rollback failed:", rollbackError);
//         return res.status(500).json({
//           message: "Copy failed and the backup database could not be restored",
//           error: copyError.message,
//           rollbackError: rollbackError.message
//         });
//       }

//       return res.status(500).json({
//         message: "Copy failed; the backup database was restored",
//         error: copyError.message
//       });
//     }

//     const counts = Object.fromEntries(
//       Object.entries(sourceSnapshot.collections).map(([name, documents]) => [
//         name,
//         documents.length
//       ])
//     );
//     return res.json({
//       success: true,
//       sourcePort: source.port,
//       destinationPort: destination.port,
//       counts
//     });
//   } catch (error) {
//     console.error("Database copy to backup failed:", error);
//     return res.status(500).json({
//       message: "Failed to copy the main database to the backup database",
//       error: error.message
//     });
//   } finally {
//     if (backupConnection?.readyState === 1) {
//       await backupConnection.close();
//     }
//   }
// });

router.post("/import", (req, res, next) => {
  upload.single("backup")(req, res, (error) => {
    if (!error) return next();
    if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({ message: "Backup file must be 200 MB or smaller" });
    }
    return res.status(400).json({ message: "Backup upload failed", error: error.message });
  });
}, async (req, res) => {
  let uploadedSnapshot;
  try {
    if (!req.file) {
      return res.status(400).json({ message: "Choose a database backup JSON file" });
    }

    let mode;
    try {
      mode = req.body.mode;
      uploadedSnapshot = EJSON.parse(req.file.buffer.toString("utf8"), { relaxed: false });
      validateSnapshot(uploadedSnapshot);
    } catch (error) {
      return res.status(400).json({ message: error.message || "Backup file is invalid JSON" });
    }

    if (!["merge", "replace_with_backup", "replace"].includes(mode)) {
      return res.status(400).json({
        message: "Import mode must be merge, replace_with_backup, or replace"
      });
    }

    const counts = Object.fromEntries(
      Object.entries(uploadedSnapshot.collections).map(([name, documents]) => [name, documents.length])
    );

    if (mode === "merge") {
      await restoreSnapshot(mongoose.connection.db, uploadedSnapshot);
      return res.json({ success: true, mode, counts });
    }

    const rollbackSnapshot = await readSnapshot(mongoose.connection.db);
    try {
      await restoreSnapshot(mongoose.connection.db, uploadedSnapshot, { replace: true });
    } catch (importError) {
      try {
        await restoreSnapshot(mongoose.connection.db, rollbackSnapshot, { replace: true });
      } catch (rollbackError) {
        console.error("Database import rollback failed:", rollbackError);
        return res.status(500).json({
          message: "Import failed and automatic rollback was unsuccessful",
          error: importError.message,
          rollbackError: rollbackError.message
        });
      }

      return res.status(500).json({
        message: "Import failed; the destination database was restored",
        error: importError.message
      });
    }

    return res.json({ success: true, mode, counts });
  } catch (error) {
    console.error("Database import failed:", error);
    return res.status(500).json({ message: "Failed to import database", error: error.message });
  }
});

module.exports = router;
