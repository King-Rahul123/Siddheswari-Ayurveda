import { useEffect } from "react";
// import { jsPDF } from "jspdf";
// import autoTable from "jspdf-autotable";

export default function ProductInvoicePreview({
    entry,
    product,
    onDownloadPdf,
    onPrint,
    onClose
}) {
    useEffect(() => {
        if (!entry) return undefined;

        const handleEscape = (event) => {
            if (event.key !== "Escape") return;

            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation?.();
            onClose();
        };

        window.addEventListener("keydown", handleEscape, true);

        return () =>
            window.removeEventListener("keydown", handleEscape, true);
    }, [entry, onClose]);

    if (!entry) return null;

    const isInward = entry.type === "inward";
    const isSalesReturn = entry.sourceType === "sales-return";
    const isExpiryReturn = entry.sourceType === "expiry-return";
    const record = entry.record || {};

    // Get all products from the original invoice
    const items = Array.isArray(record.items)
        ? record.items
        : [];

    const invoiceNumber =
        entry.billNumber ||
        record.invoiceNo ||
        record.saleId ||
        "-";

    const purchaseID =
        entry.purchaseId ||
        record.purchaseId ||
        record.purchaseId ||
        "-";

    const invoiceDate =
        entry.date ||
        record.invoiceDate ||
        record.date ||
        "-";

    const partyLabel = isExpiryReturn
        ? "Company"
        : isSalesReturn
            ? "Customer"
            : isInward
                ? "Supplier"
                : "Customer";

    const party = isInward
        ? record.supplier ||
          record.companyName ||
          entry.party ||
          "-"
        : record.customerName ||
          entry.party ||
          "-";

    // Currency formatting
    const formatAmount = (value) =>
        Number(value || 0).toFixed(2);

    // Get product free quantity
    const getFreeQuantity = (item) =>
        Number(item.free ?? item.freeQty ?? 0);

    // Get product quantity
    const getQuantity = (item) =>
        Number(item.qty ?? item.quantity ?? 0);

    // Get product rate
    const getRate = (item) =>
        Number(item.rate ?? item.mrp ?? 0);

    // Get original item amount
    const getAmount = (item) =>
        Number(
            item.amount ??
            item.netAmount ??
            item.totalAmount ??
            getQuantity(item) * getRate(item)
        );

    // Invoice calculations
    const totalQuantity = items.reduce(
        (sum, item) => sum + getQuantity(item),
        0
    );

    const totalFreeQuantity = items.reduce(
        (sum, item) => sum + getFreeQuantity(item),
        0
    );

    const calculatedTotal = items.reduce(
        (sum, item) => sum + getAmount(item),
        0
    );

    const invoiceTotal =
        [
            record.netAmount,
            record.grandTotal,
            record.totalAmount,
            record.totalamount,
        ]
            .map(Number)
            .find((amount) => Number.isFinite(amount) && amount !== 0) ??
        calculatedTotal;

    return (
        <div className="product-ledger-overlay product-invoice-overlay" onClick={onClose}>
            <section
                className="product-invoice-popup"
                role="dialog"
                aria-modal="true"
                aria-labelledby="product-invoice-title"
                onClick={(event) => event.stopPropagation()}
            >
                {/* Invoice Header */}
                <div className="product-ledger-header">
                    <div>
                        <h3 id="product-invoice-title">
                            {isExpiryReturn
                                ? "Expiry Return"
                                : isSalesReturn
                                    ? "Sales Return"
                                    : isInward
                                        ? "Purchase Invoice"
                                        : "Sales Invoice"}
                        </h3>
                        <p>Invoice Number: {invoiceNumber}</p>
                    </div>

                    <button
                        type="button"
                        className="close-btn"
                        onClick={onClose}
                        title="Close invoice preview"
                    >
                        <i className="bi bi-x-lg"></i>
                    </button>
                </div>

                <div className="product-invoice-content">

                    {/* Invoice Details */}
                    <div className="product-invoice-meta">
                        <div>
                            <span>Invoice No.</span>
                            <strong>{invoiceNumber}</strong>
                        </div>

                        <div>
                            <span>Date</span>
                            <strong>{invoiceDate}</strong>
                        </div>

                        <div>
                            <span>{partyLabel}</span>
                            <strong>{party}</strong>
                        </div>

                        <div>
                            <span>Total Products</span>
                            <strong>{items.length}</strong>
                        </div>
                    </div>

                    {/* All Invoice Products */}
                    <div className="table-responsive product-invoice-table">
                        <table className="table table-bordered table-hover mb-0">
                            <thead className="table-success sticky-top">
                                <tr>
                                    <th>SL.</th>
                                    <th>Product</th>
                                    <th>Batch</th>
                                    <th>Expiry</th>
                                    <th>Qty</th>
                                    <th>Free</th>
                                    <th>MRP</th>
                                    <th>Rate</th>
                                    <th>Disc.</th>
                                    <th>GST</th>
                                    <th>Amount</th>
                                </tr>
                            </thead>

                            <tbody>
                                {items.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={10}
                                            className="text-center py-4"
                                        >
                                            Complete invoice items not available.
                                        </td>
                                    </tr>
                                ) : (
                                    items.map((item, index) => {

                                        const isSelectedProduct =
                                            String(
                                                item.itemCode ||
                                                item.productId ||
                                                item.code ||
                                                ""
                                            ).toLowerCase() ===
                                            String(
                                                product?.code || ""
                                            ).toLowerCase() &&
                                            Boolean(product?.code);

                                        return (
                                            <tr
                                                key={item._id || index}
                                                className={
                                                    isSelectedProduct
                                                        ? "ledger-selected-product"
                                                        : ""
                                                }
                                            >
                                                <td>{index + 1}</td>

                                                <td>
                                                    {item.productName ||
                                                        item.product ||
                                                        "-"}
                                                </td>

                                                <td>
                                                    {item.batch || "-"}
                                                </td>

                                                <td className="text-center">
                                                    {item.expiry ||
                                                        item.expiryDate ||
                                                        "-"}
                                                </td>

                                                <td className="text-center">
                                                    {getQuantity(item)}
                                                </td>

                                                <td className="text-center">
                                                    {getFreeQuantity(item)}
                                                </td>

                                                <td className="text-end">
                                                    ₹{formatAmount(item.mrp)}
                                                </td>

                                                <td className="text-end">
                                                    ₹{formatAmount(getRate(item))}
                                                </td>

                                                <td className="text-center">
                                                    {item.discount ?? 0}%
                                                </td>

                                                <td className="text-center">
                                                    {item.gst ?? item.gstRate ?? 0}%
                                                </td>

                                                <td className="text-end font-semibold">
                                                    ₹{formatAmount(getAmount(item))}
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>

                            {items.length > 0 && (
                                <tfoot>
                                    <tr className="table-light font-semibold">
                                        <td colSpan={4}>Total</td>

                                        <td className="text-center">
                                            {totalQuantity}
                                        </td>

                                        <td className="text-center">
                                            {totalFreeQuantity}
                                        </td>

                                        <td colSpan={4}></td>

                                        <td className="text-end">
                                            ₹{formatAmount(calculatedTotal)}
                                        </td>
                                    </tr>
                                </tfoot>
                            )}
                        </table>
                    </div>

                    {/* Invoice Total */}
                    <div className="product-invoice-total">
                        <span>
                            Total {isInward ? "Purchase" : "Sale"}
                        </span>

                        <strong>
                            ₹{formatAmount(invoiceTotal)}
                        </strong>
                    </div>

                    {/* Invoice Action Buttons */}
                    <div className="flex items-center justify-between gap-2">
                        <div className="mr-auto text-left font-semibold">
                            <span>Purchase ID: <strong>{purchaseID}</strong></span>
                        </div>
                        <div className="product-invoice-actions">
                            <button
                                type="button"
                                className="invoice-action-btn print-btn"
                                onClick={() => onPrint(entry)}
                                disabled={!onPrint}
                                title="Print Invoice"
                            >
                                <i className="bi bi-printer-fill"></i>
                                <span>Print</span>
                            </button>

                            <button
                                type="button"
                                className="invoice-action-btn download-btn"
                                onClick={() => onDownloadPdf(entry)}
                                disabled={!onDownloadPdf}
                                title="Download Invoice PDF"
                            >
                                <i className="bi bi-file-earmark-pdf-fill"></i>
                                <span>Download PDF</span>
                            </button>
                        </div>
                    </div>
                </div>
            </section>
        </div>
    );
}