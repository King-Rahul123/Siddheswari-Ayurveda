import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import Header from "../Components/Header";
import Sidebar from "../Components/Sidebar";
import SBillPreview from "../Popup/SBillPreview";
import "../CSS/Sale.css";
import { subscribeSales } from "../services/saleService";
import { API_BASE_URL } from "../api/config";
import { apiFetch } from "../api/apiClient";

const isStockIssueInvoice = (sale) =>
    /^SI-\d+$/i.test(String(sale.saleId || sale.billNumber || sale.invoiceNumber || "").trim());

export default function Sales() {

    const navigate = useNavigate();
    const [search, setSearch] = useState("");
    const [selectedDate, setSelectedDate] = useState("");

    const [salesData, setSalesData] = useState([]);
    const [loading, setLoading] = useState(true);
    const [returnedBillNumbers, setReturnedBillNumbers] = useState(new Set());

    const [showPreviewModal, setShowPreviewModal] = useState(false);
    const [selectedSaleForPreview, setSelectedSaleForPreview] = useState(null);
    const [isPreviewVisible, setIsPreviewVisible] = useState(false);
    const [isClosingPreview, setIsClosingPreview] = useState(false);

    const openBillPreview = (sale) => {
        setSelectedSaleForPreview(sale);
        setShowPreviewModal(true);
        setIsClosingPreview(false);
        setTimeout(() => {
            setIsPreviewVisible(true);
        }, 15);
    };

    const closeBillPreview = () => {
        setIsClosingPreview(true);
        setIsPreviewVisible(false);
        setTimeout(() => {
            setShowPreviewModal(false);
            setSelectedSaleForPreview(null);
            setIsClosingPreview(false);
        }, 250);
    };

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === "Escape" && showPreviewModal) {
                closeBillPreview();
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [showPreviewModal]);

    useEffect(() => {
        const unsubscribe = subscribeSales((data) => {
            setSalesData(data.filter((sale) => !isStockIssueInvoice(sale)));
            setLoading(false);
        });

        return () => unsubscribe();
    }, []);

    useEffect(() => {
        const fetchReturnedBills = async () => {
            try {
                const res = await apiFetch("/sales/returns");
                if (res.ok) {
                    const data = await res.json();
                    const returns = Array.isArray(data)
                        ? data
                        : data.returns || data.salesReturns || [];
                    const billSet = new Set();
                    returns.forEach((ret) => {
                        if (ret.billNumber) billSet.add(String(ret.billNumber).trim().toLowerCase());
                        if (ret.saleId) billSet.add(String(ret.saleId).trim().toLowerCase());
                        if (ret.invoiceNumber) billSet.add(String(ret.invoiceNumber).trim().toLowerCase());
                        if (ret.returnId) billSet.add(String(ret.returnId).trim().toLowerCase());
                    });
                    setReturnedBillNumbers(billSet);
                }
            } catch (err) {
                console.error("Error fetching sales returns in Sales:", err);
            }
        };

        fetchReturnedBills();
    }, []);

    const isBillReturned = (sale) => {
        if (!sale) return false;
        const keys = [
            sale.saleId,
            sale.billNumber,
            sale.billnumber,
            sale.invoiceNumber,
            sale.id,
            sale._id
        ].filter(Boolean);

        return keys.some((k) => returnedBillNumbers.has(String(k).trim().toLowerCase()));
    };

    const handleEditClick = (e, sale) => {
        e.preventDefault();
        if (isBillReturned(sale)) {
            toast.warning("This bill cannot be edited because it is present in Expiry & Return (Original Return).");
            return;
        }
        navigate("/dashboard/sales/sale-invoice", { state: { sale } });
    };

    const handleReturnRedirect = (sale) => {
        const targetBill = sale.saleId || sale.billNumber || sale.id || "";
        navigate("/dashboard/expiry-return", {
            state: {
                tab: "sales",
                search: targetBill,
                billNumber: targetBill
            }
        });
    };

    const filteredSales = salesData.filter((sale) => {
        const query = search.toLowerCase();
        const matchesSearch =
            (sale.customerName || "").toLowerCase().includes(query) ||
            (sale.saleId || "").toLowerCase().includes(query) ||
            (sale.billNumber || "").toLowerCase().includes(query);

        const matchesDate =
            selectedDate === "" || sale.date === selectedDate;

        return matchesSearch && matchesDate;
    });

    const totalRevenue = salesData.reduce(
        (sum, sale) => sum + Number(sale.netAmount || sale.grandTotal || sale.totalAmount || sale.total || 0),
        0
    );

    const totalOrders = salesData.length;

    const todayStr = new Date().toISOString().split("T")[0];
    const todaySales = salesData
        .filter((sale) => {
            const saleDateStr = sale.date || (sale.createdAt ? new Date(sale.createdAt).toISOString().split("T")[0] : "");
            return saleDateStr === todayStr;
        })
        .reduce(
            (sum, sale) => sum + Number(sale.netAmount || sale.grandTotal || sale.totalAmount || sale.total || 0),
            0
        );

    const activeCustomers = new Set(
        salesData.map((s) => s.customerCode || s.customerName).filter(Boolean)
    ).size;

    return (
        <div className="dashboard">
            <Sidebar />
            <div className="dashboard-wrapper">
                <Header />
                <main className="dashboard-content">
                    <div className="sales-header">
                        <div>
                            <h2>Sales Management</h2>
                            <p className="text-gray-600 text-sm">Track all medicine sales and revenue</p>
                        </div>
                        <button className="add-sale-btn" onClick={() => navigate("/dashboard/sales/sale-invoice")} ><i className="bi bi-plus-circle"></i><span>Add Sale</span></button>
                    </div>

                    <div className="sales-stats">
                        <div className="sales-card">
                            <i className="bi bi-currency-rupee"></i>
                            <h4>₹{totalRevenue.toLocaleString("en-IN")}</h4>
                            <p>Total revenue</p>
                        </div>

                        <div className="sales-card">
                            <i className="bi bi-bag-check-fill"></i>
                            <h4>{totalOrders}</h4>
                            <p>Total orders</p>
                        </div>

                        <div className="sales-card">
                            <i className="bi bi-graph-up-arrow"></i>
                            <h4>₹{todaySales.toLocaleString("en-IN")}</h4>
                            <p>Today's sales</p>
                        </div>

                        <div className="sales-card">
                            <i className="bi bi-people-fill"></i>
                            <h4>{activeCustomers}</h4>
                            <p>Active customers</p>
                        </div>
                    </div>

                    <div className="sales-toolbar">
                        <div className="search-box">
                            <i className="bi bi-search"></i>
                            <input type="text" placeholder="Search customer or bill..." value={search} onChange={(e) => setSearch(e.target.value)} />
                        </div>
                        <input type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} className="border-gray-300 border-2 p-2 h-9 rounded-xl" />
                        <p className="text-gray-500 text-sm">Total Bills: {filteredSales.length}</p>
                    </div>

                    <div className="sales-table-card">
                        <table className="sales-table">
                            <thead>
                                <tr>
                                    <th className="sale-bill-column">Bill Number</th>
                                    <th className="sale-date-column">Date</th>
                                    <th className="sale-customer-column">Customer</th>
                                    <th className="sale-total-column">Total Amount</th>
                                    <th className="sale-net-column">Net Amount</th>
                                    <th className="action-header">Action</th>
                                </tr>
                            </thead>

                            <tbody>
                                {loading ? (
                                    <tr>
                                        <td colSpan="6" className="text-center py-3">
                                            Loading...
                                        </td>
                                    </tr>
                                ) : filteredSales.length === 0 ? (
                                    <tr>
                                        <td colSpan="6" className="text-center py-3">
                                            <i className="bi bi-search text-gray-500 text-2xl"></i>
                                            <p>No Sales Found</p>
                                        </td>
                                    </tr>
                                ) : (
                                    filteredSales.map((sale) => {
                                        const hasReturn = isBillReturned(sale);

                                        return (
                                            <tr key={sale.saleId}>
                                                <td className="sale-bill-column">
                                                    <button
                                                        type="button"
                                                        className="bill-number-link"
                                                        onClick={() => openBillPreview(sale)}
                                                    >
                                                        {sale.saleId}
                                                    </button>
                                                </td>
                                                <td className="sale-date-column">{sale.date}</td>
                                                <td className="sale-customer-column">{sale.customerName}</td>
                                                <td className="sale-total-column">₹{Number(sale.totalAmount || sale.total || 0).toFixed(2)}</td>
                                                <td className="sale-net-column">₹{Number(sale.netAmount || sale.grandTotal || sale.totalAmount || 0).toFixed(2)}</td>
                                                <td className="action-cell">
                                                    <div className="action-buttons-group">
                                                        {hasReturn ? (
                                                            <button
                                                                type="button"
                                                                className="action-icon-btn edit-btn locked"
                                                                title="This bill cannot be edited because items have been returned (Bill is locked)"
                                                                disabled
                                                                tabIndex="-1"
                                                                aria-disabled="true"
                                                            >
                                                                <i className="bi bi-lock-fill"></i>
                                                            </button>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                className="action-icon-btn edit-btn"
                                                                title="Open Sale Bill"
                                                                onClick={(e) => handleEditClick(e, sale)}
                                                            >
                                                                <i className="bi bi-pencil-square"></i>
                                                            </button>
                                                        )}

                                                        {hasReturn ? (
                                                            <button
                                                                type="button"
                                                                className="action-icon-btn view-btn locked"
                                                                title="PDF invoice cannot be opened because this bill is locked"
                                                                disabled
                                                                tabIndex="-1"
                                                                aria-disabled="true"
                                                            >
                                                                <i className="bi bi-file-earmark-pdf"></i>
                                                            </button>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                className="action-icon-btn view-btn"
                                                                title="View / Download PDF Invoice"
                                                                onClick={() => {
                                                                    const token = localStorage.getItem("token");
                                                                    window.open(`${API_BASE_URL}/sales/pdf/${encodeURIComponent(sale.saleId)}?token=${encodeURIComponent(token || "")}`, "_blank");
                                                                }}
                                                            >
                                                                <i className="bi bi-file-earmark-pdf"></i>
                                                            </button>
                                                        )}

                                                        {hasReturn && (
                                                            <button
                                                                type="button"
                                                                className="action-icon-btn return-btn"
                                                                title="View Sales Return in Expiry & Return"
                                                                onClick={() => handleReturnRedirect(sale)}
                                                            >
                                                                <i className="bi bi-arrow-return-left"></i>
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                </main>
            </div>

            <SBillPreview
                sale={showPreviewModal ? selectedSaleForPreview : null}
                isVisible={isPreviewVisible}
                isClosing={isClosingPreview}
                onClose={closeBillPreview}
                onEdit={handleEditClick}
                isBillReturned={isBillReturned}
            />
        </div>
    );
}