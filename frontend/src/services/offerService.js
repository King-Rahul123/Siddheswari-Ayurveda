import { apiFetch } from "../api/apiClient";

const parseResponseBody = async (res) => {
  const raw = await res.text();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return { message: raw || "Server returned an invalid response" };
  }
};

export const getOfferTimestamp = (offer) => {
  if (offer?.createdAt) {
    const parsed = new Date(offer.createdAt).getTime();
    if (!Number.isNaN(parsed)) return parsed;
  }
  return Number(offer?.id || 0);
};

export const sortOffersNewestFirst = (offers) => {
  if (!Array.isArray(offers)) return [];
  return [...offers].sort((a, b) => getOfferTimestamp(b) - getOfferTimestamp(a));
};

export const filterActiveOffers = (offers) => {
  if (!Array.isArray(offers)) return [];

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const todayEnd = new Date();
  todayEnd.setHours(23, 59, 59, 999);

  const active = offers.filter((offer) => {
    if (!offer || offer.isActive === false) return false;
    if (!offer.title || !offer.description || !offer.discount) return false;

    if (
      offer.startDate &&
      String(offer.startDate).trim().toLowerCase() !== "no start date"
    ) {
      const startDate = new Date(`${String(offer.startDate).trim()}T00:00:00`);
      if (Number.isNaN(startDate.getTime()) || startDate > todayEnd) {
        return false;
      }
    }

    if (
      !offer.validUntil ||
      String(offer.validUntil).trim().toLowerCase() === "no expiry"
    ) {
      return true;
    }

    const expiryDate = new Date(`${String(offer.validUntil).trim()}T23:59:59.999`);
    return !Number.isNaN(expiryDate.getTime()) && expiryDate >= todayStart;
  });

  return sortOffersNewestFirst(active);
};

export const getOffers = async ({ activeOnly = false } = {}) => {
  const endpoint = activeOnly ? "/offers?active=true" : "/offers";
  const res = await apiFetch(endpoint);
  const data = await parseResponseBody(res);
  if (!res.ok) throw new Error(data.message || "Failed to fetch offers");
  return Array.isArray(data) ? data : [];
};

export const createOffer = async (offerData) => {
  const body =
    offerData instanceof FormData ? offerData : JSON.stringify(offerData);

  const res = await apiFetch("/offers", {
    method: "POST",
    body,
  });

  const data = await parseResponseBody(res);
  if (!res.ok) throw new Error(data.message || "Failed to upload offer");
  return data;
};

export const updateOffer = async (id, updates) => {
  const res = await apiFetch(`/offers/${id}`, {
    method: "PATCH",
    body: JSON.stringify(updates),
  });

  const data = await parseResponseBody(res);
  if (!res.ok) throw new Error(data.message || "Failed to update offer");
  return data;
};

export const deleteOffer = async (id) => {
  const res = await apiFetch(`/offers/${id}`, {
    method: "DELETE",
  });

  const data = await parseResponseBody(res);
  if (!res.ok) throw new Error(data.message || "Failed to delete offer");
  return data;
};

export const subscribeOffers = (
  callback,
  { activeOnly = false, intervalMs = 5000 } = {}
) => {
  let isMounted = true;

  const fetchOffersList = async () => {
    try {
      const offers = await getOffers({ activeOnly });
      if (isMounted) {
        callback(offers);
      }
    } catch (err) {
      console.error("Error fetching offers subscription:", err);
    }
  };

  fetchOffersList();
  const interval = window.setInterval(fetchOffersList, intervalMs);
  window.addEventListener("ayurveda-offer-updated", fetchOffersList);

  return () => {
    isMounted = false;
    window.clearInterval(interval);
    window.removeEventListener("ayurveda-offer-updated", fetchOffersList);
  };
};
