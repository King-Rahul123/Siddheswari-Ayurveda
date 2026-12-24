import { useEffect, useMemo, useRef, useState } from 'react';
import '../CSS/FestiveOverlay.css';

/* ============================================================================
   TEMPORARY FESTIVE CONTROLLER — Edit only this block to toggle / schedule
   ============================================================================ */
export const FESTIVE_CONFIG = {
  enabled: true, // Set to false to completely restore the normal landing page
  mode: 'auto',  // 'auto' | 'christmas' | 'newyear' | 'both'
  enableSnow: true,
  enableSantaGiftReveal: true, // Santa flies in -> drops gift -> unwraps -> opens offer
  enableAmbientFlyby: true,    // Periodic background Santa sleigh flyby
  useFallbackFestiveOffer: true, // Shows default festive offer if localStorage has none
};

export function getActiveFestiveTheme() {
  if (!FESTIVE_CONFIG.enabled) return null;

  const now = new Date();
  const month = now.getMonth() + 1; // 1–12
  const day = now.getDate();
  const displayYear = month === 12 ? now.getFullYear() + 1 : now.getFullYear();

  let activeMode = FESTIVE_CONFIG.mode;

  if (activeMode === 'auto') {
    const isChristmasWindow = month === 12 && day >= 18 && day <= 27;
    const isNewYearWindow =
      (month === 12 && day >= 28) || (month === 1 && day <= 7);

    if (isChristmasWindow) activeMode = 'christmas';
    else if (isNewYearWindow) activeMode = 'newyear';
    else return null; // Automatically disables outside holiday dates
  }

  if (activeMode === 'christmas') {
    return {
      key: 'christmas',
      badge: `Merry Christmas & Season's Greetings`,
      kicker: 'CHRISTMAS SPECIAL BLESSING',
      year: displayYear,
      fallbackOffer: {
        id: 'festive-xmas-offer',
        title: 'Merry Christmas Wellness Gift',
        discount: 'FLAT 20% OFF',
        description:
          'Celebrate the season of warmth and vitality with pure classical Ayurvedic remedies and holistic consultations at our Ghatal clinic.',
        validUntil: `${now.getFullYear()}-12-31`,
      },
    };
  }

  if (activeMode === 'newyear') {
    return {
      key: 'newyear',
      badge: `Happy New Year ${displayYear} — Wishing You Pure Health`,
      kicker: `NEW YEAR ${displayYear} CELEBRATION`,
      year: displayYear,
      fallbackOffer: {
        id: `festive-ny-${displayYear}`,
        title: `Happy New Year ${displayYear} Offer`,
        discount: 'UP TO 25% OFF',
        description:
          'Begin the new year in balance. Enjoy exclusive savings on organic herbal formulations and personalized Nadi Pariksha consultations.',
        validUntil: `${displayYear}-01-10`,
      },
    };
  }

  return {
    key: 'both',
    badge: `Merry Christmas & Happy New Year ${displayYear}`,
    kicker: `CHRISTMAS & NEW YEAR ${displayYear} GIFT`,
    year: displayYear,
    fallbackOffer: {
      id: `festive-holiday-${displayYear}`,
      title: 'Festive Wellness Celebration',
      discount: 'FLAT 20% OFF',
      description:
        'Wishing you Merry Christmas & a Healthy New Year! Enjoy special festive savings across our authentic Ayurvedic formulations.',
      validUntil: `${displayYear}-01-05`,
    },
  };
}

/* Crisp Inline SVG of Santa, Gift Sack & Reindeer facing right */
function SantaSleighSVG({ className = '' }) {
  return (
    <svg
      className={`santa-sleigh-svg ${className}`}
      viewBox="0 0 280 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Reins */}
      <path
        d="M108 48 Q138 56 172 47 M108 50 Q168 62 222 45"
        stroke="#D4AF37"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.9"
      />

      {/* Sleigh Runners */}
      <path
        d="M16 82 L106 82 Q122 82 126 68 Q128 62 121 63"
        stroke="#D4AF37"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path d="M35 82 L39 70 M88 82 L92 70" stroke="#D4AF37" strokeWidth="3" />

      {/* Gift Sack */}
      <ellipse cx="42" cy="54" rx="15" ry="17" fill="#8E6810" />
      <path d="M35 40 Q42 33 49 40" fill="#B5891F" />
      <rect x="46" y="42" width="10" height="10" rx="2" fill="#2DA882" transform="rotate(14 46 42)" />
      <rect x="30" y="45" width="9" height="9" rx="2" fill="#D4AF37" transform="rotate(-12 30 45)" />

      {/* Santa Body */}
      <path d="M62 66 C60 48 68 42 78 44 C86 45 90 54 88 66 Z" fill="#C62828" />
      <rect x="64" y="55" width="24" height="4" rx="1.5" fill="#1B1B1B" />
      <rect x="74" y="54" width="6" height="6" rx="1" fill="#D4AF37" />

      {/* Santa Head, Beard & Hat */}
      <circle cx="77" cy="36" r="7.5" fill="#FDE0C6" />
      <path d="M71 38 Q78 48 85 38 Q82 44 76 44 Z" fill="#FFFFFF" />
      <path d="M68 33 Q76 18 88 29 L68 33 Z" fill="#C62828" />
      <rect x="68" y="30" width="18" height="3.5" rx="2" fill="#FFFFFF" />
      <circle cx="66" cy="25" r="3" fill="#FFFFFF" />

      {/* Sleigh Body */}
      <path
        d="M22 50 C22 68 32 72 48 72 L98 72 C110 72 117 62 115 50 C110 53 103 55 96 55 L52 55 C38 55 30 46 22 50 Z"
        fill="#9E1B24"
        stroke="#D4AF37"
        strokeWidth="2.2"
      />
      <path
        d="M34 63 Q68 68 106 60"
        stroke="#F6D97A"
        strokeWidth="1.8"
        strokeLinecap="round"
        opacity="0.85"
      />

      {/* Reindeer 1 (Back) */}
      <g className="reindeer-prance reindeer-1" transform="translate(145, 22)">
        <ellipse cx="26" cy="34" rx="15" ry="7.5" fill="#7D4E2D" />
        <path d="M36 30 L43 18 L48 20 L42 33 Z" fill="#7D4E2D" />
        <ellipse cx="47" cy="18" rx="6.5" ry="4.2" fill="#7D4E2D" />
        {/* Antlers */}
        <path d="M44 14 L41 6 M41 10 L37 8 M46 14 L48 7" stroke="#53321B" strokeWidth="1.5" strokeLinecap="round" />
        {/* Legs */}
        <path d="M16 39 L10 52 M22 40 L20 53 M34 39 L40 51 M38 38 L46 47" stroke="#623B20" strokeWidth="2.4" strokeLinecap="round" />
        {/* Tail & Collar */}
        <circle cx="11" cy="31" r="2.2" fill="#F5E6CA" />
        <path d="M37 28 L43 30" stroke="#C62828" strokeWidth="2.4" />
      </g>

      {/* Reindeer 2 (Rudolph - Lead) */}
      <g className="reindeer-prance reindeer-2" transform="translate(198, 16)">
        <ellipse cx="26" cy="34" rx="16" ry="8" fill="#8C5832" />
        <path d="M37 30 L44 17 L50 19 L43 33 Z" fill="#8C5832" />
        <ellipse cx="49" cy="17" rx="7" ry="4.5" fill="#8C5832" />
        {/* Glowing Red Nose */}
        <circle cx="56" cy="17" r="2.6" fill="#FF3B30" />
        <circle cx="56" cy="17" r="6" fill="#FF3B30" opacity="0.28" />
        {/* Antlers */}
        <path d="M45 13 L42 4 M42 9 L38 7 M48 13 L51 5" stroke="#53321B" strokeWidth="1.6" strokeLinecap="round" />
        {/* Legs */}
        <path d="M16 39 L9 53 M22 40 L19 54 M35 39 L42 52 M39 38 L48 48" stroke="#6B4022" strokeWidth="2.5" strokeLinecap="round" />
        {/* Gold Collar */}
        <path d="M38 27 L44 30" stroke="#D4AF37" strokeWidth="2.6" />
        <circle cx="44" cy="31" r="1.8" fill="#F6D97A" />
      </g>
    </svg>
  );
}

function FestiveOverlay({
  festiveTheme,
  deliveryStage, // 'idle' | 'sleigh-drop' | 'gift-landed' | 'gift-unwrap'
  onUnwrapNow,
  onSkipDelivery,
}) {
  const [ambientFlyKey, setAmbientFlyKey] = useState(0);
  const [showAmbientSleigh, setShowAmbientSleigh] = useState(false);
  const timerRef = useRef(null);

  // Generate stable random snowflakes once
  const snowflakes = useMemo(() => {
    const symbols = ['❄', '❅', '•', '✦', '•'];
    return Array.from({ length: 42 }, (_, idx) => ({
      id: idx,
      left: `${(idx * 2.45 + ((idx * 17) % 13)) % 100}%`,
      size: `${8 + (idx % 5) * 3}px`,
      duration: `${8 + (idx % 7) * 2.1}s`,
      delay: `-${(idx * 1.37) % 14}s`,
      drift: `${(idx % 2 === 0 ? 1 : -1) * (18 + (idx % 4) * 12)}px`,
      opacity: 0.45 + (idx % 4) * 0.14,
      symbol: symbols[idx % symbols.length],
      isGold: idx % 9 === 0,
    }));
  }, []);

  // Periodic background Santa sleigh flyby
  useEffect(() => {
    if (!festiveTheme || !FESTIVE_CONFIG.enableAmbientFlyby) return undefined;

    const triggerFlyby = () => {
      setAmbientFlyKey((prev) => prev + 1);
      setShowAmbientSleigh(true);
      timerRef.current = window.setTimeout(() => {
        setShowAmbientSleigh(false);
      }, 11500);
    };

    const initialTimer = window.setTimeout(triggerFlyby, 14000);
    const interval = window.setInterval(triggerFlyby, 28000);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [festiveTheme]);

  if (!festiveTheme) return null;

  const isDelivering = deliveryStage !== 'idle';

  return (
    <>
      {/* 1. Continuous Gentle Snowfall Layer */}
      {FESTIVE_CONFIG.enableSnow && (
        <div className="festive-snow-layer" aria-hidden="true">
          {snowflakes.map((flake) => (
            <span
              key={flake.id}
              className={`snowflake ${flake.isGold ? 'snowflake-gold' : ''}`}
              style={{
                left: flake.left,
                fontSize: flake.size,
                animationDuration: flake.duration,
                animationDelay: flake.delay,
                opacity: flake.opacity,
                '--snow-drift': flake.drift,
              }}
            >
              {flake.symbol}
            </span>
          ))}
        </div>
      )}

      {/* 2. Periodic Ambient Background Santa Flyby */}
      {showAmbientSleigh && !isDelivering && (
        <div
          key={ambientFlyKey}
          className="ambient-santa-track"
          aria-hidden="true"
        >
          <div className="ambient-santa-runner">
            <span className="sleigh-stardust"></span>
            <SantaSleighSVG />
          </div>
        </div>
      )}

      {/* 3. Santa Gift Delivery -> Falling Gift -> Unwrap Choreography */}
      {isDelivering && (
        <div
          className={`santa-delivery-overlay stage-${deliveryStage}`}
          role="dialog"
          aria-modal="true"
          aria-label="Festive gift offer delivery"
        >
          <button
            type="button"
            className="delivery-skip-btn"
            onClick={onSkipDelivery}
          >
            Skip <i className="bi bi-x-lg"></i>
          </button>

          {/* Hero Santa Flying Across Top to Drop the Gift */}
          <div className="delivery-santa-flight" aria-hidden="true">
            <div className="santa-flight-inner">
              <span className="sleigh-stardust delivery-dust"></span>
              <SantaSleighSVG />
            </div>
          </div>

          {/* Falling & Unwrapping Luxury Gift Box */}
          <div
            className={`gift-drop-stage stage-${deliveryStage}`}
            onClick={onUnwrapNow}
            title="Click to unwrap your festive gift"
          >
            <div className="gift-glow-aura" aria-hidden="true"></div>

            {/* Golden Burst Sparkles on Unwrap */}
            <div className="gift-burst-particles" aria-hidden="true">
              {Array.from({ length: 12 }).map((_, i) => (
                <span
                  key={i}
                  className="burst-particle"
                  style={{ '--angle': `${i * 30}deg` }}
                />
              ))}
            </div>

            <div className="luxury-gift-box">
              {/* Gift Lid + Bow */}
              <div className="gift-lid">
                <div className="gift-bow">
                  <span className="bow-loop bow-left"></span>
                  <span className="bow-loop bow-right"></span>
                  <span className="bow-knot"></span>
                </div>
                <div className="gift-lid-ribbon"></div>
              </div>

              {/* Gift Base */}
              <div className="gift-body">
                <div className="gift-ribbon-vertical"></div>
                <div className="gift-ribbon-horizontal"></div>
                <div className="gift-seal">✦</div>
              </div>
            </div>

            <p className="gift-stage-caption">
              {deliveryStage === 'sleigh-drop' && 'Santa is delivering your festive gift...'}
              {deliveryStage === 'gift-landed' && 'Unwrapping your special Ayurveda offer...'}
              {deliveryStage === 'gift-unwrap' && 'Surprise!'}
            </p>
          </div>
        </div>
      )}
    </>
  );
}

export default FestiveOverlay;