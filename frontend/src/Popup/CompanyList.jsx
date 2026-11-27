import { useEffect, useRef, useState } from "react";
import { subscribeCustomers } from "../services/customerService";
import "../CSS/PopupList.css";

const isShortExcessAccount = (accountType) => {
    const type = String(accountType || "").toLowerCase().replace(/[^a-z]/g, "");
    return type === "pl" ||
        type.startsWith("pl") ||
        type.includes("shortexcess") ||
        type.includes("shortandexcess") ||
        type === "profitandloss";
};

export default function CompanyList({
    show,
    companies = [],
    onClose,
    onSelect,
    includeCustomers = false,
}) {
    const showCustomerLedgers = includeCustomers;
    const [search, setSearch] = useState("");
    const [selectedIndex, setSelectedIndex] = useState(0);
    const [customerLedgers, setCustomerLedgers] = useState([]);

    const searchRef = useRef(null);
    const rowRefs = useRef([]);

    useEffect(() => {
        if (!show) return;

        requestAnimationFrame(() => {
            searchRef.current?.focus();
        });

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
            window.removeEventListener("keydown", handleEscape, true);
        };
    }, [show, onClose]);

    useEffect(() => {
        if (!show || !showCustomerLedgers) return;

        return subscribeCustomers((customers) => {
            setCustomerLedgers(customers || []);
        });
    }, [show, showCustomerLedgers]);

    const customerOptions = showCustomerLedgers
        ? customerLedgers.map((customer) => ({
              ...customer,
              companiesCode: customer.customerCode || customer.docId,
              companyName: customer.name || customer.customerName || "",
              phone: customer.phone || customer.mobile || "",
              isCustomerLedger: true,
              isShortExcessLedger: isShortExcessAccount(
                  customer.accountType || customer.account_type || customer.account?.type,
              ),
          }))
        : [];
    const companyOptions = [
        ...(companies || [])
            .filter((company) => {
                const accountType = company.accountType || company.account_type || company.account?.type;
                return showCustomerLedgers || !isShortExcessAccount(accountType);
            })
            .map((company) => {
                const accountType = company.accountType || company.account_type || company.account?.type;
                return isShortExcessAccount(accountType)
                    ? { ...company, isShortExcessLedger: true }
                    : company;
            }),
        ...customerOptions,
    ];

    const filteredCompanies = companyOptions.filter((company) => {
        const text = search.toLowerCase();
        const phoneNo = company.phone || company.mobile || "";
        const ledgerTypeMatch =
            company.isShortExcessLedger && "short & excess".includes(text);
        const customerTypeMatch =
            company.isCustomerLedger && "customer".includes(text);

        return (
            String(company.companyName || "").toLowerCase().includes(text) ||
            String(company.companiesCode || "").toLowerCase().includes(text) ||
            String(phoneNo).toLowerCase().includes(text) ||
            String(company.email || "").toLowerCase().includes(text) ||
            ledgerTypeMatch ||
            customerTypeMatch
        );
    });

    useEffect(() => {
        const row = rowRefs.current[selectedIndex];

        if (row) {
            row.scrollIntoView({
                block: "nearest",
                behavior: "smooth",
            });
        }
    }, [selectedIndex, filteredCompanies]);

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

        if (e.key === "Enter") {
            e.preventDefault();
            e.stopPropagation();
            const selectedCompany = filteredCompanies[selectedIndex];
            if (selectedCompany) {
                onSelect(selectedCompany);
                onClose();
            }
            return;
        }

        switch (e.key) {
            case "ArrowDown":
                e.preventDefault();
                if (!filteredCompanies.length) return;
                setSelectedIndex((prev) =>
                    Math.min(prev + 1, filteredCompanies.length - 1)
                );
                break;

            case "ArrowUp":
                e.preventDefault();
                if (!filteredCompanies.length) return;
                setSelectedIndex((prev) =>
                    Math.max(prev - 1, 0)
                );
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
                    <h4>{showCustomerLedgers ? "Select Company or Customer" : "Select Company"}</h4>
                    <button type="button" className="popup-close" onClick={onClose} aria-label="Close">×</button>
                </div>

                <div className="popup-body py-2">
                    <input
                        ref={searchRef}
                        className="form-control mb-3"
                        placeholder={showCustomerLedgers ? "Search Company or Customer..." : "Search Company..."}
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
                                    <th style={{ width: "120px" }}>Code</th>
                                    <th>Company Name</th>
                                    <th style={{ width: "150px" }}>Mobile</th>
                                </tr>
                            </thead>

                            <tbody>
                                {filteredCompanies.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={3}
                                            className="text-center py-4"
                                        >
                                            {showCustomerLedgers
                                                ? "No Company or Customer Found"
                                                : "No Company Found"}
                                        </td>
                                    </tr>
                                ) : (
                                    filteredCompanies.map((company, index) => (
                                        <tr
                                            key={company.companiesCode || index}
                                            ref={(el) => (rowRefs.current[index] = el)}
                                            className={
                                                index === selectedIndex
                                                    ? "table-primary"
                                                    : ""
                                            }
                                            onClick={() => {
                                                setSelectedIndex(index);
                                                onSelect(company);
                                                onClose();
                                            }}
                                        >
                                            <td>{company.companiesCode}</td>
                                            <td>
                                                {company.companyName}
                                                {company.isCustomerLedger && (
                                                    <span className="badge bg-secondary ms-2">Customer</span>
                                                )}
                                                {company.isShortExcessLedger && (
                                                    <span className="badge bg-info text-dark ms-2">Short &amp; Excess</span>
                                                )}
                                            </td>
                                            <td>{company.phone || company.mobile || "-"}</td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    );
}