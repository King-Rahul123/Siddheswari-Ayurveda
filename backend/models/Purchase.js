const mongoose = require("mongoose");

const purchaseItemSchema = new mongoose.Schema({
  itemCode: { type: String },
  productId: { type: String },
  productName: { type: String },
  batch: { type: String, default: "" },
  qty: { type: Number, default: 0 },
  free: { type: Number, default: 0 },
  rate: { type: Number, default: 0 },
  mrp: { type: Number, default: 0 },
  amount: { type: Number, default: 0 },
  expiryDate: { type: String, default: "" },
  expiry: { type: String, default: "" },
  gst: { type: Number, default: 0 },
  hsn: { type: String, default: "" },
  discount: { type: Number, default: 0 }
});

const paymentLogSchema = new mongoose.Schema({
  amount: { type: Number, required: true },
  advanceAmount: { type: Number, default: 0 },
  method: { type: String, default: "NEFT" },
  transactionId: { type: String, default: "" },
  chequeNumber: { type: String, default: "" },
  chequeDate: { type: String, default: "" },
  note: { type: String, default: "" },
  date: { type: Date, default: Date.now }
});

const purchaseSchema = new mongoose.Schema(
  {
    purchaseId: { type: String, required: true, unique: true },
    supplier: { type: String, default: "" },
    companyName: { type: String, default: "" },
    companyCode: { type: String, default: "" },
    invoiceNo: {
      type: String,
      default: "",
      set: (value) => typeof value === "string" ? value.trim().toUpperCase() : value
    },
    date: { type: String, default: "" },
    invoiceDate: { type: String, default: "" },
    totalAmount: { type: Number, default: 0 },
    grandTotal: { type: Number, default: 0 },
    netAmount: { type: Number, default: 0 },
    paidAmount: { type: Number, default: 0 },
    dueAmount: { type: Number, default: 0 },
    advanceBalance: { type: Number, default: 0 },
    advanceAppliedAmount: { type: Number, default: 0 },
    status: { type: String, enum: ["Due", "Partial", "Paid"], default: "Due" },
    paymentMethod: { type: String, default: "-" },
    payments: [paymentLogSchema],
    totalQty: { type: Number, default: 0 },
    totalItems: { type: Number, default: 0 },
    createdBy: { type: String, default: "" },
    updatedBy: { type: String, default: "" },
    updatedByHistory: { type: [String], default: [] },
    items: [purchaseItemSchema]
  },
  { timestamps: true }
);

purchaseSchema.pre("save", function (next) {
  if (!this.supplier && this.companyName) this.supplier = this.companyName;
  if (!this.companyName && this.supplier) this.companyName = this.supplier;
  if (!this.date && this.invoiceDate) this.date = this.invoiceDate;
  if (!this.invoiceDate && this.date) this.invoiceDate = this.date;
  const total = Number(this.netAmount || this.grandTotal || this.totalAmount || 0);
  const paid = Number(this.paidAmount || 0);
  this.dueAmount = Math.max(0, total - paid);
  this.status = this.dueAmount <= 0 ? "Paid" : paid > 0 ? "Partial" : "Due";
  next();
});

module.exports = mongoose.model("Purchase", purchaseSchema);
