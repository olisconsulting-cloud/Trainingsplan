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
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
};

const BRASS_DEFS = (id) => `<linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ecd6a4"/><stop offset="1" stop-color="#b08f55"/></linearGradient>`;

/** Weiche Kurve durch Punkte, ohne Überschwingen. */
function smooth(pts) {
  return pts.map(([x, y], i) => {
    if (!i) return `M${x.toFixed(1)},${y.toFixed(1)}`;
    const [px, py] = pts[i - 1];
    const mx = ((px + x) / 2).toFixed(1);
    return `C${mx},${py.toFixed(1)} ${mx},${y.toFixed(1)} ${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
}

/** Balkendiagramm: Sätze pro Woche, mit Ziel als heller Balken dahinter. */
export function weeklyBars(weeks, labels) {
  const W = 340, H = 156, pad = { t: 10, r: 2, b: 24, l: 26 };
  const max = Math.max(4, ...weeks.map((w) => Math.max(w.setsDone, w.setsTarget)));
  const top = Math.ceil(max / 4) * 4;
  const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
  const bw = iw / weeks.length;
  const y = (v) => pad.t + ih - (v / top) * ih;
  let out = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Sätze pro Woche"><defs>${BRASS_DEFS('barg')}</defs>`;
  for (const v of [0, top / 2, top]) {
    out += `<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}"/>`;
    out += `<text x="${pad.l - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  }
  weeks.forEach((w, i) => {
    const x = pad.l + i * bw + bw * 0.2, wd = bw * 0.6;
    if (w.setsTarget > 0) out += `<rect class="bar-target" x="${x}" y="${y(w.setsTarget)}" width="${wd}" height="${y(0) - y(w.setsTarget)}" rx="4"/>`;
    if (w.setsDone > 0) out += `<rect class="bar-done" style="--i:${i}" x="${x}" y="${y(w.setsDone)}" width="${wd}" height="${y(0) - y(w.setsDone)}" rx="4"/>`;
    if (labels[i]) out += `<text x="${x + wd / 2}" y="${H - 6}" text-anchor="middle">${esc(labels[i])}</text>`;
  });
  return out + '</svg>';
}

/** Liniendiagramm für einen Verlauf: points = [{label, value}] */
export function lineChart(points) {
  const W = 340, H = 176, pad = { t: 16, r: 12, b: 24, l: 34 };
  const vals = points.map((p) => p.value);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi - lo < 4) { lo -= 2; hi += 2; }
  const span = hi - lo;
  lo = Math.max(0, Math.floor(lo - span * 0.12)); hi = Math.ceil(hi + span * 0.12);
  const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
  const x = (i) => pad.l + (points.length === 1 ? iw / 2 : (i / (points.length - 1)) * iw);
  const y = (v) => pad.t + ih - ((v - lo) / (hi - lo)) * ih;
  let out = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Verlauf"><defs>
    <linearGradient id="fade" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#cdac6c" stop-opacity=".28"/><stop offset="1" stop-color="#cdac6c" stop-opacity="0"/></linearGradient>
    <linearGradient id="lineg" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#a98a52"/><stop offset="1" stop-color="#ecd6a4"/></linearGradient></defs>`;
  for (const v of [lo, (lo + hi) / 2, hi]) {
    out += `<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}"/>`;
    out += `<text x="${pad.l - 8}" y="${y(v) + 4}" text-anchor="end">${kg(Math.round(v))}</text>`;
  }
  const pts = points.map((p, i) => [x(i), y(p.value)]);
  if (points.length > 1) {
    const d = smooth(pts);
    out += `<path class="area" d="${d} L${x(points.length - 1)},${y(lo)} L${x(0)},${y(lo)} Z"/>`;
    out += `<path class="line" pathLength="1" d="${d}"/>`;
  }
  const few = points.length <= 16;
  pts.forEach(([px, py], i) => {
    const last = i === pts.length - 1;
    if (few || last) out += `<circle class="dot${last ? ' last' : ''}" cx="${px}" cy="${py}" r="${last ? 4.5 : 3.2}"/>`;
  });
  out += `<text x="${pad.l}" y="${H - 5}">${esc(points[0].label)}</text>`;
  if (points.length > 1) out += `<text x="${W - pad.r}" y="${H - 5}" text-anchor="end">${esc(points[points.length - 1].label)}</text>`;
  return out + '</svg>';
}

export function sparkline(values) {
  if (values.length < 2) return '';
  const W = 68, H = 28;
  const lo = Math.min(...values), hi = Math.max(...values);
  const span = hi - lo || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * (W - 4) + 2, H - 4 - ((v - lo) / span) * (H - 8)]);
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="${smooth(pts)}"/></svg>`;
}

/** Zählt Zahlen in Elementen mit data-count von 0 hoch. */
export function countUp(root) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.querySelectorAll('[data-count]').forEach((el) => {
    const end = Number(el.dataset.count);
    const t0 = performance.now(), dur = 900;
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      el.textContent = kg(Math.round(end * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(tick);
    };
    el.textContent = '0';
    requestAnimationFrame(tick);
  });
}
