const express = require("express");
const router = express.Router();
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const mongoose = require("mongoose");
const Offer = require("../models/Offer");
const authMiddleware = require("../middleware/authMiddleware");
const resolveUploadDir = require("../utils/resolveUploadDir");

const uploadDir = resolveUploadDir(
  [
    process.env.OFFERS_UPLOAD_DIR,
    "D:/Mongodb_Siddheswari/Offers",
    path.join(__dirname, "..", "uploads", "offers"),
  ],
  "offers upload"
);

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname) || ".png";
    cb(null, uniqueSuffix + ext);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
});

const uploadOfferImage = (req, res, next) => {
  if (!req.is("multipart/form-data")) {
    return next();
  }

  try {
    fs.mkdirSync(uploadDir, { recursive: true });
  } catch (err) {
    return res.status(500).json({
      message: "Offers image folder is not accessible",
      error: err.message,
    });
  }

  upload.single("imageFile")(req, res, (err) => {
    if (!err) return next();

    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({ message: "Image size must be less than 10MB" });
      }
      return res.status(400).json({ message: "Image upload failed", error: err.message });
    }

    return res.status(500).json({
      message: "Failed to save offer image. Check offers folder permissions/path.",
      error: err.message,
    });
  });
};

const isOfferCurrentlyActive = (offer) => {
  if (!offer || offer.isActive === false) return false;
  if (!offer.title || !offer.description || !offer.discount) return false;

  const todayEnd = new Date();
  todayEnd.setHours(23, 59, 59, 999);

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  if (
    offer.startDate &&
    String(offer.startDate).trim().toLowerCase() !== "no start date"
  ) {
    const startDate = new Date(`${String(offer.startDate).trim()}T00:00:00`);
    if (Number.isNaN(startDate.getTime()) || startDate > todayEnd) {
      return false;
    }
  }

  if (
    !offer.validUntil ||
    String(offer.validUntil).trim().toLowerCase() === "no expiry"
  ) {
    return true;
  }

  const expiryDate = new Date(`${String(offer.validUntil).trim()}T23:59:59.999`);
  return !Number.isNaN(expiryDate.getTime()) && expiryDate >= todayStart;
};

// GET /api/offers - Public list of offers (optionally ?active=true)
router.get("/", async (req, res) => {
  try {
    const offers = await Offer.find().sort({ createdAt: -1 });
    if (req.query.active === "true") {
      return res.json(offers.filter(isOfferCurrentlyActive));
    }
    return res.json(offers);
  } catch (err) {
    console.error("Error fetching offers:", err);
    return res.status(500).json({ message: "Failed to fetch offers", error: err.message });
  }
});

// GET /api/offers/latest - Public latest active offer
router.get("/latest", async (req, res) => {
  try {
    const offers = await Offer.find().sort({ createdAt: -1 });
    const latest = offers.find(isOfferCurrentlyActive) || null;
    return res.json(latest);
  } catch (err) {
    console.error("Error fetching latest offer:", err);
    return res.status(500).json({ message: "Failed to fetch latest offer", error: err.message });
  }
});

// Protected admin/staff endpoints below
router.use(authMiddleware);

// POST /api/offers - Create a new offer
router.post("/", uploadOfferImage, async (req, res) => {
  try {
    const title = String(req.body.title || "").trim();
    const description = String(req.body.description || "").trim();
    const discount = String(req.body.discount || "").trim();
    const startDate = String(req.body.startDate || "").trim() || "No start date";
    const validUntil = String(req.body.validUntil || "").trim() || "No expiry";

    if (!title || !description || !discount) {
      return res.status(400).json({
        message: "Offer title, description, and discount are required",
      });
    }

    if (
      startDate !== "No start date" &&
      validUntil !== "No expiry" &&
      validUntil < startDate
    ) {
      return res.status(400).json({
        message: "Valid until date must be on or after starting date",
      });
    }

    let imagePath = "";
    if (req.file) {
      imagePath = `/offers-images/${req.file.filename}`;
    } else if (typeof req.body.image === "string" && req.body.image.trim()) {
      imagePath = req.body.image.trim();
    }

    const newOffer = new Offer({
      title,
      description,
      discount,
      startDate,
      validUntil,
      image: imagePath,
      isActive: req.body.isActive !== "false" && req.body.isActive !== false,
    });

    await newOffer.save();

    return res.status(201).json({
      message: "Offer uploaded successfully",
      offer: newOffer,
    });
  } catch (err) {
    console.error("Error creating offer:", err);
    return res.status(500).json({ message: "Failed to save offer", error: err.message });
  }
});

// PATCH /api/offers/:id - Update offer or toggle active status
router.patch("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid offer ID" });
    }

    const allowedFields = ["title", "description", "discount", "startDate", "validUntil", "isActive"];
    const updates = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    const updated = await Offer.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true,
    });

    if (!updated) {
      return res.status(404).json({ message: "Offer not found" });
    }

    return res.json({ message: "Offer updated successfully", offer: updated });
  } catch (err) {
    console.error("Error updating offer:", err);
    return res.status(500).json({ message: "Failed to update offer", error: err.message });
  }
});

// DELETE /api/offers/:id - Delete an offer by _id
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid offer ID" });
    }

    const deleted = await Offer.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ message: "Offer not found" });
    }

    if (deleted.image && deleted.image.startsWith("/offers-images/")) {
      const filename = path.basename(deleted.image);
      const filePath = path.join(uploadDir, filename);
      fs.unlink(filePath, (unlinkErr) => {
        if (unlinkErr && unlinkErr.code !== "ENOENT") {
          console.warn("Failed to delete offer image file:", unlinkErr.message);
        }
      });
    }

    return res.json({ message: "Offer deleted successfully", deleted });
  } catch (err) {
    console.error("Error deleting offer:", err);
    return res.status(500).json({ message: "Failed to delete offer", error: err.message });
  }
});

module.exports = router;
