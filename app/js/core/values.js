// Notes, ratings, prices and setlist links: tidying what was typed, and writing them out. A value that can't be used gives null.

export const MAX_TEXT = 10000;           // fits in one Excel cell
// Text over several lines. Keeps it as typed, apart from blank space at either end and characters a spreadsheet can't hold.
export const prose = v => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[^\t\n\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '').trim();
export const tooLong = v => prose(v).length > MAX_TEXT;
// "Paper  Moon" over two lines is found by typing "paper moon".
export const holds = (v, q) => String(v ?? '').replace(/\s+/g, ' ').toLowerCase().includes(q);

// ---------- ratings: half a star to five stars ----------
export const MAX_STARS = 5;
export const isRating = n => typeof n === 'number' && n >= 0.5 && n <= MAX_STARS && Number.isInteger(n * 2);
export function parseRating(v) {
  const m = String(v ?? '').trim().match(/^(\d*(?:\.\d+)?)(½?)$/), n = m && m[0] ? (m[2] && m[1].includes('.') ? NaN : +m[1] + (m[2] ? 0.5 : 0)) : NaN;
  return isRating(n) ? n : null;
}
// 3.5 is "3½". An average that isn't a whole or a half has one decimal place.
export function fmtRating(n) {
  if (!Number.isInteger(n * 2)) return n.toFixed(1);
  return `${Math.floor(n) || (n % 1 ? '' : 0)}${n % 1 ? '½' : ''}`;
}
export const stars = n => n ? `${fmtRating(n)} ${n <= 1 ? 'star' : 'stars'}` : 'Not rated';
// Tapping a star gives that many. Tapping the same star again gives the half below it.
export const tapStar = (now, star) => now === star ? star - 0.5 : star;

// ---------- prices: kept as whole cents, so totals are exact ----------
export function parsePrice(v) {
  const m = String(v ?? '').trim().match(/^(?:A?\$|AUD)?\s*(\d{1,3}(?:,\d{3})+|\d{1,7})(?:\.(\d{0,2}))?$/i);
  return m ? +m[1].replace(/,/g, '') * 100 + +(m[2] || '').padEnd(2, '0') : null;
}
export const priceText = cents => cents == null ? '' : (cents / 100).toFixed(2);
export const fmtPrice = cents => `$${(cents / 100).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// ---------- links ----------
// Only web addresses. "www.setlist.fm/..." without the https:// is fine.
export function parseLink(v) {
  const s = String(v ?? '').trim();
  if (!s || /\s/.test(s) || s.length > 2000) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : /^[^/]+\.[^/]+/.test(s) ? `https://${s}` : '');
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
  } catch { return null; }
}

// "12 MB": roughly how big something is.
export function fileSize(bytes) {
  const [n, unit] = bytes < 1e6 ? [bytes / 1e3, 'KB'] : bytes < 1e9 ? [bytes / 1e6, 'MB'] : [bytes / 1e9, 'GB'];
  return `${n < 1 ? 1 : n < 10 && unit !== 'KB' ? +n.toFixed(1) : Math.round(n)} ${unit}`;
}
