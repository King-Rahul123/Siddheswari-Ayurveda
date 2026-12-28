import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Header from "../Components/Header";
import Sidebar from "../Components/Sidebar";
import "../CSS/Sale.css";
import "../CSS/Purchase.css";
import "../CSS/ShortExcess.css";
import PBillPreview from "../Popup/PBillPreview";
import SBillPreview from "../Popup/SBillPreview";
import { subscribePurchases } from "../services/purchaseService";
import { subscribeSales } from "../services/saleService";
import * as XLSX from "xlsx";

const getDateKey = (value) => {
    if (!value) return "";
    if (typeof value?.toDate === "function") value = value.toDate();

    if (value instanceof Date) {
        if (Number.isNaN(value.getTime())) return "";
        return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
    }

    const text = String(value).trim();
    const isoDate = text.match(/^(\d{4}-\d{2}-\d{2})/);
    if (isoDate) return isoDate[1];

    const dayFirst = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (dayFirst) {
        const [, day, month, year] = dayFirst;
        return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
    }

    const parsedDate = new Date(text);
    if (Number.isNaN(parsedDate.getTime())) return "";
    return `${parsedDate.getFullYear()}-${String(parsedDate.getMonth() + 1).padStart(2, "0")}-${String(parsedDate.getDate()).padStart(2, "0")}`;
};

const formatDate = (value) => {
    const dateKey = getDateKey(value);
    if (!dateKey) return "-";
    return new Date(`${dateKey}T00:00:00`).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
};

export default function ShortExcess() {
    const navigate = useNavigate();
    const [purchases, setPurchases] = useState([]);
    const [sales, setSales] = useState([]);
    const [fromDate, setFromDate] = useState("");
    const [toDate, setToDate] = useState("");
    const [movementFilter, setMovementFilter] = useState("all");
    const [selectedEntry, setSelectedEntry] = useState(null);
    const [showInvoicePreview, setShowInvoicePreview] = useState(false);
    const [isPreviewVisible, setIsPreviewVisible] = useState(false);
    const [isClosingPreview, setIsClosingPreview] = useState(false);

    useEffect(() => {
        const unsubscribePurchases = subscribePurchases((data) => {
            setPurchases(Array.isArray(data) ? data : []);
        });
        const unsubscribeSales = subscribeSales((data) => {
            setSales(Array.isArray(data) ? data : []);
        });

        return () => {
            unsubscribePurchases();
            unsubscribeSales();
        };
    }, []);

    const entries = [
        ...purchases
            .filter((purchase) => /^SR-\d+$/i.test(String(purchase.purchaseId || "").trim()))
            .map((purchase) => ({
                id: `receive-${purchase.purchaseId}`,
                movement: "receive",
                date: purchase.invoiceDate || purchase.date || purchase.createdAt,
                invoiceNo: purchase.invoiceNo || purchase.purchaseId,
                party: purchase.companyName || purchase.supplier,
                amount: purchase.netAmount || purchase.grandTotal || purchase.totalAmount || 0,
                purchase,
            })),
        ...sales
            .filter((sale) => /^SI-\d+$/i.test(String(sale.saleId || "").trim()))
            .map((sale) => ({
                id: `issue-${sale.saleId}`,
                movement: "issue",
                date: sale.date || sale.createdAt,
                invoiceNo: sale.saleId,
                party: sale.customerName || sale.customer,
                amount: sale.netAmount || sale.grandTotal || sale.totalAmount || sale.total || 0,
                sale,
            })),
    ].sort((a, b) => getDateKey(b.date).localeCompare(getDateKey(a.date)));

    const filteredEntries = entries.filter((entry) => {
        const entryDate = getDateKey(entry.date);
        const matchesMovement = movementFilter === "all" || entry.movement === movementFilter;
        const matchesFrom = !fromDate || (entryDate && entryDate >= fromDate);
        const matchesTo = !toDate || (entryDate && entryDate <= toDate);

        return matchesMovement && matchesFrom && matchesTo;
    });

    const exportAllShortExcessEntries = () => {
        const exportRows = entries.map((entry, index) => ({
            "Sl No.": index + 1,
            Date: formatDate(entry.date),
            "Invoice No.": entry.invoiceNo || "-",
            "Company / Customer": entry.party || "-",
            Movement: entry.movement === "receive" ? "Stock Receive" : "Stock Issue",
            "Amount (₹)": Number(entry.amount || 0).toFixed(2),
        }));
        const worksheet = XLSX.utils.json_to_sheet(exportRows, {
            header: ["Sl No.", "Date", "Invoice No.", "Company / Customer", "Movement", "Amount (₹)"],
        });
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Short & Excess");
        XLSX.writeFile(workbook, "Short_And_Excess.xlsx");
    };

    const openInvoicePreview = (entry) => {
        setSelectedEntry(entry);
        setShowInvoicePreview(true);
        setIsClosingPreview(false);
        requestAnimationFrame(() => {
            requestAnimationFrame(() => setIsPreviewVisible(true));
        });
    };

    const closeInvoicePreview = () => {
        setIsClosingPreview(true);
        setIsPreviewVisible(false);
        window.setTimeout(() => {
            setShowInvoicePreview(false);
            setSelectedEntry(null);
            setIsClosingPreview(false);
        }, 250);
    };

    const handleEditEntry = (entry) => {
        if (entry.movement === "receive") {
            const billId = entry.purchase.invoiceNo || entry.purchase.purchaseId;
            navigate(`/dashboard/sales/edit/${encodeURIComponent(billId)}`, {
                state: { ...entry.purchase, entryMode: "stockReceive" },
            });
            return;
        }

        navigate("/dashboard/sales/sale-invoice", {
            state: {
                sale: entry.sale,
                entryMode: "stockIssue",
                returnTo: "/dashboard/short-excess",
            },
        });
    };

    const handleEditSale = (event, sale) => {
        event.preventDefault();
        navigate("/dashboard/sales/sale-invoice", {
            state: {
                sale,
                entryMode: "stockIssue",
                returnTo: "/dashboard/short-excess",
            },
        });
    };

    return (
        <div className="dashboard">
            <Sidebar />
            <div className="dashboard-wrapper">
                <Header />
                <main className="dashboard-content short-excess-page">
                    <div className="short-excess-header">
                        <div className="short-excess-heading">
                            <span className="short-excess-heading-icon">
                                <i className="bi bi-arrow-left-right"></i>
                            </span>
                            <div>
                                <span className="short-excess-eyebrow">Inventory movement</span>
                                <h2>Short &amp; Excess</h2>
                                <p>Review and manage stock received and issued</p>
                            </div>
                        </div>
                        <div className="short-excess-actions">
                            <button
                                type="button"
                                className="short-excess-action receive"
                                onClick={() =>
                                    navigate("/dashboard/purchase/purchase-entry", {
                                        state: { entryMode: "stockReceive" },
                                    })
                                }
                            >
                                <i className="bi bi-box-arrow-in-down"></i>
                                Stock Receive
                            </button>
                            <button
                                type="button"
                                className="short-excess-action issue"
                                onClick={() =>
                                    navigate("/dashboard/sales/sale-invoice", {
                                        state: { entryMode: "stockIssue" },
                                    })
                                }
                            >
                                <i className="bi bi-box-arrow-up"></i>
                                Stock Issue
                            </button>
                        </div>
                    </div>

                    <div className="short-excess-toolbar">
                        <div className="short-excess-filters">
                            <label className="short-excess-filter">
                                <span>Movement</span>
                                <select
                                    value={movementFilter}
                                    onChange={(event) => setMovementFilter(event.target.value)}
                                    aria-label="Filter stock movement"
                                >
                                    <option value="all">All movements</option>
                                    <option value="receive">Stock received</option>
                                    <option value="issue">Stock issued</option>
                                </select>
                            </label>
                            <label className="short-excess-filter">
                                <span>From</span>
                                <input
                                    type="date"
                                    value={fromDate}
                                    onChange={(event) => setFromDate(event.target.value)}
                                />
                            </label>
                            <label className="short-excess-filter">
                                <span>To</span>
                                <input
                                    type="date"
                                    value={toDate}
                                    onChange={(event) => setToDate(event.target.value)}
                                />
                            </label>
                        </div>
                        <div className="short-excess-toolbar-actions">
                            <span className="short-excess-count">
                                <i className="bi bi-list-ul"></i>
                                {filteredEntries.length} invoices
                            </span>
                            <button
                                type="button"
                                className="short-excess-export"
                                onClick={exportAllShortExcessEntries}
                            >
                                <i className="bi bi-file-earmark-arrow-down"></i>
                                Export
                            </button>
                        </div>
                    </div>

                    <div className="short-excess-table-card">
                        <div className="table-responsive">
                            <table className="short-excess-table">
                                <thead>
                                    <tr>
                                        <th>Sl No.</th>
                                        <th>Date</th>
                                        <th>Invoice No.</th>
                                        <th>Company / Customer</th>
                                        <th>Movement</th>
                                        <th>Amount (₹)</th>
                                        <th>Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredEntries.length === 0 ? (
                                        <tr>
                                            <td colSpan={7}>
                                                <div className="short-excess-empty">
                                                    <span><i className="bi bi-inboxes"></i></span>
                                                    <strong>No stock movements found</strong>
                                                    <small>Stock receive and issue invoices will appear here.</small>
                                                </div>
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredEntries.map((entry, index) => (
                                            <tr key={entry.id}>
                                                <td className="short-excess-serial">{String(index + 1).padStart(2, "0")}</td>
                                                <td className="short-excess-date">{formatDate(entry.date)}</td>
                                                <td className="short-excess-invoice-cell">
                                                    <button
                                                        type="button"
                                                        className="short-excess-invoice-link"
                                                        onClick={() => openInvoicePreview(entry)}
                                                    >
                                                        {entry.invoiceNo || "-"}
                                                        <i className="bi bi-box-arrow-up-right"></i>
                                                    </button>
                                                </td>
                                                <td className="short-excess-party">{entry.party || "-"}</td>
                                                <td>
                                                    <span className={`short-excess-movement ${entry.movement}`}>
                                                        <i className={`bi ${entry.movement === "receive" ? "bi-arrow-down-left" : "bi-arrow-up-right"}`}></i>
                                                        {entry.movement === "receive" ? "Stock Receive" : "Stock Issue"}
                                                    </span>
                                                </td>
                                                <td className="short-excess-amount">₹{Number(entry.amount).toFixed(2)}</td>
                                                <td>
                                                    <div className="short-excess-row-actions">
                                                        <button
                                                            type="button"
                                                            className="short-excess-view"
                                                            title="View invoice"
                                                            aria-label={`View ${entry.invoiceNo || "invoice"}`}
                                                            onClick={() => openInvoicePreview(entry)}
                                                        >
                                                            <i className="bi bi-eye"></i>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="short-excess-edit"
                                                            title="Edit transaction"
                                                            aria-label={`Edit ${entry.invoiceNo || "transaction"}`}
                                                            onClick={() => handleEditEntry(entry)}
                                                        >
                                                            <i className="bi bi-pencil-square"></i>
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </main>
            </div>
            <PBillPreview
                purchase={
                    showInvoicePreview && selectedEntry?.movement === "receive"
                        ? selectedEntry.purchase
                        : null
                }
                isVisible={isPreviewVisible}
                isClosing={isClosingPreview}
                onClose={closeInvoicePreview}
            />
            <SBillPreview
                sale={
                    showInvoicePreview && selectedEntry?.movement === "issue"
                        ? selectedEntry.sale
                        : null
                }
                isVisible={isPreviewVisible}
                isClosing={isClosingPreview}
                onClose={closeInvoicePreview}
                onEdit={handleEditSale}
                isStockIssue={selectedEntry?.movement === "issue"}
            />
        </div>
    );
}
