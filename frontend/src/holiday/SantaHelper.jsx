import { useEffect, useState } from 'react';
import { SANTA_MESSAGES } from './holidayConfig';

const goTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });

export default function SantaHelper() {
  const [open, setOpen] = useState(true);
  const [index, setIndex] = useState(0);

  // change the message every 6 seconds while the bubble is open
  useEffect(() => {
    if (!open) return undefined;
    const timer = setInterval(() => setIndex((i) => (i + 1) % SANTA_MESSAGES.length), 6000);
    return () => clearInterval(timer);
  }, [open]);

  // on phones, fold the bubble away so it does not cover the page
  useEffect(() => {
    if (window.innerWidth >= 600) return undefined;
    const timer = setTimeout(() => setOpen(false), 12000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="hd-helper">
      {open && (
        <div className="hd-bubble">
          <button type="button" className="hd-bubble-close" onClick={() => setOpen(false)} aria-label="Close message">✕</button>
          <p key={index}>{SANTA_MESSAGES[index]}</p>
          <div className="hd-bubble-actions">
            <button type="button" onClick={() => goTo('timetable')}>Book Consultation</button>
            <button type="button" onClick={() => goTo('remedies')}>View Products</button>
          </div>
        </div>
      )}

      <button type="button" className={`hd-mascot ${open ? 'hd-talking' : ''}`}
        onClick={() => setOpen(!open)} aria-label="Santa's health tips">
        <svg viewBox="0 0 120 150">
          <ellipse cx="60" cy="144" rx="36" ry="5" fill="rgba(0,0,0,.18)" />
          <path d="M42 124 h14 v18 h-22 q0 -9 8 -9 Z M64 124 h14 v9 q8 0 8 9 H64 Z" fill="#23160f" />
          <path d="M28 128 Q28 72 60 72 Q92 72 92 128 Z" fill="#d7262b" />
          <rect x="55" y="80" width="10" height="48" fill="#fff" />
          <rect x="30" y="108" width="60" height="10" fill="#23160f" />
          <rect x="53" y="106" width="14" height="14" rx="2" fill="#f2c14e" />
          <path d="M34 86 L18 112" stroke="#b81d23" strokeWidth="13" strokeLinecap="round" />
          <circle cx="17" cy="115" r="8" fill="#1f6b43" />
          <g className="hd-hand">
            <path d="M86 86 L104 62" stroke="#b81d23" strokeWidth="13" strokeLinecap="round" />
            <circle cx="106" cy="58" r="9" fill="#1f6b43" />
          </g>
          <circle cx="60" cy="50" r="23" fill="#f4c7a1" />
          <path d="M36 52 Q30 98 60 100 Q90 98 84 52 Q74 66 60 62 Q46 66 36 52 Z" fill="#fff" stroke="#e3e7ea" />
          <ellipse className="hd-mouth" cx="60" cy="71" rx="7" ry="4" fill="#7a1d1d" />
          <path d="M60 61 Q50 57 42 68 Q53 73 60 65 Q67 73 78 68 Q70 57 60 61 Z" fill="#fff" stroke="#e3e7ea" />
          <g className="hd-eyes" fill="#23160f">
            <circle cx="51" cy="47" r="3" />
            <circle cx="69" cy="47" r="3" />
          </g>
          <circle cx="60" cy="56" r="5" fill="#e8897a" />
          <path d="M36 36 Q44 2 76 8 Q98 14 98 40 Q86 24 80 36 Z" fill="#d7262b" />
          <rect x="34" y="30" width="52" height="11" rx="5.5" fill="#fff" stroke="#e3e7ea" />
          <circle cx="98" cy="42" r="8" fill="#fff" stroke="#e3e7ea" />
        </svg>
      </button>
    </div>
  );
}
