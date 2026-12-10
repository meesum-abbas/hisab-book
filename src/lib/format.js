// Small helpers for money and dates. Dates are stored as 'YYYY-MM-DD' strings.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function commas(n) {
  const s = String(Math.round(Math.abs(n)));
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function money(n) {
  const v = Number(n) || 0;
  return (v < 0 ? '-' : '') + 'Rs ' + commas(v);
}

export function moneyPlain(n) {
  const v = Number(n) || 0;
  return (v < 0 ? '-' : '') + commas(v);
}

export function parseAmount(text) {
  const v = parseFloat(String(text || '').replace(/[^0-9.]/g, ''));
  return isFinite(v) ? Math.round(v * 100) / 100 : 0;
}

const pad = (n) => String(n).padStart(2, '0');

export function toYMD(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayYMD() {
  return toYMD(new Date());
}

export function ymdToDate(ymd) {
  if (!ymd) return new Date();
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function showDate(ymd) {
  if (!ymd) return 'No date';
  const [y, m, d] = ymd.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

export function showDateLong(ymd) {
  if (!ymd) return 'No date';
  const dt = ymdToDate(ymd);
  return `${DAYS[dt.getDay()]}, ${showDate(ymd)}`;
}

export function shiftDays(ymd, days) {
  const dt = ymdToDate(ymd);
  dt.setDate(dt.getDate() + days);
  return toYMD(dt);
}

export function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
