const express = require("express");
const router = express.Router();
const mongoose = require("mongoose");
const Product = require("../models/Product");
const Stock = require("../models/Stock");
const Sale = require("../models/Sale");
const { getNextSequence } = require("../models/Counter");
const authMiddleware = require("../middleware/authMiddleware");

router.use(authMiddleware);


// Generate Next Product Code
router.get("/next-code", async (req, res) => {
  try {
    const nextId = await getNextSequence("product");
    const code = `PCM${nextId.toString().padStart(3, "0")}`;
    res.json({ code, nextId });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Get all Products
router.get("/", async (req, res) => {
  try {
    const products = await Product.find().sort({ createdAt: -1 });
    res.json(products);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Update Product
router.put("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const product =
      (await Product.findOne({ itemCode: id })) ||
      (mongoose.Types.ObjectId.isValid(id) ? await Product.findById(id) : null);

    if (!product) {
      return res.status(404).json({ message: "Product not found." });
    }

    const productName = String(req.body.productName ?? product.productName).trim();
    const itemCode = String(req.body.itemCode ?? product.itemCode).trim();
    if (!productName || !itemCode) {
      return res.status(400).json({ message: "Product name and item code are required." });
    }

    const duplicate = await Product.findOne({
      itemCode,
      _id: { $ne: product._id },
    });
    if (duplicate) {
      return res.status(409).json({ message: "That item code is already in use." });
    }

    const previousItemCode = product.itemCode;
    const parseNumber = (value, fallback, fieldName) => {
      if (value === undefined) return fallback;
      const parsed = Number(value === "" || value === null ? 0 : value);
      if (!Number.isFinite(parsed)) {
        throw new Error(`${fieldName} must be a valid number.`);
      }
      return parsed;
    };

    const gst = parseNumber(req.body.gst ?? req.body.gstRate, product.gst ?? product.gstRate, "GST");
    const minStock = parseNumber(req.body.minStock, product.minStock, "Minimum stock");
    const discount = parseNumber(req.body.discount, product.discount, "Discount");
    const hsn = String(req.body.hsn ?? req.body.hsnCode ?? product.hsn ?? product.hsnCode ?? "").trim();

    product.productName = productName;
    product.itemCode = itemCode;
    product.gst = gst;
    product.gstRate = gst;
    product.hsn = hsn;
    product.hsnCode = hsn;
    product.minStock = minStock;
    product.discount = discount;
    await product.save();

    const stockUpdate = {
      itemCode,
      productName,
      gst,
      hsn,
    };
    await Stock.updateMany({ itemCode: previousItemCode }, { $set: stockUpdate });
    await Sale.updateMany(
      { "items.itemCode": previousItemCode },
      {
        $set: {
          "items.$[item].itemCode": itemCode,
          "items.$[item].productName": productName,
          "items.$[item].hsn": hsn,
        },
      },
      { arrayFilters: [{ "item.itemCode": previousItemCode }] },
    );

    return res.json(product);
  } catch (error) {
    const statusCode = error.code === 11000
      ? 409
      : error.name === "ValidationError" || error.message?.includes("must be a valid number")
        ? 400
        : 500;
    return res.status(statusCode).json({ message: error.message });
  }
});

// Add Product
router.post("/", async (req, res) => {
  try {
    const productData = req.body;
    let itemCode = productData.itemCode;
    if (!itemCode) {
      const nextId = await getNextSequence("product");
      itemCode = `PCM${nextId.toString().padStart(3, "0")}`;
    }

    const batchArray = Array.isArray(productData.batch)
      ? productData.batch
      : (productData.batch ? [productData.batch.toString().trim()] : []);
    const mrpArray = Array.isArray(productData.mrp)
      ? productData.mrp.map(Number)
      : (productData.mrp !== undefined && productData.mrp !== "" ? [Number(productData.mrp)] : []);

    const firstBatch = batchArray[0] || "-";
    const firstMrp = mrpArray[0] || 0;
    const rateVal = productData.rate !== undefined && productData.rate !== "" ? Number(productData.rate) : firstMrp;
    const hsnVal = (productData.hsnCode || productData.hsn || "").toString().trim();
    const gstVal = productData.gstRate !== undefined && productData.gstRate !== ""
      ? Number(productData.gstRate)
      : (productData.gst !== undefined && productData.gst !== "" ? Number(productData.gst) : 0);

    const product = new Product({
      ...productData,
      itemCode,
      batch: batchArray,
      mrp: mrpArray,
      rate: rateVal,
      hsnCode: hsnVal,
      hsn: hsnVal,
      gstRate: gstVal,
      gst: gstVal
    });

    await product.save();

    // Ensure record exists in Stock collection
    await Stock.findOneAndUpdate(
      { itemCode: product.itemCode, batch: firstBatch },
      {
        $set: {
          stockId: `STK_${product.itemCode}_${firstBatch}`,
          itemCode: product.itemCode,
          productName: product.productName,
          batch: firstBatch,
          mrp: firstMrp,
          rate: rateVal,
          expiryDate: product.expiry || "-",
          hsn: hsnVal,
          gst: gstVal
        },
        $setOnInsert: {
          qty: Number(product.stock || 0)
        }
      },
      { upsert: true, new: true }
    );

    res.status(201).json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;
