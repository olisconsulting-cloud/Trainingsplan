// Kleine Helfer für Darstellung: Escaping, Zahlen, Icons, Diagramme.

export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export const kg = (n) => Number(n).toLocaleString('de-DE', { maximumFractionDigits: 2 });

export function parseNum(v) {
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
}

export const icon = {
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  chev: '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
  up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
  x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};

/** Balkendiagramm: Sätze pro Woche, mit Ziel als heller Balken dahinter. */
export function weeklyBars(weeks, labels) {
  const W = 340, H = 150, pad = { t: 10, r: 4, b: 22, l: 26 };
  const max = Math.max(4, ...weeks.map((w) => Math.max(w.setsDone, w.setsTarget)));
  const top = Math.ceil(max / 4) * 4;
  const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
  const bw = iw / weeks.length;
  const y = (v) => pad.t + ih - (v / top) * ih;
  let out = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Sätze pro Woche">`;
  for (const v of [0, top / 2, top]) {
    out += `<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}"/>`;
    out += `<text x="${pad.l - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  }
  weeks.forEach((w, i) => {
    const x = pad.l + i * bw + bw * 0.18, wd = bw * 0.64;
    if (w.setsTarget > 0) out += `<rect class="bar-target" x="${x}" y="${y(w.setsTarget)}" width="${wd}" height="${y(0) - y(w.setsTarget)}" rx="3"/>`;
    if (w.setsDone > 0) out += `<rect class="bar-done" x="${x}" y="${y(w.setsDone)}" width="${wd}" height="${y(0) - y(w.setsDone)}" rx="3"/>`;
    if (labels[i]) out += `<text x="${x + wd / 2}" y="${H - 6}" text-anchor="middle">${esc(labels[i])}</text>`;
  });
  return out + '</svg>';
}

/** Liniendiagramm für einen Verlauf: points = [{label, value}] */
export function lineChart(points, { unit = '' } = {}) {
  const W = 340, H = 170, pad = { t: 14, r: 10, b: 22, l: 34 };
  const vals = points.map((p) => p.value);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi - lo < 4) { lo -= 2; hi += 2; }
  const span = hi - lo;
  lo = Math.floor(lo - span * 0.1); hi = Math.ceil(hi + span * 0.1);
  const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
  const x = (i) => pad.l + (points.length === 1 ? iw / 2 : (i / (points.length - 1)) * iw);
  const y = (v) => pad.t + ih - ((v - lo) / (hi - lo)) * ih;
  let out = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Verlauf">`;
  out += '<defs><linearGradient id="fade" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#c9a96a" stop-opacity=".22"/><stop offset="1" stop-color="#c9a96a" stop-opacity="0"/></linearGradient></defs>';
  for (const v of [lo, (lo + hi) / 2, hi]) {
    out += `<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}"/>`;
    out += `<text x="${pad.l - 6}" y="${y(v) + 4}" text-anchor="end">${kg(Math.round(v))}${unit}</text>`;
  }
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  if (points.length > 1) {
    out += `<path class="area" d="${d} L${x(points.length - 1)},${y(lo)} L${x(0)},${y(lo)} Z"/>`;
    out += `<path class="line" d="${d}"/>`;
  }
  points.forEach((p, i) => {
    out += `<circle class="dot${i === points.length - 1 ? ' last' : ''}" cx="${x(i)}" cy="${y(p.value)}" r="${points.length > 24 ? 2.5 : 4}"/>`;
  });
  const first = points[0], last = points[points.length - 1];
  out += `<text x="${pad.l}" y="${H - 5}">${esc(first.label)}</text>`;
  if (points.length > 1) out += `<text x="${W - pad.r}" y="${H - 5}" text-anchor="end">${esc(last.label)}</text>`;
  return out + '</svg>';
}

export function sparkline(values) {
  if (values.length < 2) return '';
  const W = 72, H = 26;
  const lo = Math.min(...values), hi = Math.max(...values);
  const span = hi - lo || 1;
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${((i / (values.length - 1)) * (W - 4) + 2).toFixed(1)},${(H - 3 - ((v - lo) / span) * (H - 6)).toFixed(1)}`).join(' ');
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="${d}"/></svg>`;
}
