
import { useState } from "react";
import { jsPDF } from "jspdf";
import { toast } from "react-toastify";
import { getImageUrl } from "../api/config";

const COLORS = {
  green: [10, 46, 35],
  greenLight: [237, 245, 239],
  greenMedium: [31, 91, 67],
  gold: [181, 137, 31],
  goldLight: [248, 241, 220],
  text: [48, 65, 56],
  muted: [115, 130, 120],
  border: [218, 229, 220],
  white: [255, 255, 255],
};

const cleanText = (value, fallback = "") => {
  if (value === null || value === undefined) return fallback;

  return String(value)
    .replace(/[₹]/g, "Rs. ")
    .replace(/[•●]/g, "-")
    .replace(/\s+/g, " ")
    .trim() || fallback;
};

const loadImageForPdf = (imageUrl) =>
  new Promise((resolve) => {
    if (!imageUrl) return resolve(null);

    fetch(imageUrl)
      .then((response) => {
        if (!response.ok) throw new Error("Image unavailable");
        return response.blob();
      })
      .then((blob) => {
        const objectUrl = URL.createObjectURL(blob);
        const image = new Image();

        image.onload = () => {
          try {
            const canvas = document.createElement("canvas");
            canvas.width = 800;
            canvas.height = 800;

            const context = canvas.getContext("2d");
            context.fillStyle = "#edf5ef";
            context.fillRect(0, 0, 800, 800);

            const scale = Math.min(
              700 / image.naturalWidth,
              700 / image.naturalHeight
            );

            const width = image.naturalWidth * scale;
            const height = image.naturalHeight * scale;

            context.drawImage(
              image,
              (800 - width) / 2,
              (800 - height) / 2,
              width,
              height
            );

            URL.revokeObjectURL(objectUrl);
            resolve(canvas.toDataURL("image/jpeg", 0.88));
          } catch {
            URL.revokeObjectURL(objectUrl);
            resolve(null);
          }
        };

        image.onerror = () => {
          URL.revokeObjectURL(objectUrl);
          resolve(null);
        };

        image.src = objectUrl;
      })
      .catch(() => resolve(null));
  });

export default function CatalogFormat({ products = [] }) {
  const [isDownloading, setIsDownloading] = useState(false);

  const downloadCatalog = async () => {
    if (!products.length) {
      toast.info("No products available for the catalog.");
      return;
    }

    setIsDownloading(true);

    try {
      const doc = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
      });

      const pageWidth = 210;
      const cardWidth = 90;
      const cardHeight = 112;
      const cardPositions = [
        [12, 42],
        [108, 42],
        [12, 164],
        [108, 164],
      ];
      const productsPerPage = 4;

      // ---------------- HEADER ----------------

      const drawHeader = (pageNumber) => {
        doc.setFillColor(...COLORS.green);
        doc.rect(0, 0, pageWidth, 34, "F");

        // Gold accent
        doc.setFillColor(...COLORS.gold);
        doc.rect(0, 33, pageWidth, 1.5, "F");

        doc.setTextColor(...COLORS.white);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(19);
        doc.text("SIDDHESWARI AYURVEDA", 105, 13, { align: "center" });

        doc.setFontSize(11);
        doc.setTextColor(226, 211, 165);
        doc.text("Kushpata, Ghatal, Paschim Medinipur | Email: siddheswariayurveda@gmail.com | Mob: 8145322318", 105, 20, { align: "center" });

        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(...COLORS.white);
        doc.text(
          "NATURAL WELLNESS  |  AUTHENTIC CARE",
          105,
          27,
          { align: "center" }
        );

        // Catalog heading
        doc.setTextColor(...COLORS.green);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(12);
        doc.text("PRODUCT COLLECTION", 12, 40);

        doc.setTextColor(...COLORS.muted);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);
        doc.text(
          `PAGE ${pageNumber}  |  ${products.length} PRODUCTS`,
          198,
          40,
          { align: "right" }
        );
      };

      // ---------------- FOOTER ----------------

      const drawFooter = (page, totalPages) => {
        doc.setDrawColor(...COLORS.border);
        doc.setLineWidth(0.4);
        doc.line(12, 283, 198, 283);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(8);
        doc.setTextColor(...COLORS.green);
        doc.text("SIDDHESWARI AYURVEDA", 12, 289);

        doc.setFont("helvetica", "normal");
        doc.setTextColor(...COLORS.muted);
        doc.setFontSize(7);
        doc.text(
          "Your journey towards natural wellness",
          105,
          289,
          { align: "center" }
        );

        doc.text(
          `${page} / ${totalPages}`,
          198,
          289,
          { align: "right" }
        );
      };

      // ---------------- PRODUCT CARD ----------------
      
      const drawProductCard = async (product, cardX, cardY) => {
        const name = cleanText(
          product.name || product.productName,
          "Unnamed Product"
        );

        const category = Array.isArray(product.category)
          ? product.category.map((item) => cleanText(item)).join(", ")
          : cleanText(product.category, "Ayurvedic Product");

        const price = cleanText(
          product.price ?? (product.mrp ? `Rs. ${product.mrp}` : "On request")
        );

        const weight = cleanText(
          product.specifications?.weight || product.packaging,
          "Standard Pack"
        );

        // const ingredients = cleanText(
        //   product.specifications?.keyIngredients,
        //   "Authentic Ayurvedic extracts"
        // );

        const benefits = cleanText(
          product.specifications?.benefits,
          "Supports natural health and vitality"
        );

        const description = cleanText(
          product.description,
          benefits
        );

        const imageData = await loadImageForPdf(getImageUrl(product.image));

        // CARD BACKGROUND: 90 x 112 mm
        doc.setFillColor(...COLORS.white);
        doc.setDrawColor(...COLORS.border);
        doc.setLineWidth(0.4);

        doc.roundedRect(
          cardX,
          cardY,
          cardWidth,
          cardHeight,
          3,
          3,
          "FD"
        );

        // GOLD ACCENT
        doc.setFillColor(...COLORS.gold);
        doc.rect(
          cardX,
          cardY + 3,
          1.5,
          cardHeight - 6,
          "F"
        );

        // IMAGE BACKGROUND: 76 x 45 mm
        doc.setFillColor(...COLORS.greenLight);

        doc.roundedRect(
          cardX + 7,
          cardY + 7,
          76,
          45,
          2,
          2,
          "F"
        );

        // SQUARE IMAGE: 41 x 41 mm, centered
        if (imageData) {
          doc.addImage(
            imageData,
            "JPEG",
            cardX + 24.5,
            cardY + 9,
            41,
            41
          );
        } else {
          doc.setFont("helvetica", "bold");
          doc.setFontSize(7);
          doc.setTextColor(...COLORS.muted);

          doc.text(
            "IMAGE UNAVAILABLE",
            cardX + 45,
            cardY + 32,
            { align: "center" }
          );
        }

        // PRODUCT NAME
        doc.setFont("helvetica", "bold");
        doc.setFontSize(11);
        doc.setTextColor(...COLORS.green);

        const nameLines = doc.splitTextToSize(
          name,
          cardWidth - 14
        );

        doc.text(
          nameLines.slice(0, 1),
          cardX + 7,
          cardY + 58
        );

        // CATEGORY
        doc.setFont("helvetica", "bold");
        doc.setFontSize(7);
        doc.setTextColor(...COLORS.gold);

        doc.text(
          doc.splitTextToSize(
            category.toUpperCase(),
            cardWidth - 14
          ).slice(0, 1),
          cardX + 7,
          cardY + 63
        );

        // PRICE
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.setTextColor(...COLORS.greenMedium);

        doc.text(
          price,
          cardX + 7,
          cardY + 68
        );

        // PACK SIZE
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);
        doc.setTextColor(...COLORS.muted);

        doc.text(
          `Pack: ${weight}`,
          cardX + 7,
          cardY + 73
        );

        // PRODUCT DESCRIPTION
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.setTextColor(...COLORS.text);

        const descriptionLines = doc.splitTextToSize(description, 70);

        doc.text(
          descriptionLines.slice(0, 4),
          cardX + 7,
          cardY + 79
        );

        // PRODUCT BENEFITS - GOLD ACCENT PANEL
        const panelX = cardX + 7;
        const panelY = cardY + 96;
        const panelWidth = 76;
        const panelHeight = 12;

        doc.setFillColor(...COLORS.gold);
        doc.roundedRect(
          panelX,
          panelY,
          panelWidth,
          panelHeight,
          2,
          2,
          "F"
        );

        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);
        doc.setTextColor(...COLORS.white);

        const benefitLines = doc.splitTextToSize(
          benefits,
          panelWidth - 6
        );

        // Maximum 2 lines
        const visibleBenefits = benefitLines.slice(0, 2);

        // Center text vertically inside panel
        const lineHeight = 3.2;
        const totalTextHeight = visibleBenefits.length * lineHeight;

        const textY =
          panelY + (panelHeight - totalTextHeight) / 2 + 2.2;

        doc.text(
          visibleBenefits,
          panelX + 3,
          textY,
          {
            lineHeightFactor: 1.2,
          }
        );
      };

      // ---------------- GENERATE PAGES ----------------

      const totalPages = Math.ceil(products.length / productsPerPage);

      for (let page = 0; page < totalPages; page += 1) {
        if (page > 0) doc.addPage();

        drawHeader(page + 1);

        const startIndex = page * productsPerPage;

        const pageProducts = products.slice(
          startIndex,
          startIndex + productsPerPage
        );

        for (let i = 0; i < pageProducts.length; i += 1) {
          await drawProductCard(
            pageProducts[i],
            cardPositions[i][0],
            cardPositions[i][1],
            startIndex + i
          );
        }

        drawFooter(page + 1, totalPages);
      }

      doc.save("Siddheswari-Ayurveda-Product-Catalog.pdf");

      toast.success("Your premium product catalog is ready!");
    } catch (error) {
      console.error("Catalog PDF error:", error);
      toast.error("Unable to generate product catalog.");
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <button
      type="button"
      className="btn-catalog-download"
      onClick={downloadCatalog}
      disabled={products.length === 0 || isDownloading}
    >
      <i
        className={
          isDownloading
            ? "bi bi-hourglass-split"
            : "bi bi-file-earmark-pdf-fill"
        }
      />

      {isDownloading ? "Preparing Catalog..." : "Download Product Catalog"}
    </button>
  );
}
