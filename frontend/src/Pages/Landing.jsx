import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { addPatient } from '../services/patientService';
import { subscribeRemedies } from '../services/remedyService';
import { subscribeDoctors } from '../services/doctorService';
import { DEFAULT_DOCTORS, SHOW_MULTIPLE_DOCTORS } from '../data/doctorsData';
import { getImageUrl } from '../api/config';
import { toast } from 'react-toastify';

import HolidayTheme from '../holiday/HolidayTheme';
import HolidayHat from '../holiday/HolidayHat';
import { isHolidayActive } from '../holiday/getHoliday';
import '../CSS/Landing.css';

const OFFER_STORAGE_KEY = 'ayurveda-user-offers';

function getLatestOffer() {
  try {
    const savedOffers = JSON.parse(
      localStorage.getItem(OFFER_STORAGE_KEY) || '[]'
    );

    if (!Array.isArray(savedOffers) || savedOffers.length === 0) {
      return null;
    }

    const today = new Date();
    today.setHours(23, 59, 59, 999);

    const activeOffers = savedOffers.filter((offer) => {
      if (!offer || !offer.title || !offer.description || !offer.discount) {
        return false;
      }

      if (
        !offer.validUntil ||
        String(offer.validUntil).toLowerCase() === 'no expiry'
      ) {
        return true;
      }

      const expiryDate = new Date(`${offer.validUntil}T23:59:59`);

      return (
        !Number.isNaN(expiryDate.getTime()) &&
        expiryDate >= today
      );
    });

    return (
      [...activeOffers].sort(
        (first, second) =>
          Number(second.id || 0) - Number(first.id || 0)
      )[0] || null
    );
  } catch {
    return null;
  }
}

function Landing() {
  const navigate = useNavigate();
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [bookingSuccess, setBookingSuccess] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [bookingForm, setBookingForm] = useState({ patientName: '', phone: '', notes: '' });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const [displayedProducts, setDisplayedProducts] = useState([]);
  const hasSelectedProducts = useRef(false);

  // Doctors & Speciality States
  const [doctorsList, setDoctorsList] = useState(DEFAULT_DOCTORS);
  const [selectedSpeciality, setSelectedSpeciality] = useState('All');
  const [selectedDoctorId, setSelectedDoctorId] = useState(DEFAULT_DOCTORS[0].id);
  const [isDoctorSwitching, setIsDoctorSwitching] = useState(false);

  // Dynamic syncing of doctors from database (if available)
  useEffect(() => {
    const unsubscribe = subscribeDoctors((apiDocs) => {
      if (Array.isArray(apiDocs) && apiDocs.length > 0) {
        setDoctorsList((prevDocs) => {
          const merged = [...DEFAULT_DOCTORS];
          apiDocs.forEach((doc) => {
            const existingIdx = merged.findIndex(
              (d) =>
                d.doctorCode === doc.doctorCode ||
                (d.doctorName && doc.doctorName && d.doctorName.trim().toLowerCase() === doc.doctorName.trim().toLowerCase())
            );

            if (existingIdx >= 0) {
              merged[existingIdx] = {
                ...merged[existingIdx],
                ...doc,
                image: doc.photo || doc.image || merged[existingIdx].image,
                timetable: merged[existingIdx].timetable,
                expertise: merged[existingIdx].expertise,
              };
            } else {
              const spec = doc.specialization || "General";
              merged.push({
                id: doc.doctorCode || doc._id || `dr-${Date.now()}`,
                doctorCode: doc.doctorCode || `DR${merged.length + 1}`,
                doctorName: doc.doctorName?.startsWith("Dr.") ? doc.doctorName : `Dr. ${doc.doctorName || 'Specialist'}`,
                title: `${spec} Specialist & Ayurvedic Physician`,
                speciality: spec,
                specialityLabel: `${spec} (Ayurveda)`,
                qualifications: doc.qualification || "B.A.M.S. | Ayurvedic Physician",
                experience: doc.age ? `${Math.max(5, Number(doc.age) - 26)}+` : "15+",
                experienceText: "Years Experience",
                image: doc.photo || (doc.gender === "Female" ? "/images/doctor_vision.jpg" : "/images/doctor.png"),
                bio: `${doc.doctorName} is a certified Ayurvedic doctor specializing in ${spec}, providing personalized consultations and natural healing at Siddheswari Ayurveda.`,
                timetable: [
                  { day: "Monday to Saturday", time: "10:00 AM – 02:00 PM", badge: "OPD Session", icon: "bi-clock" },
                  { day: "Evening Session", time: "05:00 PM – 07:30 PM", badge: "Consultation", icon: "bi-sun" }
                ],
                expertise: [spec, "Nadi Pariksha", "Dosha Balancing", "Herbal Prescriptions"],
                fee: "₹300"
              });
            }
          });
          return merged;
        });
      }
    });

    return unsubscribe;
  }, []);

  // Compute available unique specialities with counts
  const availableSpecialities = [
    { key: "All", label: "All Specialities", icon: "bi-grid-fill" },
    { key: "Vision", label: "Vision", icon: "bi-eye-fill" },
    { key: "Rheumatology", label: "Rheumatology", icon: "bi-universal-access" },
    { key: "Neurology", label: "Neurology", icon: "bi-activity" },
    ...Array.from(
      new Set(
        doctorsList
          .map((d) => d.speciality)
          .filter((s) => s && !["Vision", "Rheumatology", "Neurology"].includes(s))
      )
    ).map((spec) => ({
      key: spec,
      label: spec,
      icon: "bi-patch-check-fill"
    }))
  ];

  const getSpecialityCount = (specKey) => {
    if (specKey === "All") return doctorsList.length;
    return doctorsList.filter(
      (d) => (d.speciality || "").toLowerCase() === specKey.toLowerCase()
    ).length;
  };

  const filteredDoctors = doctorsList.filter((doc) => {
    if (selectedSpeciality === "All") return true;
    return (doc.speciality || "").toLowerCase() === selectedSpeciality.toLowerCase();
  });

  // Feature Lock: false = show only Dr. Subham Maity; true = unlock multi-doctor & specialities
  const isMultiDoctorUnlocked = Boolean(
    SHOW_MULTIPLE_DOCTORS ||
    (typeof window !== 'undefined' && (
      new URLSearchParams(window.location.search).get('doctors') === 'all' ||
      new URLSearchParams(window.location.search).get('multidoctor') === 'true' ||
      localStorage.getItem('ayurveda_unlock_doctors') === 'true'
    ))
  );

  const activeDoctor = isMultiDoctorUnlocked
    ? (doctorsList.find((d) => d.id === selectedDoctorId || d.doctorCode === selectedDoctorId) || filteredDoctors[0] || DEFAULT_DOCTORS[0])
    : DEFAULT_DOCTORS[0];

  const handleSpecialityChange = (specKey) => {
    setSelectedSpeciality(specKey);
    setIsDoctorSwitching(true);
    setTimeout(() => setIsDoctorSwitching(false), 380);

    const matching = doctorsList.filter((doc) => {
      if (specKey === "All") return true;
      return (doc.speciality || "").toLowerCase() === specKey.toLowerCase();
    });

    if (
      matching.length > 0 &&
      !matching.some(
        (d) => d.id === selectedDoctorId || d.doctorCode === selectedDoctorId
      )
    ) {
      setSelectedDoctorId(matching[0].id || matching[0].doctorCode);
    }
  };

  const handleSelectDoctor = (docId) => {
    setSelectedDoctorId(docId);
    setIsDoctorSwitching(true);
    setTimeout(() => setIsDoctorSwitching(false), 380);

    const doc = doctorsList.find((d) => d.id === docId || d.doctorCode === docId);
    if (
      doc &&
      selectedSpeciality !== "All" &&
      (doc.speciality || "").toLowerCase() !== selectedSpeciality.toLowerCase()
    ) {
      setSelectedSpeciality(doc.speciality);
    }
  };

  const [currentOffer, setCurrentOffer] = useState(getLatestOffer);
  const [showOffer, setShowOffer] = useState(Boolean(getLatestOffer()));
  const latestOfferId = useRef(currentOffer?.id || null);

  useEffect(() => {
    const refreshOffer = () => {
      const latestOffer = getLatestOffer();

      if (!latestOffer) {
        latestOfferId.current = null;
        setCurrentOffer(null);
        setShowOffer(false);
        return;
      }

      if (latestOffer.id !== latestOfferId.current) {
        latestOfferId.current = latestOffer.id;
        setCurrentOffer(latestOffer);
        setShowOffer(true);
      }
    };

    refreshOffer();

    window.addEventListener('storage', refreshOffer);
    window.addEventListener('ayurveda-offer-updated', refreshOffer);

    const offerSyncTimer = window.setInterval(refreshOffer, 1500);

    return () => {
      window.removeEventListener('storage', refreshOffer);
      window.removeEventListener('ayurveda-offer-updated', refreshOffer);
      window.clearInterval(offerSyncTimer);
    };
  }, []);

  // During a holiday the gift shows the offer, so the normal popup stays hidden
  const holidayActive = isHolidayActive();

  const closeOffer = () => {
    setShowOffer(false);
  };

  const reopenOffer = () => {
    setShowOffer(true);
  };

  useEffect(() => {
    const unsubscribe = subscribeRemedies((remedies) => {
      const remedyList = Array.isArray(remedies) ? remedies : [];

      if (!hasSelectedProducts.current && remedyList.length > 0) {
        const shuffledRemedies = [...remedyList];
        for (let index = shuffledRemedies.length - 1; index > 0; index -= 1) {
          const randomIndex = Math.floor(Math.random() * (index + 1));
          [shuffledRemedies[index], shuffledRemedies[randomIndex]] = [
            shuffledRemedies[randomIndex],
            shuffledRemedies[index],
          ];
        }

        setDisplayedProducts(shuffledRemedies.slice(0, 3));
        hasSelectedProducts.current = true;
      }
    });

    return unsubscribe;
  }, []);

  // Extracted treatments from doctor liflet.jpg
  const treatmentsList = [
    { id: "t1", title: "Gastric & Acidity", icon: "bi-lightning-charge" },
    { id: "t2", title: "High Blood Pressure", icon: "bi-activity" },
    { id: "t3", title: "Vascular Problems", icon: "bi-heart-pulse" },
    { id: "t4", title: "Fatty Liver", icon: "bi-clipboard-pulse" },
    { id: "t5", title: "Skin Problems", icon: "bi-stars" },
    { id: "t6", title: "Kidney Stones", icon: "bi-droplet" },
    { id: "t7", title: "Thyroid Problems", icon: "bi-person-badge" },
    { id: "t8", title: "Migraine", icon: "bi-bandaid" },
    { id: "t9", title: "PCOS / PCOD", icon: "bi-gender-female" },
    { id: "t10", title: "Irregular Menstruation", icon: "bi-calendar-heart" },
    { id: "t11", title: "Joint Pain", icon: "bi-universal-access" },
    { id: "t12", title: "Heart Disease Risk", icon: "bi-heartbreak" },
    { id: "t13", title: "Cholesterol Risk", icon: "bi-shield-check" },
    { id: "t14", title: "Cold, Cough & Allergies", icon: "bi-thermometer-half" },
    { id: "t15", title: "Immunity Boosting", icon: "bi-shield-plus" },
    { id: "t16", title: "Insomnia & Stroke", icon: "bi-moon-stars" },
    { id: "t17", title: "Low Sperm Count", icon: "bi-gender-male" },
  ];

  const handleBookConsultation = async (e) => {
    e.preventDefault();
    const nameVal = (bookingForm.patientName || '').trim();
    const phoneVal = (bookingForm.phone || '').trim();

    if (!nameVal || !phoneVal) return;

    setBookingError('');
    setIsSubmitting(true);
    try {
      await addPatient({
        patientName: nameVal,
        phone: phoneVal,
        doctor: activeDoctor?.doctorName || "",
        doctorCode: activeDoctor?.doctorCode || "",
        disease: activeDoctor?.speciality || "",
        appointmentDate: new Date().toISOString().split("T")[0],
        notes: bookingForm.notes
          ? `${bookingForm.notes} (Doctor: ${activeDoctor?.doctorName} [${activeDoctor?.speciality}])`
          : `Requested appointment with ${activeDoctor?.doctorName} (${activeDoctor?.speciality})`,
        status: "Scheduled"
      });
      setBookingSuccess(true);
      setBookingForm({ patientName: '', phone: '', notes: '' });
      setTimeout(() => setBookingSuccess(false), 6000);
    } catch (err) {
      console.error("Booking submission error:", err);
      setBookingError(err.message || 'Failed to submit appointment request. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="landing-layout light-theme">
      {/* Background Magical Ambient Effects */}
      <div className="magical-orb orb-1"></div>
      <div className="magical-orb orb-2"></div>
      <div className="magical-orb orb-3"></div>

      {/* Navigation Bar */}
      <nav className="top-nav glass-nav">
        <div className="nav-brand" onClick={() => navigate('/')}>
          <img src="/logo2.png" alt="Siddheswari Ayurveda Logo" className="brand-logo-img" />
          <div className="brand-text-container">
            <span className="brand-title text-base sm:text-xl lg:text-2xl">Siddheswari</span>
            <span className="brand-subtitle text-[10px] sm:text-xs">AYURVEDA</span>
          </div>
        </div>

        <div className={`nav-links ${mobileMenuOpen ? 'open' : ''}`}>
          <a href="#about" onClick={() => setMobileMenuOpen(false)}>Philosophy</a>
          <a href="#doctor" onClick={() => setMobileMenuOpen(false)}>Doctors</a>
          <a href="#timetable" className="md:hidden" onClick={() => setMobileMenuOpen(false)}>Visiting Hours</a>
          <a href="#treatments" onClick={() => setMobileMenuOpen(false)}>Treatments</a>
          <a href="#remedies" onClick={() => setMobileMenuOpen(false)}>Remedies</a>
          <a href="#location" onClick={() => setMobileMenuOpen(false)}>Ghatal Clinic</a>
          {/* <a href="/shop" onClick={() => setMobileMenuOpen(false)}>Shop</a> */}
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              setMobileMenuOpen(false);
              toast.info("Shop is currently under development 🚧", {
                position: "bottom-right",
                autoClose: 2500,
              });
            }}
          >
            Shop
          </a>
          <button className="gold-portal-btn block md:hidden" onClick={() => navigate('/login')}>
            <i className="bi bi-person-circle"></i> Log In
          </button>
        </div>

        <div className="nav-actions">
          <button className="gold-portal-btn hidden md:block" onClick={() => navigate('/login')}>
            <i className="bi bi-person-circle"></i> Log In
          </button>
          <button 
            className="mobile-menu-toggle" 
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle menu"
          >
            <i className={`bi ${mobileMenuOpen ? 'bi-x-lg' : 'bi-list'}`}></i>
          </button>
        </div>
      </nav>

      {/* Hero Section */}
      <header className="hero-section" id="hero">
        <div className="hero-wrapper">
          <div className="hero-content">
            <div className="kicker-badge">
              <i className="bi bi-stars"></i>
              <span>100% Pure, Natural & Time-Tested Ayurvedic Healing</span>
            </div>
            
            <h1 className="hero-heading">
              <HolidayHat />Ancient Wisdom <br />
              <span className="gold-shimmer-text">
                <HolidayHat />Magical Natural{' '}
                <span style={{ whiteSpace: 'nowrap' }}><HolidayHat />Healing</span>
              </span>
            </h1>

            <p className="hero-description">
              Welcome to <strong>Siddheswari Ayurveda</strong> at Ghatal. We restore harmony to body, mind, and spirit through authentic Nadi Pariksha, classical Panchakarma therapies, and pure herbal formulations crafted from nature's rarest botanicals.
            </p>

            <div className="hero-actions">
              <a href="#timetable" className="btn-gold-primary">
                <i className="bi bi-calendar-check-fill"></i> Book Doctor Consultation
              </a>
              <a href="#remedies" className="btn-glass-secondary">
                <i className="bi bi-flower1"></i> Explore Pure Remedies
              </a>
            </div>

            {/* Quick Stats Grid */}
            <div className="hero-stats-grid">
              <div className="stat-card">
                <span className="stat-num">50+</span>
                <span className="stat-label">Years Heritage</span>
              </div>
              <div className="stat-card">
                <span className="stat-num">100%</span>
                <span className="stat-label">Pure Organic Botanicals</span>
              </div>
              <div className="stat-card">
                <span className="stat-num">15,000+</span>
                <span className="stat-label">Patients Healed</span>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Philosophy & Trust Banner */}
      <section className="philosophy-section" id="about">
        <div className="container">
          <div className="section-title-wrap">
            <span className="section-kicker">Our Sacred Roots</span>
            <h2>Pure. Natural. Trusted.</h2>
            <div className="gold-divider"></div>
          </div>

          <div className="philosophy-grid">
            <div className="philosophy-card">
              <div className="card-icon-box">
                <i className="bi bi-leaf"></i>
              </div>
              <h3>100% Pure Herbs</h3>
              <p>Hand-harvested from pristine organic herbal gardens, ensuring uncompromised potency and zero synthetic chemicals.</p>
            </div>

            <div className="philosophy-card">
              <div className="card-icon-box">
                <i className="bi bi-person-badge-fill"></i>
              </div>
              <h3>Nadi Pariksha Experts</h3>
              <p>Precise pulse diagnosis uncovering internal dosha imbalances (Vata, Pitta, Kapha) before symptoms manifest.</p>
            </div>

            <div className="philosophy-card">
              <div className="card-icon-box">
                <i className="bi bi-award-fill"></i>
              </div>
              <h3>GMP & Ayush Standard</h3>
              <p>Rigorous quality controls following traditional Samhita scriptures combined with modern purity standards.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Doctor & Timetable Section */}
      <section className="doctor-section" id="doctor">
        <div className="container">
          {/* Multi-Doctor Header & Controls (Only visible when unlocked) */}
          {isMultiDoctorUnlocked && (
            <>
              {/* Section Header */}
              <div className="doctor-section-header">
                <span className="section-kicker">
                  <i className="bi bi-patch-check-fill"></i> Vaidya Ratna & Specialists
                </span>
                <h2>Our Esteemed Ayurvedic Physicians</h2>
                <p className="section-subtext">
                  Consult with distinguished Vaidyas and specialized Ayurvedic doctors offering personalized, root-cause healing across Vision, Rheumatology, Neurology, and holistic Panchakarma therapies.
                </p>
                <div className="gold-divider"></div>
              </div>

              {/* Speciality Filter Tabs */}
              <div className="doctor-speciality-nav" role="tablist">
                {availableSpecialities.map((spec) => {
                  const count = getSpecialityCount(spec.key);
                  if (count === 0 && spec.key !== "All") return null;
                  const isActive = selectedSpeciality.toLowerCase() === spec.key.toLowerCase();
                  return (
                    <button
                      key={spec.key}
                      type="button"
                      className={`speciality-pill-btn ${isActive ? 'active' : ''}`}
                      onClick={() => handleSpecialityChange(spec.key)}
                      role="tab"
                      aria-selected={isActive}
                    >
                      <i className={`bi ${spec.icon}`}></i>
                      <span>{spec.label}</span>
                      <span className="speciality-count-badge">{count}</span>
                    </button>
                  );
                })}
              </div>

              {/* Doctor Selection Cards Strip */}
              <div className="doctor-selector-strip">
                {filteredDoctors.map((doc) => {
                  const isSelected = (activeDoctor?.id && activeDoctor.id === doc.id) || 
                                     (activeDoctor?.doctorCode && activeDoctor.doctorCode === doc.doctorCode);
                  return (
                    <button
                      key={doc.id || doc.doctorCode}
                      type="button"
                      className={`doctor-chip-card ${isSelected ? 'active' : ''}`}
                      onClick={() => handleSelectDoctor(doc.id || doc.doctorCode)}
                    >
                      <img src={doc.image} alt={doc.doctorName} className="doctor-chip-avatar" />
                      <div className="doctor-chip-info">
                        <span className="doctor-chip-name">{doc.doctorName}</span>
                        <span className="doctor-chip-spec">
                          <i className="bi bi-tag-fill text-[11px] text-amber-600"></i> {doc.speciality} • {doc.experience}
                        </span>
                      </div>
                      {isSelected && (
                        <span className="doctor-chip-status" title="Active Selection">
                          <i className="bi bi-check-circle-fill"></i>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* Doctor Card */}
          <div className={`doctor-main-card glass-card-large grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-14 p-5 sm:p-6 md:p-8 lg:p-12 items-center ${isDoctorSwitching ? 'doctor-fade-in' : ''}`}>
            {/* Left: Doctor Portrait */}
            {isMultiDoctorUnlocked ? (
              <div className="doctor-portrait-wrapper">
                <span className="doctor-speciality-floating-tag">
                  <i className="bi bi-shield-check"></i> {activeDoctor.speciality} Specialist
                </span>
                <img 
                  src={activeDoctor.image} 
                  alt={`${activeDoctor.doctorName} - ${activeDoctor.title}`} 
                  className="doctor-portrait-img"
                />
                <div className="doctor-exp-badge">
                  <span className="exp-years text-xl md:text-3xl">{activeDoctor.experience}</span>
                  <span className="exp-text text-xs md:text-sm">{activeDoctor.experienceText || 'Years Clinical Experience'}</span>
                </div>
              </div>
            ) : (
              <div className="relative overflow-hidden rounded-2xl border-2 border-yellow-600 shadow-xl">
                <img 
                  src="/images/doctor.png" 
                  alt="Dr. Subham Maity - Chief Ayurvedic Physician" 
                  className="doctor-portrait-img"
                />
                <div className="absolute bottom-3 left-2 right-2 md:bottom-10 md:left-7 md:right-7 bg-white/95 backdrop-blur-md rounded-xl shadow-lg px-3 py-2 flex items-center gap-3">
                  <span className="exp-years text-sm md:text-4xl">25+</span>
                  <span className="exp-text text-xs md:text-lg">Years Clinical Experience</span>
                </div>
              </div>
            )}

            {/* Right: Doctor Details & Timetable */}
            <div className="w-full">
              {isMultiDoctorUnlocked ? (
                <>
                  <span className="doctor-kicker">{activeDoctor.title}</span>
                  <h2 className="doctor-name">
                    {activeDoctor.doctorName}
                    <i className="bi bi-patch-check-fill gold-icon text-xl" title="Verified Ayurvedic Physician"></i>
                  </h2>
                  <p className="doctor-qualifications">
                    <i className="bi bi-mortarboard-fill gold-icon"></i> {activeDoctor.qualifications}
                  </p>
                  <p className="doctor-bio">{activeDoctor.bio}</p>

                  {/* Key Clinical Expertise */}
                  {Array.isArray(activeDoctor.expertise) && activeDoctor.expertise.length > 0 && (
                    <div className="doctor-expertise-wrap">
                      <span className="doctor-expertise-label">
                        <i className="bi bi-stars gold-icon"></i> Key Clinical Expertise:
                      </span>
                      <div className="doctor-expertise-chips">
                        {activeDoctor.expertise.map((item, idx) => (
                          <span key={idx} className="doctor-expertise-chip">
                            <i className="bi bi-check2"></i> {item}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <span className="doctor-kicker">Chief Ayurvedic Physician & Doctor</span>
                  <h2 className="doctor-name">Dr. Subham Maity</h2>
                  <p className="doctor-qualifications">
                    <i className="bi bi-patch-check-fill gold-icon"></i> B.A.M.S. | M.D. (Ayurveda) | Specialist in Ksharasutra & Panchakarma 
                  </p>
                  <p className="doctor-bio">
                    Dr. Shubham Maity, <strong>M.D. (Ayurveda)</strong>, is an experienced Ayurvedic physician specializing in <em>Ksharasutra</em> and <em>Panchakarma</em>. He offers holistic treatment for skin, digestive, gynecological, ENT, and lifestyle disorders, focusing on restoring health by treating the root cause through authentic Ayurvedic therapies.
                  </p>
                </>
              )}

              {/* Doctor's Timetable Widget */}
              <div className="timetable-box" id="timetable">
                <div className="timetable-header">
                  <i className="bi bi-clock-history gold-icon"></i>
                  <h3>Doctor's Timetable & Visiting Hours</h3>
                  {isMultiDoctorUnlocked && activeDoctor.fee && (
                    <span className="timetable-fee-badge">
                      Consultation: {activeDoctor.fee}
                    </span>
                  )}
                </div>

                <div className="timetable-grid">
                  {isMultiDoctorUnlocked && Array.isArray(activeDoctor.timetable) ? (
                    activeDoctor.timetable.map((slot, sIdx) => (
                      <div key={sIdx} className={`time-row ${sIdx === 0 ? 'highlight-row' : ''}`}>
                        <div className="flex items-center gap-2">
                          <i className={`bi ${slot.icon || 'bi-calendar-check'} text-emerald-800`}></i>
                          <span>
                            <p className="day-name text-sm md:text-normal">{slot.day}</p>
                            <p className="time-range text-sm md:text-normal">{slot.time}</p>
                          </span>
                        </div>
                        <span className="day-badge gold-badge text-xs md:text-sm">{slot.badge}</span>
                      </div>
                    ))
                  ) : (
                    <div className="time-row highlight-row">
                      <div className="flex items-center gap-2">
                        <i className="bi bi-heart"></i>
                        <span>
                          <p className="day-name text-sm md:text-normal">Every 2nd & 4th Monday</p>
                          <p className="time-range text-sm md:text-normal">04:00 PM – 06:30 PM</p>
                        </span>
                      </div>
                      <span className="day-badge gold-badge text-sm md:text-normal">Healthy Family 🌿</span>
                    </div>
                  )}
                </div>

                {/* Dropdown Bar to choose doctor (Only when multi-doctor is unlocked) */}
                {isMultiDoctorUnlocked && (
                  <div className="doctor-dropdown-control-wrap">
                    <div className="doctor-dropdown-label">
                      <span><i className="bi bi-person-badge-fill"></i> Select Doctor for Consultation:</span>
                      {filteredDoctors.length > 1 && (
                        <span className="doctor-dropdown-hint">{filteredDoctors.length} doctors available</span>
                      )}
                    </div>
                    <div className="doctor-select-box-wrap">
                      <select 
                        id="appointment-doctor-select"
                        className="doctor-select-dropdown"
                        value={activeDoctor.id || activeDoctor.doctorCode}
                        onChange={(e) => handleSelectDoctor(e.target.value)}
                      >
                        {selectedSpeciality === "All" ? (
                          doctorsList.map((doc) => (
                            <option key={doc.id || doc.doctorCode} value={doc.id || doc.doctorCode}>
                              {doc.doctorName} — {doc.speciality} ({doc.experience} exp)
                            </option>
                          ))
                        ) : (
                          filteredDoctors.map((doc) => (
                            <option key={doc.id || doc.doctorCode} value={doc.id || doc.doctorCode}>
                              {doc.doctorName} — {doc.speciality} ({doc.experience} exp)
                            </option>
                          ))
                        )}
                      </select>
                      <i className="bi bi-chevron-down doctor-select-arrow"></i>
                    </div>
                  </div>
                )}

                {bookingSuccess ? (
                  <div className="booking-alert-success">
                    <i className="bi bi-check-circle-fill text-xl"></i>
                    <div>
                      <strong>Appointment Requested Successfully!</strong>
                      <p className="text-xs md:text-sm mt-1">
                        Your appointment request has been submitted! Our clinic staff at Ghatal will call you shortly.
                      </p>
                    </div>
                  </div>
                ) : (
                  <form className="quick-booking-form" onSubmit={handleBookConsultation}>
                    <div>
                      <div className="grid md:grid-cols-2 gap-2">
                        <input 
                          type="text" 
                          placeholder="Your Name" 
                          required 
                          className="booking-input" 
                          value={bookingForm.patientName}
                          onChange={(e) => setBookingForm({ ...bookingForm, patientName: e.target.value })}
                        />
                        <input 
                          type="tel" 
                          placeholder="Phone Number" 
                          required 
                          className="booking-input" 
                          value={bookingForm.phone}
                          onChange={(e) => setBookingForm({ ...bookingForm, phone: e.target.value })}
                        />
                      </div>
                      <input
                        type="text"
                        placeholder="Problem / Notes"
                        required={false}
                        className="booking-input mt-2"
                        value={bookingForm.notes || ''}
                        onChange={(e) => setBookingForm({ ...bookingForm, notes: e.target.value })}
                      />
                    </div>
                    <button type="submit" className="btn-gold-primary btn-sm" disabled={isSubmitting}>
                      <i className="bi bi-calendar2-plus"></i>
                      {isSubmitting ? (
                        "Submitting..."
                      ) : (
                        <>
                          <span className="hidden md:inline">Request </span>
                          Appointment
                        </>
                      )}
                    </button>
                  </form>
                )}
                {bookingError && (
                  <div className="booking-alert-error" style={{ color: '#d9534f', marginTop: '0.8rem', fontSize: '0.88rem', fontWeight: 600 }}>
                    <i className="bi bi-exclamation-triangle-fill"></i> {bookingError}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Treatments Section */}
      <section className="treatments-section" id="treatments">
        <div className="container">
          <div className="section-title-wrap text-center">
            <span className="section-kicker">Holistic Therapies at Ghatal Clinic</span>
            <h2>Treatments & Medical Services</h2>
            <p className="section-subtext">Restoring balance through natural, non-invasive Ayurvedic therapies tailored to your unique Prakriti.</p>
            <div className="gold-divider"></div>
          </div>

          <div className="treatments-responsive-grid grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-6">
            {treatmentsList.map((item) => (
              <div key={item.id} className="treatment-card-small">
                <div className="icon-box">
                  <i className={`bi ${item.icon}`}></i>
                </div>
                <h3>{item.title}</h3>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Products Apothecary Section */}
      <section className="shop-section" id="remedies">
        <div className="container">
          <div className="section-title-wrap text-center">
            <span className="section-kicker">Hand-Crafted Formulations</span>
            <h2>Our Pure Natural Remedies</h2>
            <p className="section-subtext">Formulated using authentic classical recipes, free from artificial additives.</p>
            <div className="gold-divider"></div>
          </div>

          {/* Product Grid (Filtered to top 3) */}
          <div className="products-responsive-grid grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-6">
            {displayedProducts.map((prod) => (
              <div key={prod._id || prod.remedyId || prod.id} className="product-card-modern">
                <div className="product-image-wrap">
                  <img src={getImageUrl(prod.image)} alt={prod.name} className="product-img" loading="lazy" />
                  {prod.tag && <span className="product-tag">{prod.tag}</span>}
                  <button className="quick-spec-btn" onClick={() => setSelectedProduct(prod)}>
                    <i className="bi bi-eye"></i> View Specifications
                  </button>
                </div>

                <div className="product-info">
                  <div className="product-header-meta">
                    <span className="product-category-badge">
                      {Array.isArray(prod.category) ? prod.category.join(', ') : prod.category}
                    </span>
                    <span className="product-rating">
                      <i className="bi bi-star-fill gold-icon"></i> {prod.rating || 4.9} ({prod.reviews || 120})
                    </span>
                  </div>

                  <h3 className="product-name">{prod.name}</h3>

                  <div className="product-footer-meta">
                    <div className="price-container">
                        <span className="product-price">{prod.price || `₹${prod.mrp || 0}`}</span>
                      <span className="tax-inclusive">Incl. all taxes</span>
                    </div>

                    <button className="btn-add-cart" onClick={() => setSelectedProduct(prod)}>
                      <i className="bi bi-info-circle"></i> View Details
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* View More Button */}
          <div className="view-more-container mt-4 text-center">
            <button className="btn-gold-primary" onClick={() => navigate('/remedies')}>
              View All Remedies <i className="bi bi-arrow-right"></i>
            </button>
          </div>
        </div>
      </section>

      {/* Product Specifications Modal */}
      {selectedProduct && (
        <div className="modal-overlay" onClick={() => setSelectedProduct(null)}>
          <div className="spec-modal glass-card-large" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close-btn" onClick={() => setSelectedProduct(null)}>
              <i className="bi bi-x-lg"></i>
            </button>

            <div className="modal-grid">
              <div className="modal-image-col">
                <img src={getImageUrl(selectedProduct.image)} alt={selectedProduct.name} className="modal-product-img" />
                {selectedProduct.badge && <span className="modal-badge">{selectedProduct.badge}</span>}
              </div>

              <div className="modal-info-col">
                <span className="product-category-badge">
                  {Array.isArray(selectedProduct.category)
                    ? selectedProduct.category.join(', ')
                    : selectedProduct.category}
                </span>
                <h2>{selectedProduct.name}</h2>
                <div className="modal-price">{selectedProduct.price || `₹${selectedProduct.mrp || 0}`}</div>

                <div className="specs-detail-list">
                  <div className="spec-item">
                    <strong><i className="bi bi-box-seam gold-icon"></i> Packaging & Weight:</strong>
                    <span>{selectedProduct.specifications?.weight || 'Standard Pack'}</span>
                  </div>

                  <div className="spec-item">
                    <strong><i className="bi bi-capsule gold-icon"></i> Recommended Dosage:</strong>
                    <span>{selectedProduct.specifications?.dosage || 'As directed by Vaidya / Physician'}</span>
                  </div>

                  <div className="spec-item">
                    <strong><i className="bi bi-droplet-half gold-icon"></i> Key Ingredients:</strong>
                    <span>{selectedProduct.specifications?.keyIngredients || 'Authentic Ayurvedic Extracts'}</span>
                  </div>

                  <div className="spec-item">
                    <strong><i className="bi bi-heart-pulse gold-icon"></i> Primary Benefits:</strong>
                    <span>{selectedProduct.specifications?.benefits || 'Promotes overall health and vitality'}</span>
                  </div>

                  <div className="spec-item">
                    <strong><i className="bi bi-shield-check gold-icon"></i> Certification & Purity:</strong>
                    <span>{selectedProduct.specifications?.certification || 'Ayush Certified / ISO 9001'}</span>
                  </div>
                </div>

                <div className="modal-actions">
                  <a href="#location" className="btn-gold-primary" onClick={() => setSelectedProduct(null)}>
                    <i className="bi bi-geo-alt"></i> Available at Ghatal Clinic
                  </a>
                  <button className="btn-glass-secondary" onClick={() => setSelectedProduct(null)}>
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Location & Contact Section */}
      <section className="location-section" id="location">
        <div className="container">
          <div className="location-card glass-card-large grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-12 p-5 sm:p-6 md:p-8 lg:p-10 items-center">
            <div className="location-info">
              <span className="section-kicker">Visit Our Authentic Clinic</span>
              <h2 className='text-black'>Siddheswari Ayurveda Clinic & Pharmacy</h2>
              <p className="clinic-location-subtitle">Serving patients with natural care in Paschim Medinipur</p>

              <div className="contact-details">
                <div className="contact-item">
                  <i className="bi bi-geo-alt-fill gold-icon"></i>
                  <div>
                    <strong>Clinic Address:</strong>
                    <p>Ghatal Main Road (Near Baro Haat Kali Mondir), Ghatal, Paschim Medinipur, PIN - 721212, West Bengal, India.</p>
                  </div>
                </div>

                <div className="contact-item">
                  <i className="bi bi-telephone-fill gold-icon"></i>
                  <div>
                    <strong>Helpline & Appointment:</strong>
                    <p>+91 8145322318 / +91 8016811197</p>
                  </div>
                </div>

                <div className="contact-item">
                  <i className="bi bi-envelope-fill gold-icon"></i>
                  <div>
                    <strong>Email Enquiries:</strong>
                    <p>siddheswariayurveda@gmail.com</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="location-badge-box flex justify-center lg:justify-end">
              <div className="purity-seal">
                <i className="bi bi-shield-lock-fill"></i>
                <span>Ghatal's Premier Center for Pure Ayurvedic Healthcare</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="landing-footer">
        <div className="container">
          <div className="footer-top-grid">
            <div className="footer-brand-col">
              <div className="footer-brand-header">
                <img src="/logo2.png" alt="Siddheswari Ayurveda Logo" className="footer-logo-img" />
                <span className="footer-brand-title">Siddheswari Ayurveda</span>
              </div>
              <p className="footer-tagline">
                Nurturing life, purity, and holistic health through the timeless magical science of classical Ayurveda.
              </p>
              <p className="footer-address">
                <i className="bi bi-geo-alt"></i> Ghatal, Paschim Medinipur, Pin-721212
              </p>
            </div>

            <div className="footer-links-col">
              <h4>Quick Links</h4>
              <a href="#about">Our Philosophy</a>
              <a href="#doctor">Chief Physician</a>
              <a href="#timetable">Doctor Timetable</a>
              <a href="#treatments">Treatments</a>
            </div>

            <div className="footer-links-col">
              <h4>Formulations</h4>
              <a href="#remedies">Immunity Elixirs</a>
              <a href="#remedies">Kumkumadi Skincare</a>
              <a href="#remedies">Ashwagandha Gold</a>
              <a href="#remedies">Organic Triphala</a>
            </div>

            <div className="footer-links-col">
              <h4>Connect</h4>
              <div className="social-icons">
                <a href="https://www.facebook.com/profile.php?id=61591202047223" aria-label="Facebook"><i className="bi bi-facebook"></i></a>
                <a href="#" aria-label="Instagram"><i className="bi bi-instagram"></i></a>
                <a href="https://wa.me/9903052224" aria-label="WhatsApp"><i className="bi bi-whatsapp"></i></a>
                <a href="#" aria-label="YouTube"><i className="bi bi-youtube"></i></a>
              </div>
            </div>
          </div>

          <div className="footer-bottom-bar">
            <p>&copy; {new Date().getFullYear()} Siddheswari Ayurveda (Ghatal, Paschim Medinipur - 721212). All rights reserved.</p>
          </div>
        </div>
      </footer>
    
      {!holidayActive && showOffer && currentOffer && (
        <div
          className="offer-popup-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="current-offer-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeOffer();
            }
          }}
        >
          <div className="offer-popup">

            <button
              className="offer-popup-close"
              onClick={closeOffer}
              aria-label="Close offer"
            >
              <i className="bi bi-x-lg"></i>
            </button>

            <div
              className="offer-popup-top-pattern"
              aria-hidden="true"
            >
              <span>✦</span>
              <span>🌿</span>
              <span>✦</span>
            </div>

            {currentOffer.image ? (
              <div className="offer-popup-image-wrap">
                <img
                  className="offer-popup-image"
                  src={currentOffer.image}
                  alt={currentOffer.title}
                />

                <div
                  className="offer-image-overlay"
                  aria-hidden="true"
                ></div>
              </div>
            ) : (
              <div className="offer-popup-icon">
                <i className="bi bi-gift-fill"></i>
              </div>
            )}

            <div className="offer-popup-content">

              <span className="offer-popup-kicker">
                🌿 &nbsp; SPECIAL OFFER &nbsp; 🌿
              </span>

              <h2 id="current-offer-title">
                {currentOffer.title}
              </h2>

              <div className="offer-gold-divider">
                <span></span>
                <i className="bi bi-flower1"></i>
                <span></span>
              </div>

              <div className="offer-discount">
                <small>EXCLUSIVE BENEFIT</small>

                <span>
                  {currentOffer.discount}
                </span>
              </div>

              <p className="offer-description">
                {currentOffer.description}
              </p>

              <div className="offer-validity">
                <i className="bi bi-calendar-heart-fill"></i>

                <span>
                  {String(currentOffer.validUntil).toLowerCase() ===
                  'no expiry'
                    ? 'Available for a limited time'
                    : (
                      <>
                        Offer valid until{' '}
                        <strong>
                          {currentOffer.validUntil}
                        </strong>
                      </>
                    )}
                </span>
              </div>

              <div className="offer-trust-row">

                <span>
                  <i className="bi bi-leaf-fill"></i>
                  Authentic Ayurveda
                </span>

                <span>
                  <i className="bi bi-patch-check-fill"></i>
                  Siddheswari Ayurveda
                </span>

              </div>

              <button
                className="btn-gold-primary offer-shop-btn"
                onClick={() => {
                  closeOffer();

                  document
                    .getElementById('shop')
                    ?.scrollIntoView({
                      behavior: 'smooth'
                    });
                }}
              >
                <i className="bi bi-bag-heart-fill"></i>

                Explore This Offer

                <i className="bi bi-arrow-right"></i>
              </button>

              <button
                type="button"
                className="offer-continue-btn"
                onClick={closeOffer}
              >
                Continue browsing
              </button>

            </div>
          </div>
        </div>
      )}

      {!holidayActive && currentOffer && !showOffer && (
        <button
          type="button"
          className="offer-reopen-btn"
          onClick={reopenOffer}
          aria-label="View current offer"
        >
          <i className="bi bi-gift-fill"></i>
          View Offer
        </button>
      )}

      {/* Christmas / New Year theme: settings in src/holiday/holidayConfig.js */}
      <HolidayTheme offer={currentOffer} />
    </div>
  );
}

export default Landing;