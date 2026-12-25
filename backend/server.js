const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const connectDB = require("./config/db");
const Staff = require("./models/Staff");

const bcrypt = require("bcryptjs");

dotenv.config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Connect Database
connectDB();

// Seed initial admin user if empty
const seedAdmin = async () => {
  try {
    const adminCount = await Staff.countDocuments({ role: "admin" });
    if (adminCount === 0) {
      const hashedPassword = await bcrypt.hash("admin", 10);
      const defaultAdmin = new Staff({
        username: "admin",
        name: "Administrator",
        email: "admin@siddheswari.com",
        phone: "9876543210",
        password: hashedPassword,
        role: "admin",
        salary: "50000",
        address: "Head Office"
      });
      await defaultAdmin.save();
      console.log("Default admin account created: admin / admin");
    }
  } catch (err) {
    console.error("Error seeding admin:", err.message);
  }
};

seedAdmin();

// Serve static uploaded remedies images
const path = require("path");
const resolveUploadDir = require("./utils/resolveUploadDir");
const remediesUploadDir = resolveUploadDir(
  [
    process.env.REMEDIES_UPLOAD_DIR,
    "D:/Mongodb_Siddheswari/Remedies",
    path.join(__dirname, "uploads", "remedies"),
  ],
  "remedies static"
);
console.log("Remedies upload directory:", remediesUploadDir);
app.use("/remedies-images", express.static(remediesUploadDir));

const offersUploadDir = resolveUploadDir(
  [
    process.env.OFFERS_UPLOAD_DIR,
    "D:/Mongodb_Siddheswari/Offers",
    path.join(__dirname, "uploads", "offers"),
  ],
  "offers static"
);
console.log("Offers upload directory:", offersUploadDir);
app.use("/offers-images", express.static(offersUploadDir));

// Routes
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/customers", require("./routes/customerRoutes"));
app.use("/api/doctors", require("./routes/doctorRoutes"));
app.use("/api/patients", require("./routes/patientRoutes"));
app.use("/api/products", require("./routes/productRoutes"));
app.use("/api/companies", require("./routes/companyRoutes"));
app.use("/api/stock", require("./routes/stockRoutes"));
app.use("/api/purchases", require("./routes/purchaseRoutes"));
app.use("/api/sales/returns", require("./routes/salesReturnRoutes"));
app.use("/api/sales-returns", require("./routes/salesReturnRoutes"));
app.use("/api/sales", require("./routes/saleRoutes"));
app.use("/api/expiry-return", require("./routes/expiryReturnRoutes"));
app.use("/api/analytics", require("./routes/analyticsRoutes"));
app.use("/api/remedies", require("./routes/remedyRoutes"));
app.use("/api/offers", require("./routes/offerRoutes"));
app.use("/api/database", require("./routes/databaseRoutes"));

app.get("/", (req, res) => {
  res.send("Siddheswari Ayurveda Node.js + Express Server Running");
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Backend Express server listening on http://localhost:${PORT}`);
});
