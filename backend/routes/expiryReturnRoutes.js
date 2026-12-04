const express = require("express");
const router = express.Router();
const mongoose = require("mongoose");
const ExpiryReturn = require("../models/ExpiryReturn");
const Stock = require("../models/Stock");
const Product = require("../models/Product");
const { Counter, getNextSequence, getCurrentSequence } = require("../models/Counter");
const authMiddleware = require("../middleware/authMiddleware");

router.use(authMiddleware);

const expiryInvoiceCounterName = "expiryReturnBillInvoice";

const syncExpiryInvoiceCounter = async () => {
  const savedInvoices = await ExpiryReturn.distinct("invoiceNumber", {
    invoiceNumber: /^EXR-\d+$/,
  });
  const savedInvoiceNumber = savedInvoices.reduce((highest, invoiceNumber) => {
    const number = Number(String(invoiceNumber).match(/\d+$/)?.[0] || 0);
    return Math.max(highest, number);
  }, 0);

  await Counter.updateOne(
    { name: expiryInvoiceCounterName },
    { $max: { lastId: savedInvoiceNumber } },
    { upsert: true }
  );
  return getCurrentSequence(expiryInvoiceCounterName);
};

// GET all expiry returns
router.get("/", async (req, res) => {
  try {
    const list = await ExpiryReturn.find().sort({ createdAt: -1 });
    res.json(list);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.get("/current-invoice", async (req, res) => {
  try {
    const nextId = (await syncExpiryInvoiceCounter()) + 1;
    res.json({ invoiceNo: `EXR-${nextId.toString().padStart(4, "0")}` });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.post("/bill", async (req, res) => {
  try {
    const { companyName, returnDate, items } = req.body;

    if (
      !String(companyName || "").trim() ||
      !returnDate ||
      Number.isNaN(new Date(returnDate).getTime())
    ) {
      return res.status(400).json({ message: "Company name and a valid date are required" });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: "At least one product is required" });
    }
    const cleanItems = items.map((item) => ({
      ...item,
      itemCode: String(item.itemCode || "").trim(),
      hsn: String(item.hsn || "").trim(),
      productName: String(item.productName || "").trim(),
      batch: String(item.batch || "—").trim() || "—",
      qty: Number(item.qty),
      mrp: Number(item.mrp || 0),
      rate: Number(item.rate || item.mrp || 0),
    }));
    if (cleanItems.some((item) =>
      !item.productName || !Number.isFinite(item.qty) || item.qty <= 0 ||
      !Number.isFinite(item.mrp) || !Number.isFinite(item.rate)
    )) {
      return res.status(400).json({ message: "Every product must have a name, valid quantity, and valid prices" });
    }

    const preparedItems = [];
    const stockReturnTotals = new Map();
    for (const item of cleanItems) {
      const stockConditions = [];
      if (item.stockId && mongoose.Types.ObjectId.isValid(item.stockId)) {
        stockConditions.push({ _id: item.stockId });
      }
      if (item.stockId) stockConditions.push({ stockId: item.stockId });
      if (item.itemCode) {
        stockConditions.push(item.batch !== "—"
          ? { itemCode: item.itemCode, batch: item.batch }
          : { itemCode: item.itemCode });
      }

      const stockItem = stockConditions.length
        ? await Stock.findOne({ $or: stockConditions })
        : null;
      if (stockItem) {
        const stockKey = String(stockItem._id);
        stockReturnTotals.set(
          stockKey,
          (stockReturnTotals.get(stockKey) || 0) + item.qty
        );
      }
      preparedItems.push({ item, stockItem });
    }

    for (const { item, stockItem } of preparedItems) {
      if (
        stockItem &&
        stockReturnTotals.get(String(stockItem._id)) > Number(stockItem.qty || 0)
      ) {
        return res.status(400).json({
          message: `${item.productName} return quantity exceeds available stock (${stockItem.qty})`,
        });
      }
    }

    await syncExpiryInvoiceCounter();
    const nextInvoiceId = await getNextSequence(expiryInvoiceCounterName);
    const generatedInvoiceNumber = `EXR-${nextInvoiceId.toString().padStart(4, "0")}`;
    const savedItems = [];
    for (const { item, stockItem } of preparedItems) {
      const seq = await getNextSequence("expiryreturn");
      const savedExpiry = new ExpiryReturn({
        returnId: `EXP${seq.toString().padStart(6, "0")}`,
        stockId: item.stockId || stockItem?.stockId || "",
        itemCode: item.itemCode,
        hsn: item.hsn,
        productName: item.productName,
        batch: item.batch,
        expiryDate: item.expiryDate || "",
        qty: item.qty,
        mrp: item.mrp,
        rate: item.rate,
        amount: item.qty * item.rate,
        actionStatus: "Returned",
        actionDate: new Date(returnDate),
        reason: "Returned to company",
        remarks: "",
        invoiceNumber: generatedInvoiceNumber,
        companyName: String(companyName).trim(),
        returnDate,
        type: "expiry",
      });
      await savedExpiry.save();
      savedItems.push(savedExpiry);

      if (stockItem) {
        const currentStockItem = await Stock.findById(stockItem._id);
        if (!currentStockItem) {
          throw new Error(`${item.productName} stock record could not be found while saving`);
        }
        const remainingQty = Number(currentStockItem.qty || 0) - item.qty;
        if (remainingQty > 0) {
          currentStockItem.qty = remainingQty;
          await currentStockItem.save();
        } else {
          await Stock.deleteOne({ _id: currentStockItem._id });
        }
      }

      const productFilter = item.itemCode
        ? { itemCode: item.itemCode }
        : { productName: new RegExp(`^${item.productName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") };
      const product = await Product.findOne(productFilter);
      if (product) {
        product.stock = Math.max(0, Number(product.stock || 0) - item.qty);
        await product.save();
      }
    }

    res.status(201).json({
      success: true,
      message: "Expiry return bill saved",
      invoiceNumber: generatedInvoiceNumber,
      items: savedItems,
    });
  } catch (error) {
    console.error("Error saving expiry return bill:", error);
    res.status(500).json({ message: error.message });
  }
});

// Process Expiry Return Action (Save to expiryreturn collection and remove from Stock)
router.post("/action", async (req, res) => {
  try {
    const {
      targetId,
      id,
      stockId,
      itemCode,
      productName,
      batch,
      expiryDate,
      qty,
      mrp,
      rate,
      amount,
      actionStatus,
      reason,
      remarks
    } = req.body;

    if (!actionStatus) {
      return res.status(400).json({ message: "actionStatus is required" });
    }

    const cleanBatch = (batch || "—").toString().trim();
    const cleanItemCode = (itemCode || "").toString().trim();
    const cleanName = (productName || "").toString().trim();
    const numQty = Number(qty || 1);
    const numMrp = Number(mrp || 0);
    const numRate = Number(rate || numMrp);
    const numAmount = Number(amount || numQty * numMrp);

    // 1. Check if already exists in ExpiryReturn
    let expiryDoc = null;
    const searchId = targetId || id || stockId;

    if (searchId && mongoose.Types.ObjectId.isValid(searchId)) {
      expiryDoc = await ExpiryReturn.findById(searchId);
    }

    if (!expiryDoc && cleanName) {
      const nameRegex = new RegExp("^" + cleanName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$", "i");
      const matchCriteria = { productName: nameRegex };
      if (cleanBatch && cleanBatch !== "—") {
        matchCriteria.batch = cleanBatch;
      }
      if (cleanItemCode) {
        matchCriteria.itemCode = cleanItemCode;
      }
      expiryDoc = await ExpiryReturn.findOne(matchCriteria);
    }

    if (expiryDoc) {
      // Update existing record
      expiryDoc.actionStatus = actionStatus;
      expiryDoc.actionDate = new Date();
      if (numQty) expiryDoc.qty = numQty;
      if (numMrp) expiryDoc.mrp = numMrp;
      if (numRate) expiryDoc.rate = numRate;
      if (numAmount) expiryDoc.amount = numAmount;
      if (expiryDate) expiryDoc.expiryDate = expiryDate;
      if (reason) expiryDoc.reason = reason;
      if (remarks) expiryDoc.remarks = remarks;
      await expiryDoc.save();
    } else {
      // Create new record
      const seq = await getNextSequence("expiryreturn");
      const returnId = `EXP${seq.toString().padStart(6, "0")}`;

      expiryDoc = new ExpiryReturn({
        returnId,
        stockId: (searchId || "").toString(),
        itemCode: cleanItemCode,
        productName: cleanName || "Unknown Product",
        batch: cleanBatch,
        expiryDate: expiryDate || "",
        qty: numQty,
        mrp: numMrp,
        rate: numRate,
        amount: numAmount,
        actionStatus,
        actionDate: new Date(),
        reason: reason || "",
        remarks: remarks || "",
        type: "expiry"
      });

      await expiryDoc.save();
    }

    // 2. Remove the product / batch from the Stock collection
    const stockConditions = [];
    if (searchId) {
      if (mongoose.Types.ObjectId.isValid(searchId)) {
        stockConditions.push({ _id: searchId });
      }
      stockConditions.push({ stockId: searchId });
    }

    if (cleanItemCode) {
      if (cleanBatch && cleanBatch !== "—") {
        stockConditions.push({ itemCode: cleanItemCode, batch: cleanBatch });
      } else {
        stockConditions.push({ itemCode: cleanItemCode });
      }
    }

    if (cleanName) {
      const nameRegex = new RegExp("^" + cleanName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$", "i");
      if (cleanBatch && cleanBatch !== "—") {
        stockConditions.push({ productName: nameRegex, batch: cleanBatch });
      } else {
        stockConditions.push({ productName: nameRegex });
      }
    }

    if (stockConditions.length > 0) {
      await Stock.deleteMany({ $or: stockConditions });
    }

    // 3. Deduct or clean batch from Product collection if applicable
    if (cleanItemCode || cleanName) {
      const prodFilter = cleanItemCode
        ? { itemCode: cleanItemCode }
        : { productName: new RegExp("^" + cleanName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$", "i") };

      const prod = await Product.findOne(prodFilter);
      if (prod) {
        // If batch exists in array, remove it
        if (Array.isArray(prod.batch) && cleanBatch && cleanBatch !== "—") {
          prod.batch = prod.batch.filter((b) => b !== cleanBatch);
        }
        prod.stock = Math.max(0, Number(prod.stock || 0) - numQty);
        prod.actionStatus = actionStatus;
        await prod.save();
      }
    }

    res.json({
      success: true,
      message: `Product marked as "${actionStatus}" and removed from active stock`,
      data: expiryDoc
    });
  } catch (error) {
    console.error("Error in expiry-return action:", error);
    res.status(500).json({ message: error.message });
  }
});

// Delete an expiry return record
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const filter = mongoose.Types.ObjectId.isValid(id)
      ? { $or: [{ _id: id }, { returnId: id }] }
      : { returnId: id };

    const deleted = await ExpiryReturn.findOneAndDelete(filter);
    if (!deleted) {
      return res.status(404).json({ message: "Expiry return record not found" });
    }
    res.json({ success: true, message: "Expiry return record removed" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;
