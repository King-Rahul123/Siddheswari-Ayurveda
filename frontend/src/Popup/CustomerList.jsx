import { useEffect, useMemo, useRef, useState } from "react";
import { subscribeCustomers } from "../services/customerService";
import { subscribeSales } from "../services/saleService";
import "../CSS/PopupList.css";

const isShortExcessAccount = (accountType) => {
    const type = String(accountType || "").toLowerCase().replace(/[^a-z]/g, "");
    return type === "pl" ||
        type.startsWith("pl") ||
        type.includes("shortexcess") ||
        type.includes("shortandexcess") ||
        type === "profitandloss";
};

export default function CustomerList({
    show,
    onClose,
    onSelect,
    includeShortExcess = false,
}) {
    const [customers, setCustomers] = useState([]);
    const [sales, setSales] = useState([]);
    const [search, setSearch] = useState("");
    const [selectedIndex, setSelectedIndex] = useState(0);

    const searchRef = useRef(null);
    const rowRefs = useRef([]);

    useEffect(() => {
        if (!show) return;

        const unsubscribeCustomers = subscribeCustomers(setCustomers);
        const unsubscribeSales = subscribeSales(setSales);

        setTimeout(() => {
            searchRef.current?.focus();
        }, 100);

        const handleEscape = (e) => {
            if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                if (typeof e.stopImmediatePropagation === "function") {
                    e.stopImmediatePropagation();
                }
                onClose();
            }
        };

        window.addEventListener("keydown", handleEscape, true);

        return () => {
            unsubscribeCustomers();
            unsubscribeSales();
            window.removeEventListener("keydown", handleEscape, true);
        };
    }, [show, onClose]);

    const customerBalances = useMemo(() => {
        const balances = new Map();

        sales.forEach((sale) => {
            if (/^SI-\d+$/i.test(String(sale.saleId || sale.billNumber || sale.invoiceNumber || "").trim())) {
                return;
            }

            const customerCode = String(sale.customerCode || "").trim();
            if (!customerCode) return;

            const total = Number(
                sale.grandTotal || sale.netAmount || sale.totalAmount || sale.total || 0
            );
            const loggedPayments = Array.isArray(sale.payments)
                ? sale.payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0)
                : 0;
            const paid = Math.max(Number(sale.paidAmount || 0), loggedPayments);
            const current = balances.get(customerCode) || { total: 0, paid: 0 };

            balances.set(customerCode, {
                total: current.total + total,
                paid: current.paid + paid,
            });
        });

        return new Map(
            [...balances].map(([customerCode, balance]) => [
                customerCode,
                {
                    advance: Math.max(0, balance.paid - balance.total),
                    due: Math.max(0, balance.total - balance.paid),
                },
            ])
        );
    }, [sales]);

    const filteredCustomers = (customers || []).filter((customer) => {
        const accountType = customer.accountType || customer.account_type || customer.account?.type;
        if (isShortExcessAccount(accountType) && !includeShortExcess) {
            return false;
        }

        const text = search.toLowerCase();
        const ledgerTypeMatch =
            isShortExcessAccount(accountType) && "short & excess".includes(text);

        return (
            (customer.name || "").toLowerCase().includes(text) ||
            (customer.customerCode || "").toLowerCase().includes(text) ||
            (customer.phone || "").includes(search) ||
            ledgerTypeMatch
        );
    });

    useEffect(() => {
        rowRefs.current[selectedIndex]?.scrollIntoView({
            block: "nearest",
            behavior: "smooth",
        });
    }, [selectedIndex]);

    const handleKeyDown = (e) => {
        if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            if (typeof e.stopImmediatePropagation === "function") {
                e.stopImmediatePropagation();
            }
            onClose();
            return;
        }

        if (!filteredCustomers.length) return;

        switch (e.key) {
            case "ArrowDown":
                e.preventDefault();
                setSelectedIndex((prev) =>
                    Math.min(prev + 1, filteredCustomers.length - 1)
                );
                break;

            case "ArrowUp":
                e.preventDefault();
                setSelectedIndex((prev) => Math.max(prev - 1, 0));
                break;

            case "Enter":
                e.preventDefault();
                onSelect(filteredCustomers[selectedIndex]);
                onClose();
                break;

            default:
                break;
        }
    };

  if (!show) return null;

    return (
        <div className="popup-overlay">
            <div className="customer-popup">
                <div className="popup-header">
                    <h4>Select Customer</h4>
                    <button
                        type="button"
                        className="popup-close"
                        onClick={onClose}
                        aria-label="Close"
                    >
                        ×
                    </button>
                </div>

                <div className="popup-body py-2">
                    <input
                        ref={searchRef}
                        type="text"
                        className="form-control mb-3"
                        placeholder="Search Customer..."
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value);
                            setSelectedIndex(0);
                        }}
                        onKeyDown={handleKeyDown}
                    />

                    <div className="table-responsive customer-table-wrapper">
                        <table className="table table-hover table-bordered mb-0">
                            <thead className="table-success sticky-top">
                                <tr>
                                    <th style={{ width: "140px" }}>Customer ID</th>
                                    <th>Name</th>
                                    <th style={{ width: "140px" }} className="text-center">Phone</th>
                                    <th style={{ width: "140px" }} className="text-center">Credit</th>
                                    <th style={{ width: "140px" }} className="text-center">Debit</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredCustomers.length === 0 ? (
                                    <tr>
                                        <td colSpan={5} className="text-center text-muted py-4">
                                        No Customer Found
                                        </td>
                                    </tr>
                                ) : (
                                    filteredCustomers.map((customer, index) => {
                                        const balance = customerBalances.get(
                                            String(customer.customerCode || "").trim()
                                        ) || { advance: 0, due: 0 };

                                        return <tr
                                            ref={(el) => (rowRefs.current[index] = el)}
                                            key={customer.customerCode}
                                            className={
                                                index === selectedIndex
                                                ? "table-primary"
                                                : ""
                                            }
                                            onClick={() => {
                                                setSelectedIndex(index);
                                                onSelect(customer);
                                                onClose();
                                            }}
                                        >
                                            <td>{customer.customerCode}</td>
                                            <td>
                                                {customer.name || customer.customerName}
                                                {isShortExcessAccount(customer.accountType || customer.account_type || customer.account?.type) && (
                                                    <span className="badge bg-info text-dark ms-2">Short &amp; Excess</span>
                                                )}
                                            </td>
                                            <td className="text-center">{customer.phone}</td>
                                            <td className="text-center">
                                                {balance.due > 0
                                                    ? `₹${balance.due.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`
                                                    : "—"}
                                            </td>
                                            <td className="text-center">
                                                {balance.advance > 0
                                                    ? `₹${balance.advance.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`
                                                    : "—"}
                                            </td>
                                        </tr>
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    );
}