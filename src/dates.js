// Datums-Helfer. Ein Tag ist ein String 'JJJJ-MM-TT' in lokaler Zeit.
// Wochentage: 0 = Montag … 6 = Sonntag.

const pad = (n) => String(n).padStart(2, '0');

export function iso(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parse(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export const today = () => iso(new Date());

export function addDays(s, n) {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return iso(d);
}

export function weekday(s) {
  return (parse(s).getDay() + 6) % 7;
}

export function weekStart(s) {
  return addDays(s, -weekday(s));
}

export function weekDays(s) {
  const start = weekStart(s);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function range(from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export const DAY_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export const DAY_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const MONTHS_SHORT = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.', 'Nov.', 'Dez.'];

export function longDate(s) {
  const d = parse(s);
  return `${DAY_LONG[weekday(s)]}, ${d.getDate()}. ${MONTHS[d.getMonth()]}`;
}

export function shortDate(s) {
  const d = parse(s);
  return `${d.getDate()}. ${MONTHS_SHORT[d.getMonth()]}`;
}

export function relDay(s, ref = today()) {
  if (s === ref) return 'Heute';
  if (s === addDays(ref, -1)) return 'Gestern';
  if (s === addDays(ref, 1)) return 'Morgen';
  return `${DAY_SHORT[weekday(s)]}, ${shortDate(s)}`;
}
