/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { toast } from "react-toastify";
import { apiFetch } from "../api/apiClient";
import { subscribeSales } from "../services/saleService";

import "../CSS/Dashboard.css";
import "../CSS/ExpiryReturn.css";

import Header from "../Components/Header";
import Sidebar from "../Components/Sidebar";

const ExpiryReturn = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [activeTab, setActiveTab] = useState(location.state?.tab || "sales");

  const [products, setProducts] = useState([]);
  const [salesData, setSalesData] = useState([]);
  const [expiryBills, setExpiryBills] = useState([]);
  const [expiryBillsLoading, setExpiryBillsLoading] = useState(true);
  const [expiryView, setExpiryView] = useState("Products");
  const [activeExpiryBillIndex, setActiveExpiryBillIndex] = useState(0);
  const [selectedExpiryBill, setSelectedExpiryBill] = useState(null);
  const [showExpiryBillModal, setShowExpiryBillModal] = useState(false);
  const expiryBillRowRefs = useRef([]);
  const expiryBillSearchRef = useRef(null);
  const expiryBillModalCloseRef = useRef(null);

  const [salesReturnList, setSalesReturnList] = useState([]);
  const [salesReturnLoading, setSalesReturnLoading] = useState(true);

  const [loading, setLoading] = useState(true);
  const [salesLoading, setSalesLoading] = useState(true);

  const [searchTerm, setSearchTerm] = useState(
    location.state?.search || location.state?.billNumber || ""
  );

  useEffect(() => {
    if (location.state?.tab) {
      setActiveTab(location.state.tab);
    }
    if (location.state?.search || location.state?.billNumber) {
      setSearchTerm(location.state.search || location.state.billNumber);
    }
  }, [location.state]);
  const [expiryFilter, setExpiryFilter] = useState("All");
  const [salesStatusFilter, setSalesStatusFilter] = useState("All");

  const [selectedProduct, setSelectedProduct] = useState(null);
  const [showActionModal, setShowActionModal] = useState(false);
  const [selectedAction, setSelectedAction] = useState("");
  const [saving, setSaving] = useState(false);

  const [selectedSale, setSelectedSale] = useState(null);
  const [showSalesReturnModal, setShowSalesReturnModal] = useState(false);
  const [returnQty, setReturnQty] = useState("");
  const [returnReason, setReturnReason] = useState("");
  const [returnSaving, setReturnSaving] = useState(false);

  const [selectedSaleForView, setSelectedSaleForView] = useState(null);
  const [showViewReturnModal, setShowViewReturnModal] = useState(false);

  const [selectedSaleForProcess, setSelectedSaleForProcess] = useState(null);
  const [showProcessReturnModal, setShowProcessReturnModal] = useState(false);
  const [processReturnReason, setProcessReturnReason] = useState("");
  const [isProcessingReturn, setIsProcessingReturn] = useState(false);

  // =========================================================
  // LOAD EXPIRY STOCK
  // =========================================================

  const loadExpiryStock = useCallback(async () => {
    setLoading(true);

    try {
      const response = await apiFetch("/stock/expiry");

      if (!response.ok) {
        throw new Error("Unable to load expiry stock");
      }

      const data = await response.json();

      setProducts(
        Array.isArray(data)
          ? data
          : data.products || data.stock || []
      );
    } catch (error) {
      console.error("Expiry stock error:", error);
      toast.error("Unable to load expiry stock");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadExpiryStock();
  }, [loadExpiryStock]);

  const loadExpiryBills = useCallback(async () => {
    setExpiryBillsLoading(true);
    try {
      const response = await apiFetch("/expiry-return");
      if (!response.ok) {
        throw new Error("Unable to load expiry bills");
      }
      const data = await response.json();
      setExpiryBills(Array.isArray(data) ? data : data.bills || []);
    } catch (error) {
      console.error("Expiry bills error:", error);
      setExpiryBills([]);
      toast.error("Unable to load expiry bills");
    } finally {
      setExpiryBillsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadExpiryBills();
  }, [loadExpiryBills]);

  // =========================================================
  // LOAD SALES
  // Existing project uses Firestore subscribeSales.
  // =========================================================

  useEffect(() => {
    let unsubscribe;

    try {
      unsubscribe = subscribeSales((data) => {
        setSalesData(Array.isArray(data) ? data : []);
        setSalesLoading(false);
      });
    } catch (error) {
      console.error("Sales loading error:", error);
    }

    return () => {
      if (typeof unsubscribe === "function") {
        unsubscribe();
      }
    };
  }, []);

  // Load ONLY saved sales returns
  const loadSalesReturns = useCallback(async () => {
    setSalesReturnLoading(true);

    try {
      const response = await apiFetch("/sales/returns");

      if (!response.ok) {
        throw new Error("Unable to load sales returns");
      }

      const data = await response.json();

      setSalesReturnList(
        Array.isArray(data)
          ? data
          : data.returns ||
          data.salesReturns ||
          []
      );
    } catch (error) {
      console.error(
        "Sales return loading error:",
        error
      );

      setSalesReturnList([]);
    } finally {
      setSalesReturnLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSalesReturns();
  }, [loadSalesReturns]);

  // =========================================================
  // DATE HELPERS
  // =========================================================

  const parseDate = (value) => {
    if (!value || value === "—" || value === "-") {
      return null;
    }

    const str = String(value).trim();

    const mmyyMatch = str.match(/^(0[1-9]|1[0-2])[/-](\d{2}|\d{4})$/);

    if (mmyyMatch) {
      const month = parseInt(mmyyMatch[1], 10);
      let year = parseInt(mmyyMatch[2], 10);

      if (year < 100) {
        year += 2000;
      }

      const lastDay = new Date(year, month, 0).getDate();

      return new Date(year, month - 1, lastDay);
    }

    const ddmmyyyyMatch = str.match(
      /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/
    );

    if (ddmmyyyyMatch) {
      const day = parseInt(ddmmyyyyMatch[1], 10);
      const month = parseInt(ddmmyyyyMatch[2], 10);
      const year = parseInt(ddmmyyyyMatch[3], 10);

      return new Date(year, month - 1, day);
    }

    const yyyymmddMatch = str.match(
      /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/
    );

    if (yyyymmddMatch) {
      const year = parseInt(yyyymmddMatch[1], 10);
      const month = parseInt(yyyymmddMatch[2], 10);
      const day = parseInt(yyyymmddMatch[3], 10);

      return new Date(year, month - 1, day);
    }

    if (
      typeof value === "object" &&
      typeof value?.toDate === "function"
    ) {
      const firebaseDate = value.toDate();

      if (!Number.isNaN(firebaseDate.getTime())) {
        return firebaseDate;
      }
    }

    const date = new Date(str);

    if (
      !Number.isNaN(date.getTime()) &&
      date.getFullYear() > 2005
    ) {
      return date;
    }

    return null;
  };

  const formatDate = (value) => {
    const date = parseDate(value);

    if (!date) {
      return value || "—";
    }

    return date.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  // =========================================================
  // EXPIRY INFO
  // =========================================================

  const getExpiryInfo = useCallback((product) => {
    const expiryDateStr =
      product.expiryDate ||
      product.expiry ||
      product.batchExpiry ||
      null;

    const expiry = parseDate(expiryDateStr);

    if (!expiry) {
      return null;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    expiry.setHours(0, 0, 0, 0);

    const days = Math.ceil(
      (expiry.getTime() - today.getTime()) / 86400000
    );

    if (days <= 0) {
      return {
        days,
        status: "Expired",
        className: "expired",
      };
    }

    if (days <= 30) {
      return {
        days,
        status: "Expire in 30 days",
        className: "critical",
      };
    }

    if (days <= 60) {
      return {
        days,
        status: "Expire in 60 days",
        className: "near-expiry",
      };
    }

    return null;
  }, []);

  // =========================================================
  // EXPIRY TABLE FILTER
  // =========================================================

  const filteredProducts = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();

    return products.filter((product) => {
      const quantity = Number(
        product.quantity ??
        product.qty ??
        product.stockQuantity ??
        product.currentStock ??
        product.stock ??
        0
      );

      if (!Number.isFinite(quantity) || quantity <= 0) {
        return false;
      }

      const expiryInfo = getExpiryInfo(product);

      if (!expiryInfo) {
        return false;
      }

      const productName =
        product.productName ||
        product.name ||
        "Unknown Product";

      const batch =
        product.batchNumber ||
        product.batch ||
        product.batchNo ||
        "—";

      const matchesSearch =
        !keyword ||
        String(productName)
          .toLowerCase()
          .includes(keyword) ||
        String(batch)
          .toLowerCase()
          .includes(keyword);

      let matchesExpiry = true;

      if (expiryFilter === "Expired") {
        matchesExpiry = expiryInfo.days <= 0;
      } else if (expiryFilter === "30") {
        matchesExpiry =
          expiryInfo.days > 0 &&
          expiryInfo.days <= 30;
      } else if (expiryFilter === "60") {
        matchesExpiry =
          expiryInfo.days > 30 &&
          expiryInfo.days <= 60;
      }

      return (
        matchesSearch &&
        matchesExpiry
      );
    });
  }, [
    products,
    searchTerm,
    expiryFilter,
    getExpiryInfo,
  ]);

  const filteredExpiryBills = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();
    const grouped = new Map();

    expiryBills.forEach((item) => {
      const invoiceNumber =
        item.invoiceNumber ||
        item.billNumber ||
        item.returnId ||
        "—";
      const existing = grouped.get(invoiceNumber) || {
        invoiceNumber,
        companyName: item.companyName || "—",
        returnDate: item.returnDate || item.actionDate || item.createdAt || "",
        items: [],
      };
      existing.items.push(item);
      grouped.set(invoiceNumber, existing);
    });

    return Array.from(grouped.values())
      .map((bill) => ({
        ...bill,
        quantity: bill.items.reduce(
          (sum, item) => sum + Number(item.qty || 0),
          0
        ),
        amount: bill.items.reduce(
          (sum, item) =>
            sum +
            Number(
              item.amount ||
              Number(item.qty || 0) *
              Number(item.rate || item.mrp || 0)
            ),
          0
        ),
      }))
      .filter((bill) => {
        if (!keyword) return true;
        return [
          bill.invoiceNumber,
          bill.companyName,
          bill.returnDate,
          ...bill.items.map((item) => item.productName),
          ...bill.items.map((item) => item.batch),
        ].some((value) =>
          String(value || "").toLowerCase().includes(keyword)
        );
      });
  }, [expiryBills, searchTerm]);

  useEffect(() => {
    if (activeTab !== "expiry" || expiryView !== "Bills") return;

    setActiveExpiryBillIndex(0);
    if (expiryBillsLoading || !filteredExpiryBills.length) return;

    if (document.activeElement !== expiryBillSearchRef.current) {
      window.requestAnimationFrame(() => expiryBillRowRefs.current[0]?.focus());
    }
  }, [activeTab, expiryView, expiryBillsLoading, filteredExpiryBills.length]);

  const openExpiryBill = (bill) => {
    if (!bill) return;
    setSelectedExpiryBill(bill);
    setShowExpiryBillModal(true);
  };

  const closeExpiryBillModal = useCallback(() => {
    setShowExpiryBillModal(false);
    setSelectedExpiryBill(null);
    window.requestAnimationFrame(() => {
      expiryBillRowRefs.current[activeExpiryBillIndex]?.focus();
    });
  }, [activeExpiryBillIndex]);

  useEffect(() => {
    if (!showExpiryBillModal) return undefined;

    expiryBillModalCloseRef.current?.focus();
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeExpiryBillModal();
      }
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [showExpiryBillModal, closeExpiryBillModal]);

  const moveExpiryBillSelection = (event, currentIndex) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return false;
    event.preventDefault();

    const direction = event.key === "ArrowDown" ? 1 : -1;
    const nextIndex = Math.max(
      0,
      Math.min(currentIndex + direction, filteredExpiryBills.length - 1),
    );
    setActiveExpiryBillIndex(nextIndex);
    expiryBillRowRefs.current[nextIndex]?.focus();
    return true;
  };

  const handleExpiryBillRowKeyDown = (event, index) => {
    if (moveExpiryBillSelection(event, index)) return;
    if (event.key === "Enter") {
      event.preventDefault();
      openExpiryBill(filteredExpiryBills[index]);
    }
  };

  const handleExpiryBillSearchKeyDown = (event) => {
    if (!filteredExpiryBills.length) return;
    if (moveExpiryBillSelection(event, activeExpiryBillIndex)) return;
    if (event.key === "Enter") {
      event.preventDefault();
      openExpiryBill(filteredExpiryBills[activeExpiryBillIndex]);
    }
  };

  // =========================================================
  // SALES NORMALIZATION
  // =========================================================

  const getSaleId = (sale) =>
    sale.saleId ||
    sale.docId ||
    sale.id ||
    sale._id ||
    "—";

  const getBillNumber = (sale) =>
    sale.billnumber ||
    sale.billNumber ||
    sale.invoiceNumber ||
    sale.invoiceNo ||
    sale.saleId ||
    sale.docId ||
    "—";

  const getCustomerName = (sale) =>
    sale.customerName ||
    sale.customer ||
    "Walk-in Customer";

  const getCustomerPhone = (sale) =>
    sale.customerPhone ||
    sale.phone ||
    sale.mobile ||
    "—";

  const getSaleDate = (sale) => {
    const raw =
      sale.returnDate ||
      sale.billingDate ||
      sale.date ||
      sale.saleDate ||
      sale.invoiceDate ||
      sale.createdAt ||
      null;
    return formatDate(raw);
  };

  const getSaleItems = (sale) => {
    if (Array.isArray(sale.items) && sale.items.length > 0) {
      return sale.items;
    }

    if (Array.isArray(sale.saleItems) && sale.saleItems.length > 0) {
      return sale.saleItems;
    }

    return [];
  };

  const getSaleQuantity = (sale) => {
    const items = getSaleItems(sale);
    const itemsQty = items.reduce(
      (sum, item) => sum + Number(item.qty || 0),
      0
    );
    return Number(
      sale.totalQty ??
      sale.quantity ??
      sale.qty ??
      (itemsQty > 0 ? itemsQty : 0) ??
      0
    );
  };

  const getReturnQuantity = (sale) => {
    const items = getSaleItems(sale);
    const itemsQty = items.reduce(
      (sum, item) => sum + Number(item.qty || 0),
      0
    );
    return Number(
      sale.returnQuantity ??
      sale.returnQty ??
      sale.totalReturnedQty ??
      sale.totalQty ??
      sale.quantity ??
      sale.qty ??
      (itemsQty > 0 ? itemsQty : 0) ??
      0
    );
  };

  const getReturnedAmount = (sale) => {
    const items = getSaleItems(sale);
    const itemsAmount = items.reduce(
      (sum, item) =>
        sum +
        Number(
          item.amount ||
          Number(item.qty || 0) *
          Number(item.price || item.rate || item.mrp || 0)
        ),
      0
    );
    return Number(
      sale.returnAmount ??
      sale.totalReturnAmount ??
      sale.netAmount ??
      sale.subTotal ??
      sale.grandTotal ??
      (itemsAmount > 0 ? itemsAmount : 0) ??
      0
    );
  };

  const filteredSales = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();

    return salesReturnList.filter((item) => {
      const billNumber =
        item.billNumber ||
        item.billnumber ||
        item.invoiceNumber ||
        item.saleId ||
        item.returnId ||
        "";

      const customerName =
        item.customerName ||
        item.customer ||
        "";

      const customerPhone =
        item.customerPhone ||
        item.phone ||
        item.mobile ||
        "";

      const productName =
        item.productName ||
        item.product ||
        item.name ||
        "";

      return (
        !keyword ||
        String(billNumber)
          .toLowerCase()
          .includes(keyword) ||
        String(customerName)
          .toLowerCase()
          .includes(keyword) ||
        String(customerPhone)
          .toLowerCase()
          .includes(keyword) ||
        String(productName)
          .toLowerCase()
          .includes(keyword)
      );
    });
  }, [
    salesReturnList,
    searchTerm,
  ]);

  // =========================================================
  // SUMMARY
  // =========================================================

  const summary = useMemo(() => {
    let expiredCount = 0;
    let upcomingCount = 0;
    let expiryAmount = 0;

    products.forEach((product) => {
      const info = getExpiryInfo(product);

      if (!info) {
        return;
      }

      const quantity = Number(
        product.quantity ??
        product.qty ??
        product.stockQuantity ??
        product.currentStock ??
        1
      );

      const mrp = Number(
        product.mrp ??
        product.rate ??
        0
      );

      expiryAmount += quantity * mrp;

      if (info.days <= 0) {
        expiredCount++;
      } else {
        upcomingCount++;
      }
    });

    const saleReturnQty = salesData.reduce(
      (sum, sale) =>
        sum + getReturnQuantity(sale),
      0
    );

    return {
      expiredCount,
      upcomingCount,
      expiryAmount,
      saleReturnQty,
    };
  }, [products, salesData, getExpiryInfo]);

  // =========================================================
  // EXPIRY ACTION
  // =========================================================

  const openActionModal = (product) => {
    setSelectedProduct(product);
    setSelectedAction(
      product.actionStatus || "Returned"
    );
    setShowActionModal(true);
  };

  const closeActionModal = () => {
    if (saving) {
      return;
    }

    setShowActionModal(false);
    setSelectedProduct(null);
  };

  const saveActionStatus = async () => {
    if (!selectedProduct) {
      return;
    }

    if (!selectedAction) {
      toast.warning(
        "Please choose an action option"
      );
      return;
    }

    setSaving(true);

    try {
      const targetId =
        selectedProduct.id ||
        selectedProduct._id ||
        selectedProduct.stockId;

      if (!targetId) {
        throw new Error(
          "Unable to identify the stock item"
        );
      }

      const itemQty = Number(
        selectedProduct.quantity ??
        selectedProduct.qty ??
        selectedProduct.stockQuantity ??
        selectedProduct.currentStock ??
        1
      );
      const itemMrp = Number(selectedProduct.mrp ?? selectedProduct.rate ?? 0);
      const itemRate = Number(selectedProduct.rate ?? selectedProduct.mrp ?? 0);

      const payload = {
        targetId,
        id: selectedProduct._id || selectedProduct.id,
        stockId: selectedProduct.stockId || selectedProduct._id,
        itemCode: selectedProduct.itemCode || "",
        productName:
          selectedProduct.productName ||
          selectedProduct.name ||
          "Unknown Product",
        batch:
          selectedProduct.batchNumber ||
          selectedProduct.batch ||
          selectedProduct.batchNo ||
          "—",
        expiryDate:
          selectedProduct.expiryDate ||
          selectedProduct.expiry ||
          selectedProduct.batchExpiry ||
          "",
        qty: itemQty,
        mrp: itemMrp,
        rate: itemRate,
        amount: Number(selectedProduct.amount || itemQty * itemMrp),
        actionStatus: selectedAction,
      };

      const res = await apiFetch(
        `/stock/${targetId}/action`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        }
      );

      if (!res.ok) {
        const err = await res
          .json()
          .catch(() => ({}));

        throw new Error(
          err.message ||
          "Failed to update action status"
        );
      }

      toast.success(
        `Action updated to "${selectedAction}" and removed from active stock`
      );

      closeActionModal();
      await loadExpiryStock();
    } catch (error) {
      console.error(
        "Save action error:",
        error
      );

      toast.error(
        error.message ||
        "Unable to save action status"
      );
    } finally {
      setSaving(false);
    }
  };

  // =========================================================
  // VIEW AND PROCESS SALES RETURN
  // =========================================================

  const openViewReturnModal = (sale) => {
    setSelectedSaleForView(sale);
    setShowViewReturnModal(true);
  };

  const closeViewReturnModal = () => {
    setShowViewReturnModal(false);
    setSelectedSaleForView(null);
  };

  const openProcessReturnModal = (sale) => {
    setSelectedSaleForProcess(sale);
    setProcessReturnReason(sale.returnReason || "");
    setShowProcessReturnModal(true);
  };

  const closeProcessReturnModal = () => {
    if (isProcessingReturn) return;
    setShowProcessReturnModal(false);
    setSelectedSaleForProcess(null);
    setProcessReturnReason("");
  };

  const confirmProcessReturn = async () => {
    if (!selectedSaleForProcess) return;

    setIsProcessingReturn(true);
    try {
      const targetId =
        selectedSaleForProcess._id ||
        selectedSaleForProcess.id ||
        selectedSaleForProcess.returnId ||
        selectedSaleForProcess.billNumber;

      const res = await apiFetch(`/sales/returns/${targetId}/process`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          returnReason: processReturnReason,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || "Failed to process sales return");
      }

      toast.success("Sales return processed successfully! Products have been restocked.");
      closeProcessReturnModal();
      await loadSalesReturns();
      await loadExpiryStock();
    } catch (error) {
      console.error("Error processing sales return:", error);
      toast.error(error.message || "Unable to process sales return");
    } finally {
      setIsProcessingReturn(false);
    }
  };

  // =========================================================
  // SALES RETURN MODAL
  // =========================================================

  const openSalesReturnModal = (sale) => {
    setSelectedSale(sale);

    const availableQty = Math.max(
      0,
      getSaleQuantity(sale) -
      getReturnQuantity(sale)
    );

    setReturnQty(
      availableQty > 0
        ? String(availableQty)
        : ""
    );

    setReturnReason("");
    setShowSalesReturnModal(true);
  };

  const closeSalesReturnModal = () => {
    if (returnSaving) {
      return;
    }

    setShowSalesReturnModal(false);
    setSelectedSale(null);
    setReturnQty("");
    setReturnReason("");
  };

  const saveSalesReturn = async () => {
    if (!selectedSale) {
      return;
    }

    const quantity = Number(returnQty);

    if (!quantity || quantity <= 0) {
      toast.warning(
        "Enter a valid return quantity"
      );
      return;
    }

    const soldQty = getSaleQuantity(
      selectedSale
    );

    const alreadyReturned =
      getReturnQuantity(selectedSale);

    const availableQty = Math.max(
      0,
      soldQty - alreadyReturned
    );

    if (quantity > availableQty) {
      toast.warning(
        `Return quantity cannot exceed ${availableQty}`
      );
      return;
    }

    if (!returnReason.trim()) {
      toast.warning(
        "Please select a return reason"
      );
      return;
    }

    setReturnSaving(true);

    try {
      const saleItems = getSaleItems(selectedSale);
      const returnItems =
        saleItems.length > 0
          ? saleItems.map((item) => ({
            ...item,
            qty: Math.min(quantity, Number(item.qty || quantity)),
            reason: returnReason,
          }))
          : [
            {
              productName: selectedSale.productName || "Returned Item",
              qty: quantity,
              mrp:
                Number(
                  selectedSale.netAmount ||
                  selectedSale.totalAmount ||
                  0
                ) / (quantity || 1),
              price:
                Number(
                  selectedSale.netAmount ||
                  selectedSale.totalAmount ||
                  0
                ) / (quantity || 1),
              amount: Number(
                selectedSale.netAmount ||
                selectedSale.totalAmount ||
                0
              ),
              reason: returnReason,
            },
          ];

      const res = await apiFetch("/sales/returns", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          saleId: getSaleId(selectedSale),
          billNumber: getBillNumber(selectedSale),
          customerName: getCustomerName(selectedSale),
          customerPhone: getCustomerPhone(selectedSale),
          billingDate: getSaleDate(selectedSale),
          items: returnItems,
          totalQty: quantity,
          subTotal: returnItems.reduce(
            (acc, curr) =>
              acc +
              Number(curr.price || curr.mrp || 0) *
              Number(curr.qty || 1),
            0
          ),
          netAmount: returnItems.reduce(
            (acc, curr) =>
              acc +
              Number(
                curr.amount ||
                Number(curr.price || curr.mrp || 0) *
                Number(curr.qty || 1)
              ),
            0
          ),
          returnReason,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || "Failed to process sales return");
      }

      toast.success("Sales return processed successfully!");
      closeSalesReturnModal();
      await loadSalesReturns();
    } catch (error) {
      console.error(
        "Sales return error:",
        error
      );

      toast.error(
        error.message ||
        "Unable to process sales return"
      );
    } finally {
      setReturnSaving(false);
    }
  };

  // =========================================================
  // HELPERS
  // =========================================================

  const formatCurrency = (value) =>
    `₹${Number(value || 0).toLocaleString(
      "en-IN",
      {
        maximumFractionDigits: 2,
      }
    )}`;

  const getExpiryBadgeClass = (info) => {
    if (!info) {
      return "upcoming";
    }

    if (info.days <= 0) {
      return "expired";
    }

    return "upcoming";
  };

  const getActionBadgeClass = (status) => {
    if (status === "Returned") {
      return "returned";
    }

    if (status === "No Stock") {
      return "no-stock";
    }

    return "pending";
  };

  return (
    <>
      <div className="dashboard">
        <Sidebar />

        <div className="dashboard-wrapper">
          <Header />

          <main className="dashboard-content return-management-page">

            {/* <section className="return-hero">
              <div className="return-hero-left">
                <div className="return-hero-icon"><i className="bi bi-cart-x"></i></div>
                <div>
                  <h2>
                    Expiry and Sales Return Management
                  </h2>

                  <p>
                    Monitor expiring stock and manage
                    customer sales returns from one place.
                  </p>
                </div>
              </div>

              <button
                type="button"
                className="return-refresh"
                onClick={() => {
                  loadExpiryStock();
                  setSearchTerm("");
                }}
                disabled={loading}
              >
                <i
                  className={`bi ${
                    loading
                      ? "bi-arrow-repeat expiry-spin"
                      : "bi-arrow-clockwise"
                  }`}
                ></i>
                Refresh
              </button>
            </section> */}

            {/* =================================================
                SUMMARY CARDS
                ================================================= */}

            <section className="return-summary-grid">

              <div className="return-summary-card expired">
                <div className="return-summary-icon">
                  <i className="bi bi-calendar-x-fill"></i>
                </div>

                <div>
                  <span>Expired Products</span>
                  <strong>
                    {summary.expiredCount}
                  </strong>
                  <small>
                    Immediate attention required
                  </small>
                </div>
              </div>

              <div className="return-summary-card upcoming">
                <div className="return-summary-icon">
                  <i className="bi bi-calendar2-week-fill"></i>
                </div>

                <div>
                  <span>Upcoming Products</span>
                  <strong>
                    {summary.upcomingCount}
                  </strong>
                  <small>
                    Expiring within 60 days
                  </small>
                </div>
              </div>

              <div className="return-summary-card amount">
                <div className="return-summary-icon">
                  <i className="bi bi-currency-rupee"></i>
                </div>

                <div>
                  <span>Expiry Amount</span>
                  <strong>
                    {formatCurrency(
                      summary.expiryAmount
                    )}
                  </strong>
                  <small>
                    Current expiry stock value
                  </small>
                </div>
              </div>

              <div className="return-summary-card sales">
                <div className="return-summary-icon">
                  <i className="bi bi-box-arrow-left"></i>
                </div>

                <div>
                  <span>Sale Return</span>
                  <strong>
                    {summary.saleReturnQty}
                  </strong>
                  <small>
                    Returned quantity
                  </small>
                </div>
              </div>

            </section>

            {/* =================================================
                TABS
                ================================================= */}

            <section className="return-tabs-card">

              <div className="return-tabs">

                <button
                  type="button"
                  className={`return-tab ${activeTab === "sales"
                      ? "active"
                      : ""
                    }`}
                  onClick={() => {
                    setActiveTab("sales");
                    setSearchTerm("");
                  }}
                >
                  <i className="bi bi-receipt"></i>
                  Original Return
                </button>

                <button
                  type="button"
                  className={`return-tab ${activeTab === "expiry"
                      ? "active"
                      : ""
                    }`}
                  onClick={() => {
                    setActiveTab("expiry");
                    setSearchTerm("");
                  }}
                >
                  <i className="bi bi-calendar-x"></i>
                  Expiry Return
                </button>

              </div>

            </section>

            {/* =================================================
                SALES RETURN
                ================================================= */}

            {activeTab === "sales" && (
              <section className="return-content-card">

                <div className="return-content-header">
                  <div>
                    <h4>
                      Sales Return Register
                    </h4>

                    <p>
                      Review sales invoices and
                      identify return eligibility.
                    </p>
                  </div>

                  <div className="justify between flex gap-3">
                    <button type="button" className="btn btn-primary" onClick={() => navigate("/dashboard/sales-return")}>Add Return</button>
                    <span className="return-badge pending">
                      <i className="bi bi-receipt"></i>
                      {filteredSales.length} Bills
                    </span>
                  </div>
                </div>

                <div className="return-toolbar">

                  <div className="return-search">
                    <i className="bi bi-search"></i>

                    <input
                      type="text"
                      placeholder="Search bill, customer or phone..."
                      value={searchTerm}
                      onChange={(e) =>
                        setSearchTerm(
                          e.target.value
                        )
                      }
                    />

                    {searchTerm && (
                      <button
                        type="button"
                        onClick={() =>
                          setSearchTerm("")
                        }
                      >
                        <i className="bi bi-x-circle-fill"></i>
                      </button>
                    )}
                  </div>

                  <select
                    className="return-select"
                    value={salesStatusFilter}
                    onChange={(e) =>
                      setSalesStatusFilter(
                        e.target.value
                      )
                    }
                  >
                    <option value="All">
                      All Status
                    </option>

                    <option value="Eligible">
                      Eligible
                    </option>

                    <option value="Returned">
                      Returned
                    </option>
                  </select>

                </div>

                <div className="return-table-wrap">
                  <table className="return-table">
                    <thead>
                      <tr>
                        <th>Sl No.</th>
                        <th>Bill Number</th>
                        <th>Customer Name</th>
                        <th>Phone</th>
                        <th>Return Qty</th>
                        <th>Return Amount</th>
                        <th>Date</th>
                        <th>Action</th>
                      </tr>
                    </thead>

                    <tbody>
                      {salesLoading || salesReturnLoading ? (
                        <tr>
                          <td colSpan="7" className="return-empty">
                            <div className="spinner-border spinner-border-sm text-success"></div>
                            <span>Loading sales...</span>
                          </td>
                        </tr>
                      ) : filteredSales.length > 0 ? (
                        filteredSales.map((sale, index) => {
                          const returnedQty = getReturnQuantity(sale);
                          const returnedAmount = getReturnedAmount(sale);
                          // const status = getSaleStatus(sale);

                          // const availableQty = Math.max(
                          //   0,
                          //   getSaleQuantity(sale) - returnedQty
                          // );

                          return (
                            <tr
                              key={
                                getSaleId(sale) || index
                              }
                            >
                              <td>{index + 1}</td>

                              <td>
                                <strong>{getBillNumber(sale)}</strong>
                              </td>

                              <td>
                                <div>
                                  <strong>{getCustomerName(sale)}</strong>
                                </div>
                              </td>

                              <td>
                                <div>
                                  <small>{getCustomerPhone(sale)}</small>
                                </div>
                              </td>

                              <td>
                                <strong>{returnedQty}</strong>
                              </td>

                              <td>
                                <strong>{formatCurrency(returnedAmount)}</strong>
                              </td>

                              <td>
                                <strong>{getSaleDate(sale)}</strong>
                              </td>

                              <td>
                                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                                  <button
                                    type="button"
                                    className="return-action-btn"
                                    title="View Returned Items"
                                    onClick={() => openViewReturnModal(sale)}
                                    style={{
                                      padding: "6px 10px",
                                      background: "#eef8f0",
                                      color: "#1b5e20",
                                      border: "1px solid #c8e6c9"
                                    }}
                                  >
                                    <i className="bi bi-eye"></i>
                                  </button>

                                  {sale.status === "Processed" ? (
                                    <span
                                      className="return-badge returned"
                                      title={sale.processedAt ? `Restocked on ${formatDate(sale.processedAt)}` : "Restocked"}
                                    >
                                      <i className="bi bi-check-circle-fill"></i> Restocked
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      className="return-action-btn"
                                      title="Process Return & Restock Items"
                                      onClick={() => openProcessReturnModal(sale)}
                                    >
                                      <i className="bi bi-arrow-return-left"></i>
                                      Process Return
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td
                            colSpan="8"
                            className="return-empty"
                          >
                            <i className="bi bi-receipt-cutoff"></i>

                            <strong>
                              No sales return records found
                            </strong>

                            <span>
                              Sales return records will appear here
                              when available.
                            </span>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* =================================================
                EXPIRY RETURN
                ================================================= */}

            {activeTab === "expiry" && (
              <section className="return-content-card">

                <div className="return-content-header">

                  <div>
                    <h4>Expiry Return Register</h4>
                    <p>Expired and near-expiry stock requiring action.</p>
                  </div>

                  <div className="justify between flex gap-3">
                    <button type="button" className="btn btn-primary" onClick={() => navigate("/dashboard/expiry")}>Add Expiry</button>

                    <span className="return-badge expired">
                      <i className="bi bi-exclamation-triangle-fill"></i>
                      {expiryView === "Bills"
                        ? `${filteredExpiryBills.length} Bills`
                        : `${filteredProducts.length} Items`}
                    </span>
                  </div>
                </div>

                <div className="return-toolbar">

                  <div className="return-search">
                    <i className="bi bi-search"></i>

                    <input
                      ref={expiryBillSearchRef}
                      type="text"
                      placeholder={
                        expiryView === "Bills"
                          ? "Search bill, company or product..."
                          : "Search product or batch..."
                      }
                      value={searchTerm}
                      onChange={(e) => {
                        setSearchTerm(e.target.value);
                        if (expiryView === "Bills") setActiveExpiryBillIndex(0);
                      }}
                      onKeyDown={expiryView === "Bills" ? handleExpiryBillSearchKeyDown : undefined}
                    />

                    {searchTerm && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchTerm("");
                          if (expiryView === "Bills") setActiveExpiryBillIndex(0);
                        }}
                      >
                        <i className="bi bi-x-circle-fill"></i>
                      </button>
                    )}
                  </div>

                  {expiryView === "Products" && (
                    <select
                      className="return-select"
                      value={expiryFilter}
                      onChange={(e) =>
                        setExpiryFilter(
                          e.target.value
                        )
                      }
                    >
                      <option value="All">
                        All Expiry Windows
                      </option>
                      <option value="Expired">
                        Expired Only
                      </option>
                      <option value="30">
                        Expire in 30 Days
                      </option>
                      <option value="60">
                        Expire in 60 Days
                      </option>
                    </select>
                  )}

                  <select
                    className="return-select"
                    value={expiryView}
                    onChange={(e) => {
                      setExpiryView(e.target.value);
                      setSearchTerm("");
                      setActiveExpiryBillIndex(0);
                    }}
                  >
                    <option value="Bills">
                      Expired Bills
                    </option>
                    <option value="Products">
                      Expired Products
                    </option>
                  </select>

                </div>

                <div className="return-table-wrap">
                  {expiryView === "Bills" ? (
                    <table className="return-table" aria-label="Expired return bills">
                      <thead>
                        <tr>
                          <th>Sl No.</th>
                          <th>Bill Number</th>
                          <th>Company Name</th>
                          <th>Bill Date</th>
                          <th>Items</th>
                          <th>Return Qty</th>
                          <th>Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {expiryBillsLoading ? (
                          <tr>
                            <td colSpan="7" className="return-empty">
                              <div className="spinner-border spinner-border-sm text-success"></div>
                              <span>Loading expiry bills...</span>
                            </td>
                          </tr>
                        ) : filteredExpiryBills.length > 0 ? (
                          filteredExpiryBills.map((bill, index) => (
                            <tr
                              key={bill.invoiceNumber}
                              ref={(element) => {
                                expiryBillRowRefs.current[index] = element;
                              }}
                              className={index === activeExpiryBillIndex ? "is-keyboard-active" : ""}
                              tabIndex={index === activeExpiryBillIndex ? 0 : -1}
                              aria-selected={index === activeExpiryBillIndex}
                              onFocus={() => setActiveExpiryBillIndex(index)}
                              onClick={() => expiryBillRowRefs.current[index]?.focus()}
                              onKeyDown={(event) => handleExpiryBillRowKeyDown(event, index)}
                            >
                              <td>{index + 1}</td>
                              <td><strong>{bill.invoiceNumber}</strong></td>
                              <td>{bill.companyName}</td>
                              <td>{formatDate(bill.returnDate)}</td>
                              <td>{bill.items.length}</td>
                              <td>{bill.quantity}</td>
                              <td><strong>{formatCurrency(bill.amount)}</strong></td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan="7" className="return-empty">
                              <i className="bi bi-receipt"></i>
                              <strong>No expiry bills found</strong>
                              <span>Try changing the search text.</span>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  ) : (
                    <table className="return-table">
                      <thead>
                        <tr>
                          <th>Sl No.</th>
                          <th>Product Name</th>
                          <th>Batch</th>
                          <th>Expiry Date</th>
                          <th>Qty</th>
                          <th>MRP</th>
                          <th>Amount</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {loading ? (
                          <tr>
                            <td colSpan="8" className="return-empty">
                              <div className="spinner-border spinner-border-sm text-success"></div>
                              <span>Loading expiry stock...</span>
                            </td>
                          </tr>
                        ) : filteredProducts.length > 0 ? (
                          filteredProducts.map((product, index) => {
                            const expiryInfo = getExpiryInfo(product);
                            const productName = product.productName || product.name || "Unknown Product";
                            const batch = product.batchNumber || product.batch || product.batchNo || "—";
                            const expiryDate = product.expiryDate || product.expiry || product.batchExpiry || "—";
                            const quantity = Number(
                              product.quantity ?? product.qty ?? product.stockQuantity ?? product.currentStock ?? 1
                            );
                            const mrp = Number(product.mrp ?? product.rate ?? 0);
                            return (
                              <tr key={product.id || product._id || product.stockId || `${productName}-${batch}-${index}`}>
                                <td>{index + 1}</td>
                                <td>
                                  <div className="return-product">
                                    <div className="return-product-icon">
                                      <i className="bi bi-capsule"></i>
                                    </div>
                                    <div>
                                      <strong>{productName}</strong>
                                      {product.itemCode && <small>{product.itemCode}</small>}
                                    </div>
                                  </div>
                                </td>
                                <td><strong>{batch}</strong></td>
                                <td>
                                  <span className={`return-badge ${getExpiryBadgeClass(expiryInfo)}`}>
                                    <i className="bi bi-calendar-event"></i>
                                    {formatDate(expiryDate)}
                                  </span>
                                </td>
                                <td>{quantity}</td>
                                <td>{formatCurrency(mrp)}</td>
                                <td><strong>{formatCurrency(quantity * mrp)}</strong></td>
                                <td>
                                  <span className={`return-badge ${expiryInfo?.days <= 0 ? "expired" : "upcoming"}`}>
                                    <i className="bi bi-circle-fill"></i>
                                    {expiryInfo?.status}
                                  </span>
                                </td>
                              </tr>
                            );
                          })
                        ) : (
                          <tr>
                            <td colSpan="8" className="return-empty">
                              <i className="bi bi-box-seam"></i>
                              <strong>No expired or near-expiry items found</strong>
                              <span>Try changing the search or expiry filters.</span>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  )}
                </div>

              </section>
            )}

          </main>

          {/* =================================================
              EXPIRY ACTION MODAL
              ================================================= */}

          {showActionModal &&
            selectedProduct && (
              <div
                className="return-modal-overlay"
                onClick={closeActionModal}
              >
                <div
                  className="return-modal"
                  onClick={(e) =>
                    e.stopPropagation()
                  }
                >

                  <div className="return-modal-head">

                    <div>
                      <h3>
                        Expiry Stock Action
                      </h3>

                      <small>
                        Choose how this batch should
                        be handled.
                      </small>
                    </div>

                    <button
                      type="button"
                      onClick={closeActionModal}
                      disabled={saving}
                    >
                      <i className="bi bi-x-lg"></i>
                    </button>

                  </div>

                  <div className="return-modal-body">

                    <div className="return-detail-grid">

                      <div className="return-detail">
                        <small>
                          Product
                        </small>

                        <strong>
                          {selectedProduct.productName ||
                            selectedProduct.name ||
                            "Unknown"}
                        </strong>
                      </div>

                      <div className="return-detail">
                        <small>
                          Batch
                        </small>

                        <strong>
                          {selectedProduct.batchNumber ||
                            selectedProduct.batch ||
                            selectedProduct.batchNo ||
                            "—"}
                        </strong>
                      </div>

                      <div className="return-detail">
                        <small>
                          Expiry
                        </small>

                        <strong>
                          {formatDate(
                            selectedProduct.expiryDate ||
                            selectedProduct.expiry ||
                            selectedProduct.batchExpiry
                          )}
                        </strong>
                      </div>

                    </div>

                    <label className="return-form-label">
                      Action
                    </label>

                    <select
                      className="return-form-select"
                      value={selectedAction}
                      onChange={(e) =>
                        setSelectedAction(
                          e.target.value
                        )
                      }
                    >
                      <option value="">-----Select Action-----</option>
                      <option value="Returned">Returned to Vendor</option>
                      <option value="No Stock">No Stock / Written Off</option>
                      <option value="Pending">Restock</option>
                    </select>

                  </div>

                  <div className="return-modal-foot">

                    <button
                      type="button"
                      className="return-cancel"
                      onClick={closeActionModal}
                      disabled={saving}
                    >
                      Cancel
                    </button>

                    <button
                      type="button"
                      className="return-save"
                      onClick={saveActionStatus}
                      disabled={saving}
                    >
                      {saving ? (
                        <>
                          <span className="spinner-border spinner-border-sm"></span>
                          {" "}
                          Saving...
                        </>
                      ) : (
                        <>
                          <i className="bi bi-check2-circle"></i>
                          {" "}
                          Save Action
                        </>
                      )}
                    </button>

                  </div>

                </div>
              </div>
            )}

          {/* =================================================
              SALES RETURN MODAL
              ================================================= */}

          {showSalesReturnModal &&
            selectedSale && (
              <div
                className="return-modal-overlay"
                onClick={closeSalesReturnModal}
              >
                <div
                  className="return-modal"
                  onClick={(e) =>
                    e.stopPropagation()
                  }
                >

                  <div className="return-modal-head">

                    <div>
                      <h3>
                        Process Sales Return
                      </h3>

                      <small>
                        Review the invoice before
                        submitting the return.
                      </small>
                    </div>

                    <button
                      type="button"
                      onClick={closeSalesReturnModal}
                      disabled={returnSaving}
                    >
                      <i className="bi bi-x-lg"></i>
                    </button>

                  </div>

                  <div className="return-modal-body">

                    <div className="return-detail-grid">

                      <div className="return-detail">
                        <small>
                          Bill Number
                        </small>

                        <strong>
                          {getBillNumber(
                            selectedSale
                          )}
                        </strong>
                      </div>

                      <div className="return-detail">
                        <small>
                          Customer
                        </small>

                        <strong>
                          {getCustomerName(
                            selectedSale
                          )}
                        </strong>
                      </div>

                      <div className="return-detail">
                        <small>
                          Available Qty
                        </small>

                        <strong>
                          {Math.max(
                            0,
                            getSaleQuantity(
                              selectedSale
                            ) -
                            getReturnQuantity(
                              selectedSale
                            )
                          )}
                        </strong>
                      </div>

                    </div>

                    <label className="return-form-label">
                      Return Quantity
                    </label>

                    <input
                      className="return-form-input"
                      type="number"
                      min="1"
                      max={Math.max(
                        0,
                        getSaleQuantity(
                          selectedSale
                        ) -
                        getReturnQuantity(
                          selectedSale
                        )
                      )}
                      value={returnQty}
                      onChange={(e) =>
                        setReturnQty(
                          e.target.value
                        )
                      }
                    />

                    <label className="return-form-label">
                      Return Reason
                    </label>

                    <select
                      className="return-form-select"
                      value={returnReason}
                      onChange={(e) =>
                        setReturnReason(
                          e.target.value
                        )
                      }
                    >
                      <option value="">
                        Select Reason
                      </option>

                      <option value="Damaged Product">
                        Damaged Product
                      </option>

                      <option value="Wrong Product">
                        Wrong Product
                      </option>

                      <option value="Customer Request">
                        Customer Request
                      </option>

                      <option value="Quality Issue">
                        Quality Issue
                      </option>

                      <option value="Other">
                        Other
                      </option>
                    </select>

                  </div>

                  <div className="return-modal-foot">

                    <button
                      type="button"
                      className="return-cancel"
                      onClick={closeSalesReturnModal}
                      disabled={returnSaving}
                    >
                      Cancel
                    </button>

                    <button
                      type="button"
                      className="return-save"
                      onClick={saveSalesReturn}
                      disabled={returnSaving}
                    >
                      {returnSaving ? (
                        <>
                          <span className="spinner-border spinner-border-sm"></span>
                          {" "}
                          Processing...
                        </>
                      ) : (
                        <>
                          <i className="bi bi-arrow-return-left"></i>
                          {" "}
                          Process Return
                        </>
                      )}
                    </button>

                  </div>

                </div>
              </div>
            )}

          {/* =================================================
              VIEW RETURNED ITEMS MODAL
              ================================================= */}

          {showViewReturnModal && selectedSaleForView && (
            <div className="return-modal-overlay" onClick={closeViewReturnModal}>
              <div
                className="return-modal"
                style={{ width: "min(780px, 95vw)" }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="return-modal-head">
                  <div>
                    <h3>
                      <i className="bi bi-receipt" style={{ marginRight: "8px" }}></i>
                      Return Details — {getBillNumber(selectedSaleForView)}
                    </h3>
                    <small>Customer: {getCustomerName(selectedSaleForView)}</small>
                  </div>
                  <button type="button" onClick={closeViewReturnModal}>
                    <i className="bi bi-x-lg"></i>
                  </button>
                </div>

                <div className="return-modal-body" style={{ maxHeight: "70vh", overflowY: "auto" }}>
                  <div className="return-detail-grid" style={{ gridTemplateColumns: "repeat(4, 1fr)" }}>
                    <div className="return-detail">
                      <small>Bill Number</small>
                      <strong>{getBillNumber(selectedSaleForView)}</strong>
                    </div>
                    <div className="return-detail">
                      <small>Customer Name</small>
                      <strong>{getCustomerName(selectedSaleForView)}</strong>
                    </div>
                    <div className="return-detail">
                      <small>Phone</small>
                      <strong>{getCustomerPhone(selectedSaleForView)}</strong>
                    </div>
                    <div className="return-detail">
                      <small>Status</small>
                      <strong style={{ color: selectedSaleForView.status === "Processed" ? "#2e7d32" : "#f57c00" }}>
                        {selectedSaleForView.status === "Processed" ? "Restocked" : "Pending Return"}
                      </strong>
                    </div>
                  </div>

                  <h5 style={{ margin: "16px 0 8px", fontSize: "14px", fontWeight: "700", color: "#25332a" }}>
                    Returned Products List
                  </h5>

                  <div className="return-table-wrap" style={{ border: "1px solid #e2ece4", borderRadius: "10px", overflow: "hidden" }}>
                    <table className="return-table" style={{ margin: 0 }}>
                      <thead>
                        <tr>
                          <th style={{ width: "40px" }}>#</th>
                          <th>Product Name</th>
                          <th>Batch</th>
                          <th style={{ textAlign: "center" }}>Qty</th>
                          <th style={{ textAlign: "right" }}>Price</th>
                          <th style={{ textAlign: "right" }}>Amount</th>
                          <th>Reason</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Array.isArray(selectedSaleForView.items) && selectedSaleForView.items.length > 0 ? (
                          selectedSaleForView.items.map((item, idx) => (
                            <tr key={idx}>
                              <td>{idx + 1}</td>
                              <td>
                                <strong>{item.productName || item.name || "Unknown Product"}</strong>
                                {item.itemCode && <small style={{ display: "block", color: "#718078" }}>{item.itemCode}</small>}
                              </td>
                              <td>{item.batch || "—"}</td>
                              <td style={{ textAlign: "center", fontWeight: "bold" }}>{item.qty || 0}</td>
                              <td style={{ textAlign: "right" }}>₹{Number(item.price || item.rate || item.mrp || 0).toFixed(2)}</td>
                              <td style={{ textAlign: "right", fontWeight: "bold", color: "#14532d" }}>
                                ₹{Number(item.amount || (Number(item.qty || 0) * Number(item.price || item.rate || item.mrp || 0))).toFixed(2)}
                              </td>
                              <td><small>{item.reason || selectedSaleForView.returnReason || "—"}</small></td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan="7" style={{ textAlign: "center", padding: "16px", color: "#718078" }}>
                              No individual items detailed. Total Qty: {getReturnQuantity(selectedSaleForView)}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div style={{ marginTop: "16px", padding: "12px 16px", background: "#f7faf7", border: "1px solid #e7eee8", borderRadius: "12px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                      <span style={{ fontSize: "12px", color: "#718078", fontWeight: "600" }}>Total Returned Quantity: </span>
                      <strong style={{ fontSize: "14px", color: "#1b5e20" }}>{getReturnQuantity(selectedSaleForView)}</strong>
                    </div>
                    <div>
                      <span style={{ fontSize: "12px", color: "#718078", fontWeight: "600" }}>Net Return Amount: </span>
                      <strong style={{ fontSize: "16px", color: "#1b5e20" }}>{formatCurrency(getReturnedAmount(selectedSaleForView))}</strong>
                    </div>
                  </div>
                </div>

                <div className="return-modal-foot">
                  <button type="button" className="return-cancel" onClick={closeViewReturnModal}>
                    Close
                  </button>
                  {selectedSaleForView.status !== "Processed" && (
                    <button
                      type="button"
                      className="return-save"
                      onClick={() => {
                        const s = selectedSaleForView;
                        closeViewReturnModal();
                        openProcessReturnModal(s);
                      }}
                    >
                      <i className="bi bi-arrow-return-left"></i> Process & Restock
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* =================================================
              PROCESS & RESTOCK RETURN MODAL
              ================================================= */}

          {showProcessReturnModal && selectedSaleForProcess && (
            <div className="return-modal-overlay" onClick={closeProcessReturnModal}>
              <div className="return-modal" onClick={(e) => e.stopPropagation()}>
                <div className="return-modal-head">
                  <div>
                    <h3>
                      <i className="bi bi-arrow-return-left" style={{ marginRight: "8px" }}></i>
                      Process & Restock Return
                    </h3>
                    <small>Return items will be restored into inventory stock.</small>
                  </div>
                  <button type="button" onClick={closeProcessReturnModal} disabled={isProcessingReturn}>
                    <i className="bi bi-x-lg"></i>
                  </button>
                </div>

                <div className="return-modal-body">
                  <div className="return-detail-grid">
                    <div className="return-detail">
                      <small>Bill Number</small>
                      <strong>{getBillNumber(selectedSaleForProcess)}</strong>
                    </div>
                    <div className="return-detail">
                      <small>Customer</small>
                      <strong>{getCustomerName(selectedSaleForProcess)}</strong>
                    </div>
                    <div className="return-detail">
                      <small>Return Qty</small>
                      <strong style={{ color: "#1b5e20" }}>{getReturnQuantity(selectedSaleForProcess)}</strong>
                    </div>
                  </div>

                  <div style={{ margin: "12px 0 16px", padding: "12px", background: "#f7faf7", border: "1px solid #e2ece4", borderRadius: "10px" }}>
                    <small style={{ display: "block", color: "#718078", marginBottom: "4px" }}>Total Return Amount</small>
                    <strong style={{ fontSize: "16px", color: "#1b5e20" }}>{formatCurrency(getReturnedAmount(selectedSaleForProcess))}</strong>
                  </div>

                  <label className="return-form-label">
                    Confirm Return Reason / Condition
                  </label>
                  <select
                    className="return-form-select"
                    value={processReturnReason}
                    onChange={(e) => setProcessReturnReason(e.target.value)}
                  >
                    <option value="">Select Reason</option>
                    <option value="Damaged Product">Damaged Product</option>
                    <option value="Wrong Product">Wrong Product</option>
                    <option value="Customer Request">Customer Request</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div className="return-modal-foot">
                  <button
                    type="button"
                    className="return-cancel"
                    onClick={closeProcessReturnModal}
                    disabled={isProcessingReturn}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="return-save"
                    onClick={confirmProcessReturn}
                    disabled={isProcessingReturn}
                  >
                    {isProcessingReturn ? (
                      <>
                        <span className="spinner-border spinner-border-sm"></span> Processing...
                      </>
                    ) : (
                      <>
                        <i className="bi bi-check2-circle"></i> Confirm & Restock
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

          {showExpiryBillModal && selectedExpiryBill && (
            <div className="return-modal-overlay" onClick={closeExpiryBillModal}>
              <div
                className="return-modal"
                style={{ width: "min(780px, 95vw)" }}
                role="dialog"
                aria-modal="true"
                onClick={(event) => event.stopPropagation()}
              >
                <div className="return-modal-head">
                  <div>
                    <h3>
                      <i className="bi bi-receipt" style={{ marginRight: "8px" }}></i>
                      Expiry Return — {selectedExpiryBill.invoiceNumber}
                    </h3>
                    <small>{selectedExpiryBill.companyName}</small>
                  </div>
                  <button
                    ref={expiryBillModalCloseRef}
                    type="button"
                    onClick={closeExpiryBillModal}
                    aria-label="Close expiry bill details"
                  >
                    <i className="bi bi-x-lg"></i>
                  </button>
                </div>

                <div className="return-modal-body" style={{ maxHeight: "70vh", overflowY: "auto" }}>
                  <div className="return-detail-grid">
                    <div className="return-detail">
                      <small>Bill Number</small>
                      <strong>{selectedExpiryBill.invoiceNumber}</strong>
                    </div>
                    <div className="return-detail ">
                      <small>Company</small>
                      <strong>{selectedExpiryBill.companyName}</strong>
                    </div>
                    <div className="return-detail">
                      <small>Return Date</small>
                      <strong>{formatDate(selectedExpiryBill.returnDate)}</strong>
                    </div>
                    <div className="return-detail">
                      <small>Total Quantity</small>
                      <strong>{selectedExpiryBill.quantity}</strong>
                    </div>
                  </div>

                  <div className="return-table-wrap" style={{ marginTop: "16px" }}>
                    <table className="return-table" style={{ margin: 0 }}>
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Product</th>
                          <th>Batch</th>
                          <th>Expiry</th>
                          <th>Qty</th>
                          <th>Rate</th>
                          <th>Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedExpiryBill.items.map((item, index) => (
                          <tr key={`${item.stockId || item.itemCode || item.productName || "item"}-${index}`}>
                            <td>{index + 1}</td>
                            <td>{item.productName || "Unknown Product"}</td>
                            <td>{item.batch || "—"}</td>
                            <td>{formatDate(item.expiryDate || item.expiry)}</td>
                            <td>{Number(item.qty || 0)}</td>
                            <td>{formatCurrency(item.rate || item.mrp || 0)}</td>
                            <td>
                              {formatCurrency(
                                item.amount ||
                                  Number(item.qty || 0) * Number(item.rate || item.mrp || 0),
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div style={{ marginTop: "16px", display: "flex", justifyContent: "space-between" }}>
                    <strong>Total Quantity: {selectedExpiryBill.quantity}</strong>
                    <strong>{formatCurrency(selectedExpiryBill.amount)}</strong>
                  </div>
                </div>

                <div className="return-modal-foot">
                  <button type="button" className="return-cancel" onClick={closeExpiryBillModal}>
                    Close
                  </button>
                  {expiryBills.some(
                    (bill) =>
                      String(bill.invoiceNumber || "").trim() === selectedExpiryBill.invoiceNumber,
                  ) && (
                    <button
                      type="button"
                      className="return-save"
                      onClick={() =>
                        navigate("/dashboard/expiry", {
                          state: { editExpiryBill: selectedExpiryBill },
                        })
                      }
                    >
                      <i className="bi bi-pencil-square"></i> Edit Bill
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

        </div>
      </div>
    </>
  );
};

export default ExpiryReturn;