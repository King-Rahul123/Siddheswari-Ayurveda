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

const findExpiryStock = async (item) => {
  const code = String(item.itemCode || "").trim();
  const name = String(item.productName || "").trim();
  const batch = String(item.batch || "").trim();
  const normalizedBatch = batch.toLowerCase();
  const hasBatch = normalizedBatch && !["-", "—", "n/a"].includes(normalizedBatch);
  const targetStockId = item.stockId || item._id;
  const escapedBatch = batch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  if (hasBatch) {
    const batchPattern = new RegExp(`^${escapedBatch}$`, "i");
    if (code) {
      const stock = await Stock.findOne({ itemCode: code, batch: batchPattern });
      if (stock) return stock;
    }
    if (!code && name) {
      const stock = await Stock.findOne({
        productName: new RegExp(`^${escapedName}$`, "i"),
        batch: batchPattern,
      });
      if (stock) return stock;
    }

    if (targetStockId) {
      const conditions = [{ stockId: targetStockId }];
      if (mongoose.Types.ObjectId.isValid(targetStockId)) {
        conditions.push({ _id: targetStockId });
      }
      const stock = await Stock.findOne({ $or: conditions });
      if (
        stock &&
        String(stock.batch || "").trim().toLowerCase() === normalizedBatch &&
        (!code || String(stock.itemCode || "").trim() === code) &&
        (code || !name || String(stock.productName || "").trim().toLowerCase() === name.toLowerCase())
      ) {
        return stock;
      }
    }
    return null;
  }

  if (targetStockId) {
    const conditions = [{ stockId: targetStockId }];
    if (mongoose.Types.ObjectId.isValid(targetStockId)) {
      conditions.push({ _id: targetStockId });
    }
    const stock = await Stock.findOne({ $or: conditions });
    if (
      stock &&
      (!code || String(stock.itemCode || "").trim() === code) &&
      (code || !name || String(stock.productName || "").trim().toLowerCase() === name.toLowerCase())
    ) {
      return stock;
    }
  }

  const identity = code
    ? { itemCode: code }
    : name
      ? { productName: new RegExp(`^${escapedName}$`, "i") }
      : null;
  if (!identity) return null;

  const unbatchedStock = await Stock.findOne({
    ...identity,
    batch: { $in: [null, "", "-", "—"] },
  });
  if (unbatchedStock) return unbatchedStock;

  const matchingStocks = await Stock.find(identity).limit(2);
  return matchingStocks.length === 1 ? matchingStocks[0] : null;
};

const findExpiryProduct = async (item) => {
  if (item.itemCode) return Product.findOne({ itemCode: item.itemCode });
  if (!item.productName) return null;
  const escapedName = item.productName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return Product.findOne({ productName: new RegExp(`^${escapedName}$`, "i") });
};

const createRestoredStock = async (item, qty) => {
  if (!item.itemCode) return null;

  const sequence = await getNextSequence("stock");
  const batch = String(item.batch || "—").trim();
  const stockId = `STK_${item.itemCode}_${batch.replace(/[^\w.-]/g, "_")}_${sequence}`;
  const stock = new Stock({
    stockId,
    itemCode: item.itemCode,
    productName: item.productName || "",
    batch,
    qty,
    mrp: Number(item.mrp || 0),
    rate: Number(item.rate || item.mrp || 0),
    expiryDate: item.expiryDate || "",
    hsn: item.hsn || "",
  });
  await stock.save();
  return stock;
};

const adjustExpiryBillInventory = async (items, amount, restoreMissingStock = false) => {
  for (const item of items) {
    const qty = Number(item.qty || 0);
    if (qty <= 0) continue;

    const shouldAdjustStock =
      item.stockDeducted === true ||
      (item.stockDeducted === undefined && Boolean(item.itemCode));
    if (shouldAdjustStock) {
      let stock = await findExpiryStock(item);
      if (amount > 0 && !stock && restoreMissingStock) {
        stock = await createRestoredStock(item, qty);
      }

      if (amount < 0 && !stock) {
        const error = new Error(
          `No current stock was found for ${item.productName || item.itemCode} in batch ${item.batch || "—"}.`,
        );
        error.statusCode = 400;
        throw error;
      }

      if (stock) {
        if (amount < 0) {
          const updatedStock = await Stock.findOneAndUpdate(
            { _id: stock._id, qty: { $gte: qty } },
            { $inc: { qty: amount * qty } },
            { new: true },
          );
          if (!updatedStock) {
            const error = new Error(
              `Insufficient current stock for ${item.productName || item.itemCode} in batch ${item.batch || stock.batch || "—"}.`,
            );
            error.statusCode = 400;
            throw error;
          }
          if (Number(updatedStock.qty || 0) <= 0) {
            await Stock.deleteOne({ _id: updatedStock._id });
          }
        } else {
          stock.qty = Number(stock.qty || 0) + amount * qty;
          await stock.save();
        }
      } else if (amount > 0 && item.stockDeducted === true) {
        throw new Error(`Unable to restore stock for ${item.productName || item.itemCode}.`);
      }
    }

    if (item.productStockDeducted !== false) {
      const product = await findExpiryProduct(item);
      if (product) {
        product.stock = Math.max(0, Number(product.stock || 0) + amount * qty);
        await product.save();
      }
    }
  }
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
      const stockItem = await findExpiryStock(item);
      if (stockItem) {
        const stockKey = String(stockItem._id);
        stockReturnTotals.set(
          stockKey,
          (stockReturnTotals.get(stockKey) || 0) + item.qty
        );
      }
      preparedItems.push({ item, stockItem });
    }

    const itemWithoutStock = preparedItems.find(({ stockItem }) => !stockItem);
    if (itemWithoutStock) {
      const { item } = itemWithoutStock;
      return res.status(400).json({
        message: `No current stock was found for ${item.productName} in batch ${item.batch}.`,
      });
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
      const product = await findExpiryProduct(item);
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
        stockDeducted: Boolean(stockItem),
        productStockDeducted: Boolean(product),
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
        const currentStockItem = await Stock.findOneAndUpdate(
          { _id: stockItem._id, qty: { $gte: item.qty } },
          { $inc: { qty: -item.qty } },
          { new: true },
        );
        if (!currentStockItem) {
          const error = new Error(
            `Insufficient current stock for ${item.productName} in batch ${item.batch}.`,
          );
          error.statusCode = 400;
          throw error;
        }
        if (Number(currentStockItem.qty || 0) <= 0) {
          await Stock.deleteOne({ _id: currentStockItem._id });
        }
      }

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
    res.status(error.statusCode || 500).json({ message: error.message });
  }
});

router.put("/bill/:invoiceNumber", async (req, res) => {
  let originalInventoryRestored = false;
  let updatedInventoryApplied = false;
  let existingItems = [];
  let updatedItems = [];
  let inventoryItems = [];

  try {
    const invoiceNumber = String(req.params.invoiceNumber || "").trim();
    const companyName = String(req.body.companyName || "").trim();
    const returnDate = req.body.returnDate;
    const items = req.body.items;
    if (!invoiceNumber) {
      return res.status(400).json({ message: "Expiry invoice number is required" });
    }
    if (!companyName || !returnDate || Number.isNaN(new Date(returnDate).getTime())) {
      return res.status(400).json({ message: "Company name and a valid date are required" });
    }
    if (!Array.isArray(items) || items.length === 0 || items.some((item) => !item || typeof item !== "object")) {
      return res.status(400).json({ message: "At least one valid product is required" });
    }

    existingItems = await ExpiryReturn.find({ invoiceNumber }).sort({ createdAt: 1 });
    if (!existingItems.length) {
      return res.status(404).json({ message: "Expiry return bill not found" });
    }

    updatedItems = items.map((item) => ({
      ...item,
      itemCode: String(item.itemCode || "").trim(),
      hsn: String(item.hsn || "").trim(),
      productName: String(item.productName || "").trim(),
      batch: String(item.batch || "—").trim() || "—",
      qty: Number(item.qty),
      mrp: Number(item.mrp || 0),
      rate: Number(item.rate || item.mrp || 0),
    }));
    if (updatedItems.some((item) =>
      !item.productName || !Number.isFinite(item.qty) || item.qty <= 0 ||
      !Number.isFinite(item.mrp) || !Number.isFinite(item.rate)
    )) {
      return res.status(400).json({ message: "Every product must have a name, valid quantity, and valid prices" });
    }

    await adjustExpiryBillInventory(existingItems, 1, true);
    originalInventoryRestored = true;

    const preparedItems = [];
    const inventoryTotals = new Map();
    for (const item of updatedItems) {
      const stockItem = await findExpiryStock(item);
      const product = await findExpiryProduct(item);
      if (!stockItem) {
        const error = new Error(
          `No current stock was found for ${item.productName} in batch ${item.batch}.`,
        );
        error.statusCode = 400;
        throw error;
      }
      const inventoryKey = stockItem
        ? `stock:${stockItem._id}`
        : product
          ? `product:${product._id}`
          : "";
      if (inventoryKey) {
        const existing = inventoryTotals.get(inventoryKey) || {
          qty: 0,
          available: Number(stockItem?.qty ?? product?.stock ?? 0),
          name: item.productName || item.itemCode,
        };
        existing.qty += item.qty;
        inventoryTotals.set(inventoryKey, existing);
      }
      preparedItems.push({ item, stockItem, product });
    }

    for (const total of inventoryTotals.values()) {
      if (total.qty > total.available) {
        const error = new Error(
          `${total.name} return quantity exceeds available stock (${total.available}).`,
        );
        error.statusCode = 400;
        throw error;
      }
    }

    inventoryItems = preparedItems.map(({ item, stockItem, product }) => ({
      ...item,
      stockDeducted: Boolean(stockItem),
      productStockDeducted: Boolean(product),
    }));
    await adjustExpiryBillInventory(inventoryItems, -1);
    updatedInventoryApplied = true;

    const savedItems = [];
    for (let index = 0; index < preparedItems.length; index += 1) {
      const { item, stockItem, product } = preparedItems[index];
      const existing = existingItems[index];
      const savedExpiry = existing || new ExpiryReturn({
        returnId: `EXP${(await getNextSequence("expiryreturn")).toString().padStart(6, "0")}`,
      });
      savedExpiry.set({
        stockId: stockItem?.stockId || item.stockId || "",
        itemCode: item.itemCode,
        hsn: item.hsn,
        productName: item.productName,
        batch: item.batch,
        expiryDate: item.expiryDate || "",
        qty: item.qty,
        mrp: item.mrp,
        rate: item.rate,
        amount: item.qty * item.rate,
        stockDeducted: Boolean(stockItem),
        productStockDeducted: Boolean(product),
        actionStatus: savedExpiry.actionStatus || "Returned",
        actionDate: new Date(returnDate),
        reason: savedExpiry.reason || "Returned to company",
        remarks: savedExpiry.remarks || "",
        invoiceNumber,
        companyName,
        returnDate,
        type: "expiry",
      });
      await savedExpiry.save();
      savedItems.push(savedExpiry);
    }

    const removedIds = existingItems
      .slice(preparedItems.length)
      .map((item) => item._id);
    if (removedIds.length) {
      await ExpiryReturn.deleteMany({ _id: { $in: removedIds } });
    }

    res.json({
      success: true,
      message: "Expiry return bill updated",
      invoiceNumber,
      items: savedItems,
    });
  } catch (error) {
    if (updatedInventoryApplied) {
      try {
        await adjustExpiryBillInventory(inventoryItems, 1, true);
      } catch (rollbackError) {
        console.error("Unable to roll back updated expiry bill stock:", rollbackError);
      }
    }
    if (originalInventoryRestored) {
      try {
        await adjustExpiryBillInventory(existingItems, -1);
      } catch (rollbackError) {
        console.error("Unable to restore original expiry bill stock:", rollbackError);
      }
    }
    console.error("Error updating expiry return bill:", error);
    res.status(error.statusCode || 500).json({ message: error.message });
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
