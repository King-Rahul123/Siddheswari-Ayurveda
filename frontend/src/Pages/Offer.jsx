import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import Header from "../Components/Header";
import Sidebar from "../Components/Sidebar";
import { getImageUrl } from "../api/config";
import {
  createOffer,
  deleteOffer,
  sortOffersNewestFirst,
  subscribeOffers,
} from "../services/offerService";
import "../CSS/Offer.css";

const INITIAL_FORM = {
  title: "",
  description: "",
  discount: "",
  startDate: "",
  validUntil: "",
};

export default function Offer() {
  const [offers, setOffers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const [formData, setFormData] = useState(INITIAL_FORM);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState("");
  const fileInputRef = useRef(null);

  useEffect(() => {
    let initialLoad = true;
    const unsubscribe = subscribeOffers((data) => {
      setOffers(sortOffersNewestFirst(data));
      if (initialLoad) {
        setIsLoading(false);
        initialLoad = false;
      }
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    return () => {
      if (imagePreview && imagePreview.startsWith("blob:")) {
        URL.revokeObjectURL(imagePreview);
      }
    };
  }, [imagePreview]);

  const handleInputChange = (event) => {
    const { name, value } = event.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const clearSelectedImage = () => {
    if (imagePreview && imagePreview.startsWith("blob:")) {
      URL.revokeObjectURL(imagePreview);
    }
    setImageFile(null);
    setImagePreview("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleImageUpload = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (imagePreview && imagePreview.startsWith("blob:")) {
      URL.revokeObjectURL(imagePreview);
    }
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting) return;

    if (!formData.title.trim() || !formData.description.trim() || !formData.discount.trim()) {
      toast.error("Please fill in the offer title, description, and discount.");
      return;
    }

    if (
      formData.startDate &&
      formData.validUntil &&
      formData.validUntil < formData.startDate
    ) {
      toast.error("Valid until date must be on or after starting date.");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = new FormData();
      payload.append("title", formData.title.trim());
      payload.append("description", formData.description.trim());
      payload.append("discount", formData.discount.trim());
      payload.append("startDate", formData.startDate || "No start date");
      payload.append("validUntil", formData.validUntil || "No expiry");
      if (imageFile) {
        payload.append("imageFile", imageFile);
      }

      const result = await createOffer(payload);
      if (result?.offer) {
        setOffers((prev) => sortOffersNewestFirst([result.offer, ...prev]));
      }
      window.dispatchEvent(new Event("ayurveda-offer-updated"));

      setFormData(INITIAL_FORM);
      clearSelectedImage();
      toast.success("Offer uploaded successfully.");
    } catch (err) {
      toast.error(err.message || "Failed to upload offer.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (offer) => {
    const offerId = offer?._id || offer?.id;
    if (!offerId || deletingId) return;

    setDeletingId(offerId);
    try {
      await deleteOffer(offerId);
      setOffers((prev) => prev.filter((item) => (item._id || item.id) !== offerId));
      window.dispatchEvent(new Event("ayurveda-offer-updated"));
      toast.success("Offer deleted successfully.");
    } catch (err) {
      toast.error(err.message || "Failed to delete offer.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="dashboard">
      <Sidebar />

      <div className="dashboard-wrapper">
        <Header />

        <main className="dashboard-content">
          <div className="offer-page-header">
            <div>
              <p className="offer-page-kicker">Marketing</p>
              <h2>Offers & Promotions</h2>
            </div>
          </div>

          <div className="offer-layout">
            <section className="offer-upload-panel offer-row">
              <div className="offer-panel-header">
                <div>
                  <h3>Upload New Offer</h3>
                  <span>Create and publish a new offer</span>
                </div>

                <i className="bi bi-cloud-upload-fill offer-header-icon"></i>
              </div>

              <form onSubmit={handleSubmit} className="offer-form">
                <div className="offer-form-column">
                  <div className="form-group">
                    <label>
                      <i className="bi bi-percent"></i>
                      Discount
                    </label>

                    <input
                      type="text"
                      name="discount"
                      value={formData.discount}
                      onChange={handleInputChange}
                      placeholder="e.g. 20% OFF"
                    />
                  </div>

                  <div className="form-group">
                    <label>
                      <i className="bi bi-calendar-event-fill"></i>
                      Starting Date
                    </label>
                    <input
                      type="date"
                      name="startDate"
                      value={formData.startDate}
                      onChange={handleInputChange}
                    />
                  </div>

                  <div className="form-group">
                    <label>
                      <i className="bi bi-calendar-event-fill"></i>
                      Valid Till
                    </label>

                    <input
                      type="date"
                      name="validUntil"
                      value={formData.validUntil}
                      onChange={handleInputChange}
                    />
                  </div>
                </div>

                <div className="offer-form-column offer-description-column">
                  <div className="form-group">
                    <label>
                      <i className="bi bi-tag-fill"></i>
                      Offer Title
                    </label>

                    <input
                      type="text"
                      name="title"
                      value={formData.title}
                      onChange={handleInputChange}
                      placeholder="e.g. Ayurveda Wellness Weekend"
                    />
                  </div>

                  <div className="form-group description-group">
                    <label>
                      <i className="bi bi-text-paragraph"></i>
                      Description
                    </label>
                    <textarea
                      name="description"
                      value={formData.description}
                      onChange={handleInputChange}
                      rows="5"
                      placeholder="Describe the offer for your customers..."
                    />
                  </div>
                </div>

                <div className="offer-form-column">
                  <div className="form-group offer-image-group">
                    <label>
                      <i className="bi bi-image-fill"></i>
                      Offer Image
                    </label>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                    />
                  </div>

                  {imagePreview && (
                    <div className="offer-preview-box">
                      <img src={imagePreview} alt="Offer preview" />

                      <button
                        type="button"
                        className="remove-preview-btn"
                        onClick={clearSelectedImage}
                        aria-label="Remove image preview"
                      >
                        <i className="bi bi-x"></i>
                      </button>
                    </div>
                  )}

                  <button
                    type="submit"
                    className="offer-submit-btn"
                    disabled={isSubmitting}
                  >
                    <i className="bi bi-cloud-upload-fill"></i>
                    {isSubmitting ? "Uploading..." : "Upload Offer"}
                  </button>
                </div>
              </form>
            </section>

            {/* ==============================
                ROW 2 - ALL OFFERS
            =============================== */}
            <section className="offer-list-panel offer-row">
              <div className="offer-panel-header">
                <div>
                  <h3>All Offers</h3>
                  <span>
                    {offers.length} {offers.length === 1 ? "offer" : "offers"}
                  </span>
                </div>

                <i className="bi bi-grid-3x3-gap-fill offer-header-icon"></i>
              </div>

              <div className="offer-grid">
                {isLoading ? (
                  <div className="no-offers">
                    <i className="bi bi-hourglass-split"></i>
                    <h4>Loading offers...</h4>
                    <p>Fetching saved offers from the database.</p>
                  </div>
                ) : offers.length > 0 ? (
                  sortOffersNewestFirst(offers).map((offer, index) => {
                    const offerId = offer._id || offer.id;
                    const isDeleting = deletingId === offerId;
                    return (
                      <article key={offerId} className="offer-card">
                        <div className="offer-image-wrap">
                          {offer.image ? (
                            <img
                              src={getImageUrl(offer.image)}
                              alt={offer.title}
                            />
                          ) : (
                            <div
                              className="offer-image-placeholder"
                              aria-label="No offer image"
                            >
                              <i className="bi bi-image"></i>
                            </div>
                          )}

                          <span className="offer-badge">{offer.discount}</span>

                          {index === 0 && (
                            <span className="offer-new-badge">NEW</span>
                          )}
                        </div>

                        <div className="offer-card-body">
                          <h4>{offer.title}</h4>

                          <p>{offer.description}</p>

                          <div className="offer-meta">
                            <span>
                              <i className="bi bi-calendar-event"></i>{" "}
                              {offer.startDate &&
                                offer.startDate !== "No start date" && (
                                  <>Starts: {offer.startDate} | </>
                                )}
                              Valid until: {offer.validUntil || "No expiry"}
                            </span>

                            <button
                              type="button"
                              className="offer-delete-btn"
                              onClick={() => handleDelete(offer)}
                              disabled={isDeleting}
                              aria-label={`Delete ${offer.title}`}
                              title="Delete offer"
                            >
                              <i className="bi bi-trash3"></i>
                              {isDeleting ? "Deleting..." : "Delete"}
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })
                ) : (
                  <div className="no-offers">
                    <i className="bi bi-gift"></i>

                    <h4>No offers available</h4>

                    <p>Upload your first offer using the form above.</p>
                  </div>
                )}
              </div>
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}
