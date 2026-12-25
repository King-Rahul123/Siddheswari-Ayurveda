import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getImageUrl } from "../api/config";
import "../CSS/OfferScratchModal.css";

const CONFETTI_COLORS = [
  "#ffd700",
  "#ff3b30",
  "#1f8f52",
  "#ffffff",
  "#ff9f0a",
  "#2da882",
  "#f6d97a",
];

function MiniSantaGuide({ revealed }) {
  return (
    <div className={`osm-santa-guide ${revealed ? "is-celebrating" : ""}`}>
      <div className="osm-santa-avatar" aria-hidden="true">
        <svg viewBox="0 0 110 110">
          <circle cx="55" cy="58" r="46" fill="#0f4c3a" stroke="#f2c14e" strokeWidth="3" />
          <path d="M25 96 Q25 66 55 66 Q85 66 85 96 Z" fill="#d7262b" />
          <circle cx="55" cy="48" r="19" fill="#f4c7a1" />
          <path
            d="M35 50 Q32 84 55 86 Q78 84 75 50 Q66 61 55 58 Q44 61 35 50 Z"
            fill="#fff"
          />
          <circle cx="48" cy="45" r="2.5" fill="#23160f" />
          <circle cx="62" cy="45" r="2.5" fill="#23160f" />
          <circle cx="55" cy="52" r="4" fill="#e8897a" />
          <path
            d="M35 37 Q42 10 68 14 Q86 18 86 38 Q76 26 70 36 Z"
            fill="#d7262b"
          />
          <rect x="33" y="32" width="44" height="9" rx="4.5" fill="#fff" />
          <circle cx="86" cy="40" r="6" fill="#fff" />
          <g className="osm-santa-wave">
            <path
              d="M78 72 L95 54"
              stroke="#d7262b"
              strokeWidth="9"
              strokeLinecap="round"
            />
            <circle cx="97" cy="51" r="6" fill="#1f6b43" />
          </g>
        </svg>
      </div>

      <div className="osm-santa-speech">
        <span className="osm-speech-tag">
          {revealed ? "🎉 WINNER CELEBRATION" : "🎅 SANTA'S GIFT CHALLENGE"}
        </span>
        <p>
          {revealed
            ? "Woohoo! You unwrapped your gift and won this special offer!"
            : "Ho ho ho! Scratch this golden card to open your gift and see your surprise!"}
        </p>
      </div>
    </div>
  );
}

function OfferScratchModalContent({
  offer,
  onClose,
  onBookConsultation,
}) {
  const [isRevealed, setIsRevealed] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [scratchPercent, setScratchPercent] = useState(0);

  const stageRef = useRef(null);
  const scratchCanvasRef = useRef(null);
  const confettiCanvasRef = useRef(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef(null);
  const revealedRef = useRef(false);
  const moveCounterRef = useRef(0);
  const confettiRafRef = useRef(null);

  const drawScratchFoil = useCallback(() => {
    const canvas = scratchCanvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage || revealedRef.current) return;

    const rect = stage.getBoundingClientRect();
    const width = Math.max(260, Math.round(rect.width));
    const height = Math.max(200, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = "source-over";

    // Rich festive metallic gold scratch foil
    const foilGrad = ctx.createLinearGradient(0, 0, width, height);
    foilGrad.addColorStop(0, "#b5891f");
    foilGrad.addColorStop(0.28, "#f7dc79");
    foilGrad.addColorStop(0.5, "#d4af37");
    foilGrad.addColorStop(0.75, "#fce79c");
    foilGrad.addColorStop(1, "#9a6f12");
    ctx.fillStyle = foilGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle diagonal metallic sheen stripes
    ctx.save();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
    ctx.lineWidth = 14;
    for (let x = -height; x < width + height; x += 42) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + height * 0.65, height);
      ctx.stroke();
    }
    ctx.restore();

    // Subtle crimson festive sparkles on the foil
    ctx.save();
    for (let i = 0; i < 42; i += 1) {
      const sx = ((i * 73 + 19) % 97) * (width / 97);
      const sy = ((i * 41 + 13) % 89) * (height / 89);
      ctx.fillStyle = i % 3 === 0 ? "rgba(165, 21, 28, 0.25)" : "rgba(255, 255, 255, 0.45)";
      ctx.beginPath();
      ctx.arc(sx, sy, (i % 3) + 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Dashed scratch ticket border
    ctx.save();
    ctx.strokeStyle = "rgba(122, 90, 23, 0.65)";
    ctx.lineWidth = 2.5;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(12, 12, width - 24, height - 24);
    ctx.restore();

    // Center prompt medallion on the foil
    const pillW = Math.min(width - 40, 290);
    const pillH = 92;
    const pillX = (width - pillW) / 2;
    const pillY = (height - pillH) / 2;

    ctx.save();
    ctx.fillStyle = "rgba(125, 19, 25, 0.88)";
    ctx.strokeStyle = "#ffe58f";
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(pillX, pillY, pillW, pillH, 18);
    } else {
      ctx.rect(pillX, pillY, pillW, pillH);
    }
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = "#ffe58f";
    ctx.font = "800 13px system-ui, -apple-system, sans-serif";
    ctx.fillText("🎁  SANTA'S SURPRISE GIFT  🎁", width / 2, pillY + 31);

    ctx.fillStyle = "#ffffff";
    ctx.font = "800 19px system-ui, -apple-system, sans-serif";
    ctx.fillText("SCRATCH HERE TO OPEN", width / 2, pillY + 57);

    ctx.fillStyle = "rgba(255, 244, 200, 0.9)";
    ctx.font = "600 12px system-ui, -apple-system, sans-serif";
    ctx.fillText("Rub across the card with mouse or finger ✨", width / 2, pillY + 78);
    ctx.restore();
  }, []);

  const launchCelebrationConfetti = useCallback(() => {
    const canvas = confettiCanvasRef.current;
    if (!canvas) return;

    const width = window.innerWidth;
    const height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const particles = [];
    const spawnBurst = (originX, originY, count, spreadAngle, baseAngle, power) => {
      for (let i = 0; i < count; i += 1) {
        const angle = baseAngle + (Math.random() - 0.5) * spreadAngle;
        const speed = power * (0.45 + Math.random() * 0.85);
        particles.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 6 + Math.random() * 7,
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          rotation: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 0.28,
          shape: i % 4 === 0 ? "circle" : i % 4 === 1 ? "star" : "rect",
          life: 1,
          decay: 0.0055 + Math.random() * 0.0045,
        });
      }
    };

    // Immediate center + side cannon bursts
    spawnBurst(width * 0.5, height * 0.48, 85, Math.PI * 2, 0, 14);
    spawnBurst(width * 0.12, height * 0.85, 55, Math.PI * 0.48, -Math.PI * 0.36, 17);
    spawnBurst(width * 0.88, height * 0.85, 55, Math.PI * 0.48, -Math.PI * 0.64, 17);

    // Delayed second celebratory firework burst
    const secondBurstTimer = window.setTimeout(() => {
      spawnBurst(width * 0.32, height * 0.32, 45, Math.PI * 2, 0, 11);
      spawnBurst(width * 0.68, height * 0.32, 45, Math.PI * 2, 0, 11);
    }, 450);

    const drawFrame = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.26; // gravity
        p.vx *= 0.985;
        p.rotation += p.vr;
        p.life -= p.decay;

        if (p.life <= 0 || p.y > height + 40) {
          particles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;

        if (p.shape === "circle") {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.48, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === "star") {
          ctx.beginPath();
          for (let s = 0; s < 5; s += 1) {
            const outer = (s * Math.PI * 2) / 5;
            const inner = outer + Math.PI / 5;
            ctx.lineTo(Math.cos(outer) * p.size * 0.7, Math.sin(outer) * p.size * 0.7);
            ctx.lineTo(Math.cos(inner) * p.size * 0.32, Math.sin(inner) * p.size * 0.32);
          }
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillRect(-p.size * 0.5, -p.size * 0.32, p.size, p.size * 0.64);
        }
        ctx.restore();
      }

      if (particles.length > 0) {
        confettiRafRef.current = window.requestAnimationFrame(drawFrame);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    if (confettiRafRef.current) {
      window.cancelAnimationFrame(confettiRafRef.current);
    }
    confettiRafRef.current = window.requestAnimationFrame(drawFrame);

    return () => window.clearTimeout(secondBurstTimer);
  }, []);

  const triggerReveal = useCallback(() => {
    if (revealedRef.current) return;
    revealedRef.current = true;
    isDrawingRef.current = false;
    setScratchPercent(100);
    setIsRevealed(true);
    launchCelebrationConfetti();
  }, [launchCelebrationConfetti]);

  useEffect(() => {
    const initTimer = window.setTimeout(() => {
      drawScratchFoil();
    }, 40);

    const onResize = () => {
      if (!revealedRef.current) {
        drawScratchFoil();
      }
    };

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose?.();
      }
    };

    window.addEventListener("resize", onResize);
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.clearTimeout(initTimer);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("keydown", onKeyDown);
      if (confettiRafRef.current) {
        window.cancelAnimationFrame(confettiRafRef.current);
      }
    };
  }, [drawScratchFoil, onClose]);

  const getRelativePoint = (event) => {
    const canvas = scratchCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
      width: rect.width,
      height: rect.height,
    };
  };

  const eraseBetween = (from, to) => {
    const canvas = scratchCanvasRef.current;
    if (!canvas || revealedRef.current) return;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    const dpr = canvas.width / Math.max(1, from.width);
    const radius = Math.max(24, Math.min(36, from.width * 0.075));

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = "destination-out";

    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const distance = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.ceil(distance / 6));

    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const cx = from.x + dx * t;
      const cy = from.y + dy * t;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  const computeScratchProgress = () => {
    const canvas = scratchCanvasRef.current;
    if (!canvas || revealedRef.current) return;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    try {
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let cleared = 0;
      let sampled = 0;
      // Sample every 8th pixel for fast 60fps checking
      for (let i = 3; i < data.length; i += 32) {
        sampled += 1;
        if (data[i] < 128) cleared += 1;
      }
      const pct = sampled > 0 ? Math.round((cleared / sampled) * 100) : 0;
      setScratchPercent(pct);

      if (pct >= 45) {
        triggerReveal();
      }
    } catch {
      // Ignore read errors
    }
  };

  const handlePointerDown = (event) => {
    if (revealedRef.current) return;
    const pt = getRelativePoint(event);
    if (!pt) return;

    isDrawingRef.current = true;
    lastPointRef.current = pt;
    if (!hasStarted) setHasStarted(true);
    event.currentTarget.setPointerCapture?.(event.pointerId);
    eraseBetween(pt, pt);
    computeScratchProgress();
  };

  const handlePointerMove = (event) => {
    if (!isDrawingRef.current || revealedRef.current) return;
    const pt = getRelativePoint(event);
    if (!pt || !lastPointRef.current) return;

    eraseBetween(lastPointRef.current, pt);
    lastPointRef.current = pt;
    moveCounterRef.current += 1;

    if (moveCounterRef.current % 4 === 0) {
      computeScratchProgress();
    }
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastPointRef.current = null;
    computeScratchProgress();
  };

  const offerImageSrc = offer.image ? getImageUrl(offer.image) : "";

  return createPortal(
    <div
      className={`osm-overlay ${isRevealed ? "is-revealed" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="osm-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose?.();
        }
      }}
    >
      <canvas
        ref={confettiCanvasRef}
        className="osm-confetti-canvas"
        aria-hidden="true"
      />

      <div className={`osm-modal ${isRevealed ? "is-revealed" : ""}`}>
        <button
          type="button"
          className="osm-close"
          onClick={onClose}
          aria-label="Close offer gift"
        >
          <i className="bi bi-x-lg"></i>
        </button>

        <MiniSantaGuide revealed={isRevealed} />

        {isRevealed && (
          <div className="osm-win-banner">
            <span>🏆 CONGRATULATIONS! YOU WON THIS OFFER 🏆</span>
          </div>
        )}

        <div
          ref={stageRef}
          className={`osm-scratch-stage ${isRevealed ? "is-revealed" : ""} ${hasStarted ? "has-started" : ""}`}
        >
          {isRevealed && <div className="osm-sunburst" aria-hidden="true" />}

          {/* Hidden Offer Visual Underneath the Scratch Foil */}
          <div className="osm-underneath">
            {offerImageSrc ? (
              <div className="osm-offer-poster-wrap">
                <img
                  src={offerImageSrc}
                  alt={offer.title}
                  className="osm-offer-poster"
                />
                <span className="osm-poster-discount">{offer.discount}</span>
              </div>
            ) : (
              <div className="osm-offer-fallback-art">
                <i className="bi bi-gift-fill"></i>
                <span className="osm-fallback-discount">{offer.discount}</span>
                <strong>{offer.title}</strong>
              </div>
            )}
          </div>

          {/* Scratchable Metallic Foil Canvas */}
          <canvas
            ref={scratchCanvasRef}
            className={`osm-scratch-canvas ${isRevealed ? "is-faded" : ""}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          />

          {/* Animated Scratch Prompt Hint before user starts */}
          {!hasStarted && !isRevealed && (
            <div className="osm-hand-hint" aria-hidden="true">
              <span className="osm-coin">🪙</span>
            </div>
          )}
        </div>

        {/* Status Bar before reveal OR Revealed Offer Details + Actions */}
        {!isRevealed ? (
          <div className="osm-scratch-footer">
            <div className="osm-progress-wrap">
              <div className="osm-progress-label">
                <span>
                  {hasStarted
                    ? `Keep scratching! (${scratchPercent}% revealed)`
                    : "Scratch the golden layer to reveal your offer image"}
                </span>
              </div>
              <div className="osm-progress-bar">
                <div
                  className="osm-progress-fill"
                  style={{ width: `${Math.min(100, Math.round((scratchPercent / 45) * 100))}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              className="osm-instant-btn"
              onClick={triggerReveal}
            >
              <i className="bi bi-stars"></i>
              Tap to Unwrap Now
            </button>
          </div>
        ) : (
          <div className="osm-revealed-details">
            <div className="osm-revealed-header">
              <h2 id="osm-title">{offer.title}</h2>
              <span className="osm-discount-pill">{offer.discount}</span>
            </div>

            <p className="osm-revealed-desc">{offer.description}</p>

            <div className="osm-revealed-meta">
              <span>
                <i className="bi bi-calendar-heart-fill"></i>{" "}
                {String(offer.validUntil).toLowerCase() === "no expiry"
                  ? "Limited time celebration offer"
                  : `Valid until ${offer.validUntil}`}
              </span>
              <span>
                <i className="bi bi-patch-check-fill"></i> Siddheswari Ayurveda
              </span>
            </div>

            <div className="osm-revealed-actions">
              <button
                type="button"
                className="osm-btn-book"
                onClick={onBookConsultation}
              >
                <i className="bi bi-calendar-check-fill"></i>
                Book Consultation
              </button>
              <button
                type="button"
                className="osm-btn-close-secondary"
                onClick={onClose}
              >
                Continue Browsing
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

export default function OfferScratchModal({
  isOpen,
  offer,
  onClose,
  onBookConsultation,
}) {
  if (!isOpen || !offer) return null;

  return (
    <OfferScratchModalContent
      key={offer._id || offer.id || offer.title}
      offer={offer}
      onClose={onClose}
      onBookConsultation={onBookConsultation}
    />
  );
}
