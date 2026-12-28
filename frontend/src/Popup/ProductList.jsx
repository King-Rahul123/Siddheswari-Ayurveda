import { useCallback, useEffect, useRef, useState } from "react";
import { subscribeProducts } from "../services/productService";
import { subscribeStock } from "../services/stockService";
import "../CSS/PopupList.css";
import EditProduct from "./EditProduct";

const parseExpiryDate = (value) => {
    if (!value || value === "-" || value === "—") return null;
    if (value instanceof Date) {
        return Number.isNaN(value.getTime()) ? null : new Date(value.getTime());
    }

    const text = String(value).trim();
    const monthYear = text.match(/^(\d{1,2})[/-](\d{2}|\d{4})$/);
    if (monthYear) {
        const month = Number(monthYear[1]);
        let year = Number(monthYear[2]);
        if (month < 1 || month > 12) return null;
        if (year < 100) year += 2000;
        return new Date(year, month, 0);
    }

    const yearMonth = text.match(/^(\d{4})[/-](\d{1,2})$/);
    if (yearMonth) {
        const month = Number(yearMonth[2]);
        if (month < 1 || month > 12) return null;
        return new Date(Number(yearMonth[1]), month, 0);
    }

    const dayMonthYear = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (dayMonthYear) {
        return new Date(Number(dayMonthYear[3]), Number(dayMonthYear[2]) - 1, Number(dayMonthYear[1]));
    }

    const yearMonthDay = text.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
    if (yearMonthDay) {
        return new Date(Number(yearMonthDay[1]), Number(yearMonthDay[2]) - 1, Number(yearMonthDay[3]));
    }

    const parsedDate = new Date(text);
    return Number.isNaN(parsedDate.getTime()) ? null : parsedDate;
};

const hasExpiredStock = (item, today) => {
    if (Number(item.stock) <= 0) return false;
    const expiryDate = parseExpiryDate(item.expiry);
    if (!expiryDate) return false;
    expiryDate.setHours(0, 0, 0, 0);
    return expiryDate <= today;
};

const hasZeroStockBatch = (item) =>
    item.batch !== "-" && Number(item.stock) === 0;

const normalizeBatch = (value) => {
    const batch = String(value ?? "").trim().toLowerCase();
    return ["", "-", "—", "n/a"].includes(batch) ? "" : batch;
};

const matchesProductBatch = (stock, item) => {
    const stockCode = String(stock.itemCode || stock.code || "").trim().toLowerCase();
    const itemCode = String(item.itemCode || item.code || "").trim().toLowerCase();
    const stockName = String(stock.productName || stock.product || "").trim().toLowerCase();
    const itemName = String(item.productName || item.product || "").trim().toLowerCase();
    const sameProduct = stockCode && itemCode
        ? stockCode === itemCode
        : Boolean(stockName && itemName && stockName === itemName);

    return sameProduct && normalizeBatch(stock.batch) === normalizeBatch(item.batch);
};

const matchesStockRecord = (stock, saleItem) => {
    const stockId = stock.stockId || stock._id;
    const saleStockId = saleItem.stockId || saleItem._id;
    if (stockId && saleStockId) {
        if (String(stockId) === String(saleStockId)) return true;
    }

    return matchesProductBatch(stock, saleItem);
};

export default function ProductList({
    show,
    onClose,
    onSelect,
    onlyEmptyBatch = false,
    reservedItems = [],
    excludeReservedIndex = -1,
    stockRestorationItems = [],
}) {

    const [products, setProducts] = useState([]);
    const [stocks, setStocks] = useState([]);
    const [search, setSearch] = useState("");
    const [selectedIndex, setSelectedIndex] = useState(0);
    const [editOpen, setEditOpen] = useState(false);
    const [editProduct, setEditProduct] = useState(null);

    const searchRef = useRef(null);
    const rowRefs = useRef([]);

    const handleClose = useCallback(() => {
        if (editOpen) {
            setEditOpen(false);
            setEditProduct(null);
            return;
        }

        onClose();
    }, [editOpen, onClose]);

    useEffect(() => {
        if (!show) return;

        const unsubscribeProd = subscribeProducts(setProducts);
        const unsubscribeStock = subscribeStock(setStocks);

        const focusTimeout = editOpen
            ? null
            : setTimeout(() => {
                  searchRef.current?.focus();
              }, 100);

        const handleEscape = (e) => {
            if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                if (typeof e.stopImmediatePropagation === "function") {
                    e.stopImmediatePropagation();
                }
                handleClose();
            }
        };

        window.addEventListener("keydown", handleEscape, true);

        return () => {
            unsubscribeProd();
            unsubscribeStock();
            if (focusTimeout) clearTimeout(focusTimeout);
            window.removeEventListener("keydown", handleEscape, true);
        };
    }, [show, editOpen, handleClose]);

    // Create product details map (gstRate, hsnCode, discount, rate, mrp) from Products database
    const prodDetailsMap = new Map();
    (products || []).forEach((p) => {
        const codeKey = (p.itemCode || p.code || "").toLowerCase();
        const nameKey = (p.productName || p.product || "").toLowerCase();
        const mrpVal = Array.isArray(p.mrp) ? (p.mrp[p.mrp.length - 1] || 0) : Number(p.mrp || 0);
        const details = {
            gst: Number(p.gstRate ?? p.gst ?? 0),
            hsn: p.hsnCode || p.hsn || "",
            discount: Number(p.discount || 0),
            rate: Number(p.rate || 0),
            mrp: Number(mrpVal || 0)
        };
        if (codeKey) prodDetailsMap.set(codeKey, details);
        if (nameKey) prodDetailsMap.set(nameKey, details);
    });

    const stockCodeKeys = new Set((stocks || []).map(s => (s.itemCode || s.code || "").toLowerCase()).filter(Boolean));
    const stockNameKeys = new Set((stocks || []).map(s => (s.productName || s.product || "").toLowerCase()).filter(Boolean));

    const stockItemsMapped = (stocks || []).map((s) => {
        const codeKey = (s.itemCode || s.code || "").toLowerCase();
        const nameKey = (s.productName || s.product || "").toLowerCase();
        const matchedProd = prodDetailsMap.get(codeKey) || prodDetailsMap.get(nameKey) || {};

        const gstVal = matchedProd.gst !== undefined && matchedProd.gst !== 0
            ? Number(matchedProd.gst)
            : Number(s.gst ?? s.gstRate ?? 0);

        const hsnVal = s.hsn || s.hsnCode || matchedProd.hsn || "";
        const discVal = Number(s.discount || matchedProd.discount || 0);

        const mrpVal = s.mrp !== undefined && s.mrp !== null && s.mrp !== "" ? Number(s.mrp) : Number(matchedProd.mrp || 0);
        const rateVal = s.rate !== undefined && s.rate !== null && s.rate !== "" ? Number(s.rate) : Number(matchedProd.rate || 0);

        return {
            ...s,
            stockId: s.stockId || s._id,
            itemCode: s.itemCode || s.code || "",
            productName: s.productName || s.product || "Unnamed Product",
            batch: formatBatch(s.batch),
            mrp: mrpVal,
            rate: rateVal,
            expiry: s.expiryDate || s.expiry || "-",
            stock: Number(s.qty ?? s.stock ?? 0),
            gst: gstVal,
            gstRate: gstVal,
            hsn: hsnVal,
            hsnCode: hsnVal,
            discount: discVal
        };
    });

    const missingProdItems = (products || []).filter((p) => {
        const codeKey = (p.itemCode || p.code || "").toLowerCase();
        const nameKey = (p.productName || p.product || "").toLowerCase();
        return (codeKey && !stockCodeKeys.has(codeKey)) || (nameKey && !stockNameKeys.has(nameKey));
    }).map((p) => {
        const hsnVal = p.hsnCode || p.hsn || "";
        const gstVal = Number(p.gstRate ?? p.gst ?? 0);
        const mrpVal = Array.isArray(p.mrp) ? (p.mrp[p.mrp.length - 1] || 0) : Number(p.mrp || 0);
        const rateVal = Number(p.rate || 0);
        return {
            ...p,
            stockId: p._id,
            itemCode: p.itemCode || "",
            productName: p.productName || "Unnamed Product",
            batch: formatBatch(p.batch),
            mrp: mrpVal,
            rate: rateVal,
            expiry: p.expiry || "-",
            stock: Number(p.stock || 0),
            gst: gstVal,
            gstRate: gstVal,
            hsn: hsnVal,
            hsnCode: hsnVal,
            discount: Number(p.discount || 0)
        };
    });

    const listToDisplay = [...stockItemsMapped, ...missingProdItems].map((item) => {
        const reservedQuantity = reservedItems.reduce((total, saleItem, index) => {
            if (
                index === excludeReservedIndex ||
                !matchesStockRecord(item, saleItem)
            ) {
                return total;
            }

            return total + Math.max(0, Number(saleItem.qty) || 0);
        }, 0);
        const restoredQuantity = stockRestorationItems.reduce((total, restoredItem) => {
            if (!matchesProductBatch(item, restoredItem)) return total;
            return total + Math.max(0, Number(restoredItem.qty) || 0);
        }, 0);

        return {
            ...item,
            stock: Math.max(
                0,
                (Number(item.stock) || 0) + restoredQuantity - reservedQuantity,
            ),
        };
    });

    function formatBatch(batchValue) {
        if (Array.isArray(batchValue)) {
            const batches = batchValue
                .map((batch) => String(batch ?? "").trim())
                .filter((batch) => batch && batch !== "-" && batch !== "—" && batch.toLowerCase() !== "n/a");
            return batches.length > 0 ? batches.join(", ") : "-";
        }
        if (batchValue && typeof batchValue === "object") return "-";

        const batch = String(batchValue ?? "").trim();
        return batch && batch !== "-" && batch !== "—" && batch.toLowerCase() !== "n/a"
            ? batch
            : "-";
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const filteredItems = listToDisplay.filter((item) => {
        const hasBatch = item.batch !== "-";
        if (onlyEmptyBatch ? hasBatch : !hasBatch) return false;

        // const stockCount = Number(item.stock);
        // if (hasBatch && (!Number.isFinite(stockCount) || stockCount <= 0)) return false;

        const text = search.toLowerCase();
        const nameMatch = String(item.productName || "").toLowerCase().includes(text);
        const codeMatch = String(item.itemCode || "").toLowerCase().includes(text);
        const batchMatch = String(item.batch || "").toLowerCase().includes(text);
        const mrpMatch = String(item.mrp ?? "").toLowerCase().includes(text);

        return nameMatch || codeMatch || batchMatch || mrpMatch;
    });

    useEffect(() => {
    if (!show || editOpen) return;

    const handleF7 = (e) => {
        if (e.key !== "F7") return;

        e.preventDefault();
        e.stopPropagation();

        const selectedItem =
            filteredItems[selectedIndex];

        if (!selectedItem) return;

        const productRecord =
            products.find(
                (p) =>
                    (p.itemCode || p.code || "")
                        .toLowerCase() ===
                    (selectedItem.itemCode || "")
                        .toLowerCase()
            ) ||
            products.find(
                (p) =>
                    (p.productName || p.product || "")
                        .toLowerCase() ===
                    (selectedItem.productName || "")
                        .toLowerCase()
            ) ||
            selectedItem;

        setEditProduct({
            ...productRecord,

            productName:
                productRecord.productName ||
                productRecord.product ||
                "",

            itemCode:
                productRecord.itemCode ||
                productRecord.code ||
                "",

            hsn:
                productRecord.hsn ??
                productRecord.hsnCode ??
                "",

            mrp: Array.isArray(productRecord.mrp)
                ? productRecord.mrp[
                      productRecord.mrp.length - 1
                  ] || ""
                : productRecord.mrp ?? "",

            rate:
                productRecord.rate ?? "",

            gst:
                productRecord.gst ??
                productRecord.gstRate ??
                "",

            minStock:
                productRecord.minStock ??
                "",

            discount:
                productRecord.discount ??
                "",
        });

        setEditOpen(true);
    };

    window.addEventListener(
        "keydown",
        handleF7,
        true
    );

    return () => {
        window.removeEventListener(
            "keydown",
            handleF7,
            true
        );
    };
}, [
    show,
    editOpen,
    selectedIndex,
    products,
    filteredItems,
]);

    useEffect(() => {
        if (!show || editOpen) return;

        const row = rowRefs.current[selectedIndex];

        if (row) {
            row.scrollIntoView({
                block: "nearest",
                inline: "nearest",
                behavior: "instant",
            });
        }
    }, [selectedIndex, search, show, editOpen]);

    const handleKeyDown = (e) => {
        if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            if (typeof e.stopImmediatePropagation === "function") {
                e.stopImmediatePropagation();
            }
            handleClose();
            return;
        }

        if (e.key === "Enter") {
            e.preventDefault();
            e.stopPropagation();
            const selectedItem = filteredItems[selectedIndex];
            if (selectedItem) {
                onSelect(selectedItem);
                onClose();
            }
            return;
        }

        if (!filteredItems.length) return;

        switch (e.key) {
            case "ArrowDown":
                e.preventDefault();
                setSelectedIndex((prev) =>
                    Math.min(prev + 1, filteredItems.length - 1)
                );
                break;

            case "ArrowUp":
                e.preventDefault();
                setSelectedIndex((prev) =>
                    Math.max(prev - 1, 0)
                );
                break;

            case "Enter":
                e.preventDefault();
                onSelect(filteredItems[selectedIndex]);
                onClose();
                break;

            default:
                break;
        }
    };

    if (!show) return null;

    return (
        <>
        <div
            className="popup-overlay"
            inert={editOpen ? "" : undefined}
            aria-hidden={editOpen}
        >
            <div className="customer-popup" style={{ maxWidth: "750px" }}>
                <div className="popup-header">
                    <h4>Select Product Stock</h4>
                    <button type="button" className="popup-close" onClick={handleClose} aria-label="Close">×</button>
                </div>

                <div className="popup-body py-2">
                    <input
                        ref={searchRef}
                        className="form-control mb-3"
                        placeholder="Search Stock by Name, Code, Batch, MRP..."
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value);
                            setSelectedIndex(0);
                        }}
                        onKeyDown={handleKeyDown}
                    />

                    <div className="table-responsive customer-table-wrapper">
                        <table className="table table-hover table-bordered">
                            <thead className="table-success sticky-top">
                                <tr>
                                    <th style={{ width: 110 }}>Item Code</th>
                                    <th>Product Name</th>
                                    <th style={{ width: 90 }}>Batch</th>
                                    <th style={{ width: 80 }} className="text-end">MRP</th>
                                    <th style={{ width: 90 }} className="text-center">Expiry</th>
                                    <th style={{ width: 120 }} className="text-center">
                                        {stockRestorationItems.length ? "Stock (edit preview)" : "Stock"}
                                    </th>
                                </tr>
                            </thead>

                            <tbody>
                                {filteredItems.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="text-center py-4">
                                            No Stock Record Found
                                        </td>
                                    </tr>
                                ) : (
                                    filteredItems.map((item, index) => (
                                        <tr
                                            ref={(el) => (rowRefs.current[index] = el)}
                                            key={item.stockId || item._id || item.itemCode || index}
                                            className={
                                                [
                                                    index === selectedIndex ? "table-primary" : "",
                                                    hasExpiredStock(item, today) ? "expired-stock-row" : "",
                                                    hasZeroStockBatch(item) ? "zero-stock-batch-row" : "",
                                                ].filter(Boolean).join(" ")
                                            }
                                            onClick={() => {
                                                setSelectedIndex(index);
                                                onSelect(item);
                                                onClose();
                                            }}
                                        >
                                            <td>{item.itemCode}</td>
                                            <td>{item.productName}</td>
                                            <td>{item.batch}</td>
                                            <td className="text-end">₹{Number(item.mrp || 0).toFixed(2)}</td>
                                            <td className="text-center">{item.expiry}</td>
                                            <td className={`text-center font-bold ${Number(item.stock || 0) <= 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                                                {item.stock}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>

        <EditProduct
            key={editProduct?.itemCode || editProduct?._id || editProduct?.docId || "edit-product"}
            show={editOpen}
            product={editProduct}
            onProductUpdated={(updatedProduct) => {
                const previousCode = String(editProduct?.itemCode || editProduct?.code || "")
                    .trim()
                    .toLowerCase();
                const previousId = String(editProduct?._id || "");
                const itemCode = String(updatedProduct.itemCode || "").trim();

                setProducts((current) =>
                    current.map((product) => {
                        const matchesEditedProduct =
                            (previousId && String(product._id || "") === previousId) ||
                            (previousCode &&
                                String(product.itemCode || product.code || "")
                                    .trim()
                                    .toLowerCase() === previousCode);
                        return matchesEditedProduct
                            ? { ...product, ...updatedProduct, docId: itemCode || product.docId }
                            : product;
                    }),
                );
                setStocks((current) =>
                    current.map((stock) =>
                        previousCode &&
                        String(stock.itemCode || stock.code || "")
                            .trim()
                            .toLowerCase() === previousCode
                            ? {
                                  ...stock,
                                  itemCode,
                                  productName: updatedProduct.productName,
                              }
                            : stock,
                    ),
                );
            }}
            onClose={() => {
                setEditOpen(false);
                setEditProduct(null);
            }}
        />
    </>
    );
}