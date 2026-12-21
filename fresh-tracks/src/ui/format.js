// Number and time formatting for the HUD and menus. Owner: ui.

// 65.4321 -> "1:05.432"
export function fmtTime(t, digits = 3) {
  if (t == null || !isFinite(t)) return '–:––';
  const m = Math.floor(t / 60), s = t - m * 60;
  const ss = s.toFixed(digits).padStart(digits ? 3 + digits : 2, '0');
  return `${m}:${ss}`;
}

// difference, always signed: "+1.25" / "−0.40"
export function fmtDelta(d, digits = 2) {
  if (d == null || !isFinite(d)) return '';
  const s = Math.abs(d).toFixed(digits);
  return (d < 0 ? '−' : '+') + s;
}

export const fmtKm = m => (m / 1000).toFixed(m < 10000 ? 2 : 1) + ' km';

export const hexCss = c => '#' + (c >>> 0).toString(16).padStart(6, '0');

// Escape text before it goes into HTML.
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
