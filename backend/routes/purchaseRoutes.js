const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();
const Purchase = require("../models/Purchase");
const Product = require("../models/Product");
const Stock = require("../models/Stock");
const { Counter, getNextSequence } = require("../models/Counter");
const authMiddleware = require("../middleware/authMiddleware");
const resolveInvoiceUsernames = require("../utils/resolveInvoiceUsernames");

const stockReceiveInvoiceSequence = "stockReceiveInvoice";
const legacyStockReceiveInvoiceSequence = "stockReceiveInvoiceFrom001";

const getStockReceiveInvoiceSequence = async () => {
  const counters = await Counter.find({
    name: { $in: [stockReceiveInvoiceSequence, legacyStockReceiveInvoiceSequence] }
  }).select("lastId").lean();

  return counters.reduce((highestId, counter) => Math.max(highestId, counter.lastId || 0), 0);
};

const getNextStockReceiveInvoiceSequence = async () => {
  const currentId = await getStockReceiveInvoiceSequence();
  await Counter.updateOne(
    { name: stockReceiveInvoiceSequence },
    { $max: { lastId: currentId } },
    { upsert: true }
  );
  return getNextSequence(stockReceiveInvoiceSequence);
};

router.use(authMiddleware);


// Generate Next Purchase ID
router.get("/next-id", async (req, res) => {
  try {
    const nextId = await getNextSequence("purchase");
    const year = new Date().getFullYear();
    const purchaseId = `PUR${year}${nextId.toString().padStart(4, "0")}`;
    res.json({ purchaseId, nextId });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.get("/next-stock-receive-invoice", async (req, res) => {
  try {
    const nextId = await getNextStockReceiveInvoiceSequence();
    const invoiceNo = `SR-${nextId.toString().padStart(3, "0")}`;
    res.json({ invoiceNo });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.get("/current-stock-receive-invoice", async (req, res) => {
  try {
    const nextId = (await getStockReceiveInvoiceSequence()) + 1;
    const invoiceNo = `SR-${nextId.toString().padStart(3, "0")}`;
    res.json({ invoiceNo });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Get all Purchases
router.get("/", async (req, res) => {
  try {
    const purchases = await Purchase.find().sort({ createdAt: -1 });
    res.json(await resolveInvoiceUsernames(purchases));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.post("/company-payment", async (req, res) => {
  const purchaseIds = Array.isArray(req.body.purchaseIds)
    ? req.body.purchaseIds.map((id) => String(id || "").trim()).filter(Boolean)
    : [];
  const companyCode = String(req.body.companyCode || "").trim();
  const companyName = String(req.body.companyName || "").trim();
  const paymentAmount = Number(req.body.amount);
  const method = String(req.body.paymentMethod || "NEFT");
  const applyAdvance = req.body.applyAdvance === true;

  if (!purchaseIds.length || new Set(purchaseIds).size !== purchaseIds.length) {
    return res.status(400).json({ message: "Select one or more valid purchase bills" });
  }
  if (!companyCode && !companyName) {
    return res.status(400).json({ message: "Company is required to record a payment" });
  }
  if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
    return res.status(400).json({ message: "Valid payment amount is required" });
  }
  if (!["NEFT", "Cheque"].includes(method)) {
    return res.status(400).json({ message: "Payment method must be NEFT or Cheque" });
  }

  const chequeNumber = String(req.body.chequeNumber || "").trim();
  const chequeDate = String(req.body.chequeDate || "").trim();
  if (method === "Cheque") {
    const parsedDate = new Date(`${chequeDate}T00:00:00.000Z`);
    if (!chequeNumber) {
      return res.status(400).json({ message: "Cheque number is required" });
    }
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(chequeDate) ||
      Number.isNaN(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== chequeDate
    ) {
      return res.status(400).json({ message: "A valid cheque date is required" });
    }
  }

  const companyFilters = [];
  if (companyCode) companyFilters.push({ companyCode });
  if (companyName) {
    const escapedName = companyName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const companyNamePattern = new RegExp(`^${escapedName}$`, "i");
    companyFilters.push({
      $or: [{ companyName: companyNamePattern }, { supplier: companyNamePattern }]
    });
  }
  const companyFilter = companyFilters.length === 1
    ? companyFilters[0]
    : { $or: companyFilters };

  let savedPurchaseCount = 0;
  try {
    const purchases = (await Purchase.find(companyFilter))
      .filter((purchase) => !/^SR-/i.test(String(purchase.invoiceNo || "").trim()));
    const purchasesById = new Map();
    purchases.forEach((purchase) => {
      purchasesById.set(String(purchase._id), purchase);
      purchasesById.set(String(purchase.purchaseId), purchase);
    });

    const selectedPurchases = purchaseIds.map((id) => purchasesById.get(id));
    if (selectedPurchases.some((purchase) => !purchase)) {
      throw Object.assign(new Error("One or more selected purchase bills are unavailable"), {
        statusCode: 400
      });
    }

    const getTotal = (purchase) =>
      Number(purchase.netAmount || purchase.grandTotal || purchase.totalAmount || 0);
    const getPaid = (purchase) => Number(purchase.paidAmount || 0);
    const getDue = (purchase) => Math.max(0, getTotal(purchase) - getPaid(purchase));
    const note = String(req.body.note || "").trim();
    const paymentDetails = {
      method,
      chequeNumber: method === "Cheque" ? chequeNumber : "",
      chequeDate: method === "Cheque" ? chequeDate : "",
      note
    };
    const changedPurchases = new Set();
    const existingAdvance = purchases.reduce(
      (total, purchase) =>
        total + Math.max(
          0,
          Number(purchase.advanceBalance || 0) -
            Number(purchase.advanceAppliedAmount || 0)
        ),
      0
    );
    let amountRemaining = paymentAmount;
    let amountRecorded = 0;

    for (const purchase of selectedPurchases) {
      if (amountRemaining <= 0) break;

      const appliedAmount = Math.min(amountRemaining, getDue(purchase));
      if (appliedAmount > 0) {
        purchase.paidAmount = getPaid(purchase) + appliedAmount;
        purchase.paymentMethod = method;
        if (!Array.isArray(purchase.payments)) purchase.payments = [];
        purchase.payments.push({
          amount: appliedAmount,
          advanceAmount: 0,
          ...paymentDetails
        });
        changedPurchases.add(purchase);
        amountRemaining -= appliedAmount;
        amountRecorded += appliedAmount;
      }
    }

    const advanceCreated = amountRemaining;
    if (advanceCreated > 0) {
      const advanceSource = selectedPurchases[0];
      advanceSource.advanceBalance =
        Number(advanceSource.advanceBalance || 0) + advanceCreated;
      advanceSource.paymentMethod = method;
      if (!Array.isArray(advanceSource.payments)) advanceSource.payments = [];
      advanceSource.payments.push({
        amount: advanceCreated,
        advanceAmount: advanceCreated,
        ...paymentDetails
      });
      changedPurchases.add(advanceSource);
      amountRecorded += advanceCreated;
    }

    let advanceApplied = 0;
    const remainingSelectedDue = selectedPurchases.reduce(
      (total, purchase) => total + getDue(purchase),
      0
    );

    if (applyAdvance && advanceCreated === 0 && remainingSelectedDue > 0) {
      let advanceToApply = Math.min(existingAdvance, remainingSelectedDue);

      for (const target of selectedPurchases) {
        if (advanceToApply <= 0) break;
        const appliedAmount = Math.min(advanceToApply, getDue(target));
        if (appliedAmount > 0) {
          target.paidAmount = getPaid(target) + appliedAmount;
          target.advanceAppliedAmount =
            Number(target.advanceAppliedAmount || 0) + appliedAmount;
          target.paymentMethod = "Advance";
          if (!Array.isArray(target.payments)) target.payments = [];
          target.payments.push({
            amount: appliedAmount,
            advanceAmount: 0,
            method: "Advance",
            note: "Adjusted available company advance"
          });
          changedPurchases.add(target);
          advanceApplied += appliedAmount;
          advanceToApply -= appliedAmount;
        }
      }
    }

    for (const purchase of changedPurchases) {
      await purchase.save();
      savedPurchaseCount += 1;
    }

    const responseData = {
      success: true,
      amountRecorded,
      advanceCreated,
      advanceApplied,
      remainingAdvance: purchases.reduce(
        (total, purchase) =>
          total + Math.max(
            0,
            Number(purchase.advanceBalance || 0) -
              Number(purchase.advanceAppliedAmount || 0)
          ),
        0
      ),
      remainingDue: selectedPurchases.reduce(
        (total, purchase) => total + getDue(purchase),
        0
      )
    };

    res.json(responseData);
  } catch (error) {
    const message = savedPurchaseCount > 0
      ? `Payment update failed after saving ${savedPurchaseCount} purchase bill(s). Refresh and verify balances before retrying. ${error.message}`
      : error.message;
    res.status(error.statusCode || 500).json({ message });
  }
});

router.patch("/:purchaseId/payment", async (req, res) => {
  try {
    const { purchaseId } = req.params;
    const { amount, paymentMethod, transactionId, chequeNumber, chequeDate, note } = req.body;
    const paymentAmount = Number(amount);

    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
      return res.status(400).json({ message: "Valid payment amount is required" });
    }

    const purchaseConditions = [{ purchaseId }];
    if (mongoose.Types.ObjectId.isValid(purchaseId)) {
      purchaseConditions.push({ _id: purchaseId });
    }

    const purchase = await Purchase.findOne({ $or: purchaseConditions });
    if (!purchase) {
      return res.status(404).json({ message: "Purchase invoice not found" });
    }

    const method = paymentMethod || "NEFT";
    if (!["NEFT", "Cheque"].includes(method)) {
      return res.status(400).json({ message: "Payment method must be NEFT or Cheque" });
    }
    if (method === "Cheque") {
      const dateValue = String(chequeDate || "").trim();
      const parsedDate = new Date(`${dateValue}T00:00:00.000Z`);
      if (!String(chequeNumber || "").trim()) {
        return res.status(400).json({ message: "Cheque number is required" });
      }
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(dateValue) ||
        Number.isNaN(parsedDate.getTime()) ||
        parsedDate.toISOString().slice(0, 10) !== dateValue
      ) {
        return res.status(400).json({ message: "A valid cheque date is required" });
      }
    }

    const total = Number(purchase.netAmount || purchase.grandTotal || purchase.totalAmount || 0);
    const paid = Number(purchase.paidAmount || 0);
    const due = Math.max(0, total - paid);
    const appliedAmount = Math.min(paymentAmount, due);
    const advanceAmount = paymentAmount - appliedAmount;

    purchase.paidAmount = paid + appliedAmount;
    purchase.advanceBalance = Number(purchase.advanceBalance || 0) + advanceAmount;
    purchase.paymentMethod = method;
    if (!Array.isArray(purchase.payments)) {
      purchase.payments = [];
    }
    purchase.payments.push({
      amount: paymentAmount,
      advanceAmount,
      method,
      transactionId: method === "NEFT" ? String(transactionId || "").trim() : "",
      chequeNumber: method === "Cheque" ? String(chequeNumber).trim() : "",
      chequeDate: method === "Cheque" ? String(chequeDate).trim() : "",
      note: String(note || "").trim()
    });

    await purchase.save();
    res.json({ success: true, message: "Payment updated successfully", bill: purchase });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Save Purchase with Items, update Product stock, batch & expiry, and update Stock
router.post("/", async (req, res) => {
  try {
    const { purchaseData, items } = req.body;
    let purchaseId = purchaseData?.purchaseId;

    if (!purchaseId) {
      const nextId = await getNextSequence("purchase");
      const year = new Date().getFullYear();
      purchaseId = `PUR${year}${nextId.toString().padStart(4, "0")}`;
    }

    const supplierName = purchaseData?.companyName || purchaseData?.supplier || "";
    const invDate = purchaseData?.invoiceDate || purchaseData?.date || "";

    const purchase = new Purchase({
      ...purchaseData,
      purchaseId,
      invoiceNo: String(purchaseData?.invoiceNo || "").trim().toUpperCase(),
      supplier: supplierName,
      companyName: supplierName,
      date: invDate,
      invoiceDate: invDate,
      items: items || [],
      createdBy: purchaseData?.createdBy || req.user?.username || req.user?.id || "Admin"
    });

    await purchase.save();

    // Update Product stock balance, batch & expiry for each purchased item
    for (const item of (items || [])) {
      const code = (item.itemCode || item.productId || "").toString().trim();
      const name = (item.productName || "").toString().trim();
      const qtyNum = Number(item.qty || 0);
      const freeNum = Number(item.free || 0);
      const totalStockQty = qtyNum + freeNum;

      let updatedProd = null;

      // 1. Try finding product by itemCode first
      if (code !== "") {
        updatedProd = await Product.findOne({ itemCode: code });
      }
      // Fallback: search product by name if not found by itemCode
      if (!updatedProd && name !== "") {
        const nameRegex = new RegExp("^" + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "$", "i");
        updatedProd = await Product.findOne({ productName: nameRegex });
      }

      const itemBatch = (item.batch || "").toString().trim();
      const itemMrp = item.mrp !== undefined && item.mrp !== "" ? Number(item.mrp) : null;
      const itemRate = item.rate !== undefined && item.rate !== "" ? Number(item.rate) : (itemMrp || 0);
      const itemExpiry = item.expiry || item.expiryDate || "";
      const itemHsn = item.hsn || item.hsnCode || "";
      const itemGst = item.gst !== undefined ? Number(item.gst) : 0;

      if (updatedProd) {
        updatedProd.stock = Number(updatedProd.stock || 0) + totalStockQty;
        if (itemRate) updatedProd.rate = itemRate;

        if (itemExpiry) updatedProd.expiry = itemExpiry;
        if (itemHsn) updatedProd.hsnCode = itemHsn;
        if (itemGst) updatedProd.gstRate = itemGst;

        // Safely migrate/handle batch as array
        let batchList = Array.isArray(updatedProd.batch)
          ? [...updatedProd.batch]
          : (updatedProd.batch ? [String(updatedProd.batch)] : []);
        if (
          itemBatch &&
          !batchList.some(
            (batch) => String(batch).trim().toLowerCase() === itemBatch.toLowerCase(),
          )
        ) {
          batchList.push(itemBatch);
        }
        updatedProd.batch = batchList;

        // Safely migrate/handle mrp as array
        let mrpList = Array.isArray(updatedProd.mrp)
          ? [...updatedProd.mrp]
          : (updatedProd.mrp !== undefined && updatedProd.mrp !== null && updatedProd.mrp !== "" ? [Number(updatedProd.mrp)] : []);
        if (itemMrp !== null && !isNaN(itemMrp) && !mrpList.includes(itemMrp)) {
          mrpList.push(itemMrp);
        }
        updatedProd.mrp = mrpList;

        await updatedProd.save();
      } else if (code || name) {
        let itemCodeToCreate = code;
        if (itemCodeToCreate) {
          const existingCode = await Product.findOne({ itemCode: itemCodeToCreate });
          if (existingCode) itemCodeToCreate = null;
        }
        if (!itemCodeToCreate) {
          const nextId = await getNextSequence("product");
          itemCodeToCreate = `PCM${nextId.toString().padStart(3, "0")}`;
        }
        updatedProd = new Product({
          itemCode: itemCodeToCreate,
          productName: name || "Unnamed Product",
          batch: itemBatch ? [itemBatch] : [],
          mrp: itemMrp !== null && !isNaN(itemMrp) ? [itemMrp] : [],
          rate: itemRate,
          stock: totalStockQty,
          expiry: itemExpiry,
          hsnCode: itemHsn,
          gstRate: itemGst
        });
        await updatedProd.save();
      }

      // Update / Upsert in Stock collection per product + batch
      let itemCodeToUse = updatedProd?.itemCode || code;
      if (!itemCodeToUse) {
        const nextProdSeq = await getNextSequence("product");
        itemCodeToUse = `PCM${nextProdSeq.toString().padStart(3, "0")}`;
      }

      const productNameToUse = updatedProd?.productName || name || "Unnamed Product";
      const batchToUse = itemBatch || "-";

      const escapedBatch = batchToUse.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const batchPattern = new RegExp(`^${escapedBatch}$`, "i");
      let existingStock = await Stock.findOne({
        itemCode: itemCodeToUse,
        batch: batchPattern,
      });
      if (!existingStock && productNameToUse) {
        const nameRegex = new RegExp("^" + productNameToUse.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "$", "i");
        existingStock = await Stock.findOne({ productName: nameRegex, batch: batchPattern });
      }

      if (existingStock) {
        existingStock.qty = Number(existingStock.qty || 0) + totalStockQty;
        if (itemMrp !== null && !isNaN(itemMrp)) {
          existingStock.mrp = itemMrp;
        }
        existingStock.rate = itemRate;
        if (itemExpiry) existingStock.expiryDate = itemExpiry;
        if (itemHsn) existingStock.hsn = itemHsn;
        if (itemGst) existingStock.gst = itemGst;
        existingStock.productName = productNameToUse;
        existingStock.itemCode = itemCodeToUse;
        await existingStock.save();
      } else {
        const nextStockIdSeq = await getNextSequence("stock");
        const codePart = itemCodeToUse || "PCM";
        const generatedStockId = `STK_${codePart}_${batchToUse.replace(/\s+/g, '_')}_${nextStockIdSeq}`;
        const newStockDoc = new Stock({
          stockId: generatedStockId,
          itemCode: itemCodeToUse,
          productName: productNameToUse,
          batch: batchToUse,
          qty: totalStockQty,
          mrp: itemMrp !== null && !isNaN(itemMrp) ? itemMrp : itemRate,
          rate: itemRate,
          expiryDate: itemExpiry || "-",
          hsn: itemHsn,
          gst: itemGst
        });
        await newStockDoc.save();
      }
    }

    res.status(201).json(purchase);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Update Purchase with Stock Recalculation and 2-Day Limit Enforcement
router.put("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { purchaseData, items, originalItems } = req.body;

    const orConditions = [
      { purchaseId: id },
      { invoiceNo: id },
      { docId: id }
    ];
    if (mongoose.Types.ObjectId.isValid(id)) {
      orConditions.push({ _id: id });
    }

    let existingPurchase = await Purchase.findOne({ $or: orConditions });

    if (!existingPurchase) {
      return res.status(404).json({ message: "Purchase record not found" });
    }

    // 15-day limit check
    const pDate = new Date(existingPurchase.createdAt || existingPurchase.invoiceDate || existingPurchase.date);
    const now = new Date();
    const diffInDays = (now - pDate) / (1000 * 60 * 60 * 24);

    if (diffInDays > 15) {
      return res.status(400).json({
        message: "This purchase invoice is more than 15 days old and cannot be edited."
      });
    }

    // Capture the old items before we overwrite the purchase document
    const oldItemsList = (originalItems && originalItems.length > 0) ? originalItems : (existingPurchase.items || []);

    // Compute updated totals
    const newSubTotal = purchaseData?.subTotal ?? 0;
    const newGstAmount = purchaseData?.gstAmount ?? 0;
    const newGrandTotal = purchaseData?.grandTotal ?? purchaseData?.netAmount ?? (newSubTotal + newGstAmount);
    const newNetAmount = purchaseData?.netAmount ?? newGrandTotal;
    if (newNetAmount < Number(existingPurchase.paidAmount || 0)) {
      return res.status(400).json({
        message: "Purchase total cannot be lower than the amount already paid."
      });
    }
    const newTotalQty = (items || []).reduce((sum, it) => sum + Number(it.qty || 0) + Number(it.free || 0), 0);
    const newTotalItems = (items || []).length;

    const supplierName = purchaseData?.companyName || purchaseData?.supplier || existingPurchase.supplier;
    const invDate = purchaseData?.invoiceDate || purchaseData?.date || existingPurchase.invoiceDate;

    existingPurchase.supplier = supplierName;
    existingPurchase.companyName = supplierName;
    if (purchaseData?.invoiceNo !== undefined) {
      existingPurchase.invoiceNo = String(purchaseData.invoiceNo || "").trim().toUpperCase();
    }
    existingPurchase.date = invDate;
    existingPurchase.invoiceDate = invDate;
    if (purchaseData?.customerName) existingPurchase.customerName = purchaseData.customerName;
    if (purchaseData?.mobile || purchaseData?.phone) existingPurchase.mobile = purchaseData.mobile || purchaseData.phone;
    if (purchaseData?.createdBy) {
      existingPurchase.createdBy = purchaseData.createdBy;
    } else if (!existingPurchase.createdBy) {
      existingPurchase.createdBy = req.user?.username || req.user?.id || "Admin";
    }

    existingPurchase.subTotal = newSubTotal;
    existingPurchase.discount = purchaseData?.discount ?? 0;
    existingPurchase.gstAmount = newGstAmount;
    existingPurchase.grandTotal = newGrandTotal;
    existingPurchase.netAmount = newNetAmount;
    existingPurchase.totalAmount = newNetAmount;
    existingPurchase.totalQty = newTotalQty;
    existingPurchase.totalItems = newTotalItems;
    existingPurchase.items = items || [];
    const updatedBy = req.user.username;
    const updateHistory = Array.isArray(existingPurchase.updatedByHistory) &&
      existingPurchase.updatedByHistory.length
      ? existingPurchase.updatedByHistory
      : existingPurchase.updatedBy
        ? [existingPurchase.updatedBy]
        : [];
    existingPurchase.updatedByHistory = [...updateHistory, updatedBy];
    existingPurchase.updatedBy = updatedBy;

    await existingPurchase.save();

    // ==========================================
    // STEP 1: REVERT ALL OLD STOCK
    // ==========================================
    for (const oldItem of oldItemsList) {
      const code = (oldItem.itemCode || oldItem.productId || "").toString().trim();
      const name = (oldItem.productName || oldItem.product || "").toString().trim();
      const oldQty = Number(oldItem.qty || 0) + Number(oldItem.free || 0);
      const oldBatch = (oldItem.batch || "-").toString().trim();

      if (!code && !name) continue;

      let productDoc = null;
      if (code) productDoc = await Product.findOne({ itemCode: code });
      if (!productDoc && name) {
        const nameRegex = new RegExp("^" + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "$", "i");
        productDoc = await Product.findOne({ productName: nameRegex });
      }

      if (productDoc) {
        productDoc.stock = Number(productDoc.stock || 0) - oldQty;
        await productDoc.save();
      }

      let stockQuery = [];
      if (code) stockQuery.push({ itemCode: code });
      if (name) stockQuery.push({ productName: new RegExp("^" + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "$", "i") });

      if (stockQuery.length > 0) {
        let stockDocs = await Stock.find({ $or: stockQuery });
        let targetStock = stockDocs.find(s => s.batch && s.batch.toString().trim().toLowerCase() === oldBatch.toLowerCase());
        if (!targetStock && stockDocs.length > 0) targetStock = stockDocs[0]; // fallback if batch changed

        if (targetStock) {
          targetStock.qty = Number(targetStock.qty || 0) - oldQty;
          await targetStock.save();
        }
      }
    }

    // ==========================================
    // STEP 2: APPLY ALL NEW STOCK
    // ==========================================
    for (const newItem of (items || [])) {
      const code = (newItem.itemCode || newItem.productId || "").toString().trim();
      const name = (newItem.productName || newItem.product || "").toString().trim();
      const newQty = Number(newItem.qty || 0) + Number(newItem.free || 0);
      const newBatch = (newItem.batch || "-").toString().trim();

      if (!code && !name) continue;

      let productDoc = null;
      if (code) productDoc = await Product.findOne({ itemCode: code });
      if (!productDoc && name) {
        const nameRegex = new RegExp("^" + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "$", "i");
        productDoc = await Product.findOne({ productName: nameRegex });
      }

      // Update or Create Product
      if (productDoc) {
        productDoc.stock = Number(productDoc.stock || 0) + newQty;
        if (newItem.rate) productDoc.rate = Number(newItem.rate);
        if (newItem.mrp) {
          let mrpList = Array.isArray(productDoc.mrp) ? [...productDoc.mrp] : [Number(productDoc.mrp || 0)];
          if (!mrpList.includes(Number(newItem.mrp))) mrpList.push(Number(newItem.mrp));
          productDoc.mrp = mrpList;
        }
        await productDoc.save();
      } else if (code || name) {
        let itemCodeToCreate = code;
        if (!itemCodeToCreate) {
          const nextId = await getNextSequence("product");
          itemCodeToCreate = `PCM${nextId.toString().padStart(3, "0")}`;
        }
        productDoc = new Product({
          itemCode: itemCodeToCreate,
          productName: name || "Unnamed Product",
          batch: newBatch && newBatch !== "-" ? [newBatch] : [],
          mrp: newItem.mrp ? [Number(newItem.mrp)] : [],
          rate: Number(newItem.rate || 0),
          stock: newQty,
          expiry: newItem.expiry || "",
          hsnCode: newItem.hsn || "",
          gstRate: Number(newItem.gst || 0)
        });
        await productDoc.save();
      }

      // Update or Create Stock Data
      let stockQuery = [];
      if (code) stockQuery.push({ itemCode: code });
      if (name) stockQuery.push({ productName: new RegExp("^" + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "$", "i") });

      if (stockQuery.length > 0) {
        let stockDocs = await Stock.find({ $or: stockQuery });
        let targetStock = stockDocs.find(s => s.batch && s.batch.toString().trim().toLowerCase() === newBatch.toLowerCase());

        if (targetStock) {
          targetStock.qty = Number(targetStock.qty || 0) + newQty;
          if (newItem.rate) targetStock.rate = Number(newItem.rate);
          if (newItem.mrp) targetStock.mrp = Number(newItem.mrp);
          if (newItem.expiry) targetStock.expiryDate = newItem.expiry;
          await targetStock.save();
        } else {
          // Create new stock document if batch doesn't exist
          const nextStockIdSeq = await getNextSequence("stock");
          const codePart = code || (productDoc ? productDoc.itemCode : "PCM");
          const generatedStockId = `STK_${codePart}_${newBatch.replace(/\s+/g, '_')}_${nextStockIdSeq}`;
          const newStockDoc = new Stock({
            stockId: generatedStockId,
            itemCode: codePart,
            productName: name || (productDoc ? productDoc.productName : "Unnamed Product"),
            batch: newBatch,
            qty: newQty,
            mrp: Number(newItem.mrp || newItem.rate || 0),
            rate: Number(newItem.rate || 0),
            expiryDate: newItem.expiry || "-",
            hsn: newItem.hsn || "",
            gst: Number(newItem.gst || 0)
          });
          await newStockDoc.save();
        }
      }
    }

    res.json({ message: "Purchase updated successfully and stock adjusted", purchase: existingPurchase });
  } catch (error) {
    console.error("Error updating purchase:", error);
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;
