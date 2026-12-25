import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SHOW_ONCE_PER_SESSION, SHOW_SANTA_HELPER } from './holidayConfig';
import SantaHelper from './SantaHelper';
import { getHoliday } from './getHoliday';
import OfferScratchModal from '../Components/OfferScratchModal';
import './HolidayTheme.css';

const storageKey = (id) => `holiday-seen-${id}`;

function hasSeen(holiday) {
  if (holiday.preview || !SHOW_ONCE_PER_SESSION) return false;
  try {
    return sessionStorage.getItem(storageKey(holiday.id)) === '1';
  } catch {
    return false;
  }
}

function markSeen(id) {
  try {
    sessionStorage.setItem(storageKey(id), '1');
  } catch {
    /* storage blocked: animation simply plays again */
  }
}

const reducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/* ---------------- Snow (runs the whole time) ---------------- */
function Snow() {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (reducedMotion()) return undefined;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    let width = 0;
    let height = 0;
    let flakes = [];
    let frame;
    let last = performance.now();

    const makeFlake = () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 1.2 + Math.random() * 3,
      speed: 25 + Math.random() * 45,
      phase: Math.random() * Math.PI * 2,
    });

    const resize = () => {
      const ratio = window.devicePixelRatio || 1;
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      flakes = Array.from({ length: Math.min(150, Math.round(width / 9)) }, makeFlake);
    };

    const draw = (time) => {
      const dt = Math.min((time - last) / 1000, 0.05);
      last = time;
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.shadowColor = 'rgba(60,110,160,0.55)'; // keeps flakes visible on light pages
      ctx.shadowBlur = 4;
      flakes.forEach((f) => {
        f.y += f.speed * dt;
        f.x += Math.sin(time / 900 + f.phase) * 18 * dt;
        if (f.y > height + 5) {
          f.y = -5;
          f.x = Math.random() * width;
        }
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      });
      frame = requestAnimationFrame(draw);
    };

    resize();
    window.addEventListener('resize', resize);
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} className="hd-snow" aria-hidden="true" />;
}

/* ---------------- Santa, sleigh and reindeer (SVG) ---------------- */
function Reindeer({ x, y, lead }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className="hd-gallop">
        <path className="hd-leg" d="M18 48 L6 70 M26 50 L22 72" />
        <path className="hd-leg hd-leg-b" d="M52 48 L62 70 M60 45 L76 62" />
        <ellipse cx="38" cy="40" rx="28" ry="15" fill="#8a5a33" />
        <path d="M55 36 L68 14 L78 20 L66 44 Z" fill="#8a5a33" />
        <ellipse cx="78" cy="16" rx="13" ry="9" fill="#9a683d" />
        <path d="M70 9 C66 -6 56 -8 54 -14 M66 -2 L56 0 M74 8 C76 -6 86 -8 86 -16 M78 -4 L90 -4"
          stroke="#5b3a1e" strokeWidth="3.5" fill="none" strokeLinecap="round" />
        <circle cx="80" cy="13" r="2" fill="#1d120a" />
        <circle cx="91" cy="18" r="4" fill={lead ? '#ff3b30' : '#3a2414'} />
        <path d="M11 34 l-9 -7 l3 12 z" fill="#f3e6d3" />
        <path d="M54 30 C60 40 66 40 70 32" stroke="#c9372c" strokeWidth="4" fill="none" />
      </g>
    </g>
  );
}

function Santa() {
  return (
    <div className="hd-flight" aria-hidden="true">
      <svg viewBox="0 0 440 150" className="hd-santa">
        <path d="M112 82 Q190 100 245 70 Q300 95 350 66" stroke="#d4af37" strokeWidth="2.5" fill="none" />
        {/* sack of gifts */}
        <path d="M14 78 Q2 38 34 34 L30 22 L46 30 L56 20 L54 36 Q80 46 68 80 Z" fill="#6d4a2a" />
        {/* Santa */}
        <path d="M58 92 Q56 52 82 48 Q108 52 108 92 Z" fill="#d7262b" />
        <rect x="58" y="76" width="50" height="8" fill="#23160f" />
        <rect x="80" y="75" width="10" height="10" fill="#f2c14e" />
        <circle cx="86" cy="36" r="14" fill="#f4c7a1" />
        <path d="M72 38 Q70 68 88 66 Q108 64 100 40 Q88 50 72 38 Z" fill="#fff" />
        <path d="M71 30 Q80 2 104 14 L112 30 Q98 16 100 29 Z" fill="#d7262b" />
        <rect x="70" y="25" width="32" height="8" rx="4" fill="#fff" />
        <circle cx="112" cy="31" r="6" fill="#fff" />
        <circle cx="91" cy="35" r="2" fill="#23160f" />
        <circle cx="99" cy="41" r="3.5" fill="#e8897a" />
        <g className="hd-wave">
          <path d="M98 62 L120 44" stroke="#d7262b" strokeWidth="11" strokeLinecap="round" />
          <circle cx="123" cy="41" r="7" fill="#1f6b43" />
        </g>
        {/* sleigh */}
        <path d="M8 70 Q22 82 44 80 L112 80 Q128 78 126 62 Q146 74 136 96 Q128 112 100 112 L40 112 Q10 108 8 70 Z"
          fill="#a5151c" stroke="#f2c14e" strokeWidth="4" />
        <path d="M36 112 L32 128 M102 112 L106 128 M14 126 Q20 132 40 130 L122 130 Q146 128 142 110"
          stroke="#f2c14e" strokeWidth="5" fill="none" strokeLinecap="round" />
        <Reindeer x={190} y={42} />
        <Reindeer x={295} y={36} />
        <Reindeer x={340} y={52} lead />
      </svg>
    </div>
  );
}

function GiftBox() {
  return (
    <div className="hd-box">
      <div className="hd-lid">
        <span className="hd-bow hd-bow-l" />
        <span className="hd-bow hd-bow-r" />
        <span className="hd-knot" />
      </div>
      <div className="hd-base" />
      <span className="hd-ribbon hd-ribbon-v" />
      <span className="hd-ribbon hd-ribbon-h" />
    </div>
  );
}

const CONFETTI = Array.from({ length: 36 }, (_, i) => {
  const angle = (i / 36) * Math.PI * 2;
  const distance = 140 + (i % 5) * 45;
  return {
    '--x': `${Math.cos(angle) * distance}px`,
    '--y': `${Math.sin(angle) * distance}px`,
    background: ['#f2c14e', '#d7262b', '#1f8a5b', '#ffffff'][i % 4],
    animationDelay: `${(i % 3) * 0.06}s`,
  };
});

/* Phases: fly -> fall -> shake -> open -> card -> closing -> done */
const NEXT = {
  fly: ['fall', 3200], // Santa reaches mid-screen and drops the gift
  fall: ['shake', 1700],
  shake: ['open', 1100],
  open: ['card', 700],
  closing: ['done', 1700],
};

function HolidayShow({ holiday, offer }) {
  const [phase, setPhase] = useState(() => {
    if (hasSeen(holiday)) return 'done';
    return reducedMotion() ? 'card' : 'fly';
  });
  const [flying, setFlying] = useState(() => !reducedMotion());
  const [scratchOpen, setScratchOpen] = useState(false);
  const closeRef = useRef(null);
  // An offer saved in the admin panel wins over the one typed in holidayConfig.js
  const discount = offer?.discount || holiday.discount || (holiday.preview ? 'YOUR OFFER' : '');
  const note = offer ? offer.title : holiday.offerNote;

  useEffect(() => {
    if (!NEXT[phase]) return undefined;
    const [next, delay] = NEXT[phase];
    const timer = setTimeout(() => setPhase(next), delay);
    return () => clearTimeout(timer);
  }, [phase]);

  const close = useCallback(() => {
    markSeen(holiday.id);
    setPhase(reducedMotion() ? 'done' : 'closing');
  }, [holiday.id]);

  useEffect(() => {
    if (phase === 'done') return undefined;
    if (phase === 'card') closeRef.current?.focus();
    const onKey = (e) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, close]);

  const book = () => {
    close();
    document.getElementById('timetable')?.scrollIntoView({ behavior: 'smooth' });
  };

  const exploreOffer = () => {
    close();
    setScratchOpen(true);
  };

  const handleScratchBook = () => {
    setScratchOpen(false);
    document.getElementById('timetable')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <>
      {phase !== 'done' && (
        <div className={`hd-stage hd-phase-${phase}`}>
          {phase !== 'card' && phase !== 'closing' && (
            <button type="button" className="hd-skip" onClick={close}>Skip ✕</button>
          )}

          {['fall', 'shake', 'open', 'closing'].includes(phase) && (
            <div className="hd-gift-wrap"><GiftBox /></div>
          )}

          {['open', 'card'].includes(phase) && (
            <div className="hd-confetti" aria-hidden="true">
              {CONFETTI.map((style, i) => <i key={i} style={style} />)}
            </div>
          )}

          {['card', 'closing'].includes(phase) && (
            <div className="hd-card-pos">
              <div className="hd-card" role="dialog" aria-modal="true" aria-labelledby="hd-title">
                <button ref={closeRef} type="button" className="hd-close" onClick={close} aria-label="Close offer">✕</button>
                <span className="hd-badge">{holiday.badge}</span>
                <h2 id="hd-title">{holiday.title}</h2>
                <p>{holiday.message}</p>
                {discount && (
                  <div className="hd-discount">
                    <strong>{discount}</strong>
                    {note && <small>{note}</small>}
                  </div>
                )}
                {offer && (
                  <p className="hd-details">
                    {offer.description}
                    {offer.validUntil && String(offer.validUntil).toLowerCase() !== 'no expiry' &&
                      ` (Valid until ${offer.validUntil})`}
                  </p>
                )}
                <div className="hd-card-actions">
                  {offer && (
                    <button type="button" className="hd-cta hd-cta-explore" onClick={exploreOffer}>
                      🎁 Explore Offer
                    </button>
                  )}
                  <button type="button" className="hd-cta" onClick={book}>Book Consultation →</button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {flying && (
        <div className="hd-sky" onAnimationEnd={(e) => e.animationName === 'hd-fly' && setFlying(false)}>
          <Santa />
        </div>
      )}

      {phase === 'done' && SHOW_SANTA_HELPER && <SantaHelper />}

      {phase === 'done' && (
        <button type="button" className="hd-reopen" onClick={() => setPhase(reducedMotion() ? 'card' : 'shake')}>
          <span>🎁</span> Holiday Surprise
        </button>
      )}

      <OfferScratchModal
        isOpen={scratchOpen}
        offer={offer}
        onClose={() => setScratchOpen(false)}
        onBookConsultation={handleScratchBook}
      />
    </>
  );
}

export default function HolidayTheme({ offer }) {
  const [holiday] = useState(getHoliday);
  if (!holiday) return null;

  return createPortal(
    <div className="hd-root">
      <HolidayShow holiday={holiday} offer={offer} />
      <Snow />
    </div>,
    document.body
  );
}
