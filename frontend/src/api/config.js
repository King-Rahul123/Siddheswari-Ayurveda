export const API_BASE_URL =
  import.meta.env?.VITE_API_BASE_URL || "https://dave-hence-instruction-frequently.trycloudflare.com/api";
  // import.meta.env?.VITE_API_BASE_URL || "http://localhost:5000/api";

// Root backend URL without trailing /api
export const BACKEND_URL = API_BASE_URL.replace(/\/api\/?$/, "");

/**
 * Resolves remedy image paths to full public URLs
 */
export const getImageUrl = (img) => {
  if (!img) {
    return "/images/placeholder.png";
  }

  if (typeof img !== "string") {
    return "/images/placeholder.png";
  }

  // Already a full remote URL or inline data/blob URL
  if (
    img.startsWith("http://") ||
    img.startsWith("https://") ||
    img.startsWith("data:") ||
    img.startsWith("blob:")
  ) {
    return img;
  }

  // Backend uploaded remedy or offer image
  if (img.startsWith("/remedies-images") || img.startsWith("/offers-images")) {
    return `${BACKEND_URL}${img}`;
  }

  // Fallback for public frontend assets
  return img;
};

