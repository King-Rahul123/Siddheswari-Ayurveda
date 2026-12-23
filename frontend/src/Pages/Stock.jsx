import { useState, useEffect, useRef } from "react";
import Header from "../Components/Header";
import Sidebar from "../Components/Sidebar";
import "../CSS/Stock.css";
import { subscribeStock } from "../services/stockService";
import { subscribeProducts } from "../services/productService";
import { subscribeSales } from "../services/saleService";
import { subscribePurchases } from "../services/purchaseService";
import ProductLedger from "../Popup/ProductLedger";
import ProductInvoicePreview from "../Popup/ProductInvoicePreview";
import StockExport from "../Popup/StockExport";
import EditProduct from "../Popup/EditProduct";
import * as XLSX from "xlsx";
import { toast } from "react-toastify";
import { apiFetch } from "../api/apiClient";

const getTodayDate = () => {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
};

const getDateKey = (value) => {
    if (!value) return "";
    if (typeof value?.toDate === "function") value = value.toDate();
    if (value instanceof Date) {
        if (Number.isNaN(value.getTime())) return "";
        const year = value.getFullYear();
        const month = String(value.getMonth() + 1).padStart(2, "0");
        const day = String(value.getDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
    }

    const rawValue = String(value).trim();
    const isoDate = rawValue.match(/^(\d{4}-\d{2}-\d{2})/);
    if (isoDate) return isoDate[1];

    const localDate = rawValue.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (localDate) {
        return `${localDate[3]}-${localDate[2].padStart(2, "0")}-${localDate[1].padStart(2, "0")}`;
    }

    const parsedDate = new Date(rawValue);
    if (Number.isNaN(parsedDate.getTime())) return "";
    return getDateKey(parsedDate);
};

const toFiniteNumber = (value, fallback = 0) => {
    const candidate = Array.isArray(value) ? value[value.length - 1] : value;
    const number = Number(candidate);
    return Number.isFinite(number) ? number : fallback;
};

export default function Stock() {
    const [search, setSearch] = useState("");
    const [selectedStockIndex, setSelectedStockIndex] = useState(0);
    const [products, setProducts] = useState([]);
    const [stockItems, setStockItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [stockError, setStockError] = useState("");
    const [showExportModal, setShowExportModal] = useState(false);
    const [exportFromDate, setExportFromDate] = useState(getTodayDate);
    const [exportToDate, setExportToDate] = useState(getTodayDate);
    const [exportDataType, setExportDataType] = useState("full");
    const [statusFilter, setStatusFilter] = useState("all"); // "all" | "inStock" | "lowStock" | "outOfStock"
    const [sales, setSales] = useState([]);
    const [salesReturns, setSalesReturns] = useState([]);
    const [expiryReturns, setExpiryReturns] = useState([]);
    const [salesReturnsLoading, setSalesReturnsLoading] = useState(true);
    const [salesReturnsError, setSalesReturnsError] = useState("");
    const [purchases, setPurchases] = useState([]);
    const [selectedProduct, setSelectedProduct] = useState(null);
    const [selectedLedgerInvoice, setSelectedLedgerInvoice] = useState(null);
    const [editProduct, setEditProduct] = useState(null);
    const [showEditProduct, setShowEditProduct] = useState(false);
    const searchInputRef = useRef(null);
    const stockRowRefs = useRef([]);

    useEffect(() => {
        searchInputRef.current?.focus();
    }, []);

    useEffect(() => {
        let isMounted = true;
        const unsubStock = subscribeStock(
            (data) => {
                if (isMounted) {
                    setStockItems(data);
                    setStockError("");
                    setLoading(false);
                }
            },
            (error) => {
                if (isMounted) {
                    setStockError(error.message || "Unable to load stock data.");
                    setLoading(false);
                }
            },
        );
        const unsubProd = subscribeProducts((data) => {
            if (isMounted) {
                setProducts(Array.isArray(data) ? data : []);
            }
        });
        const unsubSales = subscribeSales((data) => {
            if (isMounted) setSales(Array.isArray(data) ? data : []);
        });
        apiFetch("/sales/returns")
            .then(async (response) => {
                if (!response.ok) {
                    throw new Error(`Failed to load sales returns (${response.status}).`);
                }
                const data = await response.json();
                const returns = Array.isArray(data)
                    ? data
                    : data?.returns || data?.salesReturns;
                if (!Array.isArray(returns)) {
                    throw new Error("The sales returns response has an invalid format.");
                }
                if (isMounted) setSalesReturns(returns);
            })
            .catch((error) => {
                if (!isMounted) return;
                console.error("Product ledger return loading error:", error);
                setSalesReturnsError(error.message || "Failed to load sales returns.");
                toast.error("Sales return data could not be loaded. Related reports are unavailable.");
            })
            .finally(() => {
                if (isMounted) setSalesReturnsLoading(false);
            });
        apiFetch("/expiry-return")
            .then(async (response) => {
                if (!response.ok) {
                    throw new Error(`Failed to load expiry returns (${response.status}).`);
                }
                const data = await response.json();
                if (!Array.isArray(data)) {
                    throw new Error("The expiry returns response has an invalid format.");
                }
                if (isMounted) setExpiryReturns(data);
            })
            .catch((error) => {
                if (!isMounted) return;
                console.error("Product ledger expiry return loading error:", error);
                toast.error(error.message || "Expiry return data could not be loaded.");
            });
        const unsubPurchases = subscribePurchases((data) => {
            if (isMounted) setPurchases(Array.isArray(data) ? data : []);
        });
        return () => {
            isMounted = false;
            unsubStock();
            unsubProd();
            unsubSales();
            unsubPurchases();
        };
    }, []);

    // Safely format batch value (handles string, array, object, null, undefined)
    const formatBatch = (batchVal) => {
        if (Array.isArray(batchVal)) {
            const filtered = batchVal.filter(b => b && String(b).trim() !== "" && String(b).trim() !== "-" && String(b).trim() !== "—");
            return filtered.length > 0 ? filtered.join(", ") : "-";
        }
        if (batchVal && typeof batchVal === "object") {
            return "-";
        }
        const str = String(batchVal || "").trim();
        return (str === "" || str === "—") ? "-" : str;
    };

    // Helper to check if item has a valid batch number
    const hasValidBatch = (batchVal) => {
        const formatted = formatBatch(batchVal);
        return formatted !== "-" && formatted !== "" && formatted !== "—" && formatted.toLowerCase() !== "n/a";
    };

    // Create a minStock map from products
    const prodMinStockMap = new Map();
    const prodHsnMap = new Map();
    (products || []).forEach((p) => {
        const code = String(p.itemCode || p.code || "").toLowerCase().trim();
        if (code) {
            prodMinStockMap.set(code, toFiniteNumber(p.minStock));
            prodHsnMap.set(code, p.hsnCode || p.hsn || "");
        }
    });

    // Map items from stocks database collection
    const stockData = (stockItems || []).map((s, idx) => {
        const code = String(s.itemCode || s.code || "").trim();
        const name = String(s.productName || s.product || "Unnamed Product").trim();
        const minStock = prodMinStockMap.get(code.toLowerCase()) ?? toFiniteNumber(s.minStock);
        const batchFormatted = formatBatch(s.batch);

        return {
            id: s.stockId || s._id || `stock_${idx}`,
            code: code || "-",
            product: name,
            batch: batchFormatted,
            stock: toFiniteNumber(s.qty ?? s.stock),
            minStock: minStock,
            mrp: toFiniteNumber(s.mrp ?? s.rate),
            rate: toFiniteNumber(s.rate ?? s.mrp),
            expiry: String(s.expiryDate || s.expiry || "-").trim() || "-",
            hsn: s.hsn || prodHsnMap.get(code.toLowerCase()) || "-",
            recordDate: s.updatedAt || s.createdAt || ""
        };
    });

    // Include any product from products collection not yet present in stocks collection
    const stockCodeSet = new Set(
        (stockItems || [])
            .map((item) => String(item.itemCode || item.code || "").toLowerCase().trim())
            .filter(Boolean),
    );
    (products || []).forEach((p, idx) => {
        const code = String(p.itemCode || p.code || "").trim();
        if (code && !stockCodeSet.has(code.toLowerCase())) {
            const batchFormatted = formatBatch(p.batch);
            stockData.push({
                id: p._id || p.itemCode || `prod_${idx}`,
                code: code || "-",
                product: String(p.productName || "Unnamed Product").trim(),
                batch: batchFormatted,
                stock: toFiniteNumber(p.stock),
                minStock: toFiniteNumber(p.minStock),
                mrp: toFiniteNumber(p.mrp),
                rate: toFiniteNumber(p.rate ?? p.mrp),
                expiry: String(p.expiry || "-").trim() || "-",
                hsn: p.hsnCode || p.hsn || "-",
                recordDate: p.updatedAt || p.createdAt || ""
            });
        }
    });

    const isProcessedReturn = (sale) => {
        const saleKeys = [
            sale.returnId,
            sale.saleId,
            sale.billNumber,
            sale.invoiceNumber,
            sale._id,
        ]
            .filter(Boolean)
            .map((key) => String(key).trim().toLowerCase());
        const salesReturn = salesReturns.find((salesReturn) =>
            [salesReturn.saleId, salesReturn.billNumber, salesReturn.invoiceNumber]
                .filter(Boolean)
                .some((key) => saleKeys.includes(String(key).trim().toLowerCase()))
        );

        return (
            String(sale.returnStatus || "").toLowerCase() === "processed" ||
            String(salesReturn?.status || "").toLowerCase() === "processed"
        );
    };

    const productLedgerEntries = selectedProduct ? [
        ...(purchases || []).flatMap((purchase) =>
            (purchase.items || [])
                .filter((item) => {
                    const itemCode = String(item.itemCode || item.productId || "").trim().toLowerCase();
                    const productCode = String(selectedProduct.code || "").trim().toLowerCase();
                    const itemName = String(item.productName || item.product || "").trim().toLowerCase();
                    return (productCode && productCode !== "-" && itemCode === productCode) || itemName === selectedProduct.product.toLowerCase();
                })
                .map((item, index) => ({
                    id: `inward-${purchase.purchaseId || purchase._id}-${index}`,
                    type: "inward",
                    date: purchase.invoiceDate || purchase.date || "-",
                    billNumber: purchase.invoiceNo || purchase.purchaseId || "-",
                    party: purchase.companyName || purchase.supplier || "-",
                    batch: item.batch || "-",
                    quantity: toFiniteNumber(item.qty) + toFiniteNumber(item.free),
                    item,
                    record: purchase,
                }))
        ),
        ...(sales || []).flatMap((sale) =>
            // String(sale.customerName || sale.customer || "").trim().toLowerCase() === "short products"
            //     ? []
            //     : 
                (sale.items || [])
                .filter((item) => {
                    const itemCode = String(item.itemCode || item.productId || "").trim().toLowerCase();
                    const productCode = String(selectedProduct.code || "").trim().toLowerCase();
                    const itemName = String(item.productName || item.product || "").trim().toLowerCase();
                    return (productCode && productCode !== "-" && itemCode === productCode) || itemName === selectedProduct.product.toLowerCase();
                })
                .map((item, index) => ({
                    id: `outward-${sale.saleId || sale._id}-${index}`,
                    type: "outward",
                    date: sale.date || "-",
                    billNumber: sale.saleId || sale.billNumber || "-",
                    party: sale.customerName || sale.customer || "-",
                    batch: item.batch || "-",
                    quantity: toFiniteNumber(item.qty),
                    item,
                    record: sale,
                }))
        ),
        ...(salesReturns || [])
            .filter((salesReturn) => String(salesReturn.status || "").toLowerCase() === "processed")
            .flatMap((salesReturn) =>
                (salesReturn.items || [])
                    .filter((item) => {
                        const itemCode = String(item.itemCode || item.productId || "").trim().toLowerCase();
                        const productCode = String(selectedProduct.code || "").trim().toLowerCase();
                        const itemName = String(item.productName || item.product || "").trim().toLowerCase();
                        return (productCode && productCode !== "-" && itemCode === productCode) || itemName === selectedProduct.product.toLowerCase();
                    })
                    .map((item, index) => ({
                        id: `sales-return-${salesReturn.returnId || salesReturn._id}-${index}`,
                        type: "inward",
                        sourceType: "sales-return",
                        date: salesReturn.returnDate || salesReturn.createdAt || "-",
                        billNumber: salesReturn.returnId || salesReturn.billNumber || "-",
                        party: salesReturn.customerName || "-",
                        batch: item.batch || "-",
                        quantity: toFiniteNumber(item.qty),
                        item,
                        record: salesReturn,
                    }))
            ),
        ...(expiryReturns || [])
            .filter((expiryReturn) => String(expiryReturn.actionStatus || "").trim())
            .filter((expiryReturn) => {
                const itemCode = String(expiryReturn.itemCode || "").trim().toLowerCase();
                const productCode = String(selectedProduct.code || "").trim().toLowerCase();
                const itemName = String(expiryReturn.productName || "").trim().toLowerCase();
                return (productCode && productCode !== "-" && itemCode === productCode) || itemName === selectedProduct.product.toLowerCase();
            })
            .map((expiryReturn) => ({
                id: `expiry-return-${expiryReturn.returnId || expiryReturn._id}`,
                type: "outward",
                sourceType: "expiry-return",
                date: expiryReturn.returnDate || expiryReturn.actionDate || "-",
                billNumber: expiryReturn.invoiceNumber || expiryReturn.returnId || "-",
                party: expiryReturn.companyName || expiryReturn.actionStatus || "-",
                batch: expiryReturn.batch || "-",
                quantity: toFiniteNumber(expiryReturn.qty),
                item: expiryReturn,
                record: { ...expiryReturn, items: [expiryReturn] },
            })),
    ].sort((a, b) => {
        const dateOrder = getDateKey(b.date).localeCompare(getDateKey(a.date));
        return dateOrder || String(b.date).localeCompare(String(a.date));
    }) : [];

    const getMinStockThreshold = (item) => {
        const val = toFiniteNumber(item.minStock);
        return val > 0 ? val : 5;
    };

    const filteredStock = stockData.filter((item) => {
        if (!hasValidBatch(item.batch)) return false;

        const searchLower = (search || "").toLowerCase();
        const matchesSearch = (
            (item.product || "").toLowerCase().includes(searchLower) ||
            (item.code || "").toLowerCase().includes(searchLower) ||
            (item.batch || "").toLowerCase().includes(searchLower)
        );

        const threshold = getMinStockThreshold(item);
        let matchesStatus = true;

        if (statusFilter === "inStock") {
            matchesStatus = item.stock > threshold;
        } else if (statusFilter === "lowStock") {
            matchesStatus = item.stock > 0 && item.stock <= threshold;
        } else if (statusFilter === "outOfStock") {
            matchesStatus = item.stock <= 0;
        }

        return matchesSearch && matchesStatus;
    });

    const activeStockIndex = Math.min(
        selectedStockIndex,
        Math.max(filteredStock.length - 1, 0),
    );

    useEffect(() => {
        stockRowRefs.current[activeStockIndex]?.scrollIntoView({
            block: "nearest",
        });
    }, [activeStockIndex, filteredStock.length]);

    useEffect(() => {
        const handleStockKeyboard = (event) => {
            if (event.key === "F7") {
                if (showExportModal || showEditProduct || selectedProduct || selectedLedgerInvoice) {
                    return;
                }

                event.preventDefault();
                event.stopPropagation();

                const selectedItem = filteredStock[activeStockIndex];
                if (!selectedItem) {
                    toast.warning("Select a product to edit.");
                    return;
                }

                const selectedCode = String(selectedItem.code || "").trim().toLowerCase();
                const selectedName = String(selectedItem.product || "").trim().toLowerCase();
                const productRecord =
                    products.find(
                        (product) =>
                            selectedCode !== "-" &&
                            String(product.itemCode || product.code || "")
                                .trim()
                                .toLowerCase() === selectedCode,
                    ) ||
                    products.find(
                        (product) =>
                            String(product.productName || product.product || "")
                                .trim()
                                .toLowerCase() === selectedName,
                    ) ||
                    selectedItem;

                setEditProduct({
                    ...productRecord,
                    productName: productRecord.productName || productRecord.product || "",
                    itemCode: productRecord.itemCode || productRecord.code || "",
                    hsn: productRecord.hsn ?? productRecord.hsnCode ?? "",
                    mrp: Array.isArray(productRecord.mrp)
                        ? productRecord.mrp[productRecord.mrp.length - 1] || ""
                        : productRecord.mrp ?? "",
                    rate: productRecord.rate ?? "",
                    gst: productRecord.gst ?? productRecord.gstRate ?? "",
                    minStock: productRecord.minStock ?? "",
                    discount: productRecord.discount ?? "",
                });
                setShowEditProduct(true);
                return;
            }

            if (
                event.target !== searchInputRef.current ||
                (event.key !== "ArrowDown" && event.key !== "ArrowUp")
            ) {
                return;
            }

            event.preventDefault();
            if (filteredStock.length === 0) return;

            setSelectedStockIndex((index) => {
                const currentIndex = Math.min(index, filteredStock.length - 1);
                return event.key === "ArrowDown"
                    ? Math.min(currentIndex + 1, filteredStock.length - 1)
                    : Math.max(currentIndex - 1, 0);
            });
        };

        window.addEventListener("keydown", handleStockKeyboard, true);
        return () => window.removeEventListener("keydown", handleStockKeyboard, true);
    }, [
        activeStockIndex,
        filteredStock,
        products,
        selectedLedgerInvoice,
        selectedProduct,
        showEditProduct,
        showExportModal,
    ]);

    const totalProducts = stockData.length;

    const inStock = stockData.filter((x) => x.stock > getMinStockThreshold(x)).length;
    const lowStock = stockData.filter(
        (x) => x.stock > 0 && x.stock <= getMinStockThreshold(x)
    ).length;
    const outOfStock = stockData.filter((x) => x.stock <= 0).length;

    const getExportReport = () => {
        if (!exportFromDate || !exportToDate) {
            return { error: "Select both a start date and an end date." };
        }
        if (exportFromDate > exportToDate) {
            return { error: "The start date must be on or before the end date." };
        }
        if (["quantity", "sales", "full"].includes(exportDataType)) {
            if (salesReturnsLoading) {
                return { error: "Sales return data is still loading. Please try again shortly." };
            }
            if (salesReturnsError) {
                return { error: "Sales return data could not be loaded. Refresh the page before exporting." };
            }
        }

        const isWithinDateRange = (value) => {
            const dateKey = getDateKey(value);
            return dateKey && dateKey >= exportFromDate && dateKey <= exportToDate;
        };
        const inventory = stockData;
        const currency = (value) => toFiniteNumber(value).toFixed(2);
        const getProductKey = (item) => {
            const code = String(item.code || item.itemCode || item.productId || "")
                .trim()
                .toLowerCase();
            if (code && code !== "-") return `code:${code}`;
            const name = String(item.product || item.productName || item.name || "")
                .trim()
                .toLowerCase();
            return `name:${name}`;
        };
        const getBatchKey = (item) => formatBatch(item.batch).trim().toLowerCase();
        const productMovements = new Map();
        const batchMovements = new Map();
        const recordMovement = (item, direction, quantity) => {
            const productKey = getProductKey(item);
            if (!productMovements.has(productKey)) {
                productMovements.set(productKey, { inward: 0, outward: 0 });
            }
            productMovements.get(productKey)[direction] += quantity;

            const batchKey = `${productKey}::${getBatchKey(item)}`;
            if (!batchMovements.has(batchKey)) {
                batchMovements.set(batchKey, { inward: 0, outward: 0 });
            }
            batchMovements.get(batchKey)[direction] += quantity;
        };

        (purchases || [])
            .filter((purchase) =>
                isWithinDateRange(purchase.invoiceDate || purchase.date || purchase.createdAt),
            )
            .forEach((purchase) => {
                (purchase.items || []).forEach((item) => {
                    recordMovement(
                        item,
                        "inward",
                        toFiniteNumber(item.qty) + toFiniteNumber(item.free),
                    );
                });
            });

        (sales || [])
            .filter((sale) => isWithinDateRange(sale.date || sale.createdAt))
            // .filter(
            //     (sale) =>
            //         String(sale.customerName || sale.customer || "")
            //             .trim()
            //             .toLowerCase() !== "short products",
            // )
            .forEach((sale) => {
                (sale.items || []).forEach((item) => {
                    recordMovement(item, "outward", toFiniteNumber(item.qty));
                });
            });

        (salesReturns || [])
            .filter((salesReturn) => String(salesReturn.status || "").toLowerCase() === "processed")
            .filter((salesReturn) =>
                isWithinDateRange(salesReturn.processedAt || salesReturn.returnDate),
            )
            .forEach((salesReturn) => {
                (salesReturn.items || []).forEach((item) => {
                    recordMovement(item, "inward", toFiniteNumber(item.qty));
                });
            });

        const reportTypes = {
            quantity: {
                label: "Quantity-wise stock",
                headers: ["Product Name", "Opening Qty", "Outward Qty", "Inward Qty", "Current Stock"],
                rows: Array.from(
                    inventory.reduce((totals, item) => {
                        const key = getProductKey(item);
                        const existing = totals.get(key) || {
                            key,
                            product: item.product,
                            currentStock: 0,
                        };
                        existing.currentStock += toFiniteNumber(item.stock);
                        totals.set(key, existing);
                        return totals;
                    }, new Map()).values(),
                ).map((item) => {
                    const movement = productMovements.get(item.key);
                    const inward = movement?.inward || 0;
                    const outward = movement?.outward || 0;
                    return [
                        item.product,
                        item.currentStock - inward + outward,
                        outward,
                        inward,
                        item.currentStock,
                    ];
                }),
            },
            batch: {
                label: "Batch-wise stock",
                headers: ["Product Name", "Batch", "Qty", "MRP (₹)", "Expiry"],
                rows: inventory
                    .filter((item) => hasValidBatch(item.batch))
                    .map((item) => [item.product, item.batch, item.stock, currency(item.mrp), item.expiry]),
            },
            mrp: {
                label: "MRP-wise stock",
                headers: ["Product Name", "Qty", "MRP (₹)", "Rate (₹)", "Total Amt (₹)"],
                rows: Array.from(
                    inventory.reduce((totals, item) => {
                        const mrp = toFiniteNumber(item.mrp);
                        const rate = toFiniteNumber(item.rate);
                        const key = `${getProductKey(item)}::${mrp}::${rate}`;
                        const existing = totals.get(key) || {
                            product: item.product,
                            quantity: 0,
                            mrp,
                            rate,
                        };
                        existing.quantity += toFiniteNumber(item.stock);
                        totals.set(key, existing);
                        return totals;
                    }, new Map()).values(),
                )
                    .sort((first, second) => first.mrp - second.mrp)
                    .map((item) => [
                        item.product,
                        item.quantity,
                        currency(item.mrp),
                        currency(item.rate),
                        currency(item.quantity * item.mrp),
                    ]),
            },
            sales: {
                label: "Sales-wise stock",
                headers: [
                    "Sale Date",
                    "Invoice",
                    "Customer",
                    "Product Name",
                    "Item Code",
                    "Batch",
                    "Quantity Sold",
                    "Sale Rate (₹)",
                    "Amount (₹)",
                ],
                rows: (sales || [])
                    .filter(
                        (sale) =>
                            isWithinDateRange(sale.date || sale.createdAt) &&
                            !isProcessedReturn(sale),
                    )
                    // .filter(
                    //     (sale) =>
                    //         String(sale.customerName || sale.customer || "")
                    //             .trim()
                    //             .toLowerCase() !== "short products",
                    // )
                    .flatMap((sale) =>
                        (sale.items || [])
                            .filter((item) => hasValidBatch(item.batch))
                            .map((item) => {
                                const quantity = toFiniteNumber(item.qty);
                                const rate = toFiniteNumber(item.rate ?? item.mrp);
                                return [
                                    getDateKey(sale.date || sale.createdAt),
                                    sale.saleId || sale.billNumber || "-",
                                    sale.customerName || sale.customer || "-",
                                    item.productName || item.product || "-",
                                    item.itemCode || item.productId || "-",
                                    formatBatch(item.batch),
                                    quantity,
                                    currency(rate),
                                    currency(item.amount ?? quantity * rate),
                                ];
                            }),
                    ),
            },
            full: {
                label: "Full stock details",
                headers: [
                    "Product Name",
                    "HSN",
                    "Batch",
                    "Expiry",
                    "MRP (₹)",
                    "Opening Qty",
                    "Inward Qty",
                    "Outward Qty",
                    "Current Stock",
                    "Current Amt (₹)",
                    "Selling Amount (₹)",
                ],
                rows: inventory
                    .filter((item) => hasValidBatch(item.batch))
                    .map((item) => {
                        const movement = batchMovements.get(
                            `${getProductKey(item)}::${getBatchKey(item)}`,
                        ) || { inward: 0, outward: 0 };
                        const currentStock = toFiniteNumber(item.stock);
                        return [
                            item.product,
                            item.hsn,
                            item.batch,
                            item.expiry,
                            currency(item.mrp),
                            currentStock - movement.inward + movement.outward,
                            movement.inward,
                            movement.outward,
                            currentStock,
                            currency(currentStock * toFiniteNumber(item.rate)),
                            currency(currentStock * toFiniteNumber(item.mrp)),
                        ];
                    }),
            },
        };

        const selectedReport = reportTypes[exportDataType];
        if (!selectedReport) {
            return { error: "Select a valid report type." };
        }

        return { ...selectedReport, dataType: exportDataType };
    };

    const handleExportExcel = () => {
        const report = getExportReport();
        if (report.error) {
            toast.warning(report.error);
            return;
        }
        if (report.rows.length === 0) {
            toast.warning("No records found for the selected dates and report type.");
            return;
        }

        const exportRows = report.rows.map((row) =>
            Object.fromEntries(report.headers.map((header, index) => [header, row[index]])),
        );
        const worksheet = XLSX.utils.json_to_sheet(exportRows);
        worksheet["!cols"] = report.headers.map((header) => ({
            wch: Math.min(Math.max(header.length + 4, 14), 30),
        }));

        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, report.label.slice(0, 31));
        XLSX.writeFile(
            workbook,
            `Stock_${report.dataType}_${exportFromDate}_to_${exportToDate}.xlsx`,
        );
        toast.success(`Exported ${report.rows.length} ${report.label.toLowerCase()} records.`);
        setShowExportModal(false);
    };

    const handleExportPDF = () => {
        const report = getExportReport();
        if (report.error) {
            toast.warning(report.error);
            return;
        }
        if (report.rows.length === 0) {
            toast.warning("No records found for the selected dates and report type.");
            return;
        }

        const printWindow = window.open("", "_blank");
        if (!printWindow) {
            toast.error("Pop-up blocked! Please enable pop-ups to export PDF.");
            return;
        }

        const dateStr = new Date().toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        });

        const logoUrl = `${window.location.origin}/logo.png`;
        const escapeHtml = (value) =>
            String(value ?? "").replace(/[&<>"']/g, (character) => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;",
            })[character]);
        const rowsHtml = report.rows.map((row, index) => `
            <tr>
                <td style="text-align: center;">${index + 1}</td>
                ${row.map((value) => `<td>${escapeHtml(value)}</td>`).join("")}
            </tr>
        `).join("");
        const tableHeaders = ["Sl No", ...report.headers]
            .map((header) => `<th>${escapeHtml(header)}</th>`)
            .join("");

        const htmlContent = `
            <!DOCTYPE html>
            <html>
            <head>
                <title>Stock Batch Report - Siddheswari Ayurveda</title>
                <style>
                    * {
                        box-sizing: border-box;
                    }
                    body {
                        font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
                        padding: 30px;
                        color: #1e293b;
                        background: #ffffff;
                        position: relative;
                        min-height: 100vh;
                    }
                    .watermark {
                        position: fixed;
                        top: 50%;
                        left: 50%;
                        transform: translate(-50%, -50%);
                        width: 380px;
                        max-width: 75%;
                        opacity: 0.1;
                        z-index: -1;
                        pointer-events: none;
                    }
                    .header {
                        text-align: center;
                        border-bottom: 2px solid #16a34a;
                        padding-bottom: 15px;
                        margin-bottom: 20px;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        gap: 15px;
                    }
                    .header-logo {
                        width: 55px;
                        height: 55px;
                        border-radius: 50%;
                        object-fit: cover;
                    }
                    .header-title h1 {
                        margin: 0 0 4px;
                        color: #0b3528;
                        font-size: 24px;
                        font-weight: 700;
                    }
                    .header-title p {
                        margin: 0;
                        color: #64748b;
                        font-size: 13px;
                    }
                    .meta {
                        display: grid;
                        grid-template-columns: repeat(3, 1fr);
                        gap: 12px;
                        margin-bottom: 20px;
                        font-size: 13px;
                        background: #f0fdf4;
                        padding: 12px 18px;
                        border-radius: 10px;
                        border: 1px solid #bbf7d0;
                        color: #166534;
                        text-align: center;
                    }
                    .meta-item strong {
                        display: block;
                        font-size: 11px;
                        text-transform: uppercase;
                        letter-spacing: 0.5px;
                        color: #15803d;
                        margin-bottom: 3px;
                    }
                    .meta-item span {
                        font-size: 15px;
                        font-weight: 700;
                    }
                    table {
                        width: 100%;
                        border-collapse: collapse;
                        margin-top: 10px;
                        font-size: 13px;
                        background: rgba(255, 255, 255, 0.85);
                    }
                    th {
                        background: #0b3528 !important;
                        color: #ffffff !important;
                        padding: 10px 8px;
                        text-align: center;
                        font-weight: 600;
                        -webkit-print-color-adjust: exact;
                        print-color-adjust: exact;
                    }
                    td {
                        padding: 9px 8px;
                        border-bottom: 1px solid #e2e8f0;
                    }
                    tr:nth-child(even) {
                        background: rgba(248, 250, 252, 0.85);
                    }
                    .footer {
                        margin-top: 30px;
                        text-align: center;
                        font-size: 11px;
                        color: #94a3b8;
                        border-top: 1px solid #e2e8f0;
                        padding-top: 10px;
                    }
                    @media print {
                        body { padding: 0; }
                        @page { size: auto; margin: 12mm; }
                        .watermark {
                            opacity: 0.2 !important;
                            -webkit-print-color-adjust: exact;
                            print-color-adjust: exact;
                        }
                    }
                </style>
            </head>
            <body>
                <img src="${logoUrl}" class="watermark" alt="Siddheswari Ayurveda Logo" />

                <div class="header">
                    <img src="${logoUrl}" class="header-logo" alt="Logo" />
                    <div class="header-title">
                        <h1>Siddheswari Ayurveda</h1>
                        <p>${escapeHtml(report.label)} (${exportFromDate} to ${exportToDate})</p>
                    </div>
                </div>

                <div class="meta">
                    <div class="meta-item">
                        <strong>Generated Date</strong>
                        <span>${dateStr}</span>
                    </div>
                    <div class="meta-item">
                        <strong>Date Range</strong>
                        <span>${exportFromDate} to ${exportToDate}</span>
                    </div>
                    <div class="meta-item">
                        <strong>Total Records</strong>
                        <span>${report.rows.length}</span>
                    </div>
                </div>

                <table>
                    <thead>
                        <tr>
                            ${tableHeaders}
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHtml}
                    </tbody>
                </table>

                <div class="footer">
                    <p>Report generated automatically by Siddheswari Ayurveda Management System</p>
                </div>

                <script>
                    window.onload = function() {
                        setTimeout(function() {
                            window.print();
                        }, 200);
                    };
                </script>
            </body>
            </html>
        `;

        printWindow.document.open();
        printWindow.document.write(htmlContent);
        printWindow.document.close();

        toast.success(`Preparing ${report.label.toLowerCase()} PDF...`);
        setShowExportModal(false);
    };

    const exportPreview = getExportReport();

    return (
        <div className="dashboard">
            <Sidebar />

            <div className="dashboard-wrapper">
                <Header />

                <main className="dashboard-content">
                    <div className="stock-header">
                        <h2>Stock Management</h2>
                    </div>

                    <div className="stock-cards">
                        <div
                            className={`stock-card ${statusFilter === "all" ? "active" : ""}`}
                            onClick={() => {
                                setSelectedStockIndex(0);
                                setStatusFilter("all");
                            }}
                            title="Click to view all products"
                        >
                            <i className="bi bi-box-seam-fill"></i>
                            <h3>{totalProducts}</h3>
                            <p>Total Products</p>
                        </div>

                        <div
                            className={`stock-card green ${statusFilter === "inStock" ? "active" : ""}`}
                            onClick={() => {
                                setSelectedStockIndex(0);
                                setStatusFilter(prev => prev === "inStock" ? "all" : "inStock");
                            }}
                            title="Click to filter In Stock products"
                        >
                            <i className="bi bi-check-circle-fill"></i>
                            <h3>{inStock}</h3>
                            <p>In Stock</p>
                        </div>

                        <div
                            className={`stock-card yellow ${statusFilter === "lowStock" ? "active" : ""}`}
                            onClick={() => {
                                setSelectedStockIndex(0);
                                setStatusFilter(prev => prev === "lowStock" ? "all" : "lowStock");
                            }}
                            title="Click to filter Low Stock products"
                        >
                            <i className="bi bi-exclamation-triangle-fill"></i>
                            <h3>{lowStock}</h3>
                            <p>Low Stock</p>
                        </div>

                        <div
                            className={`stock-card red ${statusFilter === "outOfStock" ? "active" : ""}`}
                            onClick={() => {
                                setSelectedStockIndex(0);
                                setStatusFilter(prev => prev === "outOfStock" ? "all" : "outOfStock");
                            }}
                            title="Click to filter Out of Stock products"
                        >
                            <i className="bi bi-x-circle-fill"></i>
                            <h3>{outOfStock}</h3>
                            <p>Out of Stock</p>
                        </div>
                    </div>

                    <div className="stock-toolbar">
                        <div className="toolbar-left">
                            <div className="search-box">
                                <i className="bi bi-search"></i>

                                <input
                                    ref={searchInputRef}
                                    type="text"
                                    placeholder="Search Product..."
                                    value={search}
                                    onChange={(e) => {
                                        setSelectedStockIndex(0);
                                        setSearch(e.target.value);
                                    }}
                                    title="Use Up and Down arrows to select a product; press F7 to edit it."
                                />
                            </div>
                            <span className="stock-keyboard-hint">
                                Up/Down: select | F7: edit
                            </span>

                            {statusFilter !== "all" && (
                                <button
                                    className="clear-filter-btn"
                                    onClick={() => {
                                        setSelectedStockIndex(0);
                                        setStatusFilter("all");
                                    }}
                                >
                                    <i className="bi bi-funnel-fill"></i>
                                    <span>
                                        Filter: {statusFilter === "inStock" ? "In Stock" : statusFilter === "lowStock" ? "Low Stock" : "Out of Stock"}
                                    </span>
                                    <i className="bi bi-x-lg ms-1"></i>
                                </button>
                            )}
                        </div>

                        <button className="export-btn" onClick={() => setShowExportModal(true)}>
                            <i className="bi bi-download"></i>Export
                        </button>
                    </div>

                    {stockError && stockItems.length > 0 && (
                        <p className="text-danger" role="alert">
                            Unable to refresh stock data. Showing the last loaded data.
                        </p>
                    )}

                    <div className="stock-table-card">
                        <table className="stock-table">
                            <thead>
                                <tr>
                                    <th className="text-center">Sl</th>
                                    <th className="text-center">Product</th>
                                    <th className="text-center">Code</th>
                                    <th className="text-center">Batch</th>
                                    <th className="text-center">MRP</th>
                                    <th className="text-center">Stock</th>
                                    <th className="text-center">Expiry</th>
                                </tr>
                            </thead>

                            <tbody>
                                {loading ? (
                                    <tr>
                                        <td colSpan="7" className="text-center py-4">
                                            Loading stock data...
                                        </td>
                                    </tr>
                                ) : stockError && stockItems.length === 0 ? (
                                    <tr>
                                        <td colSpan="7" className="text-center text-danger py-4">
                                            {stockError}
                                        </td>
                                    </tr>
                                ) : filteredStock.length > 0 ? (
                                    filteredStock.map((item, index) => {
                                        const threshold = getMinStockThreshold(item);
                                        const isOutOfStock = item.stock <= 0;
                                        const isLowStock = item.stock > 0 && item.stock <= threshold;

                                        return (
                                            <tr
                                                key={item.id || index}
                                                ref={(element) => {
                                                    stockRowRefs.current[index] = element;
                                                }}
                                                className={
                                                    index === activeStockIndex
                                                        ? "keyboard-selected"
                                                        : ""
                                                }
                                                onClick={() => setSelectedStockIndex(index)}
                                            >
                                                <td>{index + 1}</td>
                                                <td>
                                                    <button
                                                        type="button"
                                                        className="stock-product-link"
                                                        onClick={() => setSelectedProduct(item)}
                                                        title="View product ledger"
                                                    >
                                                        {item.product}
                                                    </button>
                                                </td>
                                                <td>{item.code}</td>
                                                <td>{item.batch}</td>
                                                <td>₹{toFiniteNumber(item.mrp).toFixed(2)}</td>
                                                <td
                                                    className={
                                                        isOutOfStock
                                                            ? "text-red-600 fw-bold"
                                                            : isLowStock
                                                            ? "text-warning fw-bold text-yellow-600"
                                                            : "text-emerald-600 fw-bold text-success"
                                                    }
                                                >
                                                    {item.stock}
                                                </td>

                                                <td>{item.expiry}</td>
                                            </tr>
                                        );
                                    })
                                ) : (
                                    <tr>
                                        <td colSpan="7" className="empty-state">
                                            <i className="bi bi-box-seam"></i>
                                            <p>No stock records match the selected filter.</p>
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </main>
            </div>

            <StockExport
                show={showExportModal}
                onClose={() => setShowExportModal(false)}
                fromDate={exportFromDate}
                setFromDate={setExportFromDate}
                toDate={exportToDate}
                setToDate={setExportToDate}
                dataType={exportDataType}
                setDataType={setExportDataType}
                exportPreview={exportPreview}
                onExportPDF={handleExportPDF}
                onExportExcel={handleExportExcel}
            />

            <ProductLedger
                product={selectedProduct}
                entries={productLedgerEntries}
                onClose={() => setSelectedProduct(null)}
                onOpenInvoice={setSelectedLedgerInvoice}
                isInvoiceOpen={Boolean(selectedLedgerInvoice)}
            />

            <ProductInvoicePreview
                product={selectedProduct}
                entry={selectedLedgerInvoice}
                onClose={() => setSelectedLedgerInvoice(null)}
            />

            <EditProduct
                key={
                    editProduct?.itemCode ||
                    editProduct?._id ||
                    editProduct?.docId ||
                    "stock-edit-product"
                }
                show={showEditProduct}
                product={editProduct}
                onClose={() => {
                    setShowEditProduct(false);
                    setEditProduct(null);
                }}
            />
        </div>
    );
}