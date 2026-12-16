import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import { apiFetch } from "../api/apiClient";
import "../CSS/Dashboard.css";
import "../CSS/Outstanding.css";
import Header from "../Components/Header";
import Sidebar from "../Components/Sidebar";

const isShortExcessBill = (bill) =>
  /^SI-\d+$/i.test(String(bill.saleId || bill.billNumber || bill.invoiceNumber || "").trim());

const isStockReceiveBill = (bill) =>
  /^SR-/i.test(String(bill.invoiceNo || "").trim());

const getPaymentBillId = (bill) =>
  String(bill.id ?? bill._id ?? bill.purchaseId ?? bill.saleId ?? bill.invoiceNumber ?? bill.billNumber);

export default function Outstanding() {
  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [partyFilter, setPartyFilter] = useState("customers");
  const [selectedCompany, setSelectedCompany] = useState("");
  const [companyBills, setCompanyBills] = useState([]);
  const [companyLoading, setCompanyLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState("All");
  const [methodFilter, setMethodFilter] = useState("All");
  const [selectedBill, setSelectedBill] = useState(null);
  const [paymentContext, setPaymentContext] = useState("customer");
  const [selectedPaymentBillIds, setSelectedPaymentBillIds] = useState([]);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const [paymentForm, setPaymentForm] = useState({
    amount: "",
    method: "Cash",
    applyAdvance: false,
    transactionId: "",
    chequeNumber: "",
    chequeDate: "",
    note: "",
  });

  const loadBills = useCallback(async () => {
    setLoading(true);

    try {
      const [res, returnsRes] = await Promise.all([
        apiFetch("/sales/unpaid-bills"),
        apiFetch("/sales/returns"),
      ]);

      if (!res.ok) throw new Error("Unable to load bills");

      const data = await res.json();
      const sales = Array.isArray(data) ? data : data.bills || [];
      const returnsData = returnsRes.ok ? await returnsRes.json() : [];
      const salesReturns = Array.isArray(returnsData)
        ? returnsData
        : returnsData.returns || returnsData.salesReturns || [];
      const returnsByBill = new Map();

      salesReturns.forEach((salesReturn) => {
        [salesReturn.saleId, salesReturn.billNumber, salesReturn.invoiceNumber]
          .filter(Boolean)
          .forEach((billNumber) => {
            returnsByBill.set(String(billNumber).trim().toLowerCase(), salesReturn);
          });
      });

      const billsWithReturns = sales
        .filter((bill) => !isShortExcessBill(bill))
        .map((bill) => {
          const billKeys = [
            bill.saleId,
            bill.billNumber,
            bill.invoiceNumber,
            bill._id,
          ]
            .filter(Boolean)
            .map((key) => String(key).trim().toLowerCase());
          const salesReturn = billKeys
            .map((key) => returnsByBill.get(key))
            .find(Boolean);

          return {
            ...bill,
            returnId: bill.returnId || salesReturn?.returnId || null,
            returnStatus: bill.returnStatus || salesReturn?.status || null,
          };
        });

      setBills(billsWithReturns);
    } catch (error) {
      console.error("Bill payment loading error:", error);
      toast.error("Unable to load pending bills");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadCompanyBills = useCallback(async () => {
    setCompanyLoading(true);

    try {
      const response = await apiFetch("/purchases");
      if (!response.ok) throw new Error("Unable to load company purchase bills");

      const purchases = await response.json();
      if (!Array.isArray(purchases)) {
        throw new Error("The purchase bills response has an invalid format");
      }

      setCompanyBills(purchases.filter((bill) => !isStockReceiveBill(bill)));
    } catch (error) {
      console.error("Company purchase bill loading error:", error);
      toast.error(error.message || "Unable to load company purchase bills");
    } finally {
      setCompanyLoading(false);
    }
  }, []);

  useEffect(() => {
    const loadTimer = setTimeout(loadBills, 0);
    return () => clearTimeout(loadTimer);
  }, [loadBills]);

  useEffect(() => {
    if (partyFilter !== "companies") return undefined;
    const loadTimer = setTimeout(loadCompanyBills, 0);
    return () => clearTimeout(loadTimer);
  }, [partyFilter, loadCompanyBills]);

  const getTotal = (bill) =>
    Number(
      bill.total ||
      bill.netAmount ||
      bill.grandTotal ||
      bill.totalAmount ||
      bill.amount ||
      0
    );

  const getPaid = (bill) => Number(bill.paidAmount ?? bill.paid ?? 0);

  const isProcessedReturn = (bill) =>
    Boolean(bill.returnId) && bill.returnStatus?.toLowerCase() === "processed";

  const getDue = (bill) => {
    if (isProcessedReturn(bill)) return 0;
    return Math.max(0, getTotal(bill) - getPaid(bill));
  };

  const normalizedStatus = (bill) => {
    if (bill.returnId) {
      return "Return";
    }

    const due = getDue(bill);
    const paid = getPaid(bill);

    if (due <= 0) return "Paid";
    if (paid > 0) return "Partial";
    return "Due";
  };

  const filteredBills = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();

    return bills.filter((bill) => {
      const status = normalizedStatus(bill);
      const method = bill.paymentMethod || bill.method || "—";

      const matchesSearch =
        !keyword ||
        String(bill.invoiceNumber ?? bill.billNumber ?? bill.saleId ?? "")
          .toLowerCase()
          .includes(keyword) ||
        String(bill.customerName ?? bill.customer ?? "")
          .toLowerCase()
          .includes(keyword) ||
        String(bill.customerPhone ?? bill.phone ?? "").includes(searchTerm);

      const matchesStatus =
        statusFilter === "All" || status === statusFilter;

      const matchesMethod =
        methodFilter === "All" || method === methodFilter;

      return matchesSearch && matchesStatus && matchesMethod;
    });
  }, [bills, searchTerm, statusFilter, methodFilter]);

  const companyOptions = useMemo(
    () =>
      [...new Set(companyBills
        .map((bill) => String(bill.companyName || bill.supplier || "").trim())
        .filter(Boolean))]
        .sort((first, second) => first.localeCompare(second)),
    [companyBills]
  );

  const filteredCompanyBills = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();

    return companyBills.filter((bill) => {
      const companyName = String(bill.companyName || bill.supplier || "").trim();
      const invoiceNo = String(bill.invoiceNo || "").toLowerCase();
      const purchaseId = String(bill.purchaseId || "").toLowerCase();
      const matchesCompany = !selectedCompany || companyName === selectedCompany;
      const total = Number(
        bill.total ||
        bill.netAmount ||
        bill.grandTotal ||
        bill.totalAmount ||
        bill.amount ||
        0
      );
      const paid = Number(bill.paidAmount ?? bill.paid ?? 0);
      const status = total - paid <= 0 ? "Paid" : paid > 0 ? "Partial" : "Due";
      const method = bill.paymentMethod || bill.method || "—";
      const matchesSearch =
        !keyword ||
        companyName.toLowerCase().includes(keyword) ||
        invoiceNo.includes(keyword) ||
        purchaseId.includes(keyword);
      const matchesStatus = statusFilter === "All" || status === statusFilter;
      const matchesMethod = methodFilter === "All" || method === methodFilter;

      return matchesCompany && matchesSearch && matchesStatus && matchesMethod;
    });
  }, [companyBills, searchTerm, selectedCompany, statusFilter, methodFilter]);

  const summary = useMemo(() => {
    const total = bills.reduce((sum, bill) => sum + getTotal(bill), 0);
    const paid = bills.reduce((sum, bill) => sum + getPaid(bill), 0);
    const due = bills.reduce((sum, bill) => sum + getDue(bill), 0);

    return {
      total,
      paid,
      due,
      dueBills: bills.filter((bill) => normalizedStatus(bill) === "Due").length,
      partialBills: bills.filter((bill) => normalizedStatus(bill) === "Partial").length,
    };
  }, [bills]);

  const companySummary = useMemo(() => {
    const billTotal = (bill) =>
      Number(
        bill.total ||
        bill.netAmount ||
        bill.grandTotal ||
        bill.totalAmount ||
        bill.amount ||
        0
      );
    const billPaid = (bill) => Number(bill.paidAmount ?? bill.paid ?? 0);
    const billDue = (bill) => Math.max(0, billTotal(bill) - billPaid(bill));
    const billStatus = (bill) =>
      billDue(bill) <= 0 ? "Paid" : billPaid(bill) > 0 ? "Partial" : "Due";
    const total = companyBills.reduce((sum, bill) => sum + billTotal(bill), 0);
    const paid = companyBills.reduce((sum, bill) => sum + billPaid(bill), 0);
    const due = companyBills.reduce((sum, bill) => sum + billDue(bill), 0);

    return {
      total,
      paid,
      due,
      advance: companyBills.reduce(
        (sum, bill) =>
          sum + Math.max(
            0,
            Number(bill.advanceBalance || 0) - Number(bill.advanceAppliedAmount || 0)
          ),
        0
      ),
      dueBills: companyBills.filter((bill) => billStatus(bill) === "Due").length,
      partialBills: companyBills.filter((bill) => billStatus(bill) === "Partial").length,
    };
  }, [companyBills]);

  const activeLoading = partyFilter === "companies" ? companyLoading : loading;
  const isCompanyPayment = paymentContext === "company";

  const openPayment = (bill) => {
    const due = getDue(bill);

    // Use the same ID logic everywhere
    const billId = String(
      bill.id ??
      bill._id ??
      bill.saleId ??
      bill.invoiceNumber ??
      bill.billNumber
    );

    setSelectedBill(bill);
    setPaymentContext("customer");

    // Automatically select the invoice from which
    // the "Clear Pay" button was clicked
    setSelectedPaymentBillIds(due > 0 ? [billId] : []);

    setPaymentForm({
      // Initially show the clicked bill's outstanding amount
      amount: due > 0 ? String(due) : "",
      method: "Cash",
      applyAdvance: false,
      transactionId: "",
      chequeNumber: "",
      chequeDate: "",
      note: "",
    });

    setShowPaymentModal(true);
  };

  const openCompanyPayment = (bill) => {
    const due = getDue(bill);
    setSelectedBill(bill);
    setPaymentContext("company");
    setSelectedPaymentBillIds(due > 0 ? [getPaymentBillId(bill)] : []);
    setPaymentForm({
      amount: due > 0 ? String(due) : "",
      method: "NEFT",
      applyAdvance: false,
      transactionId: "",
      chequeNumber: "",
      chequeDate: "",
      note: "",
    });
    setShowPaymentModal(true);
  };

  const closePayment = (force = false) => {
    if (saving && force !== true) return;
    setShowPaymentModal(false);
    setSelectedBill(null);
    setPaymentContext("customer");
    setSelectedPaymentBillIds([]);
  };

  // Get all unpaid/partial bills for the selected customer
  const customerPendingBills = useMemo(() => {
    if (!selectedBill) return [];

    const targetCustomerName = (selectedBill.customerName || selectedBill.customer || "").trim().toLowerCase();
    const targetCustomerPhone = (selectedBill.customerPhone || selectedBill.phone || "").trim();

    return bills
      .filter((b) => {
        const status = normalizedStatus(b);
        if (status === "Paid" || isProcessedReturn(b)) return false;

        const bName = (b.customerName || b.customer || "").trim().toLowerCase();
        const bPhone = (b.customerPhone || b.phone || "").trim();

        const nameMatch = targetCustomerName && bName === targetCustomerName;
        const phoneMatch = targetCustomerPhone && bPhone === targetCustomerPhone;

        return nameMatch || phoneMatch;
      })
      .sort((firstBill, secondBill) => {
        const firstDate = new Date(firstBill.createdAt || firstBill.date || firstBill.billDate).getTime();
        const secondDate = new Date(secondBill.createdAt || secondBill.date || secondBill.billDate).getTime();

        if (Number.isNaN(firstDate) || Number.isNaN(secondDate)) return 0;
        return firstDate - secondDate;
      });
  }, [selectedBill, bills]);

  const companyPendingBills = useMemo(() => {
    if (!selectedBill || paymentContext !== "company") return [];

    const targetCompanyName = String(
      selectedBill.companyName || selectedBill.supplier || ""
    ).trim().toLowerCase();
    const targetCompanyCode = String(selectedBill.companyCode || "").trim().toLowerCase();

    return companyBills
      .filter((bill) => {
        const total = Number(
          bill.total ||
          bill.netAmount ||
          bill.grandTotal ||
          bill.totalAmount ||
          bill.amount ||
          0
        );
        const paid = Number(bill.paidAmount ?? bill.paid ?? 0);
        if (total - paid <= 0) return false;

        const companyName = String(bill.companyName || bill.supplier || "").trim().toLowerCase();
        const companyCode = String(bill.companyCode || "").trim().toLowerCase();
        return (
          (targetCompanyName && companyName === targetCompanyName) ||
          (targetCompanyCode && companyCode === targetCompanyCode)
        );
      })
      .sort((firstBill, secondBill) => {
        const firstDate = new Date(firstBill.createdAt || firstBill.date || firstBill.invoiceDate).getTime();
        const secondDate = new Date(secondBill.createdAt || secondBill.date || secondBill.invoiceDate).getTime();

        if (Number.isNaN(firstDate) || Number.isNaN(secondDate)) return 0;
        return firstDate - secondDate;
      });
  }, [selectedBill, paymentContext, companyBills]);

  const selectedBillsDue = useMemo(
    () =>
      customerPendingBills
        .filter((bill) =>
          selectedPaymentBillIds.includes(
            String(bill.id ?? bill._id ?? bill.saleId ?? bill.invoiceNumber ?? bill.billNumber)
          )
        )
        .reduce((sum, bill) => sum + getDue(bill), 0),
    [customerPendingBills, selectedPaymentBillIds]
  );

  const selectedCompanyBillsDue = useMemo(
    () =>
      companyPendingBills
        .filter((bill) => selectedPaymentBillIds.includes(getPaymentBillId(bill)))
        .reduce((sum, bill) => {
          const total = Number(
            bill.total ||
            bill.netAmount ||
            bill.grandTotal ||
            bill.totalAmount ||
            bill.amount ||
            0
          );
          const paid = Number(bill.paidAmount ?? bill.paid ?? 0);
          return sum + Math.max(0, total - paid);
        }, 0),
    [companyPendingBills, selectedPaymentBillIds]
  );

  const paymentCompanyAdvance = useMemo(() => {
    if (!selectedBill || paymentContext !== "company") return 0;

    const companyName = String(
      selectedBill.companyName || selectedBill.supplier || ""
    ).trim().toLowerCase();
    const companyCode = String(selectedBill.companyCode || "").trim().toLowerCase();

    return companyBills.reduce((total, bill) => {
      const billName = String(bill.companyName || bill.supplier || "").trim().toLowerCase();
      const billCode = String(bill.companyCode || "").trim().toLowerCase();
      const belongsToCompany =
        (companyName && billName === companyName) ||
        (companyCode && billCode === companyCode);
      return total + (belongsToCompany
        ? Math.max(
            0,
            Number(bill.advanceBalance || 0) -
              Number(bill.advanceAppliedAmount || 0)
          )
        : 0);
    }, 0);
  }, [selectedBill, paymentContext, companyBills]);

  const enteredCompanyPayment = Number(paymentForm.amount) || 0;
  const companyPaymentExcess = Math.max(
    0,
    enteredCompanyPayment - selectedCompanyBillsDue
  );
  const companyPaymentShortfall = Math.max(
    0,
    selectedCompanyBillsDue - enteredCompanyPayment
  );
  const companyAdvanceToApply = paymentForm.applyAdvance
    ? Math.min(paymentCompanyAdvance, companyPaymentShortfall)
    : 0;
  const companyAdvanceAfterPayment =
    paymentCompanyAdvance - companyAdvanceToApply + companyPaymentExcess;

  // Projected allocation of entered amount across customer's pending bills
  const paymentAllocation = useMemo(() => {
    const entered = Number(paymentForm.amount || 0);
    const pendingBills = isCompanyPayment ? companyPendingBills : customerPendingBills;

    if (!entered || entered <= 0) {
      return pendingBills.map((bill) => ({
        ...bill,
        allocated: 0,
        advanceAllocated: 0,
        newPaid: getPaid(bill),
        newDue: getDue(bill),
        newStatus: normalizedStatus(bill),
      }));
    }

    let remaining = entered;
    let remainingAdvance =
      isCompanyPayment && paymentForm.applyAdvance ? paymentCompanyAdvance : 0;

    // Only selected bills can receive payment.
    // Keep the customer's invoice order.
    return pendingBills.map((bill) => {
      const billTotal = getTotal(bill);
      const billPaid = getPaid(bill);
      const billDue = getDue(bill);

      const billId = String(
        bill.id ??
        bill._id ??
        bill.purchaseId ??
        bill.saleId ??
        bill.invoiceNumber ??
        bill.billNumber
      );

      const isSelected = selectedPaymentBillIds.includes(billId);

      if (!isSelected || billDue <= 0) {
        return {
          ...bill,
          allocated: 0,
          advanceAllocated: 0,
          newPaid: billPaid,
          newDue: billDue,
          newStatus: normalizedStatus(bill),
        };
      }

      const allocated = Math.min(remaining, billDue);
      const dueAfterPayment = Math.max(0, billDue - allocated);
      const advanceAllocated = Math.min(remainingAdvance, dueAfterPayment);
      remainingAdvance -= advanceAllocated;
      const newPaid = billPaid + allocated + advanceAllocated;
      const newDue = Math.max(0, billTotal - newPaid);

      const newStatus = bill.returnId
        ? "Return"
        : newDue <= 0
        ? "Paid"
        : newPaid > 0
        ? "Partial"
        : "Due";

      remaining -= allocated;

      return {
        ...bill,
        allocated,
        advanceAllocated,
        newPaid,
        newDue,
        newStatus,
      };
    });
  }, [
    companyPendingBills,
    customerPendingBills,
    isCompanyPayment,
    paymentCompanyAdvance,
    paymentForm.amount,
    paymentForm.applyAdvance,
    selectedPaymentBillIds
  ]);

  const handlePayment = async (e) => {
    if (e) e.preventDefault();
    if (!selectedBill) return;

    if (selectedPaymentBillIds.length === 0) {
      toast.warning("Select the bill which is paid");
      return;
    }

    const pendingBills = isCompanyPayment ? companyPendingBills : customerPendingBills;
    const billsToPay = pendingBills.filter((bill) =>
      selectedPaymentBillIds.includes(getPaymentBillId(bill))
    );

    if (billsToPay.length !== selectedPaymentBillIds.length) {
      toast.error("One or more selected bills are no longer available");
      return;
    }

    const paymentDue = isCompanyPayment ? selectedCompanyBillsDue : selectedBillsDue;
    const amount = Number(paymentForm.amount);

    if (!amount || amount <= 0) {
      toast.warning("Enter a valid payment amount");
      return;
    }

    if (!isCompanyPayment && amount > paymentDue) {
      toast.warning(
        `Payment cannot exceed the selected bills due of ${formatCurrency(paymentDue)}`
      );
      return;
    }

    if (!isCompanyPayment && paymentForm.method === "UPI" && !paymentForm.transactionId.trim()) {
      toast.warning("Enter the UPI transaction ID");
      return;
    }

    if (isCompanyPayment && paymentForm.method === "Cheque") {
      if (!paymentForm.chequeNumber.trim()) {
        toast.warning("Enter the cheque number");
        return;
      }
      if (!paymentForm.chequeDate) {
        toast.warning("Select the cheque date");
        return;
      }
    }

    setSaving(true);

    try {
      if (isCompanyPayment) {
        const response = await apiFetch("/purchases/company-payment", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            purchaseIds: billsToPay.map(getPaymentBillId),
            companyCode: selectedBill.companyCode || "",
            companyName: selectedBill.companyName || selectedBill.supplier || "",
            amount,
            paymentMethod: paymentForm.method,
            chequeNumber: paymentForm.method === "Cheque"
              ? paymentForm.chequeNumber.trim()
              : "",
            chequeDate: paymentForm.method === "Cheque"
              ? paymentForm.chequeDate
              : "",
            note: paymentForm.note.trim(),
            applyAdvance: paymentForm.applyAdvance
          })
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(result.message || "Payment update failed");
        }

        const paymentDetails = [];
        if (result.advanceCreated > 0) {
          paymentDetails.push(`${formatCurrency(result.advanceCreated)} saved as advance`);
        }
        if (result.advanceApplied > 0) {
          paymentDetails.push(`${formatCurrency(result.advanceApplied)} existing advance applied`);
        }
        if (result.remainingAdvance > 0) {
          paymentDetails.push(`${formatCurrency(result.remainingAdvance)} advance remains`);
        }
        if (result.remainingDue > 0) {
          paymentDetails.push(`${formatCurrency(result.remainingDue)} remains due`);
        }

        toast.success(
          `${formatCurrency(amount)} payment recorded${paymentDetails.length ? `; ${paymentDetails.join("; ")}` : ""}.`
        );
        closePayment(true);
        await loadCompanyBills();
        return;
      }

      let remainingAmount = amount;
      let processedAmount = 0;

      for (const bill of billsToPay) {
        if (remainingAmount <= 0) break;

        const billAmount = Math.min(remainingAmount, getDue(bill));
        const billId = getPaymentBillId(bill);
        if (!billId || billId === "undefined") {
          throw new Error("Invoice ID is missing");
        }
        const endpoint = `/sales/${billId}/payment`;
        const res = await apiFetch(endpoint, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            amount: billAmount,
            paymentMethod: paymentForm.method,
            transactionId: paymentForm.method === "UPI" ? paymentForm.transactionId.trim() : "",
            note: paymentForm.note.trim()
          })
        });

        if (!res.ok) {
          const errorData = await res.json().catch(() => ({}));
          throw new Error(errorData.message || "Payment update failed");
        }

        remainingAmount -= billAmount;
        processedAmount += billAmount;
      }

      toast.success(`${formatCurrency(processedAmount)} payment processed successfully!`);
      closePayment(true);
      await loadBills();
    } catch (error) {
      console.error("Payment update error:", error);
      toast.error(error.message || "Unable to update payment");
    } finally {
      setSaving(false);
    }
  };

  const handleKeyDownModal = (e) => {
    if (e.key === "Enter" && !saving) {
      e.preventDefault();
      handlePayment();
    }
  };

  const formatCurrency = (value) =>
    `₹${Number(value || 0).toLocaleString("en-IN", {
      maximumFractionDigits: 2,
    })}`;

  const paymentPendingBills = isCompanyPayment ? companyPendingBills : customerPendingBills;

  return (
    <div className="dashboard">
      <Sidebar />

      <div className="dashboard-wrapper">
        <Header />

        <main className="dashboard-content bill-payment-page">
          <div className="bill-page-header">
            <div>
              <div className="bill-title-row">
                <div className="bill-title-icon">
                  <i className="bi bi-wallet2"></i>
                </div>
                <div>
                  <h2>{partyFilter === "companies" ? "Company Purchase Bills" : "Bill Payment"}</h2>
                  <p>
                    {partyFilter === "companies"
                      ? "Review purchase invoices by company"
                      : "Track pending bills and update payments by Cash or UPI"}
                  </p>
                </div>
              </div>
            </div>

            <button
              className="bill-refresh-btn"
              onClick={partyFilter === "companies" ? loadCompanyBills : loadBills}
              disabled={activeLoading}
            >
              <i className={`bi ${activeLoading ? "bi-arrow-repeat bill-spin" : "bi-arrow-clockwise"}`}></i>
              Refresh
            </button>
          </div>

          {partyFilter === "customers" ? (
            <section className="bill-summary-grid">
            <div className="bill-summary-card outstanding">
              <div className="bill-summary-icon">
                <i className="bi bi-cash-stack"></i>
              </div>
              <div>
                <span>Total Outstanding</span>
                <strong>{formatCurrency(summary.due)}</strong>
                <small>{summary.dueBills} unpaid bills</small>
              </div>
            </div>

            <div className="bill-summary-card received">
              <div className="bill-summary-icon">
                <i className="bi bi-check2-circle"></i>
              </div>
              <div>
                <span>Already Paid</span>
                <strong>{formatCurrency(summary.paid)}</strong>
                <small>Collected amount</small>
              </div>
            </div>

            <div className="bill-summary-card partial">
              <div className="bill-summary-icon">
                <i className="bi bi-hourglass-split"></i>
              </div>
              <div>
                <span>Partial Bills</span>
                <strong>{summary.partialBills}</strong>
                <small>Need remaining payment</small>
              </div>
            </div>

            <div className="bill-summary-card invoices">
              <div className="bill-summary-icon">
                <i className="bi bi-receipt-cutoff"></i>
              </div>
              <div>
                <span>Total Bills</span>
                <strong>{bills.length}</strong>
                <small>{formatCurrency(summary.total)} bill value</small>
              </div>
            </div>
            </section>
          ) : (
            <section className="bill-summary-grid">
              <div className="bill-summary-card outstanding">
                <div className="bill-summary-icon">
                  <i className="bi bi-cash-stack"></i>
                </div>
                <div>
                  <span>Outstanding to Companies</span>
                  <strong>{formatCurrency(companySummary.due)}</strong>
                  <small>{companySummary.dueBills} unpaid bills</small>
                </div>
              </div>
              <div className="bill-summary-card received">
                <div className="bill-summary-icon">
                  <i className="bi bi-check2-circle"></i>
                </div>
                <div>
                  <span>Paid to Companies</span>
                  <strong>{formatCurrency(companySummary.paid)}</strong>
                  <small>
                    Payments recorded · {formatCurrency(companySummary.advance)} advance available
                  </small>
                </div>
              </div>
              <div className="bill-summary-card partial">
                <div className="bill-summary-icon">
                  <i className="bi bi-hourglass-split"></i>
                </div>
                <div>
                  <span>Partial Bills</span>
                  <strong>{companySummary.partialBills}</strong>
                  <small>Need remaining payment</small>
                </div>
              </div>
              <div className="bill-summary-card invoices">
                <div className="bill-summary-icon">
                  <i className="bi bi-receipt-cutoff"></i>
                </div>
                <div>
                  <span>Purchase Bills</span>
                  <strong>{companyBills.length}</strong>
                  <small>{formatCurrency(companySummary.total)} purchase value</small>
                </div>
              </div>
            </section>
          )}

          <section className="bill-toolbar-card">
            <div className="bill-search-controls">
              <div className="bill-search">
                <i className="bi bi-search"></i>
                <input
                  type="text"
                  placeholder={
                    partyFilter === "companies"
                      ? "Search purchase invoice or company..."
                      : "Search invoice, customer or phone..."
                  }
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
                {searchTerm && (
                  <button type="button" onClick={() => setSearchTerm("")} aria-label="Clear search">
                    <i className="bi bi-x-circle-fill"></i>
                  </button>
                )}
              </div>
              <select
                className="bill-party-select"
                value={partyFilter}
                onChange={(event) => {
                  setPartyFilter(event.target.value);
                  setSearchTerm("");
                  setStatusFilter("All");
                }}
                aria-label="Filter by customer or company"
              >
                <option value="customers">Customers</option>
                <option value="companies">Companies</option>
              </select>
              {partyFilter === "companies" && (
                <select
                  className="bill-party-select company"
                  value={selectedCompany}
                  onChange={(event) => setSelectedCompany(event.target.value)}
                  aria-label="Select company"
                >
                  <option value="">All Companies</option>
                  {companyOptions.map((company) => (
                    <option key={company} value={company}>{company}</option>
                  ))}
                </select>
              )}
            </div>

            <div className="bill-filters">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="All">All Status</option>
                <option value="Due">Due</option>
                <option value="Partial">Partial</option>
                <option value="Paid">Paid</option>
                {partyFilter === "customers" && <option value="Return">Return</option>}
              </select>

              <select
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value)}
              >
                <option value="All">All Methods</option>
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                {partyFilter === "companies" && (
                  <>
                    <option value="NEFT">NEFT</option>
                    <option value="Cheque">Cheque</option>
                    <option value="Advance">Advance</option>
                  </>
                )}
                <option value="-">— (Unassigned)</option>
              </select>
            </div>
          </section>

          <section className="bill-table-card">
            <div className="bill-table-header">
              <div>
                <h4>{partyFilter === "companies" ? "Company Purchase Bills" : "Payment Ledger"}</h4>
                <p>
                  {partyFilter === "companies"
                    ? `${filteredCompanyBills.length} purchase bills shown`
                    : `${filteredBills.length} bills shown`}
                </p>
              </div>

              {partyFilter === "companies" ? (
                <div className="payment-legend">
                  <span>
                    <i className="bi bi-arrow-left-right advance-balance-icon"></i>
                    Advance balance: {formatCurrency(companySummary.advance)}
                  </span>
                </div>
              ) : (
                <div className="payment-legend">
                  <span><i className="bi bi-circle-fill due-dot"></i> Due</span>
                  <span><i className="bi bi-circle-fill partial-dot"></i> Partial</span>
                  <span><i className="bi bi-circle-fill paid-dot"></i> Paid</span>
                </div>
              )}

            </div>

            <div className="table-responsive">
              <table className="dashboard-table bill-table">
                <thead>
                  {partyFilter === "companies" ? (
                    <tr>
                      <th>Sl</th>
                      <th>Purchase ID</th>
                      <th>Invoice No.</th>
                      <th>Company Name</th>
                      <th>Date</th>
                      <th>Amount</th>
                      <th>Method</th>
                      <th>Status</th>
                    </tr>
                  ) : (
                    <tr>
                      <th>Sl</th>
                      <th>Invoice No.</th>
                      <th>Customer Name</th>
                      <th>Date</th>
                      <th>Amount</th>
                      <th>Method</th>
                      <th>Status</th>
                    </tr>
                  )}
                </thead>

                <tbody>
                  {activeLoading ? (
                    <tr>
                      <td colSpan={partyFilter === "companies" ? 8 : 7} className="bill-loading">
                        <div className="spinner-border spinner-border-sm text-success"></div>
                        <span>{partyFilter === "companies" ? "Loading purchase bills..." : "Loading bills..."}</span>
                      </td>
                    </tr>
                  ) : partyFilter === "companies" ? (
                    filteredCompanyBills.length > 0 ? (
                      filteredCompanyBills.map((bill, index) => {
                        const amount = getTotal(bill);
                        const status = normalizedStatus(bill);
                        const method = bill.paymentMethod || "—";
                        const purchaseId = bill.purchaseId || bill._id || "—";
                        return (
                          <tr key={purchaseId}>
                            <td className="text-center">{index + 1}</td>
                            <td><strong>{bill.purchaseId || "—"}</strong></td>
                            <td>{bill.invoiceNo || "—"}</td>
                            <td>{bill.companyName || bill.supplier || "—"}</td>
                            <td>
                              {bill.invoiceDate || bill.date ||
                                (bill.createdAt ? new Date(bill.createdAt).toLocaleDateString("en-IN") : "—")}
                            </td>
                            <td className="amount total">{formatCurrency(amount)}</td>
                            <td>
                              {status === "Paid" ? (
                                method === "Cash" ? (
                                  <span className="payment-method cash">
                                    <i className="bi bi-cash"></i> Cash
                                  </span>
                                ) : method === "UPI" ? (
                                  <span className="payment-method upi">
                                    <i className="bi bi-phone"></i> UPI
                                  </span>
                                ) : method === "NEFT" ? (
                                  <span className="payment-method upi">
                                    <i className="bi bi-bank"></i> NEFT
                                  </span>
                                ) : method === "Cheque" ? (
                                  <span className="payment-method cheque">
                                    <i className="bi bi-journal-check"></i> Cheque
                                  </span>
                                ) : method === "Advance" ? (
                                  <span className="payment-method advance">
                                    <i className="bi bi-arrow-left-right"></i> Advance
                                  </span>
                                ) : (
                                  <span className="payment-method empty">—</span>
                                )
                              ) : (
                                <button
                                  type="button"
                                  className="pay-method-btn"
                                  onClick={() => openCompanyPayment(bill)}
                                  title="Click to record a payment"
                                >
                                  <span className="method-label">{method}</span>
                                  <span className="pay-badge">
                                    <i className="bi bi-wallet2"></i> Clear Pay
                                  </span>
                                </button>
                              )}
                            </td>
                            <td>
                              <span className={`bill-status ${status.toLowerCase()}`}>
                                <i className="bi bi-circle-fill"></i>
                                {status}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={8} className="bill-empty-state">
                          <div className="empty-wallet">
                            <i className="bi bi-receipt"></i>
                          </div>
                          <h5>No purchase bills found</h5>
                          <p>Try selecting another company or changing the search.</p>
                        </td>
                      </tr>
                    )
                  ) : filteredBills.length > 0 ? (
                    filteredBills.map((bill, index) => {
                      const total = getTotal(bill);
                      const status = normalizedStatus(bill);
                      const method = bill.paymentMethod || bill.method || "—";
                      const invoice =
                        bill.invoiceNumber ?? bill.billNumber ?? bill.saleId ?? bill.id ?? "—";
                      const customer =
                        bill.customerName ?? bill.customer ?? "Walk-in Customer";

                      return (
                        <tr key={bill.id ?? bill._id ?? invoice}>
                          <td className="text-center">{index + 1}</td>

                          <td>
                            <div className="invoice-cell">
                              <span className="invoice-icon">
                                <i className="bi bi-receipt"></i>
                              </span>
                              <div>
                                <strong>{invoice}</strong>
                                <small>{bill.orderNumber || "Sales Bill"}</small>
                              </div>
                            </div>
                          </td>

                          <td>
                            <div className="customer-cell">
                              <strong>{customer}</strong>
                              {bill.customerPhone || bill.phone ? (
                                <small>{bill.customerPhone || bill.phone}</small>
                              ) : null}
                            </div>
                          </td>

                          <td>{bill.date || bill.billDate || (bill.createdAt ? new Date(bill.createdAt).toLocaleDateString("en-IN") : "—")}</td>

                          <td className="amount total">{formatCurrency(total)}</td>

                          <td>
                            {status === "Paid" || isProcessedReturn(bill) ? (
                              method === "Cash" ? (
                                <span className="payment-method cash">
                                  <i className="bi bi-cash"></i> Cash
                                </span>
                              ) : method === "UPI" ? (
                                <span className="payment-method upi">
                                  <i className="bi bi-phone"></i> UPI
                                </span>
                              ) : (
                                <span className="payment-method empty">—</span>
                              )
                            ) : (
                              <button
                                type="button"
                                className="pay-method-btn"
                                onClick={() => openPayment(bill)}
                                title="Click to clear payment"
                              >
                                <span className="method-label">{method !== "—" ? method : "—"}</span>
                                <span className="pay-badge"><i className="bi bi-wallet2"></i> Clear Pay</span>
                              </button>
                            )}
                          </td>

                          <td>
                            <span className={`bill-status ${status.toLowerCase()}`}>
                              <i className="bi bi-circle-fill"></i>
                              {status}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan="7" className="bill-empty-state">
                        <div className="empty-wallet">
                          <i className="bi bi-wallet2"></i>
                        </div>
                        <h5>No bills found</h5>
                        <p>Try changing the search or payment filters.</p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </main>

        {showPaymentModal && selectedBill && (
          <div className="payment-modal-overlay" onClick={closePayment}>
            <div
              className="payment-modal"
              onClick={(e) => e.stopPropagation()}
              onKeyDown={handleKeyDownModal}
            >
              <div className="payment-modal-top">
                <div className="payment-modal-icon">
                  <i className="bi bi-wallet2"></i>
                </div>
                <button
                  className="payment-close"
                  onClick={closePayment}
                  disabled={saving}
                >
                  <i className="bi bi-x-lg"></i>
                </button>
              </div>

              <div className="payment-modal-heading">
                <span>{isCompanyPayment ? "RECORD PAYMENT TO COMPANY" : "CLEAR PAYMENT FOR CUSTOMER"}</span>
                <h3>
                  {isCompanyPayment
                    ? selectedBill.companyName ?? selectedBill.supplier ?? "Company"
                    : selectedBill.customerName ?? selectedBill.customer ?? "Walk-in Customer"}
                </h3>
                <p>
                  Invoice #
                  {isCompanyPayment
                    ? selectedBill.invoiceNo ?? selectedBill.purchaseId ?? "—"
                    : selectedBill.saleId ?? selectedBill.invoiceNumber ?? selectedBill.billNumber ?? "—"}
                </p>
              </div>

              <div className="payment-balance">
                {isCompanyPayment ? (
                  <>
                    <div>
                      <small>Selected Purchase Bills Due</small>
                      <strong>{formatCurrency(selectedCompanyBillsDue)}</strong>
                    </div>
                    <div>
                      <small>Current Bill Paid</small>
                      <strong>{formatCurrency(getPaid(selectedBill))}</strong>
                    </div>
                    <div className="balance-due">
                      <small>Pending Invoices</small>
                      <strong>{companyPendingBills.length} Bill(s)</strong>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <small>Selected Bills Due</small>
                      <strong>{formatCurrency(selectedBillsDue)}</strong>
                    </div>
                    <div>
                      <small>Customer Total Due</small>
                      <strong>{formatCurrency(customerPendingBills.reduce((s, b) => s + getDue(b), 0))}</strong>
                    </div>
                    <div className="balance-due">
                      <small>Pending Invoices</small>
                      <strong>{customerPendingBills.length} Bill(s)</strong>
                    </div>
                  </>
                )}
              </div>

              <form className="payment-form" onSubmit={handlePayment}>
                <label>Payment Method</label>
                <div className="payment-method-grid">
                  {isCompanyPayment ? (
                    <>
                      <button
                        type="button"
                        className={paymentForm.method === "NEFT" ? "active neft-option" : ""}
                        onClick={() =>
                          setPaymentForm((prev) => ({
                            ...prev,
                            method: "NEFT",
                            transactionId: "",
                            chequeNumber: "",
                            chequeDate: "",
                          }))
                        }
                      >
                        <i className="bi bi-bank"></i>
                        <span>NEFT</span>
                        <small>Bank transfer</small>
                      </button>

                      <button
                        type="button"
                        className={paymentForm.method === "Cheque" ? "active cheque-option" : ""}
                        onClick={() =>
                          setPaymentForm((prev) => ({
                            ...prev,
                            method: "Cheque",
                            transactionId: "",
                          }))
                        }
                      >
                        <i className="bi bi-journal-check"></i>
                        <span>Cheque</span>
                        <small>Record cheque details</small>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className={paymentForm.method === "Cash" ? "active cash-option" : ""}
                        onClick={() =>
                          setPaymentForm((prev) => ({
                            ...prev,
                            method: "Cash",
                            transactionId: "",
                          }))
                        }
                      >
                        <i className="bi bi-cash-stack"></i>
                        <span>Cash</span>
                        <small>Received physically</small>
                      </button>

                      <button
                        type="button"
                        className={paymentForm.method === "UPI" ? "active upi-option" : ""}
                        onClick={() =>
                          setPaymentForm((prev) => ({
                            ...prev,
                            method: "UPI",
                          }))
                        }
                      >
                        <i className="bi bi-qr-code-scan"></i>
                        <span>UPI</span>
                        <small>Digital payment</small>
                      </button>
                    </>
                  )}
                </div>

                {isCompanyPayment && (
                  <label className="advance-adjust-option" htmlFor="adjust-company-advance">
                    <input
                      id="adjust-company-advance"
                      type="checkbox"
                      checked={paymentForm.applyAdvance}
                      disabled={
                        paymentCompanyAdvance <= 0 ||
                        enteredCompanyPayment <= 0 ||
                        companyPaymentShortfall <= 0 ||
                        saving
                      }
                      onChange={(e) =>
                        setPaymentForm((prev) => ({
                          ...prev,
                          applyAdvance: e.target.checked
                        }))
                      }
                    />
                    <span>
                      <strong>Adjust Advance Amount</strong>
                      <small>Use the company's existing advance to cover the remaining bill balance.</small>
                    </span>
                    <b>{formatCurrency(paymentCompanyAdvance)} available</b>
                  </label>
                )}

                <label htmlFor="modal-payment-amount">
                  {isCompanyPayment && paymentForm.method === "Cheque"
                    ? "Cheque Amount (Press Enter to Apply)"
                    : "Payment Amount (Press Enter to Apply)"}
                </label>
                <div className="payment-amount-input">
                  <span>₹</span>
                  <input
                    id="modal-payment-amount"
                    type="number"
                    min="1"
                    autoFocus
                    value={paymentForm.amount}
                    onChange={(e) => {
                      const nextAmount = e.target.value;
                      setPaymentForm((prev) => ({
                        ...prev,
                        amount: nextAmount,
                        applyAdvance: isCompanyPayment &&
                          Number(nextAmount) > 0 &&
                          Number(nextAmount) < selectedCompanyBillsDue
                          ? prev.applyAdvance
                          : false
                      }));
                    }}
                    onWheel={(e) => {
                      e.currentTarget.blur();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                          e.preventDefault();
                      }
                    }}
                    placeholder="Enter payment amount"
                  />
                </div>

                {isCompanyPayment && companyPaymentExcess > 0 && (
                  <div className="advance-payment-notice">
                    <i className="bi bi-info-circle"></i>
                    <span>
                      Excess will be saved as a new advance. Total available after payment:{" "}
                      {formatCurrency(companyAdvanceAfterPayment)}.
                    </span>
                    <strong>{formatCurrency(companyPaymentExcess)}</strong>
                  </div>
                )}

                {isCompanyPayment &&
                  companyPaymentExcess === 0 &&
                  companyPaymentShortfall > 0 && (
                    <div className="advance-payment-notice">
                      <i className="bi bi-info-circle"></i>
                      <span>
                        {paymentForm.applyAdvance
                          ? `Advance used: ${formatCurrency(companyAdvanceToApply)}. Remaining advance: ${formatCurrency(companyAdvanceAfterPayment)}; bill due: ${formatCurrency(companyPaymentShortfall - companyAdvanceToApply)}.`
                          : `Remaining bill balance: ${formatCurrency(companyPaymentShortfall)}.`}
                      </span>
                    </div>
                  )}

                {paymentForm.method === "UPI" && (
                  <div className="upi-field">
                    <label>UPI Transaction ID</label>
                    <div className="input-with-icon">
                      <i className="bi bi-upc-scan"></i>
                      <input
                        type="text"
                        value={paymentForm.transactionId}
                        onChange={(e) =>
                          setPaymentForm((prev) => ({
                            ...prev,
                            transactionId: e.target.value,
                          }))
                        }
                        placeholder="Enter UTR / Transaction ID"
                      />
                    </div>
                  </div>
                )}

                {isCompanyPayment && paymentForm.method === "Cheque" && (
                  <div className="cheque-details">
                    <div className="cheque-field">
                      <label htmlFor="modal-cheque-date">Cheque Date</label>
                      <input
                        id="modal-cheque-date"
                        type="date"
                        required
                        value={paymentForm.chequeDate}
                        onChange={(e) =>
                          setPaymentForm((prev) => ({
                            ...prev,
                            chequeDate: e.target.value,
                          }))
                        }
                      />
                    </div>
                    <div className="cheque-field">
                      <label htmlFor="modal-cheque-number">Cheque Number</label>
                      <input
                        id="modal-cheque-number"
                        type="text"
                        required
                        value={paymentForm.chequeNumber}
                        onChange={(e) =>
                          setPaymentForm((prev) => ({
                            ...prev,
                            chequeNumber: e.target.value,
                          }))
                        }
                        placeholder="Enter cheque number"
                      />
                    </div>
                  </div>
                )}

                <label>Note <span>(Optional)</span></label>
                <textarea
                  value={paymentForm.note}
                  onChange={(e) =>
                    setPaymentForm((prev) => ({
                      ...prev,
                      note: e.target.value,
                    }))
                  }
                  placeholder="Add payment note..."
                  rows="2"
                ></textarea>
              </form>

              {/* Customer Pending Invoices Allocation Preview */}
              {paymentPendingBills.length > 0 && (
                <div className="customer-bills-preview">
                  <h5>
                    {isCompanyPayment
                      ? "Company Pending Purchase Invoices"
                      : "Customer Pending Invoices Breakdown"}
                  </h5>
                  <div className="preview-table-wrap">
                    <table className="preview-table">
                      <thead>
                        <tr>
                          <th type="checkbox" className="text-center w-1">#</th>
                          <th>Invoice</th>
                          <th>Total</th>
                          <th>Current Due</th>
                          <th>Allocated</th>
                          {isCompanyPayment && <th>Advance Applied</th>}
                          <th>New Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {paymentAllocation.map((item) => (
                          <tr
                            key={getPaymentBillId(item)}
                            className={item.allocated > 0 || item.advanceAllocated > 0 ? "active-alloc" : ""}
                          >
                            <td className="text-center">
                              <input
                                type="checkbox"
                                checked={selectedPaymentBillIds.includes(getPaymentBillId(item))}
                                onChange={() => {
                                  const billId = getPaymentBillId(item);
                                  const nextIds = selectedPaymentBillIds.includes(billId)
                                    ? selectedPaymentBillIds.filter((id) => id !== billId)
                                    : [...selectedPaymentBillIds, billId];
                                  const selectedDue = paymentPendingBills
                                    .filter((bill) => nextIds.includes(getPaymentBillId(bill)))
                                    .reduce((sum, bill) => sum + getDue(bill), 0);

                                  setSelectedPaymentBillIds(nextIds);
                                  setPaymentForm((prev) => ({
                                    ...prev,
                                    amount: String(selectedDue),
                                    applyAdvance: false,
                                  }));
                                }}
                              />
                            </td>
                            <td>
                              <strong>
                                {isCompanyPayment
                                  ? item.invoiceNo || item.purchaseId
                                  : item.saleId || item.invoiceNumber || item.billNumber}
                              </strong>
                            </td>
                            <td>{formatCurrency(getTotal(item))}</td>
                            <td className="text-danger">{formatCurrency(getDue(item))}</td>
                            <td className="text-success font-weight-bold">
                              {item.allocated > 0 ? `+${formatCurrency(item.allocated)}` : "₹0"}
                            </td>
                            {isCompanyPayment && (
                              <td className="advance-allocation-value">
                                {item.advanceAllocated > 0
                                  ? `+${formatCurrency(item.advanceAllocated)}`
                                  : "₹0"}
                              </td>
                            )}
                            <td>
                              <span className={`bill-status ${item.newStatus.toLowerCase()}`}>
                                {item.newStatus}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="payment-modal-footer">
                <button
                  className="payment-cancel-btn"
                  type="button"
                  onClick={closePayment}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  className="payment-save-btn"
                  type="button"
                  onClick={handlePayment}
                  disabled={saving}
                >
                  {saving ? (
                    <>
                      <span className="spinner-border spinner-border-sm"></span>
                      Processing...
                    </>
                  ) : (
                    <>
                      <i className="bi bi-check2-circle"></i>
                      {isCompanyPayment ? "Record Payment (Enter)" : "Clear Payment (Enter)"}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}