// Trainingsplan — Oberfläche: Router, Ansichten, Aktionen.

import {
  today, addDays, weekday, weekStart, longDate, shortDate, relDay, parse, DAY_SHORT, DAY_LONG,
  monthStart, addMonths, daysInMonth, monthLabel, weekRange,
} from './dates.js';
import { evaluate, bestE1rm } from './progression.js';
import {
  load, save, emptyState, normalize, uid,
  exerciseById, workoutById, activeExercises,
  sessionsOn, sessionExerciseIds, sessionTitle, materialize, findSession,
  moveSession, skipSession, spontaneousSession, entryFor,
  historyOf, targetFor, weekStats, lastWeeks, dayMark,
} from './store.js';
import { esc, kg, parseNum, icon, weeklyBars, lineChart, sparkline, countUp } from './ui.js';
import { PRESETS } from './presets.js';

let S = load();
const ui = {
  day: today(), draft: null, newPlate: null, wdraft: null, lastRoute: '', timer: null,
  rWeek: weekStart(today()), rMonth: monthStart(today()), replay: false, vt: null,
};
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const $app = document.getElementById('app');
const $sheet = document.getElementById('sheet-root');
const $toast = document.getElementById('toast');

// ---------- Grundfunktionen ----------

function commit() {
  try {
    save(S);
  } catch {
    toast('Speichern fehlgeschlagen – Speicher voll?');
  }
  render();
}

function go(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}

let toastTimer;
function toast(text) {
  $toast.textContent = text;
  $toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $toast.classList.remove('show'), 2200);
}

const buzz = () => navigator.vibrate?.(12);

function route() {
  const [, name = 'heute', a, b] = (location.hash || '#/heute').split('/');
  return { name, a: a && decodeURIComponent(a), b: b && decodeURIComponent(b) };
}

function render() {
  const r = route();
  const key = location.hash;
  const focus = r.name === 'fokus' || r.name === 'fertig';
  document.body.classList.toggle('focus-mode', focus);
  const tab = { verlauf: 'rueckblick' }[r.name] || r.name;
  document.querySelectorAll('#tabs a').forEach((a, i) => {
    if (a.dataset.tab === tab) {
      a.setAttribute('aria-current', 'page');
      a.parentElement.style.setProperty('--i', i);
    } else a.removeAttribute('aria-current');
  });

  const views = { heute: viewToday, plan: viewPlan, rueckblick: viewReview, uebungen: viewExercises, fokus: viewFocus, fertig: viewFinish, verlauf: viewHistory };
  $app.innerHTML = (views[r.name] || viewToday)(r.a, r.b);

  // Auftritt nur beim Wechsel der Ansicht, nicht bei jedem Abhaken.
  $app.classList.remove('enter', 'replay');
  if (ui.replay) {
    // Gleiche Ansicht, neue Woche: Stapel und Zahlen treten noch einmal auf.
    ui.replay = false;
    void $app.offsetWidth;
    $app.classList.add('replay');
    countUp($app.querySelector('.wk') || $app);
  }
  if (key !== ui.lastRoute) {
    void $app.offsetWidth;
    $app.classList.add('enter');
    window.scrollTo(0, 0);
    ui.lastRoute = key;
    countUp($app);
  }
  syncTimer();
}

// ---------- Timer für Halteübungen ----------

let timerInt = null;
function syncTimer() {
  clearInterval(timerInt);
  timerInt = null;
  const el = document.getElementById('timer-val');
  if (!ui.timer || !el) return;
  const goal = Number(el.dataset.goal);
  const bar = document.getElementById('timer-bar');
  const tick = () => {
    const s = Math.floor((Date.now() - ui.timer.t0) / 1000);
    el.textContent = s;
    el.classList.toggle('hit', s >= goal);
    if (bar) bar.style.width = `${Math.min(100, (s / goal) * 100)}%`;
    if (s >= goal && !ui.timer.hit) {
      ui.timer.hit = true;
      navigator.vibrate?.([70, 50, 70]);
    }
  };
  tick();
  timerInt = setInterval(tick, 200);
}

// ---------- Texte ----------

/** relDay für die Satzmitte: „heute“ statt „Heute“. */
const inlineDay = (d) => { const r = relDay(d); return ['Heute', 'Gestern', 'Morgen'].includes(r) ? r.toLowerCase() : `am ${r}`; };

const STATE_TEXT = { planned: 'Geplant', active: 'Läuft', done: 'Erledigt', missed: 'Verpasst', skipped: 'Ausgelassen' };

function stateText(x) {
  if (x.state === 'planned' && x.origin) return `Verschoben von ${DAY_LONG[weekday(x.origin)]}`;
  return STATE_TEXT[x.state];
}

const isTime = (ex) => ex?.unit === 'sec';
const unitShort = (ex) => (isTime(ex) ? 's' : 'Wdh.');

/** „60 kg × 7“, „9 Wdh.“ (Körpergewicht) oder „20 s“ (Halteübung). */
function amount(ex, w, r) {
  if (isTime(ex)) return w > 0 ? `${kg(w)} kg, ${r} s` : `${r} s`;
  return w > 0 ? `${kg(w)} kg × ${r}` : `${r} Wdh.`;
}

function amountHtml(ex, w, r) {
  if (isTime(ex)) return `${w > 0 ? `${kg(w)} <small>kg</small> ` : ''}${r} <small>s</small>`;
  return w > 0 ? `${kg(w)} <small>kg</small> × ${r}` : `${r} <small>Wdh.</small>`;
}

/** Große Darstellung: Teile für .target und .big-now */
function bigAmount(ex, w, r) {
  if (w > 0) {
    return `<span class="w">${kg(w)}</span><small class="unit">kg</small><span class="x">×</span><span class="r">${r}</span>${isTime(ex) ? '<small class="unit">s</small>' : ''}`;
  }
  return `<span class="r">${r}</span><small class="unit">${isTime(ex) ? 'Sekunden' : 'Wiederholungen'}</small>`;
}

/** Schriftgröße der Zielvorgabe, damit sie immer in eine Zeile passt (in % der Breite, 1 = 1vw). */
function targetSize(w, r) {
  if (!(w > 0)) return 25;
  const txt = kg(w) + String(r);
  const len = txt.replace(/[.,]/g, '').length + (/[.,]/.test(txt) ? 0.5 : 0);
  return len <= 3 ? 23 : len <= 4 ? 19 : len <= 4.5 ? 17 : len <= 5.5 ? 14.5 : 12.5;
}

function setsDone(x, exId) {
  const e = x.entries.find((r) => r.exerciseId === exId);
  return e ? e.sets.filter((s) => s.reps > 0) : [];
}

function setsLine(ex, sets) {
  if (!sets.length) return '';
  const w = sets[0].weight;
  const u = isTime(ex) ? ' s' : '';
  if (sets.every((s) => s.weight === w)) {
    const reps = sets.map((s) => s.reps).join('  ');
    return w > 0 ? `${kg(w)} kg × ${reps}${u}` : `${reps} ${unitShort(ex)}`;
  }
  return sets.map((s) => `${kg(s.weight)}×${s.reps}`).join('  ');
}

function hintFor(ex, t) {
  if (t.kind === 'start') return 'Erstes Mal. Das ist dein Einstieg.';
  const last = `<b>${amount(ex, t.last.weight, t.last.reps)}</b>`;
  if (t.kind === 'up') return `<b>Gewicht hoch.</b> Letztes Mal alle Sätze mit ${t.last.reps} geschafft.`;
  if (t.kind === 'top') return `Letztes Mal ${last}. Obere Grenze erreicht: Niveau halten oder die Grenze in den Übungen erhöhen.`;
  if (t.kind === 'reps') {
    const diff = t.reps - t.last.reps;
    return `Letztes Mal ${last}. Heute ${isTime(ex) ? `${diff} Sekunden länger` : diff === 1 ? 'eine mehr' : `mindestens ${t.reps}`}.`;
  }
  return `Letztes Mal ${last}. Gleiches Ziel, alle Sätze schaffen.`;
}

/** Wert für den Verlauf: Maximalkraft bei Gewicht, sonst beste Wiederholungen oder längste Zeit. */
function score(ex, sets) {
  const d = sets.filter((s) => s.reps > 0);
  if (!d.length) return 0;
  if (isTime(ex) || Math.max(...d.map((s) => s.weight)) <= 0) return Math.max(...d.map((s) => s.reps));
  return bestE1rm(d);
}

function scoreInfo(ex, hist) {
  if (isTime(ex)) return ['Längste Zeit pro Training', 'In Sekunden. Die Linie steigt, wenn du länger hältst.'];
  if (!hist.some((p) => p.sets.some((s) => s.weight > 0))) return ['Meiste Wiederholungen pro Training', 'Die Linie steigt, wenn du in einem Satz mehr Wiederholungen schaffst.'];
  return ['Geschätzte Maximalkraft', 'In kg, berechnet aus Gewicht und Wiederholungen. Die Linie steigt, wenn du mehr Wiederholungen oder mehr Gewicht schaffst.'];
}

/** Sätze eines Tages: gemacht und geplant. Jeder Satz ist eine Scheibe. */
function dayLoad(sessions) {
  let done = 0, target = 0;
  for (const x of sessions) {
    for (const id of sessionExerciseIds(S, x)) {
      const n = setsDone(x, id).length;
      done += n;
      target += x.workoutId && x.state !== 'skipped' ? Math.max(exerciseById(S, id).sets, n) : n;
    }
  }
  return { done, target, missed: !done && sessions.some((x) => x.state === 'missed') };
}

/** Scheibenstapel. Bei sehr vielen Sätzen steht eine Scheibe für mehrere. */
function stack({ done, target, missed }, cap) {
  const total = Math.max(done, target);
  if (!total) return '<span class="stack is-empty"></span>';
  const unit = Math.ceil(total / cap);
  const on = done ? Math.max(1, Math.round(done / unit)) : 0;
  const all = Math.max(on, Math.ceil(total / unit));
  let out = '';
  for (let i = 0; i < all; i++) out += `<i class="${i < on ? 'on' : 'ghost'}" style="--i:${i}"></i>`;
  return `<span class="stack${missed ? ' is-missed' : ''}">${out}</span>`;
}

// ---------- Ansicht: Heute ----------

function viewToday() {
  const ref = today();
  if (!S.exercises.length && !S.workouts.length) return viewWelcome();
  const sel = ui.day;
  const week = weekStats(S, sel, ref);
  const list = sessionsOn(S, sel, ref);
  const isToday = sel === ref;

  let h = `<header>
    <h1 class="title">${isToday ? 'Heute' : esc(DAY_LONG[weekday(sel)])}</h1>
    <p class="subtitle">${isToday ? esc(longDate(sel)) : esc(shortDate(sel))}${isToday ? '' : ` <button class="link" data-act="day" data-date="${ref}">Zurück zu heute</button>`}</p>
  </header>`;

  h += `<div class="week" role="group" aria-label="Diese Woche">${week.days.map(({ date, sessions }) => {
    const load = dayLoad(sessions);
    const cls = ['day', date === ref && 'is-today', date === sel && 'is-sel'].filter(Boolean).join(' ');
    return `<button class="${cls}" data-act="day" data-date="${date}" aria-pressed="${date === sel}" aria-label="${esc(longDate(date))}${load.done ? `, ${load.done} Sätze` : ''}" style="--d:${weekday(date)}">
      <span class="d-name">${DAY_SHORT[weekday(date)]}</span>
      <span class="d-num">${parse(date).getDate()}</span>
      ${stack(load, 6)}
    </button>`;
  }).join('')}</div>`;

  const pct = week.setsTarget ? Math.min(100, (week.setsDone / week.setsTarget) * 100) : 0;
  const segs = Array.from({ length: Math.max(week.planned, 1) }, (_, i) => `<i class="${i < week.done ? 'on' : ''}"></i>`).join('');
  h += `<div class="duo">
    <div class="tile"><div class="tile-num"><span data-count="${week.setsDone}">${week.setsDone}</span><small> / ${week.setsTarget}</small></div><div class="tile-label">Sätze diese Woche</div><div class="bar"><i style="width:${pct}%"></i></div></div>
    <div class="tile"><div class="tile-num"><span data-count="${week.done}">${week.done}</span><small> / ${week.planned}</small></div><div class="tile-label">Trainings erledigt</div><div class="segs">${segs}</div></div>
  </div>`;

  if (!S.workouts.some((w) => !w.archived)) {
    h += `<div class="card"><h2 class="card-title">Wann trainierst du?</h2>
      <p class="muted">Leg im Plan Einheiten und Trainingstage fest. Dann steht hier jeden Tag, was dran ist.</p>
      <button class="btn small" data-act="nav" data-to="#/plan">Wochenplan anlegen</button></div>`;
  }
  if (list.length) {
    h += list.map((x) => sessionCard(x, ref)).join('');
  } else {
    const past = sel < ref;
    h += `<div class="empty">
      <p>${past ? 'An diesem Tag war kein Training geplant.' : 'Kein Training geplant.'}</p>
      <button class="btn quiet" data-act="pick">${past ? 'Training nachtragen' : 'Spontan trainieren'}</button>
    </div>`;
  }

  if (isToday) {
    const open = week.days
      .filter((d) => d.date < ref)
      .flatMap((d) => d.sessions.filter((x) => x.state === 'missed'));
    if (open.length) {
      h += `<section class="section"><h2 class="h2">Noch offen diese Woche</h2>${open.map((x) => `
        <div class="card">
          <div class="card-head"><h3 class="card-title">${esc(sessionTitle(S, x))}</h3><span class="state">${esc(DAY_LONG[weekday(x.date)])} verpasst</span></div>
          <div class="row-actions">
            <button class="btn small" data-act="move-today" data-s="${esc(x.id)}">Auf heute legen</button>
            <button class="link" data-act="move" data-s="${esc(x.id)}">Anderer Tag</button>
            <button class="link" data-act="skip" data-s="${esc(x.id)}">Auslassen</button>
          </div>
        </div>`).join('')}</section>`;
    }
  }

  if (list.length) {
    h += `<div class="row-actions"><button class="link" data-act="pick">Übung zwischendurch eintragen</button></div>`;
  }
  return h;
}

function sessionCard(x, ref) {
  const ids = sessionExerciseIds(S, x);
  const rows = ids.map((id) => {
    const ex = exerciseById(S, id);
    const done = setsDone(x, id);
    const finished = done.length >= ex.sets;
    const t = targetFor(S, id, x.id);
    let right, sub, up = false;
    if (x.state === 'done' || (finished && done.length)) {
      right = `<span class="ex-target">${esc(setsLine(ex, done)) || '–'}</span>`;
      sub = done.length ? `${done.length} ${done.length === 1 ? 'Satz' : 'Sätze'}` : 'Nicht gemacht';
    } else {
      right = `<span class="ex-target">${amountHtml(ex, t.weight, t.reps)}</span>`;
      up = t.kind === 'up';
      sub = up ? 'Gewicht hoch' : t.kind === 'start' ? 'Erstes Mal' : t.kind === 'top' ? 'Niveau halten' : `Letztes Mal ${t.last.reps}${isTime(ex) ? ' s' : ''}`;
    }
    const pips = Array.from({ length: Math.max(ex.sets, done.length) }, (_, i) => `<i class="${i < done.length ? 'on' : ''}"></i>`).join('');
    return `<li><button class="ex-row${finished ? ' is-done' : ''}" data-act="open" data-s="${esc(x.id)}" data-e="${esc(id)}">
      <span class="ex-name"${ui.vt === id ? ' style="view-transition-name:exname"' : ''}>${esc(ex.name)}</span>${right}
      <span class="ex-sub${up ? ' up' : ''}">${esc(sub)}</span><span class="pips">${pips}</span>
    </button></li>`;
  }).join('');

  const moveLinks = `<div class="row-actions"><button class="link" data-act="move" data-s="${esc(x.id)}">Verschieben</button><button class="link" data-act="skip" data-s="${esc(x.id)}">Auslassen</button></div>`;
  let actions = '';
  const next = ids.find((id) => setsDone(x, id).length < exerciseById(S, id).sets);
  if ((x.state === 'planned' || x.state === 'active') && x.date <= ref) {
    if (next) {
      const label = x.state === 'active' ? `Weiter: ${exerciseById(S, next).name}` : 'Training starten';
      actions += `<button class="btn block" data-act="open" data-s="${esc(x.id)}" data-e="${esc(next)}">${esc(label)}</button>`;
    } else if (ids.length) {
      actions += `<button class="btn block" data-act="finish" data-s="${esc(x.id)}">Training abschließen</button>`;
    }
    if (x.state === 'planned' && x.workoutId) actions += moveLinks;
  } else if (x.state === 'planned') {
    actions += moveLinks;
  } else if (x.state === 'missed') {
    actions += `<div class="row-actions">
      <button class="btn small" data-act="move-today" data-s="${esc(x.id)}">Auf heute legen</button>
      <button class="link" data-act="move" data-s="${esc(x.id)}">Anderer Tag</button>
      <button class="link" data-act="skip" data-s="${esc(x.id)}">Auslassen</button></div>`;
  } else if (x.state === 'skipped') {
    actions += `<div class="row-actions"><button class="link" data-act="unskip" data-s="${esc(x.id)}">Doch einplanen</button></div>`;
  }

  return `<article class="card${x.state === 'done' ? ' is-done' : ''}">
    <div class="card-head"><h2 class="card-title">${esc(sessionTitle(S, x))}</h2><span class="state ${x.state}">${esc(stateText(x))}</span></div>
    ${ids.length ? `<ul class="ex-list">${rows}</ul>` : '<p class="muted small">Diese Einheit hat noch keine Übungen. Füge sie im Plan hinzu.</p>'}
    ${actions ? `<div class="card-cta">${actions}</div>` : ''}
  </article>`;
}

function viewWelcome() {
  return `<header><h1 class="title">Trainingsplan</h1><p class="subtitle">Werde jede Woche ein Stück stärker.</p></header>
  <div class="welcome">
    <p>Die App sagt dir bei jeder Übung, welches Gewicht und wie viele Wiederholungen heute dran sind.</p>
    <p class="muted small">Die Regel: Du steigerst die Wiederholungen von 6 bis 9. Schaffst du in allen Sätzen 9, geht das Gewicht hoch und du startest wieder bei 6.</p>
    <div class="stack">
      <button class="btn block" data-act="new-exercise">Erste Übung anlegen</button>
      <button class="btn quiet block" data-act="example">Mit Beispielplan starten</button>
    </div>
    <p class="muted small" style="margin-top:18px">Alles bleibt auf diesem Gerät. Kein Konto, kein Internet nötig.</p>
  </div>`;
}

// ---------- Ansicht: Fokus (eine Übung) ----------

function viewFocus(sid, eid) {
  const x = S.sessions.find((r) => r.id === sid);
  const ids = x ? sessionExerciseIds(S, x) : [];
  if (!ids.length) {
    queueMicrotask(() => go('#/heute'));
    return '';
  }
  if (!ids.includes(eid)) eid = ids[0];
  const ex = exerciseById(S, eid);
  const time = isTime(ex);
  const logged = setsDone(x, eid);
  const n = logged.length;
  const t = targetFor(S, eid, x.id);
  const key = `${x.id}:${eid}`;
  if (ui.draft?.key !== key) ui.draft = { key, weight: n ? logged[n - 1].weight : t.weight, reps: t.reps };
  if (ui.timer && ui.timer.key !== key) ui.timer = null;
  const d = ui.draft;
  const finished = n >= ex.sets;
  const idx = ids.indexOf(eid);
  const nextId = ids.slice(idx + 1).concat(ids.slice(0, idx)).find((id) => setsDone(x, id).length < exerciseById(S, id).sets);
  const at = `data-s="${esc(x.id)}" data-e="${esc(eid)}"`;

  const chips = ids.map((id) => {
    const e = exerciseById(S, id);
    const done = setsDone(x, id).length >= e.sets;
    return `<button class="chip${id === eid ? ' is-cur' : ''}${done && id !== eid ? ' is-done' : ''}" data-act="open" data-s="${esc(x.id)}" data-e="${esc(id)}">${done ? '✓ ' : ''}${esc(e.name)}</button>`;
  }).join('');

  const plates = Array.from({ length: Math.max(ex.sets, n) }, (_, i) => {
    const s = logged[i];
    if (!s) return `<span class="plate${i === n ? ' is-next' : ''}" aria-hidden="true">${i + 1}</span>`;
    const isNew = ui.newPlate === `${key}:${i}`;
    return `<button class="plate is-done${isNew ? ' is-new' : ''}" data-act="edit-set" ${at} data-i="${i}" aria-label="Satz ${i + 1}: ${esc(amount(ex, s.weight, s.reps))}. Ändern">
      ${s.reps}${s.weight !== t.weight ? `<span class="pw">${kg(s.weight)} kg</span>` : ''}</button>`;
  }).join('');
  ui.newPlate = null;

  let h = `<div class="focus-top">
      <button class="back" data-act="nav" data-to="#/heute">${icon.back}Heute</button>
      <span class="focus-count">Übung ${idx + 1} von ${ids.length}</span>
    </div>
    <div class="chips">${chips}</div>
    <div class="stage">
      <h1 class="focus-name">${esc(ex.name)}</h1>
      <div class="target" style="--fs:${targetSize(t.weight, t.reps)}" aria-label="Ziel: ${esc(amount(ex, t.weight, t.reps))}">${bigAmount(ex, t.weight, t.reps)}</div>
      <p class="hint${t.kind === 'up' ? ' up' : ''}">${hintFor(ex, t)}</p>
    </div>
    <div class="plates">${plates}</div>`;

  if (ui.timer) {
    return h + `<div class="timer">
        <div class="timer-val" id="timer-val" data-goal="${t.reps}">0</div>
        <div class="timer-sub">Sekunden, Ziel ${t.reps}</div>
        <div class="timer-track"><i id="timer-bar"></i></div>
      </div>
      <button class="btn block log-btn" data-act="timer-stop" ${at}>Stopp, Satz abhaken</button>
      <div class="focus-foot"><button class="link" data-act="timer-cancel">Abbrechen</button></div>`;
  }

  if (finished) {
    h += `<p class="hint done-note"><b>${esc(ex.name)} erledigt.</b> ${n} ${n === 1 ? 'Satz' : 'Sätze'} geschafft.</p>
      ${nextId
        ? `<button class="btn block log-btn" data-act="open" data-s="${esc(x.id)}" data-e="${esc(nextId)}">Weiter: ${esc(exerciseById(S, nextId).name)}</button>`
        : `<button class="btn block log-btn" data-act="finish" data-s="${esc(x.id)}">Training abschließen</button>`}`;
  }

  const showWeight = d.weight > 0 || ex.step > 0;
  const stepW = `<div class="stepper"><button data-act="w-" aria-label="Gewicht weniger">−</button><output>${kg(d.weight)}<small>${ex.startWeight === 0 ? 'kg Zusatz' : 'kg'}</small></output><button data-act="w+" aria-label="Gewicht mehr">+</button></div>`;
  const stepR = `<div class="stepper"><button data-act="r-" aria-label="Weniger">−</button><output>${d.reps}<small>${time ? 'Sekunden' : 'Wdh.'}</small></output><button data-act="r+" aria-label="Mehr">+</button></div>`;
  h += `<div class="adjust${showWeight ? '' : ' one'}"${finished ? ' style="margin-top:16px"' : ''}>${showWeight ? stepW : ''}${stepR}</div>`;

  const setLabel = finished ? 'Extra-Satz' : `Satz ${n + 1}`;
  if (time) {
    h += `<button class="btn block log-btn${finished ? ' quiet' : ''}" data-act="timer-start" ${at}>${setLabel}: Timer starten</button>
      <div class="focus-foot">
        <button class="link" data-act="log" ${at}>Ohne Timer abhaken</button>
        <button class="link" data-act="finish" data-s="${esc(x.id)}">Training beenden</button>
      </div>`;
  } else {
    h += `<button class="btn block log-btn${finished ? ' quiet' : ''}" data-act="log" ${at}>${setLabel} abhaken</button>
      <div class="focus-foot">
        <button class="link" data-act="finish" data-s="${esc(x.id)}">Training beenden</button>
        <span class="muted small">${ex.repMin}–${ex.repMax} Wdh.${ex.step > 0 ? `, +${kg(ex.step)} kg` : ''}</span>
      </div>`;
  }
  return h;
}

// ---------- Ansicht: Training erledigt ----------

function viewFinish(sid) {
  const x = S.sessions.find((r) => r.id === sid);
  if (!x) {
    queueMicrotask(() => go('#/heute'));
    return '';
  }
  const entries = x.entries.filter((e) => exerciseById(S, e.exerciseId) && e.sets.some((s) => s.reps > 0));
  let sets = 0, reps = 0, volume = 0;
  for (const e of entries) {
    const ex = exerciseById(S, e.exerciseId);
    for (const s of e.sets.filter((r) => r.reps > 0)) {
      sets++;
      if (!isTime(ex)) {
        reps += s.reps;
        volume += s.reps * s.weight;
      }
    }
  }
  const week = weekStats(S, x.date);

  const outcomes = entries.map((e) => {
    const ex = exerciseById(S, e.exerciseId);
    const t = targetFor(S, e.exerciseId, null);
    const lead = t.kind === 'up' ? 'Nächstes Mal mehr Gewicht' : t.kind === 'reps' ? 'Nächstes Mal' : 'Nächstes Mal gleiches Ziel';
    return `<li><div class="o-name">${esc(ex.name)}</div><div class="muted small">${esc(setsLine(ex, e.sets.filter((s) => s.reps > 0)))}</div><div class="o-next">${lead}: <b>${esc(amount(ex, t.weight, t.reps))}</b></div></li>`;
  }).join('');

  const third = volume > 0
    ? `<div class="stat"><b data-count="${Math.round(volume)}">${kg(Math.round(volume))}</b><span>kg bewegt</span></div>`
    : `<div class="stat"><b data-count="${entries.length}">${entries.length}</b><span>${entries.length === 1 ? 'Übung' : 'Übungen'}</span></div>`;

  return `<div class="finish">
    <svg class="ring" viewBox="0 0 120 120" aria-hidden="true">
      <defs><linearGradient id="ringg" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#ecd6a4"/><stop offset="1" stop-color="#ab8b53"/></linearGradient></defs>
      <circle class="track" cx="60" cy="60" r="54"/><circle class="arc" cx="60" cy="60" r="54" transform="rotate(-90 60 60)"/><path d="M41 61l13 13 26-28"/>
      <g class="rays">${Array.from({ length: 12 }, (_, i) => `<line x1="60" y1="-2" x2="60" y2="-10" transform="rotate(${i * 30} 60 60)" style="--i:${i}"/>`).join('')}</g>
    </svg>
    <h1 class="title">Training erledigt</h1>
    <p class="subtitle">${esc(sessionTitle(S, x))}, ${esc(inlineDay(x.date))}.${week.planned ? ` Diese Woche ${week.done} von ${week.planned} Trainings.` : ''}</p>
  </div>
  <div class="stats">
    <div class="stat"><b data-count="${sets}">${sets}</b><span>Sätze</span></div>
    <div class="stat"><b data-count="${reps}">${reps}</b><span>Wiederholungen</span></div>
    ${third}
  </div>
  <ul class="outcomes">${outcomes}</ul>
  <button class="btn block" style="margin-top:22px" data-act="nav" data-to="#/heute">Zur Übersicht</button>`;
}

// ---------- Ansicht: Plan ----------

function viewPlan() {
  const ref = today();
  const workouts = S.workouts.filter((w) => !w.archived);
  let h = `<header><h1 class="title">Plan</h1><p class="subtitle">Wann du welche Einheit trainierst.</p></header>`;

  h += `<section class="section"><h2 class="h2">Wochenplan</h2>`;
  if (workouts.length) {
    h += `<ul class="list">${workouts.map((w) => {
      const names = w.exerciseIds.map((id) => exerciseById(S, id)?.name).filter(Boolean);
      return `<li><button class="item" data-act="edit-workout" data-id="${esc(w.id)}">
        <span class="item-main">
          <span class="item-title">${esc(w.name)}</span>
          <span class="item-sub" style="display:block">${names.length ? esc(names.join(', ')) : 'Noch keine Übungen'}</span>
          <span class="wdays">${DAY_SHORT.map((d, i) => `<i class="${w.weekdays.includes(i) ? 'on' : ''}">${d[0]}</i>`).join('')}</span>
        </span>${icon.chev}</button></li>`;
    }).join('')}</ul>`;
  } else {
    h += `<div class="empty"><p>Noch kein Wochenplan.</p><span class="small">Leg eine Einheit an, zum Beispiel „Oberkörper“ am Montag und Donnerstag.</span></div>`;
  }
  h += `<button class="btn quiet block" style="margin-top:12px" data-act="new-workout">Einheit anlegen</button></section>`;

  const from = weekStart(ref), to = addDays(ref, 13);
  const rows = [];
  for (let d = from; d <= to; d = addDays(d, 1)) rows.push(...sessionsOn(S, d, ref));
  h += `<section class="section"><h2 class="h2">Diese und nächste Woche</h2>`;
  if (rows.length) {
    h += `<div class="agenda">${rows.map((x) => {
      let act = '';
      if (x.state === 'skipped') act = `<button class="link" data-act="unskip" data-s="${esc(x.id)}">Einplanen</button>`;
      else if (x.state !== 'done' && x.workoutId) act = `<button class="link" data-act="move" data-s="${esc(x.id)}">Verschieben</button>`;
      return `<div class="a-row">
        <span class="a-date${x.date === ref ? ' is-today' : ''}">${esc(relDay(x.date, ref))}</span>
        <span><span class="a-title">${esc(sessionTitle(S, x))}</span><br><span class="a-state">${esc(stateText(x))}</span></span>
        ${act}
      </div>`;
    }).join('')}</div>`;
  } else {
    h += `<p class="muted small">Keine Einheiten geplant.</p>`;
  }
  return h + '</section>';
}

// ---------- Ansicht: Rückblick ----------

function viewReview() {
  const ref = today();
  const thisWeek = weekStart(ref);
  const wk = ui.rWeek > thisWeek ? thisWeek : ui.rWeek;
  const week = weekStats(S, wk, ref);
  const weeks = lastWeeks(S, 12, ref);
  const isNow = wk === thisWeek;
  const wkTitle = isNow ? 'Diese Woche' : wk === addDays(thisWeek, -7) ? 'Letzte Woche' : weekRange(wk);

  let h = `<header><h1 class="title">Rückblick</h1><p class="subtitle">Jeder Satz ist eine Scheibe. Hier siehst du, was du aufgelegt hast.</p></header>`;

  // --- Die Woche als Scheibenstapel ---
  const loads = week.days.map((d) => ({ ...d, load: dayLoad(d.sessions) }));
  const trainedDays = loads.filter((d) => d.load.done).length;
  h += `<section class="wk panel">
    <div class="wk-head">
      <button class="round" data-act="rweek" data-d="-1" aria-label="Woche davor">${icon.back}</button>
      <div class="wk-title"><b>${esc(wkTitle)}</b><span>${esc(weekRange(wk))}</span></div>
      <button class="round flip" data-act="rweek" data-d="1" aria-label="Woche danach"${isNow ? ' disabled' : ''}>${icon.back}</button>
    </div>
    <div class="wk-hero">
      <div class="wk-num"><span data-count="${week.setsDone}">${week.setsDone}</span></div>
      <div class="wk-cap"><b>${week.setsDone === 1 ? 'Satz' : 'Sätze'}</b>${week.setsTarget > week.setsDone ? `von ${week.setsTarget} geplant` : week.setsDone ? 'alles geschafft' : 'noch nichts aufgelegt'}<br>${trainedDays} ${trainedDays === 1 ? 'Tag' : 'Tage'} trainiert${week.planned ? ` · ${week.done} von ${week.planned} Trainings` : ''}</div>
    </div>
    <div class="wk-cols">${loads.map(({ date, load }) => `
      <button class="wk-col${date === ref ? ' is-today' : ''}${date > ref ? ' is-future' : ''}" data-act="goto-day" data-date="${date}" style="--d:${weekday(date)}" aria-label="${esc(longDate(date))}, ${load.done} Sätze">
        <span class="wk-n">${load.done || ''}</span>
        ${stack(load, 16)}
        <span class="wk-d">${DAY_SHORT[weekday(date)]}</span>
      </button>`).join('')}</div>
  </section>`;

  // --- Sätze pro Übung in dieser Woche ---
  const per = new Map();
  for (const d of week.days) for (const x of d.sessions) for (const id of sessionExerciseIds(S, x)) {
    const n = setsDone(x, id).length;
    const row = per.get(id) || { done: 0, target: 0 };
    row.done += n;
    row.target += x.workoutId && x.state !== 'skipped' ? Math.max(exerciseById(S, id).sets, n) : n;
    per.set(id, row);
  }
  const perRows = [...per].filter(([, r]) => r.done || r.target).sort((a, b) => b[1].done - a[1].done);
  if (perRows.length) {
    h += `<section class="section"><h2 class="h2">Sätze pro Übung</h2><div class="panel xbars">${perRows.map(([id, r], i) => {
      const ex = exerciseById(S, id);
      const pct = r.target ? Math.min(100, (r.done / r.target) * 100) : 0;
      return `<div class="xbar" style="--i:${i}"><span class="xbar-name">${esc(ex.name)}</span><span class="xbar-num"><b>${r.done}</b>${r.target > r.done ? ` / ${r.target}` : ''}</span><div class="bar"><i style="width:${pct}%"></i></div></div>`;
    }).join('')}</div></section>`;
  }

  // --- Tagebuch der Woche ---
  const diary = loads.filter((d) => d.sessions.length).map(({ date, sessions, load }) => {
    const blocks = sessions.map((x) => {
      const lines = sessionExerciseIds(S, x).map((id) => {
        const sets = setsDone(x, id);
        if (!sets.length) return '';
        const ex = exerciseById(S, id);
        return `<div class="log-line"><span>${esc(ex.name)}</span><span>${esc(setsLine(ex, sets))}</span></div>`;
      }).join('');
      return `<div class="log-sess"><div class="log-title">${esc(sessionTitle(S, x))}<span class="state s-${x.state}">${esc(stateText(x))}</span></div>${lines}</div>`;
    }).join('');
    return `<button class="log-day${load.done ? '' : ' is-quiet'}" data-act="goto-day" data-date="${date}">
      <span class="log-date"><b>${DAY_SHORT[weekday(date)]}</b>${parse(date).getDate()}.</span>
      <span class="log-body">${blocks}</span>
      <span class="log-n">${load.done ? `<b>${load.done}</b>${load.done === 1 ? 'Satz' : 'Sätze'}` : ''}</span>
    </button>`;
  }).join('');
  h += `<section class="section"><h2 class="h2">Tagebuch</h2>${diary ? `<div class="log">${diary}</div>` : '<p class="muted small">In dieser Woche ist nichts eingetragen.</p>'}</section>`;

  // --- Monatskalender ---
  const m0 = ui.rMonth;
  const lead = weekday(m0);
  let cells = '<i></i>'.repeat(lead);
  for (let i = 0; i < daysInMonth(m0); i++) {
    const date = addDays(m0, i);
    const sessions = sessionsOn(S, date, ref);
    const load = dayLoad(sessions);
    const mark = load.done ? 'done' : dayMark(sessions);
    const cls = ['cal-day', mark, date === ref && 'is-today', weekStart(date) === wk && 'in-week', date > ref && 'is-future'].filter(Boolean).join(' ');
    cells += `<button class="${cls}" data-act="rpick" data-date="${date}" style="--i:${i}" aria-label="${esc(longDate(date))}${load.done ? `, ${load.done} Sätze` : ''}"${date > ref ? ' disabled' : ''}><span>${i + 1}</span><small>${load.done || ''}</small></button>`;
  }
  h += `<section class="section"><h2 class="h2">Kalender</h2><div class="panel cal">
    <div class="wk-head">
      <button class="round" data-act="rmonth" data-d="-1" aria-label="Monat davor">${icon.back}</button>
      <div class="wk-title"><b>${esc(monthLabel(m0))}</b></div>
      <button class="round flip" data-act="rmonth" data-d="1" aria-label="Monat danach"${m0 >= monthStart(ref) ? ' disabled' : ''}>${icon.back}</button>
    </div>
    <div class="cal-grid cal-names">${DAY_SHORT.map((d) => `<em>${d}</em>`).join('')}</div>
    <div class="cal-grid">${cells}</div>
    <div class="legend"><span><i style="background:var(--brass)"></i>Trainiert, mit Zahl der Sätze</span><span><i style="box-shadow:inset 0 0 0 1.4px var(--steel-2)"></i>Verpasst</span></div>
    <p class="muted small chart-note">Tippe auf einen Tag, um seine Woche oben zu sehen.</p>
  </div></section>`;

  // --- Der lange Blick: 12 Wochen ---
  let planned = 0, done = 0;
  for (const w of weeks) for (const d of w.days) for (const x of d.sessions) {
    if (d.date > ref || !x.workoutId) continue;
    if (x.state !== 'skipped' && !(d.date === ref && x.state !== 'done')) planned++;
    if (x.state === 'done') done++;
  }
  let streak = 0;
  for (let i = weeks.length - 1; i >= 0; i--) {
    const any = weeks[i].days.some((d) => d.sessions.some((x) => x.entries.some((e) => e.sets.some((st) => st.reps > 0))));
    if (any) streak++;
    else if (i === weeks.length - 1) continue;
    else break;
  }
  const total12 = weeks.reduce((n, w) => n + w.setsDone, 0);
  const labels = weeks.map((w, i) => (i % 3 === 2 || i === weeks.length - 1 ? `${parse(w.days[0].date).getDate()}.${parse(w.days[0].date).getMonth() + 1}.` : ''));
  h += `<section class="section"><h2 class="h2">Die letzten 12 Wochen</h2>
    <div class="duo" style="margin:0 0 10px">
      <div class="tile"><div class="tile-num"><span data-count="${streak}">${streak}</span></div><div class="tile-label">${streak === 1 ? 'Woche' : 'Wochen'} am Stück trainiert</div></div>
      <div class="tile"><div class="tile-num"><span data-count="${done}">${done}</span><small> / ${planned}</small></div><div class="tile-label">geplante Trainings erledigt</div></div>
    </div>
    <div class="panel"><div class="panel-cap"><b data-count="${total12}">${total12}</b> Sätze in 12 Wochen</div>${weeklyBars(weeks, labels)}
    <div class="legend"><span><i style="background:var(--brass)"></i>Gemacht</span><span><i style="background:rgba(255,255,255,.13)"></i>Ziel</span></div></div></section>`;

  const rows = activeExercises(S).map((ex) => {
    const hist = historyOf(S, ex.id);
    const to = `data-act="nav" data-to="#/verlauf/${esc(ex.id)}"`;
    if (!hist.length) return `<li><button class="item" ${to}><span class="item-main"><span class="item-title">${esc(ex.name)}</span><span class="item-sub" style="display:block">Noch nicht trainiert</span></span>${icon.chev}</button></li>`;
    const first = evaluate(hist[0].sets), last = evaluate(hist[hist.length - 1].sets);
    const dw = last.weight - first.weight;
    const delta = dw > 0 ? `+${kg(dw)} kg` : last.reps > first.reps ? `+${last.reps - first.reps} ${unitShort(ex)}` : '';
    return `<li><button class="item" ${to}>
      <span class="item-main"><span class="item-title">${esc(ex.name)}</span>
      <span class="item-sub" style="display:block">${esc(amount(ex, last.weight, last.reps))}${delta ? ` <span class="delta">${delta}</span> seit ${esc(shortDate(hist[0].date))}` : ''}</span></span>
      ${sparkline(hist.map((p) => score(ex, p.sets)))}${icon.chev}</button></li>`;
  }).join('');
  h += `<section class="section"><h2 class="h2">Fortschritt pro Übung</h2>${rows ? `<ul class="list">${rows}</ul>` : '<p class="muted small">Leg Übungen an, um deinen Fortschritt zu sehen.</p>'}</section>`;
  return h;
}

function viewHistory(eid) {
  const ex = exerciseById(S, eid);
  if (!ex) {
    queueMicrotask(() => go('#/rueckblick'));
    return '';
  }
  const hist = historyOf(S, eid);
  const t = targetFor(S, eid, null);
  let h = `<div class="focus-top"><button class="back" data-act="nav" data-to="#/rueckblick">${icon.back}Rückblick</button></div>
  <h1 class="title" style="margin-top:14px">${esc(ex.name)}</h1>`;
  if (!hist.length) {
    return h + `<div class="empty"><p>Noch kein Satz geloggt.</p><span class="small">Erstes Ziel: ${esc(amount(ex, t.weight, t.reps))}.</span></div>`;
  }
  const last = evaluate(hist[hist.length - 1].sets);
  const [title, note] = scoreInfo(ex, hist);
  h += `<div class="big-now">${bigAmount(ex, last.weight, last.reps)}</div>
    <p class="subtitle">Zuletzt ${esc(inlineDay(hist[hist.length - 1].date))}. Nächstes Ziel: <b style="color:var(--brass-hi)">${esc(amount(ex, t.weight, t.reps))}</b></p>`;
  const pts = hist.map((p) => ({ label: shortDate(p.date), value: score(ex, p.sets) }));
  h += `<section class="section"><h2 class="h2">${title}</h2><div class="panel">${lineChart(pts)}
    <p class="muted small chart-note">${note}</p></div></section>`;
  h += `<section class="section"><h2 class="h2">Alle Trainings</h2><div class="hist">${hist.slice().reverse().map((p) => {
    const sets = p.sets.filter((s) => s.reps > 0);
    const w = sets[0].weight;
    const same = sets.every((s) => s.weight === w);
    const u = isTime(ex) ? ' s' : '';
    return `<div class="hist-row"><span>${esc(relDay(p.date))}</span><span class="muted small">${same && w > 0 ? `${kg(w)} kg` : ''}</span>
      <div class="hist-sets">${sets.map((s) => `<span>${same ? `${s.reps}${u}` : `${kg(s.weight)}×${s.reps}${u}`}</span>`).join('')}</div></div>`;
  }).join('')}</div></section>`;
  return h;
}

// ---------- Ansicht: Übungen und Daten ----------

function viewExercises() {
  const list = activeExercises(S);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  let h = `<header><h1 class="title">Übungen</h1><p class="subtitle">Deine Übungen und ihre Regeln.</p></header>
  <section class="section">`;
  if (list.length) {
    h += `<ul class="list">${list.map((ex) => {
      const t = targetFor(S, ex.id, null);
      return `<li><button class="item" data-act="edit-exercise" data-id="${esc(ex.id)}">
      <span class="item-main"><span class="item-title">${esc(ex.name)}</span>
      <span class="item-sub" style="display:block">${ex.sets} Sätze, ${ex.repMin}–${ex.repMax} ${unitShort(ex)}${ex.step > 0 ? `, +${kg(ex.step)} kg` : ''}</span></span>
      <span class="ex-target">${amountHtml(ex, t.weight, t.reps)}</span>${icon.chev}</button></li>`;
    }).join('')}</ul>`;
  } else {
    h += `<div class="empty"><p>Noch keine Übungen.</p></div>`;
  }
  h += `<button class="btn quiet block" style="margin-top:12px" data-act="new-exercise">Übung anlegen</button></section>

  <section class="section"><h2 class="h2">Deine Daten</h2>
    <p class="muted small" style="margin-top:0">Alles bleibt auf diesem Gerät. Speichere ab und zu eine Sicherung, zum Beispiel in deinen Dateien.</p>
    <div class="stack">
      <button class="btn quiet block" data-act="export">Sicherung speichern</button>
      <button class="btn ghost block" data-act="import">Sicherung laden</button>
      <button class="btn danger block" data-act="reset">Alle Daten löschen</button>
    </div>
    <input type="file" id="import-file" accept="application/json,.json" hidden>
  </section>`;
  if (!standalone) {
    h += `<section class="section"><h2 class="h2">Als App installieren</h2>
      <p class="muted small" style="margin-top:0">Im Browser-Menü „App installieren“ oder „Zum Startbildschirm hinzufügen“ wählen. Auf dem iPhone in Safari: Teilen, dann „Zum Home-Bildschirm“. Danach läuft die App ohne Internet.</p></section>`;
  }
  return h;
}

// ---------- Sheets ----------

let sheetSubmit = null;

function openSheet(html, onSubmit) {
  sheetSubmit = onSubmit || null;
  $sheet.innerHTML = `<div class="scrim" data-act="close"></div>
    <form class="sheet" role="dialog" aria-modal="true" novalidate>${html}</form>`;
  const first = $sheet.querySelector('input:not([type=hidden]), button');
  if (first && first.tagName === 'INPUT' && !first.dataset.noAutofocus) setTimeout(() => first.focus(), 250);
}

function closeSheet() {
  $sheet.innerHTML = '';
  sheetSubmit = null;
  ui.wdraft = null;
}

$sheet.addEventListener('submit', (e) => {
  e.preventDefault();
  if (sheetSubmit) sheetSubmit(new FormData(e.target), e.submitter);
});

function confirmSheet({ title, text, ok, danger }, onOk) {
  openSheet(`<h2 class="title">${esc(title)}</h2><p>${esc(text)}</p>
    <div class="sheet-actions">
      <button class="btn block${danger ? ' danger' : ''}" type="submit">${esc(ok)}</button>
      <button class="btn quiet block" type="button" data-act="close">Abbrechen</button>
    </div>`, () => { closeSheet(); onOk(); });
}

function exerciseSheet(ex) {
  const isNew = !ex;
  const v = ex || { name: '', sets: 3, repMin: 6, repMax: 9, startWeight: 20, step: 2.5 };
  const time = isTime(v);
  openSheet(`<h2 class="title">${isNew ? 'Neue Übung' : 'Übung bearbeiten'}</h2>
    <label class="field"><span>Name</span><input class="input" name="name" value="${esc(v.name)}" required maxlength="60" placeholder="z. B. Bankdrücken" autocomplete="off" ${isNew ? '' : 'data-no-autofocus="1"'}></label>
    <div class="field"><span>Gezählt wird in</span><div class="seg">
      <label><input type="radio" name="unit" value="reps" ${time ? '' : 'checked'}><span>Wiederholungen</span></label>
      <label><input type="radio" name="unit" value="sec" ${time ? 'checked' : ''}><span>Sekunden</span></label>
    </div></div>
    <div class="fields-2">
      <label class="field"><span>Zielsätze</span><input class="input" name="sets" inputmode="numeric" value="${v.sets}"></label>
      <label class="field"><span>Startgewicht (kg)</span><input class="input" name="startWeight" inputmode="decimal" value="${kg(v.startWeight)}"></label>
    </div>
    <div class="fields-2">
      <label class="field"><span>Bereich von</span><input class="input" name="repMin" inputmode="numeric" value="${v.repMin}"></label>
      <label class="field"><span>bis</span><input class="input" name="repMax" inputmode="numeric" value="${v.repMax}"></label>
    </div>
    <label class="field"><span>Steigerung (kg)</span><input class="input" name="step" inputmode="decimal" value="${kg(v.step)}"></label>
    <p class="field-hint">Schaffst du in allen Sätzen die obere Grenze, kommt die Steigerung aufs Gewicht. Startgewicht 0 heißt Körpergewicht, Steigerung 0 heißt ohne Zusatzgewicht.</p>
    <p class="field-hint form-error" id="form-error" role="alert"></p>
    <div class="sheet-actions">
      <button class="btn block" type="submit">${isNew ? 'Übung anlegen' : 'Speichern'}</button>
      ${isNew ? '' : `<button class="btn danger block" type="button" data-act="archive-exercise" data-id="${esc(ex.id)}">Übung entfernen</button>`}
    </div>`, (fd) => {
    const unit = fd.get('unit') === 'sec' ? 'sec' : 'reps';
    const data = {
      name: String(fd.get('name') || '').trim(),
      unit,
      repStep: unit === 'sec' ? 5 : 1,
      sets: Math.round(parseNum(fd.get('sets'))),
      repMin: Math.round(parseNum(fd.get('repMin'))),
      repMax: Math.round(parseNum(fd.get('repMax'))),
      startWeight: parseNum(fd.get('startWeight')),
      step: parseNum(fd.get('step')),
    };
    const err = !data.name ? 'Gib der Übung einen Namen.'
      : !(data.sets >= 1 && data.sets <= 12) ? 'Zielsätze: 1 bis 12.'
      : !(data.repMin >= 1 && data.repMax > data.repMin && data.repMax <= 600) ? 'Bereich: „bis“ muss größer als „von“ sein.'
      : !(data.startWeight >= 0) ? 'Startgewicht als Zahl eingeben, z. B. 22,5.'
      : !(data.step >= 0) ? 'Steigerung als Zahl eingeben, z. B. 2,5.' : '';
    if (err) {
      $sheet.querySelector('#form-error').textContent = err;
      return;
    }
    if (isNew) S.exercises.push({ id: uid(), ...data });
    else Object.assign(ex, data);
    closeSheet();
    toast(isNew ? 'Übung angelegt' : 'Gespeichert');
    commit();
  });
}

function workoutSheet() {
  const w = ui.wdraft;
  const chosen = w.exerciseIds.map((id) => exerciseById(S, id)).filter(Boolean);
  const avail = activeExercises(S).filter((e) => !w.exerciseIds.includes(e.id));
  openSheet(`<h2 class="title">${w.id ? 'Einheit bearbeiten' : 'Neue Einheit'}</h2>
    <label class="field"><span>Name</span><input class="input" name="name" value="${esc(w.name)}" maxlength="40" placeholder="z. B. Oberkörper" autocomplete="off" data-bind="wname" ${w.id ? 'data-no-autofocus="1"' : ''}></label>
    <div class="field"><span>Trainingstage</span><div class="toggle-days">${DAY_SHORT.map((d, i) => `<button type="button" data-act="wd-day" data-d="${i}" aria-pressed="${w.weekdays.includes(i)}">${d}</button>`).join('')}</div></div>
    <div class="field"><span>Übungen in dieser Reihenfolge</span>
      ${chosen.length ? `<ol class="order">${chosen.map((e, i) => `<li><span class="o-n">${i + 1}</span><span class="o-t">${esc(e.name)}</span>
        <button type="button" class="icon-btn" data-act="wd-up" data-i="${i}" aria-label="Nach oben" ${i === 0 ? 'disabled' : ''}>${icon.up}</button>
        <button type="button" class="icon-btn" data-act="wd-down" data-i="${i}" aria-label="Nach unten" ${i === chosen.length - 1 ? 'disabled' : ''}>${icon.down}</button>
        <button type="button" class="icon-btn" data-act="wd-rm" data-i="${i}" aria-label="Entfernen">${icon.x}</button></li>`).join('')}</ol>` : '<p class="muted small" style="margin:0">Noch keine Übung gewählt.</p>'}
      ${avail.length ? `<div class="add-list">${avail.map((e) => `<button type="button" class="chip" data-act="wd-add" data-id="${esc(e.id)}">+ ${esc(e.name)}</button>`).join('')}</div>` : ''}
      ${!S.exercises.length ? '<p class="field-hint">Leg zuerst unter „Übungen“ deine Übungen an.</p>' : ''}
    </div>
    <p class="field-hint form-error" id="form-error" role="alert"></p>
    <div class="sheet-actions">
      <button class="btn block" type="submit">${w.id ? 'Speichern' : 'Einheit anlegen'}</button>
      ${w.id ? `<button class="btn danger block" type="button" data-act="archive-workout">Einheit entfernen</button>` : ''}
    </div>`, () => {
    if (!w.name.trim()) {
      $sheet.querySelector('#form-error').textContent = 'Gib der Einheit einen Namen.';
      return;
    }
    const data = { name: w.name.trim(), weekdays: [...w.weekdays].sort(), exerciseIds: [...w.exerciseIds] };
    if (w.id) Object.assign(workoutById(S, w.id), data);
    else S.workouts.push({ id: uid(), activeFrom: today(), ...data });
    closeSheet();
    toast(w.id ? 'Gespeichert' : 'Einheit angelegt');
    commit();
  });
}

function moveSheet(sid) {
  const x = findSession(S, sid);
  if (!x) return;
  const ref = today();
  const suggest = x.date < ref ? ref : addDays(x.date, 1);
  openSheet(`<h2 class="title">${esc(sessionTitle(S, x))} verschieben</h2>
    <p>Bisher: ${esc(longDate(x.date))}</p>
    <div class="add-list">${[0, 1, 2].map((i) => addDays(ref, i)).filter((d) => d !== x.date).map((d) => `<button type="button" class="chip" data-act="move-to" data-s="${esc(sid)}" data-date="${d}">${esc(relDay(d, ref))}</button>`).join('')}</div>
    <label class="field"><span>Oder Tag wählen</span><input class="input" type="date" name="date" value="${suggest}" data-no-autofocus="1"></label>
    <div class="sheet-actions"><button class="btn block" type="submit">Verschieben</button></div>`, (fd) => {
    const d = String(fd.get('date') || '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) doMove(sid, d);
  });
}

function doMove(sid, date) {
  const x = findSession(S, sid);
  if (!x) return;
  moveSession(S, x, date);
  closeSheet();
  toast(`Verschoben: ${relDay(date)}`);
  commit();
}

function pickSheet() {
  const list = activeExercises(S);
  const date = ui.day;
  openSheet(`<h2 class="title">Übung eintragen</h2>
    <p>${date === today() ? 'Wird heute als spontanes Training abgehakt.' : `Wird am ${esc(longDate(date))} eingetragen.`}</p>
    ${list.length ? `<div class="pick">${list.map((e) => {
      const t = targetFor(S, e.id, null);
      return `<button type="button" class="item" data-act="pick-ex" data-id="${esc(e.id)}"><span class="item-main"><span class="item-title">${esc(e.name)}</span><span class="item-sub" style="display:block">${esc(amount(e, t.weight, t.reps))}</span></span>${icon.chev}</button>`;
    }).join('')}</div>` : '<p class="muted">Noch keine Übungen.</p>'}
    <div class="sheet-actions"><button class="btn quiet block" type="button" data-act="new-exercise">Neue Übung anlegen</button></div>`);
}

function editSetSheet(sid, eid, i) {
  const x = S.sessions.find((r) => r.id === sid);
  const e = x?.entries.find((r) => r.exerciseId === eid);
  const s = e?.sets[i];
  if (!s) return;
  const ex = exerciseById(S, eid);
  openSheet(`<h2 class="title">Satz ${i + 1} ändern</h2>
    <div class="fields-2">
      <label class="field"><span>Gewicht (kg)</span><input class="input" name="weight" inputmode="decimal" value="${kg(s.weight)}" data-no-autofocus="1"></label>
      <label class="field"><span>${isTime(ex) ? 'Sekunden' : 'Wiederholungen'}</span><input class="input" name="reps" inputmode="numeric" value="${s.reps}"></label>
    </div>
    <div class="sheet-actions">
      <button class="btn block" type="submit">Speichern</button>
      <button class="btn danger block" type="button" data-act="del-set" data-s="${esc(sid)}" data-e="${esc(eid)}" data-i="${i}">Satz löschen</button>
    </div>`, (fd) => {
    const w = parseNum(fd.get('weight')), r = Math.round(parseNum(fd.get('reps')));
    if (!(w >= 0) || !(r >= 1)) return;
    s.weight = w;
    s.reps = r;
    closeSheet();
    commit();
  });
}

function logSet(sid, eid) {
  const x = S.sessions.find((r) => r.id === sid);
  const ex = exerciseById(S, eid);
  if (!x || !ex || !ui.draft) return;
  const entry = entryFor(x, eid);
  entry.sets.push({ weight: ui.draft.weight, reps: ui.draft.reps });
  if (x.status === 'done') x.status = 'planned';
  ui.newPlate = `${x.id}:${eid}:${entry.sets.length - 1}`;
  buzz();
  if (entry.sets.length === ex.sets) toast(`${ex.name} erledigt`);
  commit();
}

/** Lädt eine Vorlage aus dem Link (?plan=name). Fügt nur fehlende Übungen hinzu, löscht nichts. */
function checkPreset() {
  const preset = PRESETS[new URLSearchParams(location.search).get('plan')];
  if (!preset) return;
  const clean = () => history.replaceState(null, '', location.pathname + location.hash);
  const have = new Set(activeExercises(S).map((e) => e.name.toLowerCase()));
  const add = preset.exercises.filter((e) => !have.has(e.name.toLowerCase()));
  if (!add.length) {
    clean();
    toast('Diese Übungen hast du schon');
    return;
  }
  confirmSheet({
    title: `${preset.title} hinzufügen?`,
    text: `${add.map((e) => e.name).join(', ')}. Deine bisherigen Daten bleiben unverändert.`,
    ok: `${add.length} Übungen hinzufügen`,
  }, () => {
    S.exercises.push(...add.map((e) => ({ id: uid(), ...e })));
    clean();
    toast('Übungen hinzugefügt');
    save(S);
    go('#/uebungen');
  });
}

// ---------- Aktionen ----------

function openExercise(sid, eid) {
  let x = findSession(S, sid);
  if (!x) return;
  if (x.virtual) {
    const real = materialize(S, x);
    save(S);
    sid = real.id;
  }
  closeSheet();
  // Der Name der Übung wandert sichtbar von der Liste in den Fokus und zurück.
  ui.vt = eid;
  const name = [...document.querySelectorAll('.ex-row')].find((b) => b.dataset.e === eid)?.querySelector('.ex-name');
  if (name) name.style.viewTransitionName = 'exname';
  go(`#/fokus/${encodeURIComponent(sid)}/${encodeURIComponent(eid)}`);
}

function finishSession(sid) {
  const x = S.sessions.find((r) => r.id === sid);
  if (!x) return;
  const any = x.entries.some((e) => e.sets.some((s) => s.reps > 0));
  if (!any) {
    toast('Noch kein Satz abgehakt');
    return;
  }
  x.status = 'done';
  x.finishedAt = new Date().toISOString();
  save(S);
  buzz();
  go(`#/fertig/${encodeURIComponent(sid)}`);
}

function loadExample() {
  const ex = (name, startWeight, step = 2.5) => ({ id: uid(), name, sets: 3, repMin: 6, repMax: 9, startWeight, step });
  const list = [ex('Bankdrücken', 60), ex('Rudern vorgebeugt', 50), ex('Schulterdrücken', 30, 1.25), ex('Latziehen', 45), ex('Kniebeuge', 70), ex('Rumänisches Kreuzheben', 60), ex('Beinpresse', 100, 5)];
  S.exercises.push(...list);
  const id = (n) => list.find((e) => e.name === n).id;
  S.workouts.push(
    { id: uid(), name: 'Oberkörper', weekdays: [0, 3], exerciseIds: [id('Bankdrücken'), id('Rudern vorgebeugt'), id('Schulterdrücken'), id('Latziehen')], activeFrom: today() },
    { id: uid(), name: 'Unterkörper', weekdays: [1, 4], exerciseIds: [id('Kniebeuge'), id('Rumänisches Kreuzheben'), id('Beinpresse')], activeFrom: today() },
  );
  toast('Beispielplan geladen – alles änderbar');
  commit();
}

function exportData() {
  const blob = new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `trainingsplan-sicherung-${today()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('Sicherung gespeichert');
}

function importData(file) {
  const reader = new FileReader();
  reader.onload = () => {
    let data;
    try {
      data = normalize(JSON.parse(reader.result));
    } catch {
      toast('Diese Datei ist keine Trainingsplan-Sicherung');
      return;
    }
    confirmSheet({
      title: 'Sicherung laden?',
      text: `Die Sicherung enthält ${data.exercises.length} Übungen und ${data.sessions.filter((x) => x.status === 'done').length} erledigte Trainings. Sie ersetzt alle Daten auf diesem Gerät.`,
      ok: 'Sicherung laden',
      danger: true,
    }, () => {
      S = data;
      toast('Sicherung geladen');
      commit();
    });
  };
  reader.readAsText(file);
}

const actions = {
  nav: (el) => go(el.dataset.to),
  close: () => closeSheet(),
  day: (el) => { ui.day = el.dataset.date; render(); },
  'goto-day': (el) => { ui.day = el.dataset.date; go('#/heute'); },
  rweek(el) {
    const next = addDays(ui.rWeek, 7 * Number(el.dataset.d));
    if (next > weekStart(today())) return;
    ui.rWeek = next;
    ui.rMonth = monthStart(addDays(next, 3));
    ui.replay = true;
    render();
  },
  rmonth(el) {
    const next = addMonths(ui.rMonth, Number(el.dataset.d));
    if (next > monthStart(today())) return;
    ui.rMonth = next;
    render();
  },
  rpick(el) {
    ui.rWeek = weekStart(el.dataset.date);
    ui.replay = true;
    render();
    window.scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' });
  },
  open: (el) => openExercise(el.dataset.s, el.dataset.e),
  finish: (el) => finishSession(el.dataset.s),
  log: (el) => logSet(el.dataset.s, el.dataset.e),
  'timer-start'(el) {
    ui.timer = { key: `${el.dataset.s}:${el.dataset.e}`, t0: Date.now(), hit: false };
    navigator.wakeLock?.request('screen').then((l) => { ui.timer && (ui.timer.lock = l); }).catch(() => {});
    buzz();
    render();
  },
  'timer-stop'(el) {
    if (!ui.timer) return;
    const secs = Math.max(1, Math.round((Date.now() - ui.timer.t0) / 1000));
    const target = ui.draft.reps;
    stopTimer();
    ui.draft.reps = secs;
    logSet(el.dataset.s, el.dataset.e);
    ui.draft.reps = target;
  },
  'timer-cancel': () => { stopTimer(); render(); },
  'w-': () => { const st = currentFocusExercise().step || 2.5; ui.draft.weight = Math.max(0, Math.round((ui.draft.weight - st) * 100) / 100); render(); },
  'w+': () => { const st = currentFocusExercise().step || 2.5; ui.draft.weight = Math.round((ui.draft.weight + st) * 100) / 100; render(); },
  'r-': () => { ui.draft.reps = Math.max(1, ui.draft.reps - (currentFocusExercise().repStep || 1)); render(); },
  'r+': () => { ui.draft.reps = Math.min(600, ui.draft.reps + (currentFocusExercise().repStep || 1)); render(); },
  'edit-set': (el) => editSetSheet(el.dataset.s, el.dataset.e, Number(el.dataset.i)),
  'del-set'(el) {
    const x = S.sessions.find((r) => r.id === el.dataset.s);
    const e = x?.entries.find((r) => r.exerciseId === el.dataset.e);
    if (!e) return;
    confirmSheet({ title: 'Satz löschen?', text: 'Der Satz wird aus diesem Training entfernt.', ok: 'Satz löschen', danger: true }, () => {
      e.sets.splice(Number(el.dataset.i), 1);
      commit();
    });
  },
  move: (el) => moveSheet(el.dataset.s),
  'move-to': (el) => doMove(el.dataset.s, el.dataset.date),
  'move-today': (el) => { ui.day = today(); doMove(el.dataset.s, today()); },
  skip(el) {
    const x = findSession(S, el.dataset.s);
    if (!x) return;
    skipSession(S, x);
    toast('Ausgelassen');
    commit();
  },
  unskip(el) {
    const x = S.sessions.find((r) => r.id === el.dataset.s);
    if (!x) return;
    x.status = 'planned';
    if (x.date < today()) moveSession(S, x, today());
    toast('Wieder eingeplant');
    commit();
  },
  pick: () => pickSheet(),
  'pick-ex'(el) {
    const x = spontaneousSession(S, ui.day);
    entryFor(x, el.dataset.id);
    save(S);
    openExercise(x.id, el.dataset.id);
  },
  'new-exercise': () => exerciseSheet(null),
  'edit-exercise': (el) => exerciseSheet(exerciseById(S, el.dataset.id)),
  'archive-exercise'(el) {
    const ex = exerciseById(S, el.dataset.id);
    confirmSheet({ title: `${ex.name} entfernen?`, text: 'Die Übung verschwindet aus deinen Listen und dem Wochenplan. Dein bisheriger Verlauf bleibt gespeichert.', ok: 'Übung entfernen', danger: true }, () => {
      ex.archived = true;
      for (const w of S.workouts) w.exerciseIds = w.exerciseIds.filter((id) => id !== ex.id);
      toast('Übung entfernt');
      commit();
    });
  },
  'new-workout': () => { ui.wdraft = { id: null, name: '', weekdays: [], exerciseIds: [] }; workoutSheet(); },
  'edit-workout'(el) {
    const w = workoutById(S, el.dataset.id);
    ui.wdraft = { id: w.id, name: w.name, weekdays: [...w.weekdays], exerciseIds: [...w.exerciseIds] };
    workoutSheet();
  },
  'wd-day'(el) {
    const d = Number(el.dataset.d), wd = ui.wdraft.weekdays;
    ui.wdraft.weekdays = wd.includes(d) ? wd.filter((x) => x !== d) : [...wd, d];
    workoutSheet();
  },
  'wd-add': (el) => { ui.wdraft.exerciseIds.push(el.dataset.id); workoutSheet(); },
  'wd-rm': (el) => { ui.wdraft.exerciseIds.splice(Number(el.dataset.i), 1); workoutSheet(); },
  'wd-up': (el) => { swap(ui.wdraft.exerciseIds, Number(el.dataset.i), -1); workoutSheet(); },
  'wd-down': (el) => { swap(ui.wdraft.exerciseIds, Number(el.dataset.i), 1); workoutSheet(); },
  'archive-workout'() {
    const w = workoutById(S, ui.wdraft.id);
    confirmSheet({ title: `${w.name} entfernen?`, text: 'Die Einheit wird nicht mehr eingeplant. Erledigte Trainings bleiben im Rückblick.', ok: 'Einheit entfernen', danger: true }, () => {
      w.archived = true;
      toast('Einheit entfernt');
      commit();
    });
  },
  example: () => loadExample(),
  export: () => exportData(),
  import: () => document.getElementById('import-file')?.click(),
  reset() {
    confirmSheet({ title: 'Alle Daten löschen?', text: 'Übungen, Plan und alle Trainings werden von diesem Gerät gelöscht. Das lässt sich nicht rückgängig machen. Speichere vorher eine Sicherung, wenn du sie behalten willst.', ok: 'Endgültig löschen', danger: true }, () => {
      S = emptyState();
      ui.day = today();
      toast('Alle Daten gelöscht');
      commit();
    });
  },
};

function stopTimer() {
  ui.timer?.lock?.release?.();
  ui.timer = null;
}

function swap(arr, i, dir) {
  const j = i + dir;
  if (j < 0 || j >= arr.length) return;
  [arr[i], arr[j]] = [arr[j], arr[i]];
}

function currentFocusExercise() {
  const r = route();
  const x = S.sessions.find((s) => s.id === r.a);
  const ids = x ? sessionExerciseIds(S, x) : [];
  return exerciseById(S, ids.includes(r.b) ? r.b : ids[0]) || { step: 2.5 };
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = actions[el.dataset.act];
  if (!fn) return;
  e.preventDefault();
  fn(el, e);
});

document.addEventListener('input', (e) => {
  if (e.target.dataset.bind === 'wname' && ui.wdraft) ui.wdraft.name = e.target.value;
});

document.addEventListener('change', (e) => {
  if (e.target.id === 'import-file' && e.target.files[0]) {
    importData(e.target.files[0]);
    e.target.value = '';
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $sheet.innerHTML) closeSheet();
});

// Neuer Tag, während die App offen war: Auswahl auf heute setzen.
let lastToday = today();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  const t = today();
  if (t !== lastToday) {
    if (ui.day === lastToday) ui.day = t;
    lastToday = t;
    render();
  }
});

window.addEventListener('hashchange', () => {
  closeSheet();
  stopTimer();
  // Weicher Übergang zwischen Ansichten, wo der Browser das kann.
  if (document.startViewTransition && !calm.matches) {
    const t = document.startViewTransition(() => render());
    t.ready.catch(() => {});
    t.finished.catch(() => {});
  } else render();
});
window.addEventListener('storage', (e) => { if (e.key === 'trainingsplan.v1') { S = load(); render(); } });

render();
checkPreset();

navigator.storage?.persist?.();
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

