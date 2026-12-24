import { HOLIDAY_MODE, HOLIDAYS } from './holidayConfig';

/* Add ?holiday=christmas or ?holiday=newyear to the URL to preview any day */
function getPreview() {
  const value = new URLSearchParams(window.location.search).get('holiday');
  return HOLIDAYS[value] ? value : null;
}

export function getHoliday() {
  const preview = getPreview();
  if (preview) return { id: preview, preview: true, ...HOLIDAYS[preview] };
  if (HOLIDAY_MODE === 'off') return null;
  if (HOLIDAYS[HOLIDAY_MODE]) return { id: HOLIDAY_MODE, ...HOLIDAYS[HOLIDAY_MODE] };

  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const id = Object.keys(HOLIDAYS).find(
    (key) => today >= HOLIDAYS[key].start && today <= HOLIDAYS[key].end
  );
  return id ? { id, ...HOLIDAYS[id] } : null;
}

export function isHolidayActive() {
  return Boolean(getHoliday());
}
