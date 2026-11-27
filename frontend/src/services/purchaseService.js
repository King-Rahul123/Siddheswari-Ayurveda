import { apiFetch } from "../api/apiClient";

// Generate Purchase ID
export const getNextPurchaseId = async () => {
  const res = await apiFetch("/purchases/next-id");
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || "Failed to generate purchase ID");
  return data.purchaseId;
};

export const getNextStockReceiveInvoiceNo = async () => {
  const res = await apiFetch("/purchases/next-stock-receive-invoice");
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || "Failed to generate stock receive invoice number");
  if (!data.invoiceNo) throw new Error("The stock receive invoice number response is invalid");
  return data.invoiceNo;
};

export const getCurrentStockReceiveInvoiceNo = async () => {
  const res = await apiFetch("/purchases/current-stock-receive-invoice");
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || "Failed to fetch current stock receive invoice number");
  if (!data.invoiceNo) throw new Error("The stock receive invoice number response is invalid");
  return data.invoiceNo;
};

// Save Purchase with Items
export const addPurchase = async (purchaseData, items) => {
  const res = await apiFetch("/purchases", {
    method: "POST",
    body: JSON.stringify({ purchaseData, items })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || "Failed to save purchase");
  return data;
};

// Update Purchase with Stock Recalculations
export const updatePurchase = async (id, purchaseData, items, originalItems) => {
  const res = await apiFetch(`/purchases/${id}`, {
    method: "PUT",
    body: JSON.stringify({ purchaseData, items, originalItems })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || "Failed to update purchase");
  return data;
};

export const subscribePurchases = (callback) => {
  let isMounted = true;

  const fetchPurchases = async () => {
    try {
      const res = await apiFetch("/purchases");
      if (res.ok) {
        const purchases = await res.json();
        if (isMounted) {
          callback(purchases.map((p) => ({
            docId: p.purchaseId || p._id,
            ...p,
            invoiceNo: String(p.invoiceNo || "").toUpperCase(),
          })));
        }
      }
    } catch (err) {
      console.error("Error fetching purchases:", err);
    }
  };

  fetchPurchases();
  const interval = setInterval(fetchPurchases, 3000);

  return () => {
    isMounted = false;
    clearInterval(interval);
  };
};