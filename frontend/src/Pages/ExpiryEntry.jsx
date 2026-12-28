import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { apiFetch } from "../api/apiClient";
import { subscribecompanies } from "../services/companyService";
import Header from "../Components/Header";
import Sidebar from "../Components/Sidebar";
import CompanyList from "../Popup/CompanyList";
import ProductList from "../Popup/ProductList";
import "bootstrap-icons/font/bootstrap-icons.css";
import "../CSS/Dashboard.css";
import "../CSS/ExpiryEntry.css";

const createRow = () => ({
  stockId: "",
  itemCode: "",
  hsn: "",
  productName: "",
  batch: "",
  expiryDate: "",
  qty: "",
  mrp: "",
  rate: "",
});

const getToday = () => {
  const today = new Date();
  const localToday = new Date(today.getTime() - today.getTimezoneOffset() * 60000);
  return localToday.toISOString().slice(0, 10);
};

const ExpiryEntry = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const editExpiryBill = location.state?.editExpiryBill;
  const isEditMode = Boolean(editExpiryBill?.invoiceNumber);
  const companyRef = useRef(null);
  const invoiceRef = useRef(null);
  const dateRef = useRef(null);
  const addProductRef = useRef(null);
  const rowRefs = useRef([]);
  const [companies, setCompanies] = useState([]);
  const [companyName, setCompanyName] = useState(editExpiryBill?.companyName || "");
  const [invoiceNumber, setInvoiceNumber] = useState(editExpiryBill?.invoiceNumber || "");
  const [showCompanyList, setShowCompanyList] = useState(false);
  const [showProductList, setShowProductList] = useState(false);
  const [selectedProductRow, setSelectedProductRow] = useState(0);
  const [invoiceDate, setInvoiceDate] = useState(
    () => String(editExpiryBill?.returnDate || getToday()).slice(0, 10),
  );
  const [rows, setRows] = useState(() => {
    const items = Array.isArray(editExpiryBill?.items) ? editExpiryBill.items : [];
    return items.length
      ? items.map((item) => ({
          ...createRow(),
          ...item,
          qty: String(item.qty ?? ""),
          mrp: String(item.mrp ?? ""),
          rate: String(item.rate ?? ""),
        }))
      : [createRow()];
  });
  const [loadingInvoice, setLoadingInvoice] = useState(!isEditMode);
  const [saving, setSaving] = useState(false);

  useEffect(() => subscribecompanies((data) => {
    setCompanies(Array.isArray(data) ? data : []);
  }), []);

  useEffect(() => {
    if (isEditMode) return undefined;

    let active = true;
    const loadInvoiceNumber = async () => {
      try {
        const response = await apiFetch("/expiry-return/current-invoice");
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.message || "Unable to generate expiry invoice number");
        }
        if (!data.invoiceNo) throw new Error("Expiry invoice number response is invalid");
        if (active) setInvoiceNumber(data.invoiceNo);
      } catch (error) {
        console.error("Expiry invoice generation error:", error);
        if (active) toast.error(error.message || "Unable to generate expiry invoice number");
      } finally {
        if (active) setLoadingInvoice(false);
      }
    };

    loadInvoiceNumber();
    return () => {
      active = false;
    };
  }, [isEditMode]);

  const updateRow = (index, field, value) => {
    setRows((current) => current.map((row, rowIndex) =>
      rowIndex === index ? { ...row, [field]: value } : row
    ));
  };

  const selectProduct = (index, product) => {
    setRows((current) => current.map((row, rowIndex) => {
      if (rowIndex !== index) return row;
      return {
        ...row,
        stockId: product.stockId || product._id || "",
        itemCode: product.itemCode || "",
        hsn: product.hsn || product.hsnCode || "",
        productName: product.productName || "",
        batch: product.batch && product.batch !== "—" && product.batch !== "-" ? product.batch : "",
        expiryDate: product.expiry || product.expiryDate || "",
        qty: "",
        mrp: product.mrp ?? "",
        rate: product.rate ?? product.mrp ?? "",
      };
    }));
  };

  const addRow = () => setRows((current) => [...current, createRow()]);

  const focusTableCell = (rowIndex, columnIndex) => {
    window.setTimeout(() => rowRefs.current[rowIndex]?.[columnIndex]?.focus(), 30);
  };

  const removeRow = (index) =>
    setRows((current) => current.filter((_, rowIndex) => rowIndex !== index));

  const handleCompanyEnter = (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    event.stopPropagation();

    const enteredName = companyName.trim().toLowerCase();
    const match = companies.find(
      (company) => String(company.companyName || "").trim().toLowerCase() === enteredName,
    );
    if (match) {
      setCompanyName(match.companyName || "");
      invoiceRef.current?.focus();
    } else {
      setShowCompanyList(true);
    }
  };

  const handleTableKey = (event, rowIndex, columnIndex) => {
    if (event.key === "Delete") {
      event.preventDefault();
      event.stopPropagation();

      const nextRow = rowIndex < rows.length - 1 ? rowIndex : rowIndex - 1;
      removeRow(rowIndex);
      if (nextRow >= 0) {
        focusTableCell(nextRow, columnIndex);
      } else {
        addProductRef.current?.focus();
      }
      return;
    }

    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      event.stopPropagation();

      const targetRow = event.key === "ArrowUp" ? rowIndex - 1 : rowIndex + 1;
      if (targetRow >= 0 && targetRow < rows.length) {
        focusTableCell(targetRow, columnIndex);
      }
      return;
    }

    if (event.key !== "Enter") return;
    event.preventDefault();
    event.stopPropagation();

    if (columnIndex === 0) {
      setSelectedProductRow(rowIndex);
      setShowProductList(true);
      return;
    }

    if (columnIndex !== 5) {
      focusTableCell(rowIndex, 5);
      return;
    }

    if (rowIndex < rows.length - 1) {
      focusTableCell(rowIndex + 1, 0);
      return;
    }
    setRows((current) => [...current, createRow()]);
    window.setTimeout(() => focusTableCell(rowIndex + 1, 0), 30);
  };

  const validItems = rows.filter((row) => row.productName.trim());
  const totalQty = validItems.reduce((sum, row) => sum + Number(row.qty || 0), 0);
  const totalAmount = validItems.reduce(
    (sum, row) => sum + Number(row.qty || 0) * Number(row.rate || row.mrp || 0),
    0,
  );

  const handleSave = async (event) => {
    event.preventDefault();
    if (!companyName.trim()) {
      toast.error("Please enter the company name.");
      return;
    }
    if (!invoiceNumber) {
      toast.error("Expiry invoice number has not been generated yet.");
      return;
    }
    if (!validItems.length) {
      toast.error("Please add at least one product.");
      return;
    }
    if (validItems.some((row) => !Number.isFinite(Number(row.qty)) || Number(row.qty) <= 0)) {
      toast.error("Enter a quantity greater than zero for every product.");
      return;
    }

    setSaving(true);
    try {
      const response = await apiFetch(
        isEditMode
          ? `/expiry-return/bill/${encodeURIComponent(invoiceNumber)}`
          : "/expiry-return/bill",
        {
          method: isEditMode ? "PUT" : "POST",
          body: JSON.stringify({
            companyName: companyName.trim(),
            invoiceNumber,
            returnDate: invoiceDate,
            items: validItems.map((row) => ({
              ...row,
              qty: Number(row.qty),
              mrp: Number(row.mrp || 0),
              rate: Number(row.rate || row.mrp || 0),
              amount: Number(row.qty) * Number(row.rate || row.mrp || 0),
            })),
          }),
        },
      );
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || `Failed to ${isEditMode ? "update" : "save"} expiry return`);
      }
      toast.success(
        `Expiry return bill ${result.invoiceNumber || invoiceNumber} ${isEditMode ? "updated" : "saved"} successfully.`,
      );
      navigate("/dashboard/expiry-return", { state: { tab: "expiry" } });
    } catch (error) {
      console.error("Expiry return save error:", error);
      toast.error(error.message || `Failed to ${isEditMode ? "update" : "save"} expiry return`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="dashboard">
      <Sidebar />
      <div className="dashboard-wrapper">
        <Header />
        <main className="dashboard-content">
          <section className="expiry-entry-page">
            <header className="expiry-entry-heading">
              <div>
                <h2 className="expiry-entry-title">
                  {isEditMode ? "Edit Expired Product Return" : "Expired Product Return"}
                </h2>
                <p>
                  {isEditMode
                    ? "Update the expired products returned to the company."
                    : "Create a bill for expired products being returned to the company."}
                </p>
              </div>
              <button
                type="button"
                className="expiry-entry-back"
                onClick={() => navigate("/dashboard/expiry-return", { state: { tab: "expiry" } })}
              >
                <i className="bi bi-arrow-left" /> Back to Expiry Return
              </button>
            </header>

            <form className="expiry-entry-card" onSubmit={handleSave}>
              <div className="expiry-entry-bill-fields">
                <label>
                  Company Name
                  <input
                    ref={companyRef}
                    autoFocus
                    value={companyName}
                    onChange={(event) => setCompanyName(event.target.value)}
                    placeholder="Select or enter company name"
                    required
                    onKeyDown={handleCompanyEnter}
                  />
                </label>
                <label>
                  Invoice Number
                  <input
                    ref={invoiceRef}
                    value={loadingInvoice ? "Generating..." : invoiceNumber}
                    readOnly
                    aria-label="Auto-generated invoice number"
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        dateRef.current?.focus();
                      }
                    }}
                  />
                </label>
                <label>
                  Date
                  <input
                    ref={dateRef}
                    type="date"
                    value={invoiceDate}
                    onChange={(event) => setInvoiceDate(event.target.value)}
                    required
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        focusTableCell(0, 0);
                      }
                    }}
                  />
                </label>
              </div>

              <div className="expiry-entry-table-heading">
                <div>
                  <h3>Product Entry</h3>
                  <p>Add the expired batch and return quantity for each item.</p>
                </div>
                <button
                  ref={addProductRef}
                  type="button"
                  className="expiry-entry-add"
                  onClick={addRow}
                >
                  <i className="bi bi-plus-lg" /> Add product
                </button>
              </div>

              <div className="expiry-entry-table-wrap">
                <table className="expiry-entry-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Product</th>
                      <th>Item Code</th>
                      <th>HSN</th>
                      <th>Batch</th>
                      <th>Exp Date</th>
                      <th>Qty</th>
                      <th>MRP (₹)</th>
                      <th>Rate (₹)</th>
                      <th>Amount (₹)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length === 0 && (
                      <tr>
                        <td colSpan={10} className="expiry-entry-empty">
                          No products added. Use “Add product” to start a return bill.
                        </td>
                      </tr>
                    )}
                    {rows.map((row, index) => (
                      <tr key={index}>
                        <td>{index + 1}</td>
                        <td>
                          <input
                            ref={(element) => {
                              if (!rowRefs.current[index]) rowRefs.current[index] = [];
                              rowRefs.current[index][0] = element;
                            }}
                            value={row.productName}
                            readOnly
                            onKeyDown={(event) => handleTableKey(event, index, 0)}
                            placeholder="Product name"
                            required={Boolean(row.batch || row.qty)}
                          />
                        </td>
                        <td>
                          <input
                            ref={(element) => {
                              if (!rowRefs.current[index]) rowRefs.current[index] = [];
                              rowRefs.current[index][1] = element;
                            }}
                            value={row.itemCode}
                            readOnly
                            onKeyDown={(event) => handleTableKey(event, index, 1)}
                            aria-label={`Item code for row ${index + 1}`}
                          />
                        </td>
                        <td>
                          <input
                            ref={(element) => {
                              if (!rowRefs.current[index]) rowRefs.current[index] = [];
                              rowRefs.current[index][2] = element;
                            }}
                            value={row.hsn}
                            readOnly
                            onKeyDown={(event) => handleTableKey(event, index, 2)}
                            aria-label={`HSN for row ${index + 1}`}
                          />
                        </td>
                        <td>
                          <input
                            ref={(element) => {
                              if (!rowRefs.current[index]) rowRefs.current[index] = [];
                              rowRefs.current[index][3] = element;
                            }}
                            value={row.batch}
                            readOnly
                            onKeyDown={(event) => handleTableKey(event, index, 3)}
                            aria-label={`Batch for row ${index + 1}`}
                          />
                        </td>
                        <td>
                          <input
                            ref={(element) => {
                              if (!rowRefs.current[index]) rowRefs.current[index] = [];
                              rowRefs.current[index][4] = element;
                            }}
                            value={row.expiryDate}
                            readOnly
                            onKeyDown={(event) => handleTableKey(event, index, 4)}
                            aria-label={`Expiry date for row ${index + 1}`}
                          />
                        </td>
                        <td>
                          <input
                            ref={(element) => {
                              if (!rowRefs.current[index]) rowRefs.current[index] = [];
                              rowRefs.current[index][5] = element;
                            }}
                            type="number"
                            min="0.01"
                            step="any"
                            value={row.qty}
                            onChange={(event) => updateRow(index, "qty", event.target.value)}
                            onKeyDown={(event) => handleTableKey(event, index, 5)}
                            placeholder="0"
                          />
                        </td>
                        <td>
                          <input
                            ref={(element) => {
                              if (!rowRefs.current[index]) rowRefs.current[index] = [];
                              rowRefs.current[index][6] = element;
                            }}
                            type="number"
                            value={row.mrp}
                            readOnly
                            onKeyDown={(event) => handleTableKey(event, index, 6)}
                            aria-label={`MRP for row ${index + 1}`}
                          />
                        </td>
                        <td>
                          <input
                            ref={(element) => {
                              if (!rowRefs.current[index]) rowRefs.current[index] = [];
                              rowRefs.current[index][7] = element;
                            }}
                            type="number"
                            value={row.rate}
                            readOnly
                            onKeyDown={(event) => handleTableKey(event, index, 7)}
                            aria-label={`Rate for row ${index + 1}`}
                          />
                        </td>
                        <td className="expiry-entry-amount">
                          {(Number(row.qty || 0) * Number(row.rate || row.mrp || 0)).toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <footer className="expiry-entry-footer">
                <div className="expiry-entry-totals">
                  <span>Total quantity <strong>{totalQty}</strong></span>
                  <span>Total amount <strong>₹{totalAmount.toFixed(2)}</strong></span>
                </div>
                <div className="expiry-entry-actions">
                  <button
                    type="button"
                    className="expiry-entry-cancel"
                    onClick={() => navigate("/dashboard/expiry-return", { state: { tab: "expiry" } })}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="expiry-entry-save" disabled={saving || loadingInvoice}>
                    <i className="bi bi-check2-circle" />
                    {saving
                      ? isEditMode ? "Updating..." : "Saving..."
                      : isEditMode ? "Update Expiry" : "Save Expiry"}
                  </button>
                </div>
              </footer>
            </form>
            <CompanyList
              show={showCompanyList}
              companies={companies}
              onClose={() => {
                setShowCompanyList(false);
                window.setTimeout(() => companyRef.current?.focus(), 30);
              }}
              onSelect={(company) => {
                setCompanyName(company.companyName || "");
                setShowCompanyList(false);
                window.setTimeout(() => invoiceRef.current?.focus(), 100);
              }}
            />
            <ProductList
              show={showProductList}
              reservedItems={rows}
              excludeReservedIndex={selectedProductRow}
              stockRestorationItems={
                isEditMode
                  ? (editExpiryBill.items || []).filter(
                      (item) =>
                        item.stockDeducted === true ||
                        (item.stockDeducted === undefined && item.itemCode),
                    )
                  : []
              }
              onClose={() => {
                setShowProductList(false);
                window.setTimeout(
                  () => rowRefs.current[selectedProductRow]?.[0]?.focus(),
                  30,
                );
              }}
              onSelect={(product) => {
                selectProduct(selectedProductRow, product);
                setShowProductList(false);
                window.setTimeout(
                  () => rowRefs.current[selectedProductRow]?.[5]?.focus(),
                  100,
                );
              }}
            />
          </section>
        </main>
      </div>
    </div>
  );
};

export default ExpiryEntry;
