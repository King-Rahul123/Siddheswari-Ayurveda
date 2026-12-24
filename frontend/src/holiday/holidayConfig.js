/* =====================================================================
   HOLIDAY THEME SETTINGS  -  this is the only file you need to edit
   ===================================================================== */

// 'auto'      -> follows the start/end dates below (turns itself off)
// 'christmas' -> force Christmas on
// 'newyear'   -> force New Year on
// 'off'       -> disable everything
export const HOLIDAY_MODE = 'auto';

// true  -> the gift animation plays once per browser tab session
// false -> it plays on every page load
export const SHOW_ONCE_PER_SESSION = true;

// Christmas hats on the main heading (true / false)
export const SHOW_HATS = true;

// Talking Santa in the bottom-right corner (true / false)
export const SHOW_SANTA_HELPER = true;

// What Santa says, one after another
export const SANTA_MESSAGES = [
  'Ho ho ho! Book a consultation with our doctor for better health. 🎅',
  'Ask our doctor which Ayurvedic products suit you, and use them for better health. 🌿',
  'A healthy start is a lovely gift. Book your visit today! 🎁',
];

export const HOLIDAYS = {
  christmas: {
    start: '2026-12-24', // YYYY-MM-DD, inclusive (visitor's local date)
    end: '2026-12-30',
    badge: '🎄 CHRISTMAS SPECIAL 🎄',
    title: 'Merry Christmas!',
    message:
      'Warm wishes for a joyful and healthy Christmas from all of us at Siddheswari Ayurveda.',
    // Type your REAL offer here, e.g. '10% OFF'. Left empty = greeting only.
    discount: '',
    offerNote: '', // e.g. 'on consultation fees'
  },
  newyear: {
    start: '2026-12-31',
    end: '2027-01-05',
    badge: '🎉 NEW YEAR SPECIAL 🎉',
    title: 'Happy New Year 2027!',
    message:
      'May the new year bring you balance, strength and good health.',
    discount: '',
    offerNote: '',
  },
};
