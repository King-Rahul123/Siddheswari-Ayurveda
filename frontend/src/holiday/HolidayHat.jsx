import { SHOW_HATS } from './holidayConfig';
import { getHoliday } from './getHoliday';
import './HolidayTheme.css';

/* Put <HolidayHat /> just before a letter to give that letter a Christmas hat */
export default function HolidayHat() {
  if (!SHOW_HATS || !getHoliday()) return null;

  return (
    <span className="hd-hat-anchor" aria-hidden="true">
      <svg className="hd-hat" viewBox="0 0 64 52">
        <path d="M8 40 Q14 6 38 6 Q56 8 56 30 Q46 18 42 22 L48 40 Z" fill="#d7262b" />
        <circle cx="55" cy="32" r="7" fill="#fff" stroke="#d9dee3" />
        <rect x="4" y="36" width="50" height="12" rx="6" fill="#fff" stroke="#d9dee3" />
      </svg>
    </span>
  );
}
