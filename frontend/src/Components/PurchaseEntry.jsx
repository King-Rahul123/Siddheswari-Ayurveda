import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Header from "./Header";
import AddProduct from "../Popup/AddProduct";
import AddCompany from "../Popup/AddCompany";
import Sidebar from "./Sidebar";
import { toast } from "react-toastify";
import "../CSS/Dashboard.css";
import "../CSS/PurchaseEntry.css";
import "../CSS/Card.css";
import CompanyList from "../Popup/CompanyList";
import ProductList from "../Popup/ProductList";
import "bootstrap-icons/font/bootstrap-icons.css";
import { addcompanies, getNextcompaniesCode, subscribecompanies } from "../services/companyService";
import { addProduct, getNextProductCode } from "../services/productService";
import {
    addPurchase,
    getNextPurchaseId,
    getCurrentStockReceiveInvoiceNo,
    getNextStockReceiveInvoiceNo,
} from "../services/purchaseService";
import { addStock, getNextStockId, subscribeStock } from "../services/stockService";

const createEmptyRow = () => ({
    productId: "",
    productName: "",
    batch: "",
    qty: "",
    free: "",
    expiry: "",
    mrp: "",
    rate: "",
    discount: "",
    gst: "",
    hsn: "",
    isDeleted: false,
});

// const createRows = (items = []) =>
//     Array.from({ length: Math.max(70, items.length) }, (_, i) => ({
//         ...createEmptyRow(),
//         ...(items[i] || {}),
//         id: i + 1,
//     }));

const createRows = (items = []) =>
    Array.from({ length: Math.max(70, items.length) }, (_, i) => ({
        ...createEmptyRow(),
        ...(items[i] || {}),
        expiry: formatPreviousExpiry(
            items[i]?.expiry || items[i]?.expiryDate
        ),
        id: i + 1,
    }));
    
const formatPreviousBatch = (value) => {
    const batches = (Array.isArray(value) ? value : [value])
        .map((batch) => String(batch ?? "").trim())
        .filter((batch) => batch && batch !== "-" && batch !== "—" && batch.toLowerCase() !== "n/a");
    return batches.join(", ");
};

// const formatPreviousExpiry = (value) => {
//     const expiry = String(value ?? "").trim();
//     const monthYear = expiry.match(/^(\d{1,2})\/(\d{2,4})$/);
//     if (monthYear) {
//         return `${monthYear[1].padStart(2, "0")}/${monthYear[2].slice(-2)}`;
//     }

//     const isoDate = expiry.match(/^\d{4}-(\d{2})-\d{2}$/);
//     if (isoDate) {
//         return `${isoDate[1]}/${expiry.slice(2, 4)}`;
//     }

//     return expiry === "-" || expiry === "—" ? "" : expiry;
// };

const formatPreviousExpiry = (value) => {
    const expiry = String(value ?? "").trim();

    const monthYear = expiry.match(
        /^(0?[1-9]|1[0-2])\/(\d{4}|\d{2})(?:\/\d{1,2})?$/
    );

    if (monthYear) {
        return `${monthYear[1].padStart(2, "0")}/${monthYear[2].slice(-2)}`;
    }

    const isoDate = expiry.match(
        /^(\d{4})-(0[1-9]|1[0-2])(?:$|-)/
    );

    if (isoDate) {
        return `${isoDate[2]}/${isoDate[1].slice(-2)}`;
    }

    return expiry === "-" || expiry === "—" ? "" : expiry;
};

export default function PurchaseEntry() {
    const navigate = useNavigate();
    const location = useLocation();
    const isStockReceiveMode = location.state?.entryMode === "stockReceive";
    const purchaseImport = location.state?.purchaseImport;
    const importedItems = Array.isArray(purchaseImport?.items) ? purchaseImport.items : [];
    const loggedInUser = JSON.parse(localStorage.getItem("loggedInUser") || "null");
    const tableRefs = useRef([]);
    const importStateHandled = useRef(false);
    const stockReceiveInvoiceRequest = useRef(null);
    const [rows, setRows] = useState(() => createRows(importedItems));

    const popupCompanyRef = useRef(null);
    const companyRef = useRef(null);
    const productNameRef = useRef(null);
    const itemCodeRef = useRef(null);
    const hsnRef = useRef(null);
    const gstRef = useRef(null);
    const unitRef = useRef(null);
    const minStockRef = useRef(null);
    const discountRef = useRef(null);
    const lastFocusedCell = useRef(null);

    const [showAddProductPopup, setShowAddProductPopup] = useState(false);
    const [showAddCompanyPopup, setShowAddCompanyPopup] = useState(false);
    const [showProductPopup, setShowProductPopup] = useState(false);
    const [showPreviousBatchPopup, setShowPreviousBatchPopup] = useState(false);
    const [stockRecords, setStockRecords] = useState([]);
    const [previousBatchOptions, setPreviousBatchOptions] = useState([]);
    const [previousBatchIndex, setPreviousBatchIndex] = useState(0);
    const [previousBatchRow, setPreviousBatchRow] = useState(null);
    const [showConfirmModal, setShowConfirmModal] = useState(false);
    const [showPreviewModal, setShowPreviewModal] = useState(false);
    const [selectedRow, setSelectedRow] = useState(0);

    const [activeField, setActiveField] = useState("");
    const previousBatchDialogRef = useRef(null);

    useEffect(() => {
        const unsubscribe = subscribeStock(setStockRecords);
        return () => unsubscribe();
    }, []);

    useEffect(() => {
        if (!purchaseImport || importStateHandled.current) return;

        importStateHandled.current = true;
        toast.success(`Loaded ${importedItems.length} purchase item(s) from CSV. Review the details before saving.`);
        navigate(location.pathname, { replace: true, state: null });
    }, [importedItems.length, location.pathname, navigate, purchaseImport]);

    useEffect(() => {
        if (showPreviousBatchPopup) {
            previousBatchDialogRef.current?.focus();
        }
    }, [showPreviousBatchPopup]);

    const [newProduct, setNewProduct] = useState({
        companyName: "",
        productName: "",
        itemCode: "",
        hsn: "",
        gst: "",
        unit: "",
        minStock: "",
        discount: "",
    });

    const columns = [
        "productName",
        "batch",
        "qty",
        "free",
        "expiry",
        "mrp",
        "rate",
        "gst",
        "amount",
    ];

    const updateCell = (row, field, value) => {
        setRows((prev) => {
            const temp = [...prev];
            temp[row] = {
                ...temp[row],
                [field]: value,
            };
            return temp;
        });
    };

    const updateRow = (row, fieldsObj) => {
        setRows((prev) => {
            const temp = [...prev];
            temp[row] = {
                ...temp[row],
                ...fieldsObj,
            };
            return temp;
        });
    };

    const openPreviousBatches = (rowIndex) => {
        const row = rows[rowIndex];
        const itemCode = String(row?.itemCode || row?.productId || "").trim().toLowerCase();
        const productName = String(row?.productName || "").trim().toLowerCase();
        if (!row || (!itemCode && !productName)) {
            toast.info("Select a product before searching its previous batches.");
            return;
        }

        const options = stockRecords
            .filter((record) => {
                const recordCode = String(record.itemCode || record.code || "").trim().toLowerCase();
                const recordName = String(record.productName || record.product || "").trim().toLowerCase();
                const matchesProduct = itemCode
                    ? recordCode === itemCode || (!recordCode && recordName === productName)
                    : recordName === productName;
                return matchesProduct && Boolean(formatPreviousBatch(record.batch));
            })
            .map((record, index) => {
                const mrpValues = Array.isArray(record.mrp) ? record.mrp : [record.mrp];
                const mrp = Number(mrpValues[mrpValues.length - 1] || 0);
                const rate = Number(record.rate ?? mrp);
                return {
                    id: record.stockId || record._id || `${itemCode}-${index}`,
                    batch: formatPreviousBatch(record.batch),
                    mrp: Number.isFinite(mrp) ? mrp : 0,
                    rate: Number.isFinite(rate) ? rate : 0,
                    expiry: formatPreviousExpiry(record.expiryDate || record.expiry),
                };
            });

        if (options.length === 0) {
            toast.info("No previous batches found for this product.");
            return;
        }

        setPreviousBatchRow(rowIndex);
        setPreviousBatchOptions(options);
        setPreviousBatchIndex(0);
        setShowPreviousBatchPopup(true);
    };

    const closePreviousBatchPopup = useCallback(() => {
        setShowPreviousBatchPopup(false);
        setPreviousBatchRow(null);
        requestAnimationFrame(() => lastFocusedCell.current?.focus());
    }, []);

    const selectPreviousBatch = (option) => {
        if (previousBatchRow === null) return;

        const targetRow = previousBatchRow;
        updateRow(targetRow, {
            batch: option.batch,
            mrp: option.mrp,
            rate: option.rate,
            expiry: option.expiry,
        });
        setShowPreviousBatchPopup(false);
        setPreviousBatchRow(null);
        requestAnimationFrame(() => tableRefs.current[targetRow]?.[2]?.focus());
    };

    const handlePreviousBatchKeyDown = (event) => {
        if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            closePreviousBatchPopup();
            return;
        }

        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setPreviousBatchIndex((index) =>
                event.key === "ArrowDown"
                    ? Math.min(index + 1, previousBatchOptions.length - 1)
                    : Math.max(index - 1, 0),
            );
            return;
        }

        if (event.key === "Enter") {
            event.preventDefault();
            selectPreviousBatch(previousBatchOptions[previousBatchIndex]);
        }
    };

    const getNextEditableRowIndex = useCallback((currentRowIndex) => {
        for (let r = currentRowIndex + 1; r < rows.length; r++) {
            if (!rows[r]?.isDeleted) return r;
        }
        return -1;
    }, [rows]);

    const getPrevEditableRowIndex = useCallback((currentRowIndex) => {
        for (let r = currentRowIndex - 1; r >= 0; r--) {
            if (!rows[r]?.isDeleted) return r;
        }
        return -1;
    }, [rows]);

    const markRowDeleted = useCallback((rowIndex) => {
        const row = rows[rowIndex];
        if (!row) return;

        if (!row.productName && !row.batch && !row.qty && !row.mrp) {
            return;
        }

        setRows((prev) => {
            const temp = [...prev];
            temp[rowIndex] = {
                ...temp[rowIndex],
                isDeleted: true,
                batch: "",
                qty: "",
                free: "",
                expiry: "",
                mrp: "",
                rate: "",
                discount: "",
                gst: "",
                hsn: "",
                productId: "",
                itemCode: "",
            };
            return temp;
        });

        const nextRow = getNextEditableRowIndex(rowIndex);
        if (nextRow !== -1) {
            setTimeout(() => {
                tableRefs.current[nextRow]?.[0]?.focus();
            }, 50);
        } else {
            const prevRow = getPrevEditableRowIndex(rowIndex);
            if (prevRow !== -1) {
                setTimeout(() => {
                    tableRefs.current[prevRow]?.[0]?.focus();
                }, 50);
            }
        }
    }, [rows, getNextEditableRowIndex, getPrevEditableRowIndex]);

    const moveNext = (row, col) => {
        if (col < columns.length - 1) {
            tableRefs.current[row]?.[col + 1]?.focus();
        } else {
            const nextRow = getNextEditableRowIndex(row);
            if (nextRow !== -1) {
                tableRefs.current[nextRow]?.[0]?.focus();
            }
        }
    };

    const movePrevious = (row, col) => {
        if (col > 0) {
            tableRefs.current[row]?.[col - 1]?.focus();
        } else {
            const prevRow = getPrevEditableRowIndex(row);
            if (prevRow !== -1) {
                tableRefs.current[prevRow]?.[columns.length - 1]?.focus();
            }
        }
    };

    const handleTableKey = (e, row, col) => {
        if (e.key === "Delete") {
            e.preventDefault();
            markRowDeleted(row);
            return;
        }

        switch (e.key) {
            case "Enter":
                e.preventDefault();
                moveNext(row, col);
                break;

            case "ArrowRight":
                e.preventDefault();
                moveNext(row, col);
                break;

            case "ArrowLeft":
                e.preventDefault();
                movePrevious(row, col);
                break;

            case "ArrowDown": {
                e.preventDefault();
                const nextR = getNextEditableRowIndex(row);
                if (nextR !== -1) {
                    tableRefs.current[nextR]?.[col]?.focus();
                }
                break;
            }

            case "ArrowUp": {
                e.preventDefault();
                const prevR = getPrevEditableRowIndex(row);
                if (prevR !== -1) {
                    tableRefs.current[prevR]?.[col]?.focus();
                }
                break;
            }

            case "F3":
                e.preventDefault();
                openPreviousBatches(row);
                break;

            default:
                break;
        }
    };

    const clearForm = useCallback(() => {
        setRows(createRows());
        tableRefs.current[0]?.[0]?.focus();
    }, []);

    const handlePopupKeyDown = (event, nextRef, isLastField = false) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        if (isLastField) {
            saveNewProduct();
            return;
        }
        nextRef?.current?.focus();
    };

    useEffect(() => {
        if (showAddProductPopup) {
            productNameRef.current?.focus();
        }
    }, [showAddProductPopup]);

    useEffect(() => {
        if (showAddCompanyPopup) {
            companyNamePopupRef.current?.focus();
        }
    }, [showAddCompanyPopup]);

    useEffect(() => {
        const setInitialFocus = () => {
            if (companyRef.current) {
                lastFocusedCell.current = companyRef.current;
                companyRef.current.focus();
            }
        };
        requestAnimationFrame(setInitialFocus);
    }, []);

    const handleNewProductChange = (e) => {
        setNewProduct({
            ...newProduct,
            [e.target.name]: e.target.value,
        });
    };

    const closeAddProduct = useCallback(() => {
        setShowAddProductPopup(false);

        requestAnimationFrame(() => {
            lastFocusedCell.current?.focus();
        });
    }, []);

    const saveNewProduct = async () => {
        if (!newProduct.productName.trim()) {
            toast.error("Product Name is required");
            return;
        }

        const product = { ...newProduct };
        closeAddProduct();

        setNewProduct({
            companyName: "",
            productName: "",
            itemCode: "",
            hsn: "",
            gst: "",
            unit: "",
            minStock: "",
            discount: "",
        });

        try {
            const itemCode = product.itemCode?.trim() || await getNextProductCode();
            const hsnVal = product.hsn?.trim() || "";
            const gstVal = Number(product.gst || 0);

            await addProduct({
                productName: product.productName,
                itemCode,
                hsn: hsnVal,
                hsnCode: hsnVal,
                gst: gstVal,
                gstRate: gstVal,
                minStock: Number(product.minStock || 0),
                discount: Number(product.discount || 0)
            });

            toast.success("Product Added");

            updateRow(selectedRow, {
                productId: itemCode,
                itemCode: itemCode,
                productName: product.productName,
                hsn: hsnVal,
                gst: gstVal !== 0 ? gstVal : "",
                mrp: "",
                rate: "",
                discount: product.discount ? Number(product.discount) : "",
            });

            setTimeout(() => {
                tableRefs.current[selectedRow]?.[1]?.focus();
            }, 100);
        } catch (err) {
            console.error(err);
            toast.error("Unable to save product");
        }
    };

    const invoiceRef = useRef(null);
    const dateRef = useRef(null);

    const [newCompany, setNewCompany] = useState({
        companyName: "",
        phone: "",
        mobile: "",
        email: "",
        gst: "",
    });

    const getToday = () => {
        return new Date().toISOString().split("T")[0];
    };

    const companyNamePopupRef = useRef(null);
    const mobileRef = useRef(null);
    const emailRef = useRef(null);
    const gstNoRef = useRef(null);

    const [companies, setCompanies] = useState([]);
    const [showCompanySearch, setShowCompanySearch] = useState(false);
    const [companySearchText, setCompanySearchText] = useState(purchaseImport?.supplier || "");
    const [companyCode, setCompanyCode] = useState("");

    const [invoiceNo, setInvoiceNo] = useState(
        isStockReceiveMode ? "" : String(purchaseImport?.invoiceNo || "").toUpperCase(),
    );
    const [stockReceiveInvoiceError, setStockReceiveInvoiceError] = useState("");
    const [invoiceDate, setInvoiceDate] = useState(purchaseImport?.invoiceDate || new Date().toISOString().split("T")[0]);
    const isStockReceiveInvoicePending =
        isStockReceiveMode && !invoiceNo && !stockReceiveInvoiceError;

    useEffect(() => {
        if (!isStockReceiveMode) {
            stockReceiveInvoiceRequest.current = null;
            return;
        }

        if (!stockReceiveInvoiceRequest.current) {
            stockReceiveInvoiceRequest.current = getCurrentStockReceiveInvoiceNo();
        }

        let isActive = true;
        stockReceiveInvoiceRequest.current
            .then((nextInvoiceNo) => {
                if (isActive) setInvoiceNo(nextInvoiceNo);
            })
            .catch((error) => {
                console.error("Unable to generate stock receive invoice number:", error);
                if (isActive) {
                    setStockReceiveInvoiceError(error.message || "Unable to generate stock receive invoice number.");
                    toast.error(error.message || "Unable to generate stock receive invoice number.");
                }
            });

        return () => {
            isActive = false;
        };
    }, [isStockReceiveMode]);

    const closeAddCompany = useCallback(() => {
        setShowAddCompanyPopup(false);

        requestAnimationFrame(() => {
            lastFocusedCell.current?.focus();
        });
    }, []);

    const validatePurchaseFields = useCallback(() => {
        if (!invoiceNo.trim()) {
            toast.warning("Invoice number must be entered.");
            invoiceRef.current?.focus();
            return false;
        }

        const rowIndex = rows.findIndex(
            (row) => !row.isDeleted && row.productName?.trim() && (!String(row.qty ?? "").trim() && !String(row.free ?? "").trim())
        );

        if (rowIndex !== -1) {
            toast.warning("Qty and Free fields cannot both be empty.");
            tableRefs.current[rowIndex]?.[2]?.focus();
            return false;
        }

        return true;
    }, [invoiceNo, rows]);

    const triggerSaveFlow = useCallback(() => {
        if (!validatePurchaseFields()) return;

        const validItems = rows.filter((r) => !r.isDeleted && r.productName && r.productName.trim() !== "");
        if (validItems.length === 0) {
            toast.error("Please add at least one product before saving.");
            return;
        }
        setShowConfirmModal(true);
    }, [rows, validatePurchaseFields]);

    const executeSavePurchase = useCallback(async () => {
        if (!validatePurchaseFields()) {
            setShowConfirmModal(false);
            return;
        }

        try {
            const savedInvoiceNo = isStockReceiveMode && !stockReceiveInvoiceError
                ? await getNextStockReceiveInvoiceNo()
                : invoiceNo.trim().toUpperCase();
            const purchaseId = isStockReceiveMode
                ? savedInvoiceNo
                : await getNextPurchaseId();
            const items = rows
                .filter((r) => !r.isDeleted && r.productName && r.productName.trim() !== "")
                .map((r) => {
                    const code = r.itemCode || r.productId || "";
                    const itemRate = Number(r.rate || r.mrp || 0);
                    const itemQty = Number(r.qty || 0);
                    return {
                        ...r,
                        itemCode: code,
                        productId: code,
                        productName: r.productName.trim(),
                        qty: itemQty,
                        free: Number(r.free || 0),
                        rate: itemRate,
                        mrp: Number(r.mrp || 0),
                        expiryDate: r.expiry,
                        amount: itemQty * itemRate
                    };
                });

            const totalQty = items.reduce(
                (sum, item) => sum + Number(item.qty || 0) + Number(item.free || 0),
                0
            );

            const purchase = {
                purchaseId,
                companyCode,
                companyName: companySearchText,
                supplier: companySearchText,
                invoiceNo: savedInvoiceNo,
                invoiceDate,
                date: invoiceDate,
                totalItems: items.length,
                totalQty,
                totalAmount: subTotal,
                discountTotal: 0,
                gstTotal: gstAmount,
                grandTotal: grandTotal,
                roundOff: roundOff,
                netAmount: netAmount,
                createdBy: loggedInUser?.username || "",
            };

            await addPurchase(purchase, items);

            toast.success(
                <div className="purchase-toast">

                    <div className="purchase-toast-icon">
                        <i className="bi bi-check-circle-fill"></i>
                    </div>

                    <div className="purchase-toast-content">

                        <div className="purchase-toast-title">
                            Purchase Saved <span>✦</span>
                        </div>

                        <div className="purchase-toast-subtitle">
                            Successfully!
                        </div>

                        <div className="purchase-toast-divider" />

                        <div className="purchase-toast-label">
                            {isStockReceiveMode ? "Invoice No:" : "Purchase No:"}
                        </div>

                        <div className="purchase-no">
                            {purchaseId}
                        </div>

                        <div className="purchase-toast-decoration">
                            <span />
                            <b>◇</b>
                            <span />
                        </div>

                    </div>

                </div>,
                {
                    autoClose: 10000,
                    className: "purchase-success-toast",
                    bodyClassName: "purchase-success-body",
                    closeButton: true,
                }
            );

            setShowConfirmModal(false);
            setShowPreviewModal(false);
            clearForm();
            navigate(isStockReceiveMode ? -1 : "/dashboard/purchase");
        } catch (err) {
            console.error(err);
            toast.error(err.message || "Failed to save purchase");
        }
    }, [rows, companyCode, companySearchText, invoiceNo, invoiceDate, clearForm, loggedInUser, navigate, validatePurchaseFields, isStockReceiveMode, stockReceiveInvoiceError]);

    useEffect(() => {
        const shortcuts = (e) => {
            if (e.key === "F2") {
                e.preventDefault();

                if (activeField === "company") {
                    lastFocusedCell.current = document.activeElement;
                    setShowAddCompanyPopup(true);
                    return;
                }

                if (activeField === "product") {
                    lastFocusedCell.current = document.activeElement;
                    setShowAddProductPopup(true);
                    return;
                }
            }

            if (e.key === "End") {
                e.preventDefault();
                triggerSaveFlow();
            }

            if (e.key === "Escape") {
                e.preventDefault();
                if (showConfirmModal) {
                    setShowConfirmModal(false);
                    return;
                }
                if (showPreviewModal) {
                    setShowPreviewModal(false);
                    return;
                }
                if (showAddProductPopup) {
                    closeAddProduct();
                    return;
                }
                if (showAddCompanyPopup) {
                    closeAddCompany();
                    return;
                }
                if (showCompanySearch) {
                    setShowCompanySearch(false);
                    requestAnimationFrame(() => {
                        companyRef.current?.focus();
                    });
                    return;
                }
                if (showProductPopup) {
                    setShowProductPopup(false);
                    requestAnimationFrame(() => {
                        lastFocusedCell.current?.focus();
                    });
                    return;
                }
                if (showPreviousBatchPopup) {
                    closePreviousBatchPopup();
                    return;
                }
                navigate(-1);
            }
        };

        window.addEventListener("keydown", shortcuts);

        return () => {
            window.removeEventListener("keydown", shortcuts);
        };
    }, [
        triggerSaveFlow,
        navigate,
        showConfirmModal,
        showPreviewModal,
        showAddProductPopup,
        showAddCompanyPopup,
        activeField,
        closeAddProduct,
        closeAddCompany,
        showCompanySearch,
        showProductPopup,
        showPreviousBatchPopup,
        closePreviousBatchPopup,
    ]);

    useEffect(() => {
        const unsubscribe = subscribecompanies(setCompanies);
        return () => unsubscribe();
    }, []);

    const handleCompanyChange = (e) => {
        const { name, value } = e.target;
        setNewCompany((prev) => ({
            ...prev,
            [name]: value,
            ...(name === "mobile" || name === "phone" ? { phone: value, mobile: value } : {}),
        }));
    };

    const saveCompany = async () => {
        try {
            if (!newCompany.companyName.trim()) {
                toast.error("Company name is required");
                return;
            }

            const companiesCode = await getNextcompaniesCode();

            const companyData = {
                companiesCode,
                companyName: newCompany.companyName,
                phone: newCompany.phone || newCompany.mobile || "",
                mobile: newCompany.mobile || newCompany.phone || "",
                email: newCompany.email || "",
                gst: newCompany.gst || "",
            };

            await addcompanies(companyData);

            setNewCompany({
                companyName: "",
                phone: "",
                mobile: "",
                email: "",
                gst: "",
            });

            closeAddCompany();

            toast.success("Company added successfully");
        } catch (error) {
            console.error(error);
            toast.error("Failed to save company");
        }
    };

    const handleCompanyPopupKey = (e, nextRef, last = false) => {
        if (e.key !== "Enter") return;

        e.preventDefault();

        if (last) {
            saveCompany();
        } else {
            nextRef.current?.focus();
        }
    };

    const validItems = rows.filter((r) => !r.isDeleted && r.productName && r.productName.trim() !== "");
    const activeRowsCount = validItems.length;
    const totalQtyCount = validItems.reduce((sum, item) => sum + Number(item.qty || 0) + Number(item.free || 0), 0);

    const subTotal = validItems.reduce(
        (sum, item) => sum + Number(item.qty || 0) * Number(item.rate || item.mrp || 0),
        0
    );

    const gstAmount = 0;

    const grandTotal = subTotal + gstAmount;
    const netAmount = Math.round(grandTotal);
    const roundOff = Number((netAmount - grandTotal).toFixed(2));

    return (
        <div className="dashboard">
            <Sidebar />

            <div className="dashboard-wrapper">
                <Header />

                <main className="dashboard-content">
                    <div className="product-page">
                        <div className="product-header flex justify-between">
                            <div className="text-lg font-bold">
                                <h2>
                                    {location.state?.entryMode === "stockReceive"
                                        ? "Stock Product Receive"
                                        : "Product Entry"}
                                </h2>
                            </div>
                            <div className="text-xs md:flex gap-4 hidden">
                                <span><strong>Enter:</strong> Next Field</span>
                                <span><strong>Delete:</strong> Remove Row</span>
                                <span><strong>F3:</strong> Previous batches</span>
                                <span><strong>F2:</strong> New Entry</span>
                                <span><strong>End:</strong> Save</span>
                                <span><strong>Esc:</strong> Exit</span>
                            </div>
                        </div>

                        <form onSubmit={(e) => { e.preventDefault(); triggerSaveFlow(); }}>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                                <div className="form-group">
                                    <label>Company Name</label>
                                    <input
                                        autoFocus
                                        ref={companyRef}
                                        value={companySearchText}
                                        placeholder="Enter company name"
                                        onFocus={() => {
                                            setActiveField("company");
                                        }}
                                        onChange={(e) => {
                                            setCompanySearchText(e.target.value);
                                            setCompanyCode("");
                                        }}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter") {
                                                e.preventDefault();
                                                e.stopPropagation();

                                                if (companySearchText.trim() === "") {
                                                    setShowCompanySearch(true);
                                                    return;
                                                }
                                                const match = companies.find(
                                                    (c) =>
                                                        c.companyName.toLowerCase() ===
                                                        companySearchText.toLowerCase()
                                                );

                                                if (match) {
                                                    setCompanySearchText(match.companyName);
                                                    setCompanyCode(match.companiesCode || match.companyCode || match.customerCode || "");
                                                    invoiceRef.current?.focus();
                                                } else {
                                                    setShowCompanySearch(true);
                                                }
                                            }
                                        }}
                                    />
                                </div>

                                <div className="form-group">
                                    <label>Invoice Number</label>
                                    <input
                                        ref={invoiceRef}
                                        type="text"
                                        placeholder={
                                            isStockReceiveInvoicePending
                                                ? "Generating invoice number..."
                                                : "Enter invoice number"
                                        }
                                        value={invoiceNo}
                                        disabled={isStockReceiveInvoicePending}
                                        readOnly={isStockReceiveMode && !stockReceiveInvoiceError}
                                        onChange={(e) => setInvoiceNo(e.target.value.toUpperCase())}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter") {
                                                e.preventDefault();
                                                if (!invoiceNo.trim()) {
                                                    toast.warning("Invoice number must be entered.");
                                                    invoiceRef.current?.focus();
                                                    return;
                                                }
                                                dateRef.current?.focus();
                                            }
                                        }}
                                    />
                                </div>

                                <div className="form-group">
                                    <label>Invoice Date</label>
                                    <input
                                        ref={dateRef}
                                        type="date"
                                        value={invoiceDate}
                                        onChange={(e) => setInvoiceDate(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter") {
                                                e.preventDefault();
                                                if (!invoiceDate) {
                                                    setInvoiceDate(getToday());
                                                }
                                                tableRefs.current[0]?.[0]?.focus();
                                            }
                                        }}
                                    />
                                </div>
                            </div>

                            <div className="bulk-table">
                                <table>
                                    <thead>
                                        <tr>
                                            <th>#</th>
                                            <th>Product</th>
                                            <th>Batch</th>
                                            <th>Qty</th>
                                            <th>Free</th>
                                            <th>Expiry (MM/YY)</th>
                                            <th>MRP</th>
                                            <th>Rate</th>
                                            <th>GST %</th>
                                            <th>Amount</th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {rows.map((row, rowIndex) => (
                                            <tr key={row.id} className={row.isDeleted ? "deleted-row" : ""}>
                                                <td>{row.id}</td>
                                                {row.isDeleted ? (
                                                    <td colSpan={columns.length} className="deleted-cell">
                                                        <div className="flex items-center justify-between px-3 py-1 text-sm font-semibold">
                                                            <span className="text-gray-800 font-bold">{row.productName}</span>
                                                            <span className="text-red-600 font-bold tracking-wider">------DELETED------</span>
                                                        </div>
                                                    </td>
                                                ) : (
                                                    columns.map((column, colIndex) => (
                                                        <td key={column}>
                                                            <input
                                                                ref={(el) => {
                                                                    if (!tableRefs.current[rowIndex])
                                                                        tableRefs.current[rowIndex] = [];

                                                                    tableRefs.current[rowIndex][colIndex] = el;
                                                                }}

                                                                value={column === "amount" ? (Number(row.rate || row.mrp || 0) * Number(row.qty || 0)).toFixed(2) : (row[column] || "")}

                                                                readOnly={column === "hsn" || column === "gst" || column === "amount"}

                                                                maxLength={column === "expiry" ? 5 : undefined}

                                                                onFocus={() => {
                                                                    lastFocusedCell.current = tableRefs.current[rowIndex][colIndex];

                                                                    if (column === "productName") {
                                                                        setActiveField("product");
                                                                        setSelectedRow(rowIndex);
                                                                    }

                                                                    if (column === "batch" && (row.batch === "-" || row.batch === "—")) {
                                                                        updateCell(rowIndex, "batch", "");
                                                                    }

                                                                    if (column === "expiry" && (row.expiry === "-" || row.expiry === "—")) {
                                                                        updateCell(rowIndex, "expiry", "");
                                                                    }
                                                                }}

                                                                onChange={(e) => {
                                                                    let value = e.target.value;

                                                                    if (column === "batch") {
                                                                        if (value === "-" || value === "—") {
                                                                            value = "";
                                                                        } else if (row.batch === "-" || row.batch === "—") {
                                                                            value = value.replace(/[-—]/g, "").toUpperCase();
                                                                        } else if (value.startsWith("-") || value.startsWith("—")) {
                                                                            value = value.replace(/^[-—]+/, "").toUpperCase();
                                                                        } else {
                                                                            value = value.toUpperCase();
                                                                        }
                                                                    }

                                                                    if (column === "expiry") {
                                                                        value = value.replace(/\D/g, "");
                                                                        value = value.slice(0, 4);
                                                                        if (value.length >= 2) {
                                                                            let month = parseInt(value.substring(0, 2), 10);
                                                                            if (month > 12) month = 12;
                                                                            if (month < 1 && value.length === 2) month = 1;
                                                                            value = month.toString().padStart(2, "0") + value.substring(2);
                                                                        }
                                                                        if (value.length > 2) {
                                                                            value = value.substring(0, 2) + "/" + value.substring(2);
                                                                        }
                                                                    }
                                                                    updateCell(rowIndex, column, value);
                                                                    if (column === "productName") {
                                                                        setSelectedRow(rowIndex);
                                                                    }
                                                                }}

                                                                onKeyDown={(e) => {
                                                                    if (e.key === "Delete") {
                                                                        e.preventDefault();
                                                                        markRowDeleted(rowIndex);
                                                                        return;
                                                                    }

                                                                    if (column === "productName" && e.key === "Enter") {
                                                                        e.preventDefault();
                                                                        e.stopPropagation();

                                                                        lastFocusedCell.current = e.target;
                                                                        setSelectedRow(rowIndex);
                                                                        setShowProductPopup(true);
                                                                        return;
                                                                    }

                                                                    handleTableKey(e, rowIndex, colIndex);
                                                                }}
                                                            />
                                                        </td>
                                                    ))
                                                )}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            <div className="purchase-bottom-section flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mt-6">
                                <div className="flex flex-col gap-2">
                                    <div className="text-sm font-semibold text-gray-700 bg-white p-3 rounded-lg border shadow-sm">
                                        Total Items: <span className="text-emerald-700 font-bold">{activeRowsCount}</span> | Total Qty: <span className="text-emerald-700 font-bold">{totalQtyCount}</span>
                                    </div>
                                    <p className="text-xs text-gray-500 italic">
                                        Tip: Press <kbd className="bg-gray-200 px-1.5 py-0.5 rounded border text-gray-700 font-sans">End</kbd> to save purchase entry, or <kbd className="bg-gray-200 px-1.5 py-0.5 rounded border text-gray-700 font-sans">Esc</kbd> to exit.
                                    </p>
                                </div>

                                <div className="flex flex-col items-end gap-3 w-full md:w-auto">
                                    <div className="invoice-summary">
                                        <h4>Grand Total : <span>₹{subTotal.toFixed(2)}</span></h4>
                                        {/* <h4>GST : <span>₹{gstAmount.toFixed(2)}</span></h4>
                                        <h4>Grand Total : <span>₹{grandTotal.toFixed(2)}</span></h4> */}
                                        <h4>Round Off : <span>{roundOff > 0 ? `+${roundOff.toFixed(2)}` : roundOff.toFixed(2)}</span></h4>
                                        <h3>Net Amount : <span>₹{netAmount.toFixed(2)}</span></h3>
                                    </div>

                                    <button
                                        type="button"
                                        className="save-btn bg-emerald-600 hover:bg-emerald-700 text-white px-8 py-3 rounded-xl font-bold transition text-base shadow-lg"
                                        onClick={triggerSaveFlow}
                                    >
                                        Save Purchase (End)
                                    </button>
                                </div>
                            </div>
                        </form>
                    </div>

                    <AddProduct
                        isOpen={showAddProductPopup}
                        onClose={closeAddProduct}
                        newProduct={newProduct}
                        onChange={handleNewProductChange}
                        onSave={saveNewProduct}
                        popupCompanyRef={popupCompanyRef}
                        productNameRef={productNameRef}
                        itemCodeRef={itemCodeRef}
                        hsnRef={hsnRef}
                        gstRef={gstRef}
                        unitRef={unitRef}
                        minStockRef={minStockRef}
                        discountRef={discountRef}
                        companies={companies}
                        onFieldKeyDown={handlePopupKeyDown}
                    />

                    <AddCompany
                        isOpen={showAddCompanyPopup}
                        onClose={closeAddCompany}
                        newCompany={newCompany}
                        onChange={handleCompanyChange}
                        onSave={saveCompany}
                        companyNameRef={companyNamePopupRef}
                        mobileRef={mobileRef}
                        emailRef={emailRef}
                        gstRef={gstNoRef}
                        onFieldKeyDown={handleCompanyPopupKey}
                    />

                    <CompanyList
                        show={showCompanySearch}
                        companies={companies}
                        includeCustomers={isStockReceiveMode}
                        searchText={companySearchText}
                        onClose={() => {
                            setShowCompanySearch(false);
                            setTimeout(() => {
                                lastFocusedCell.current?.focus();
                            }, 50);
                        }}
                        onSelect={(company) => {
                            if (!company) return;
                            setCompanySearchText(company.companyName || "");
                            setCompanyCode(company.companiesCode || company.companyCode || company.customerCode || "");
                            setShowCompanySearch(false);

                            setTimeout(() => {
                                invoiceRef.current?.focus();
                            }, 100);
                        }}
                    />

                    <ProductList
                        show={showProductPopup}
                        mode="purchase"
                        onlyEmptyBatch
                        onClose={() => {
                            setShowProductPopup(false);

                            setTimeout(() => {
                                lastFocusedCell.current?.focus();
                            }, 50);
                        }}
                        onSelect={(product) => {
                            if (!product) return;
                            const mrpVal = Array.isArray(product.mrp)
                                ? (product.mrp.length > 0 ? product.mrp[product.mrp.length - 1] : "")
                                : (product.mrp || product.price || "");
                            const rateVal = product.rate !== undefined && product.rate !== null && product.rate !== ""
                                ? product.rate
                                : mrpVal;
                            const batchRaw = Array.isArray(product.batch)
                                ? (product.batch.length > 0 ? product.batch[product.batch.length - 1] : "")
                                : (product.batch || "");
                            const batchVal = (batchRaw === "-" || batchRaw === "—" || batchRaw?.trim() === "-") ? "" : batchRaw;

                            const expiryRaw = product.expiry || product.expiryDate || "";
                            const expiryVal = (expiryRaw === "-" || expiryRaw === "—" || expiryRaw?.trim() === "-") ? "" : expiryRaw;

                            const hsnVal = product.hsnCode || product.hsn || "";
                            const gstVal = product.gstRate !== undefined && product.gstRate !== null && product.gstRate !== ""
                                ? product.gstRate
                                : (product.gst !== undefined ? product.gst : "");

                            updateRow(selectedRow, {
                                productId: product.itemCode || "",
                                itemCode: product.itemCode || "",
                                productName: product.productName || "",
                                hsn: hsnVal,
                                gst: gstVal,
                                batch: batchVal,
                                expiry: expiryVal,
                                mrp: mrpVal,
                                rate: rateVal,
                                free: "",
                                discount: product.discount || "",
                            });
                            setShowProductPopup(false);
                            setTimeout(() => {
                                tableRefs.current[selectedRow]?.[1]?.focus();
                            }, 100);
                        }}
                    />

                    {showPreviousBatchPopup && (
                        <div
                            className="popup-overlay"
                            style={{ zIndex: 10000 }}
                            onClick={closePreviousBatchPopup}
                        >
                            <div
                                ref={previousBatchDialogRef}
                                className="customer-popup"
                                style={{ maxWidth: "680px", width: "calc(100% - 30px)" }}
                                role="dialog"
                                aria-modal="true"
                                aria-labelledby="previous-batches-title"
                                tabIndex={-1}
                                onClick={(event) => event.stopPropagation()}
                                onKeyDown={handlePreviousBatchKeyDown}
                            >
                                <div className="popup-header">
                                    <h4 id="previous-batches-title">
                                        Previous batches - {rows[previousBatchRow]?.productName}
                                    </h4>
                                    <button
                                        type="button"
                                        className="popup-close"
                                        onClick={closePreviousBatchPopup}
                                        aria-label="Close previous batches"
                                    >
                                        ×
                                    </button>
                                </div>
                                <div className="popup-body">
                                    <div className="table-responsive customer-table-wrapper">
                                        <table className="table table-hover table-bordered">
                                            <thead className="table-success sticky-top">
                                                <tr>
                                                    <th>Batch</th>
                                                    <th className="text-end">MRP</th>
                                                    <th className="text-end">Rate</th>
                                                    <th className="text-center">Expiry</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {previousBatchOptions.map((option, index) => (
                                                    <tr
                                                        key={option.id}
                                                        className={index === previousBatchIndex ? "table-primary" : ""}
                                                        onMouseEnter={() => setPreviousBatchIndex(index)}
                                                        onClick={() => selectPreviousBatch(option)}
                                                        style={{ cursor: "pointer" }}
                                                    >
                                                        <td>{option.batch}</td>
                                                        <td className="text-end">₹{option.mrp.toFixed(2)}</td>
                                                        <td className="text-end">₹{option.rate.toFixed(2)}</td>
                                                        <td className="text-center">{option.expiry || "-"}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                    <p className="text-muted text-sm mb-0">
                                        Use Up/Down and Enter, or click a batch to fill this purchase row.
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Confirmation Modal */}
                    {showConfirmModal && (
                        <div className="popup-overlay flex items-center justify-center bg-black/50 fixed inset-0 z-50">
                            <div className="popup-box max-w-md w-full bg-white rounded-2xl shadow-2xl p-6 border">
                                <div className="popup-header flex justify-between items-center border-b pb-3 mb-4">
                                    <h4 className="text-lg font-bold text-gray-800 m-0">Confirm Purchase Entry</h4>
                                    <button
                                        type="button"
                                        className="btn-close text-gray-500 hover:text-gray-800 text-xl font-bold"
                                        onClick={() => setShowConfirmModal(false)}
                                    >&times;</button>
                                </div>
                                <div className="popup-body space-y-3 mb-6">
                                    <p className="text-gray-600 text-sm">
                                        Do you want to save this purchase entry or preview the details first?
                                    </p>
                                    <div className="bg-emerald-50/50 p-4 rounded-xl text-sm space-y-2 border border-emerald-100">
                                        <div className="flex justify-between text-gray-700">
                                            <span><strong>Supplier:</strong></span>
                                            <span className="font-medium">{companySearchText || "N/A"}</span>
                                        </div>
                                        <div className="flex justify-between text-gray-700">
                                            <span><strong>Invoice No:</strong></span>
                                            <span className="font-medium">{invoiceNo?.toUpperCase() || "N/A"}</span>
                                        </div>
                                        <div className="flex justify-between text-gray-700">
                                            <span><strong>Date:</strong></span>
                                            <span className="font-medium">{invoiceDate}</span>
                                        </div>
                                        <div className="flex justify-between text-gray-700 border-b border-gray-200 pb-2">
                                            <span><strong>Total Items:</strong></span>
                                            <span className="font-medium">{activeRowsCount}</span>
                                        </div>

                                        <div className="pt-1 space-y-1.5 text-gray-700">
                                            <div className="flex justify-between">
                                                <span>Subtotal:</span>
                                                <span className="font-semibold">₹{subTotal.toFixed(2)}</span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span>GST:</span>
                                                <span className="font-semibold">₹{gstAmount.toFixed(2)}</span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span>Grand Total:</span>
                                                <span className="font-semibold">₹{grandTotal.toFixed(2)}</span>
                                            </div>
                                            <div className="flex justify-between text-xs text-gray-500">
                                                <span>Round Off:</span>
                                                <span>{roundOff > 0 ? `+${roundOff.toFixed(2)}` : roundOff.toFixed(2)}</span>
                                            </div>
                                            <div className="flex justify-between border-t border-emerald-200 pt-2 text-base font-bold text-emerald-800">
                                                <span>Net Amount:</span>
                                                <span>₹{netAmount.toFixed(2)}</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                <div className="popup-footer flex justify-end gap-3 pt-3 border-t">
                                    <button
                                        type="button"
                                        className="px-4 py-2 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300 font-medium text-sm transition"
                                        onClick={() => setShowConfirmModal(false)}
                                    >
                                        Edit Entry
                                    </button>
                                    <button
                                        type="button"
                                        className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium text-sm transition"
                                        onClick={() => {
                                            setShowConfirmModal(false);
                                            setShowPreviewModal(true);
                                        }}
                                    >
                                        Preview
                                    </button>
                                    <button
                                        type="button"
                                        className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 font-medium text-sm transition"
                                        onClick={executeSavePurchase}
                                    >
                                        Continue & Save
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Preview Modal */}
                    {showPreviewModal && (
                        <div className="popup-overlay flex items-center justify-center bg-black/50 fixed inset-0 z-50">
                            <div className="popup-box max-w-4xl w-full bg-white rounded-lg shadow-2xl p-6 border max-h-[90vh] overflow-y-auto">
                                <div className="popup-header flex justify-between items-center border-b pb-3 mb-4">
                                    <h4 className="text-xl font-bold text-gray-800 m-0">Purchase Entry Preview</h4>
                                    <button
                                        type="button"
                                        className="btn-close text-gray-500 hover:text-gray-800 text-xl font-bold"
                                        onClick={() => setShowPreviewModal(false)}
                                    >&times;</button>
                                </div>
                                <div className="popup-body space-y-4">
                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 bg-gray-50 p-4 rounded text-sm border">
                                        <div><strong>Supplier:</strong> {companySearchText || "-"}</div>
                                        <div><strong>Invoice No:</strong> {invoiceNo || "-"}</div>
                                        <div><strong>Invoice Date:</strong> {invoiceDate}</div>
                                        <div><strong>Created By:</strong> {loggedInUser?.username || "Admin"}</div>
                                    </div>

                                    <div className="table-responsive">
                                        <table className="w-full text-left text-sm border-collapse border">
                                            <thead>
                                                <tr className="bg-emerald-100 text-emerald-900 border-b">
                                                    <th className="p-2 border">#</th>
                                                    <th className="p-2 border">Product Name</th>
                                                    <th className="p-2 border">Batch</th>
                                                    <th className="p-2 border text-center">Expiry (MM/YY)</th>
                                                    <th className="p-2 border text-right">Qty</th>
                                                    <th className="p-2 border text-right">Free</th>
                                                    <th className="p-2 border text-right">MRP (₹)</th>
                                                    <th className="p-2 border text-right">Rate (₹)</th>
                                                    <th className="p-2 border text-right">GST %</th>
                                                    <th className="p-2 border text-right">Amount (₹)</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {rows.filter(r => !r.isDeleted && r.productName && r.productName.trim() !== "").map((item, idx) => (
                                                    <tr key={idx} className="border-b hover:bg-gray-50">
                                                        <td className="p-2 border">{idx + 1}</td>
                                                        <td className="p-2 border font-semibold">{item.productName}</td>
                                                        <td className="p-2 border">{item.batch || "-"}</td>
                                                        <td className="p-2 border text-center">{item.expiry || "-"}</td>
                                                        <td className="p-2 border text-right">{item.qty || 0}</td>
                                                        <td className="p-2 border text-right">{item.free || 0}</td>
                                                        <td className="p-2 border text-right">₹{Number(item.mrp || 0).toFixed(2)}</td>
                                                        <td className="p-2 border text-right">₹{Number(item.rate || item.mrp || 0).toFixed(2)}</td>
                                                        <td className="p-2 border text-right">{item.gst || 0}%</td>
                                                        <td className="p-2 border text-right font-bold">
                                                            ₹{(Number(item.qty || 0) * Number(item.rate || item.mrp || 0)).toFixed(2)}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>

                                    <div className="grid grid-cols-2 md:grid-cols-5 gap-3 bg-emerald-50/60 p-4 rounded-xl text-sm border border-emerald-200">
                                        <div>
                                            <span className="text-xs text-gray-500 block">Subtotal</span>
                                            <span className="font-semibold">₹{subTotal.toFixed(2)}</span>
                                        </div>
                                        <div>
                                            <span className="text-xs text-gray-500 block">GST</span>
                                            <span className="font-semibold">₹{gstAmount.toFixed(2)}</span>
                                        </div>
                                        <div>
                                            <span className="text-xs text-gray-500 block">Grand Total</span>
                                            <span className="font-semibold">₹{grandTotal.toFixed(2)}</span>
                                        </div>
                                        <div>
                                            <span className="text-xs text-gray-500 block">Round Off</span>
                                            <span className="font-medium text-gray-600">{roundOff > 0 ? `+${roundOff.toFixed(2)}` : roundOff.toFixed(2)}</span>
                                        </div>
                                        <div>
                                            <span className="text-xs text-emerald-800 font-bold block">Net Amount</span>
                                            <span className="text-lg font-bold text-emerald-700">₹{netAmount.toFixed(2)}</span>
                                        </div>
                                    </div>
                                </div>
                                <div className="popup-footer flex justify-end gap-3 pt-4 border-t mt-4">
                                    <button
                                        type="button"
                                        className="px-5 py-2 bg-gray-200 text-gray-800 rounded hover:bg-gray-300 font-medium text-sm"
                                        onClick={() => setShowPreviewModal(false)}
                                    >
                                        Edit Entry
                                    </button>
                                    <button
                                        type="button"
                                        className="px-5 py-2 bg-emerald-600 text-white rounded hover:bg-emerald-700 font-medium text-sm"
                                        onClick={executeSavePurchase}
                                    >
                                        Confirm & Save Purchase
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                </main>
            </div>
        </div>
    );
}