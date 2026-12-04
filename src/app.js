// Trainingsplan — Oberfläche: Router, Ansichten, Aktionen.

import { today, addDays, weekday, weekStart, longDate, shortDate, relDay, parse, DAY_SHORT, DAY_LONG } from './dates.js';
import { evaluate, bestE1rm } from './progression.js';
import {
  load, save, emptyState, normalize, uid,
  exerciseById, workoutById, activeExercises,
  sessionsOn, sessionExerciseIds, sessionTitle, materialize, findSession,
  moveSession, skipSession, spontaneousSession, entryFor,
  historyOf, targetFor, weekStats, lastWeeks, daysBetween,
} from './store.js';
import { esc, kg, parseNum, icon, weeklyBars, lineChart, sparkline } from './ui.js';

let S = load();
const ui = { day: today(), draft: null, newPlate: null, wdraft: null, lastRoute: '' };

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
  document.querySelectorAll('#tabs a').forEach((a) => a.toggleAttribute('aria-current', a.dataset.tab === tab));
  document.querySelectorAll('#tabs a[aria-current]').forEach((a) => a.setAttribute('aria-current', 'page'));

  const views = { heute: viewToday, plan: viewPlan, rueckblick: viewReview, uebungen: viewExercises, fokus: viewFocus, fertig: viewFinish, verlauf: viewHistory };
  $app.innerHTML = (views[r.name] || viewToday)(r.a, r.b);
  if (key !== ui.lastRoute) {
    window.scrollTo(0, 0);
    ui.lastRoute = key;
  }
}

// ---------- Texte ----------

/** relDay für die Satzmitte: „heute“ statt „Heute“. */
const inlineDay = (d) => { const r = relDay(d); return ['Heute', 'Gestern', 'Morgen'].includes(r) ? r.toLowerCase() : `am ${r}`; };

const STATE_TEXT = { planned: 'Geplant', active: 'Läuft', done: 'Erledigt', missed: 'Verpasst', skipped: 'Ausgelassen' };

function stateText(x) {
  if (x.state === 'planned' && x.origin) return `Verschoben von ${DAY_LONG[weekday(x.origin)]}`;
  return STATE_TEXT[x.state];
}

function setsDone(x, exId) {
  const e = x.entries.find((r) => r.exerciseId === exId);
  return e ? e.sets.filter((s) => s.reps > 0) : [];
}

function setsLine(sets) {
  if (!sets.length) return '';
  const w = sets[0].weight;
  if (sets.every((s) => s.weight === w)) return `${kg(w)} kg × ${sets.map((s) => s.reps).join('  ')}`;
  return sets.map((s) => `${kg(s.weight)}×${s.reps}`).join('  ');
}

function hintFor(t) {
  if (t.kind === 'start') return 'Erstes Mal. Ziel ist dein Startgewicht.';
  if (t.kind === 'up') return `<b>Gewicht hoch.</b> Letztes Mal alle Sätze mit ${t.last.reps} geschafft.`;
  if (t.kind === 'reps') return `Letztes Mal <b>${kg(t.last.weight)} kg × ${t.last.reps}</b>. Heute eine mehr.`;
  return `Letztes Mal <b>${kg(t.last.weight)} kg × ${t.last.reps}</b>. Gleiches Ziel, alle Sätze schaffen.`;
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
    const mark = sessions.some((x) => x.state === 'done') ? 'done'
      : sessions.some((x) => x.state === 'missed') ? 'missed'
      : sessions.some((x) => x.state === 'planned' || x.state === 'active') ? 'planned' : 'rest';
    const cls = ['day', date === ref && 'is-today', date === sel && 'is-sel'].filter(Boolean).join(' ');
    return `<button class="${cls}" data-act="day" data-date="${date}" aria-pressed="${date === sel}" aria-label="${esc(longDate(date))}">
      <span class="d-name">${DAY_SHORT[weekday(date)]}</span>
      <span class="d-num">${parse(date).getDate()}</span>
      <span class="mark ${mark}"></span>
    </button>`;
  }).join('')}</div>`;

  const pct = week.setsTarget ? Math.min(100, (week.setsDone / week.setsTarget) * 100) : 0;
  h += `<div class="meter">
    <div class="meter-top"><span>Sätze diese Woche</span><span><b>${week.setsDone}</b> von ${week.setsTarget}</span></div>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <div class="meter-top" style="margin-top:8px"><span>Trainings erledigt</span><span><b>${week.done}</b> von ${week.planned}</span></div>
  </div>`;

  if (!S.workouts.some((w) => !w.archived)) {
    h += `<div class="card"><h3 class="card-title">Wann trainierst du?</h3>
      <p class="muted small">Leg im Plan Einheiten und Trainingstage fest. Dann steht hier jeden Tag, was dran ist.</p>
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
    let right, sub;
    if (x.state === 'done' || (finished && done.length)) {
      right = `<span class="ex-target">${esc(setsLine(done)) || '–'}</span>`;
      sub = done.length ? `${done.length} ${done.length === 1 ? 'Satz' : 'Sätze'}` : 'Nicht gemacht';
    } else {
      right = `<span class="ex-target">${kg(t.weight)} <small>kg</small> × ${t.reps}</span>`;
      sub = t.kind === 'up' ? 'Gewicht hoch' : t.kind === 'start' ? 'Erstes Mal' : `Letztes Mal ${t.last.reps}`;
    }
    const pips = Array.from({ length: Math.max(ex.sets, done.length) }, (_, i) => `<i class="${i < done.length ? 'on' : ''}"></i>`).join('');
    return `<li><button class="ex-row${finished ? ' is-done' : ''}" data-act="open" data-s="${esc(x.id)}" data-e="${esc(id)}">
      <span class="ex-name">${esc(ex.name)}</span>${right}
      <span class="ex-sub">${esc(sub)}</span><span class="pips">${pips}</span>
    </button></li>`;
  }).join('');

  let actions = '';
  const next = ids.find((id) => setsDone(x, id).length < exerciseById(S, id).sets);
  if ((x.state === 'planned' || x.state === 'active') && x.date <= ref) {
    if (next) {
      const label = x.state === 'active' ? `Weiter: ${exerciseById(S, next).name}` : 'Training starten';
      actions += `<button class="btn block" data-act="open" data-s="${esc(x.id)}" data-e="${esc(next)}">${esc(label)}</button>`;
    } else if (ids.length) {
      actions += `<button class="btn block" data-act="finish" data-s="${esc(x.id)}">Training abschließen</button>`;
    }
    if (x.state === 'planned') actions += `<div class="row-actions"><button class="link" data-act="move" data-s="${esc(x.id)}">Verschieben</button><button class="link" data-act="skip" data-s="${esc(x.id)}">Auslassen</button></div>`;
  } else if (x.state === 'planned') {
    actions += `<div class="row-actions"><button class="link" data-act="move" data-s="${esc(x.id)}">Verschieben</button><button class="link" data-act="skip" data-s="${esc(x.id)}">Auslassen</button></div>`;
  } else if (x.state === 'missed') {
    actions += `<div class="row-actions">
      <button class="btn small" data-act="move-today" data-s="${esc(x.id)}">Auf heute legen</button>
      <button class="link" data-act="move" data-s="${esc(x.id)}">Anderer Tag</button>
      <button class="link" data-act="skip" data-s="${esc(x.id)}">Auslassen</button></div>`;
  } else if (x.state === 'skipped') {
    actions += `<div class="row-actions"><button class="link" data-act="unskip" data-s="${esc(x.id)}">Doch einplanen</button></div>`;
  }

  return `<article class="card${x.state === 'done' ? ' is-done' : ''}">
    <div class="card-head"><h3 class="card-title">${esc(sessionTitle(S, x))}</h3><span class="state ${x.state}">${esc(stateText(x))}</span></div>
    ${ids.length ? `<ul class="ex-list">${rows}</ul>` : '<p class="muted small">Diese Einheit hat noch keine Übungen. Füge sie im Plan hinzu.</p>'}
    ${actions ? `<div style="margin-top:14px">${actions}</div>` : ''}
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
  if (!x) {
    queueMicrotask(() => go('#/heute'));
    return '';
  }
  const ids = sessionExerciseIds(S, x);
  if (!ids.length) {
    queueMicrotask(() => go('#/heute'));
    return '';
  }
  if (!ids.includes(eid)) eid = ids[0];
  const ex = exerciseById(S, eid);
  const logged = setsDone(x, eid);
  const n = logged.length;
  const t = targetFor(S, eid, x.id);
  const key = `${x.id}:${eid}`;
  if (ui.draft?.key !== key) ui.draft = { key, weight: n ? logged[n - 1].weight : t.weight, reps: t.reps };
  const d = ui.draft;
  const finished = n >= ex.sets;
  const idx = ids.indexOf(eid);
  const nextId = ids.slice(idx + 1).concat(ids.slice(0, idx)).find((id) => setsDone(x, id).length < exerciseById(S, id).sets);

  const chips = ids.map((id) => {
    const e = exerciseById(S, id);
    const done = setsDone(x, id).length >= e.sets;
    return `<button class="chip${id === eid ? ' is-cur' : ''}${done && id !== eid ? ' is-done' : ''}" data-act="open" data-s="${esc(x.id)}" data-e="${esc(id)}">${done ? '✓ ' : ''}${esc(e.name)}</button>`;
  }).join('');

  const total = Math.max(ex.sets, n + (finished ? 0 : 0));
  const plates = Array.from({ length: total }, (_, i) => {
    const s = logged[i];
    if (s) {
      const isNew = ui.newPlate === `${key}:${i}`;
      return `<button class="plate is-done${isNew ? ' is-new' : ''}" data-act="edit-set" data-s="${esc(x.id)}" data-e="${esc(eid)}" data-i="${i}" aria-label="Satz ${i + 1}: ${kg(s.weight)} kg, ${s.reps} Wiederholungen. Ändern">
        ${s.reps}${s.weight !== t.weight ? `<span class="pw">${kg(s.weight)} kg</span>` : ''}</button>`;
    }
    return `<span class="plate${i === n ? ' is-next' : ''}" aria-hidden="true">${i + 1}</span>`;
  }).join('');
  ui.newPlate = null;

  const nextBtn = finished
    ? (nextId
      ? `<button class="btn block log-btn" data-act="open" data-s="${esc(x.id)}" data-e="${esc(nextId)}">Weiter: ${esc(exerciseById(S, nextId).name)}</button>`
      : `<button class="btn block log-btn" data-act="finish" data-s="${esc(x.id)}">Training abschließen</button>`)
    : '';

  return `<div class="focus-top">
      <button class="back" data-act="nav" data-to="#/heute">${icon.back}Heute</button>
      <span class="focus-count">Übung ${idx + 1} von ${ids.length}</span>
    </div>
    <div class="chips">${chips}</div>

    <h1 class="focus-name">${esc(ex.name)}</h1>
    <div class="target" aria-label="Ziel: ${kg(t.weight)} Kilo mal ${t.reps}">
      <span class="w">${kg(t.weight)}</span><span class="unit">kg</span><span class="x">×</span><span class="r">${t.reps}</span>
    </div>
    <p class="hint${t.kind === 'up' ? ' up' : ''}">${hintFor(t)}</p>

    <div class="plates">${plates}</div>

    ${finished ? `<p class="hint" style="margin-top:34px"><b>${esc(ex.name)} erledigt.</b> ${n} ${n === 1 ? 'Satz' : 'Sätze'} geschafft.</p>${nextBtn}` : ''}

    <div class="adjust" style="${finished ? 'margin-top:18px' : ''}">
      <div class="stepper"><button data-act="w-" aria-label="Gewicht weniger">−</button><output>${kg(d.weight)}<small>kg</small></output><button data-act="w+" aria-label="Gewicht mehr">+</button></div>
      <div class="stepper"><button data-act="r-" aria-label="Weniger Wiederholungen">−</button><output>${d.reps}<small>Wdh.</small></output><button data-act="r+" aria-label="Mehr Wiederholungen">+</button></div>
    </div>
    <button class="btn block log-btn${finished ? ' quiet' : ''}" data-act="log" data-s="${esc(x.id)}" data-e="${esc(eid)}">
      ${finished ? 'Extra-Satz abhaken' : `Satz ${n + 1} abhaken`}
    </button>
    <div class="focus-foot">
      <button class="link" data-act="finish" data-s="${esc(x.id)}">Training beenden</button>
      <span class="muted small">${ex.repMin}–${ex.repMax} Wdh., +${kg(ex.step)} kg</span>
    </div>`;
}

// ---------- Ansicht: Training erledigt ----------

function viewFinish(sid) {
  const x = S.sessions.find((r) => r.id === sid);
  if (!x) {
    queueMicrotask(() => go('#/heute'));
    return '';
  }
  const all = x.entries.flatMap((e) => e.sets.filter((s) => s.reps > 0));
  const reps = all.reduce((a, s) => a + s.reps, 0);
  const volume = all.reduce((a, s) => a + s.reps * s.weight, 0);
  const week = weekStats(S, x.date);

  const outcomes = x.entries.filter((e) => e.sets.some((s) => s.reps > 0)).map((e) => {
    const ex = exerciseById(S, e.exerciseId);
    if (!ex) return '';
    const t = targetFor(S, e.exerciseId, null);
    const next = t.kind === 'up'
      ? `Nächstes Mal mehr Gewicht: <b>${kg(t.weight)} kg × ${t.reps}</b>`
      : t.kind === 'reps' ? `Nächstes Mal: <b>${kg(t.weight)} kg × ${t.reps}</b>`
      : `Nächstes Mal gleiches Ziel: <b>${kg(t.weight)} kg × ${t.reps}</b>`;
    return `<li><div class="o-name">${esc(ex.name)}</div><div class="muted small">${esc(setsLine(e.sets.filter((s) => s.reps > 0)))}</div><div class="o-next">${next}</div></li>`;
  }).join('');

  return `<div class="finish">
    <svg class="ring" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54" transform="rotate(-90 60 60)"/><path d="M40 61l14 14 27-29"/></svg>
    <h1 class="title">Training erledigt</h1>
    <p class="subtitle">${esc(sessionTitle(S, x))}, ${esc(inlineDay(x.date))}. Diese Woche ${week.done} von ${week.planned} Trainings.</p>
  </div>
  <div class="stats">
    <div class="stat"><b>${all.length}</b><span>Sätze</span></div>
    <div class="stat"><b>${reps}</b><span>Wiederholungen</span></div>
    <div class="stat"><b>${kg(Math.round(volume))}</b><span>kg bewegt</span></div>
  </div>
  <ul class="outcomes">${outcomes}</ul>
  <button class="btn block" style="margin-top:26px" data-act="nav" data-to="#/heute">Zur Übersicht</button>`;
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
  for (let d = from; d <= to; d = addDays(d, 1)) {
    for (const x of sessionsOn(S, d, ref)) rows.push(x);
  }
  h += `<section class="section"><h2 class="h2">Diese und nächste Woche</h2>`;
  if (rows.length) {
    h += `<div class="agenda">${rows.map((x) => {
      let act = '';
      if (x.state === 'skipped') act = `<button class="link" data-act="unskip" data-s="${esc(x.id)}">Einplanen</button>`;
      else if (x.state !== 'done') act = `<button class="link" data-act="move" data-s="${esc(x.id)}">Verschieben</button>`;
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
  const week = weekStats(S, ref, ref);
  const weeks = lastWeeks(S, 12, ref);

  let planned = 0, done = 0;
  for (const w of weeks) for (const d of w.days) for (const x of d.sessions) {
    if (d.date > ref) continue;
    if (x.workoutId && x.state !== 'skipped' && !(d.date === ref && x.state !== 'done')) planned++;
    if (x.workoutId && x.state === 'done') done++;
  }
  let streak = 0;
  for (let i = weeks.length - 1; i >= 0; i--) {
    if (weeks[i].done > 0) streak++;
    else if (i === weeks.length - 1) continue;
    else break;
  }

  let h = `<header><h1 class="title">Rückblick</h1><p class="subtitle">Wo du stehst und wie du hierhin gekommen bist.</p></header>
  <div class="kpis">
    <div class="kpi"><b>${week.done}<small> / ${week.planned}</small></b><span>Trainings diese Woche</span></div>
    <div class="kpi"><b>${week.setsDone}<small> / ${week.setsTarget}</small></b><span>Sätze diese Woche</span></div>
    <div class="kpi"><b>${done}<small> / ${planned}</small></b><span>Geplante Trainings erledigt, 12 Wochen</span></div>
    <div class="kpi"><b>${streak}</b><span>${streak === 1 ? 'Woche' : 'Wochen'} am Stück trainiert</span></div>
  </div>`;

  const start = addDays(weekStart(ref), -77);
  const cells = daysBetween(S, start, addDays(weekStart(ref), 6), ref).map(({ date, mark }) => {
    const cls = [date > ref && mark === 'rest' ? 'future' : mark, date === ref && 'today'].filter(Boolean).join(' ');
    return `<i class="${cls}" title="${esc(longDate(date))}"></i>`;
  }).join('');
  h += `<section class="section"><h2 class="h2">Trainingstage, letzte 12 Wochen</h2>
    <div class="heat" role="img" aria-label="Kalender der Trainingstage">${cells}</div>
    <div class="legend"><span><i style="background:var(--brass)"></i>Trainiert</span><span><i style="box-shadow:inset 0 0 0 1.3px var(--steel-2)"></i>Verpasst</span><span><i style="background:var(--line)"></i>Geplant</span></div>
  </section>`;

  const labels = weeks.map((w, i) => (i % 3 === 2 || i === weeks.length - 1 ? `${parse(w.days[0].date).getDate()}.${parse(w.days[0].date).getMonth() + 1}.` : ''));
  h += `<section class="section"><h2 class="h2">Sätze pro Woche</h2>${weeklyBars(weeks, labels)}
    <div class="legend"><span><i style="background:var(--brass)"></i>Gemacht</span><span><i style="background:var(--plate-2)"></i>Ziel</span></div></section>`;

  const rows = activeExercises(S).map((ex) => {
    const hist = historyOf(S, ex.id);
    if (!hist.length) return `<li><button class="item prog-row" data-act="nav" data-to="#/verlauf/${esc(ex.id)}"><span class="item-main"><span class="item-title">${esc(ex.name)}</span><span class="item-sub">Noch nicht trainiert</span></span>${icon.chev}</button></li>`;
    const first = evaluate(hist[0].sets), last = evaluate(hist[hist.length - 1].sets);
    const dw = last.weight - first.weight;
    const delta = dw > 0 ? `+${kg(dw)} kg` : last.reps > first.reps ? `+${last.reps - first.reps} Wdh.` : '';
    return `<li><button class="item prog-row" data-act="nav" data-to="#/verlauf/${esc(ex.id)}">
      <span class="item-main"><span class="item-title">${esc(ex.name)}</span>
      <span class="item-sub">${kg(last.weight)} kg × ${last.reps}${delta ? ` <span class="delta">${delta}</span> seit ${esc(shortDate(hist[0].date))}` : ''}</span></span>
      ${sparkline(hist.map((p) => bestE1rm(p.sets)))}${icon.chev}</button></li>`;
  }).join('');
  h += `<section class="section"><h2 class="h2">Kraft pro Übung</h2>${rows ? `<ul class="list">${rows}</ul>` : '<p class="muted small">Leg Übungen an, um deinen Fortschritt zu sehen.</p>'}</section>`;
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
  <h1 class="title" style="margin-top:12px">${esc(ex.name)}</h1>`;
  if (!hist.length) {
    return h + `<div class="empty"><p>Noch kein Satz geloggt.</p><span class="small">Erstes Ziel: ${kg(t.weight)} kg × ${t.reps}.</span></div>`;
  }
  const last = evaluate(hist[hist.length - 1].sets);
  h += `<div class="big-now">${kg(last.weight)}<small> kg</small> × ${last.reps}</div>
    <p class="subtitle">Zuletzt ${esc(inlineDay(hist[hist.length - 1].date))}. Nächstes Ziel: <b style="color:var(--brass-hi)">${kg(t.weight)} kg × ${t.reps}</b></p>`;
  const pts = hist.map((p) => ({ label: shortDate(p.date), value: bestE1rm(p.sets) }));
  h += `<section class="section"><h2 class="h2">Geschätzte Maximalkraft</h2>
    ${lineChart(pts, { unit: '' })}
    <p class="muted small">In kg, berechnet aus Gewicht und Wiederholungen. Die Linie steigt, wenn du mehr Wiederholungen oder mehr Gewicht schaffst.</p></section>`;
  h += `<section class="section"><h2 class="h2">Alle Trainings</h2>${hist.slice().reverse().map((p) => {
    const sets = p.sets.filter((s) => s.reps > 0);
    const w = sets[0].weight;
    const same = sets.every((s) => s.weight === w);
    return `<div class="hist-row"><span>${esc(relDay(p.date))}</span><span class="muted small">${same ? `${kg(w)} kg` : ''}</span>
      <div class="hist-sets">${sets.map((s) => `<span>${same ? s.reps : `${kg(s.weight)}×${s.reps}`}</span>`).join('')}</div></div>`;
  }).join('')}</section>`;
  return h;
}

// ---------- Ansicht: Übungen und Daten ----------

function viewExercises() {
  const list = activeExercises(S);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  let h = `<header><h1 class="title">Übungen</h1><p class="subtitle">Deine Übungen und ihre Regeln.</p></header>
  <section class="section">`;
  if (list.length) {
    h += `<ul class="list">${list.map((ex) => `<li><button class="item" data-act="edit-exercise" data-id="${esc(ex.id)}">
      <span class="item-main"><span class="item-title">${esc(ex.name)}</span>
      <span class="item-sub" style="display:block">${ex.sets} Sätze, ${ex.repMin}–${ex.repMax} Wdh., +${kg(ex.step)} kg pro Steigerung</span></span>${icon.chev}</button></li>`).join('')}</ul>`;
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
      <p class="muted small" style="margin-top:0">Auf dem iPhone in Safari unten auf Teilen tippen, dann „Zum Home-Bildschirm“. Danach startet die App wie jede andere und läuft ohne Internet.</p></section>`;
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
  openSheet(`<h2 class="title">${isNew ? 'Neue Übung' : 'Übung bearbeiten'}</h2>
    <label class="field"><span>Name</span><input class="input" name="name" value="${esc(v.name)}" required maxlength="60" placeholder="z. B. Bankdrücken" autocomplete="off"></label>
    <div class="fields-2">
      <label class="field"><span>Zielsätze</span><input class="input" name="sets" inputmode="numeric" value="${v.sets}"></label>
      <label class="field"><span>Startgewicht (kg)</span><input class="input" name="startWeight" inputmode="decimal" value="${kg(v.startWeight)}"></label>
    </div>
    <div class="fields-2">
      <label class="field"><span>Wiederholungen von</span><input class="input" name="repMin" inputmode="numeric" value="${v.repMin}"></label>
      <label class="field"><span>bis</span><input class="input" name="repMax" inputmode="numeric" value="${v.repMax}"></label>
    </div>
    <label class="field"><span>Steigerung (kg)</span><input class="input" name="step" inputmode="decimal" value="${kg(v.step)}">
      <div class="field-hint">So viel kommt drauf, wenn du in allen Sätzen die obere Grenze schaffst.</div></label>
    <p class="field-hint" id="form-error" role="alert" style="color:#e0a39a"></p>
    <div class="sheet-actions">
      <button class="btn block" type="submit">${isNew ? 'Übung anlegen' : 'Speichern'}</button>
      ${isNew ? '' : `<button class="btn danger block" type="button" data-act="archive-exercise" data-id="${esc(ex.id)}">Übung entfernen</button>`}
    </div>`, (fd) => {
    const data = {
      name: String(fd.get('name') || '').trim(),
      sets: Math.round(parseNum(fd.get('sets'))),
      repMin: Math.round(parseNum(fd.get('repMin'))),
      repMax: Math.round(parseNum(fd.get('repMax'))),
      startWeight: parseNum(fd.get('startWeight')),
      step: parseNum(fd.get('step')),
    };
    const err = !data.name ? 'Gib der Übung einen Namen.'
      : !(data.sets >= 1 && data.sets <= 12) ? 'Zielsätze: 1 bis 12.'
      : !(data.repMin >= 1 && data.repMax > data.repMin && data.repMax <= 50) ? 'Wiederholungen: „bis“ muss größer als „von“ sein.'
      : !(data.startWeight >= 0) ? 'Startgewicht als Zahl eingeben, z. B. 22,5.'
      : !(data.step > 0) ? 'Steigerung muss größer als 0 sein, z. B. 2,5.' : '';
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
    <p class="field-hint" id="form-error" role="alert" style="color:#e0a39a"></p>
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
      return `<button type="button" class="item" data-act="pick-ex" data-id="${esc(e.id)}"><span class="item-main"><span class="item-title">${esc(e.name)}</span><span class="item-sub">${kg(t.weight)} kg × ${t.reps}</span></span>${icon.chev}</button>`;
    }).join('')}</div>` : '<p class="muted">Noch keine Übungen.</p>'}
    <div class="sheet-actions"><button class="btn quiet block" type="button" data-act="new-exercise">Neue Übung anlegen</button></div>`);
}

function editSetSheet(sid, eid, i) {
  const x = S.sessions.find((r) => r.id === sid);
  const e = x?.entries.find((r) => r.exerciseId === eid);
  const s = e?.sets[i];
  if (!s) return;
  openSheet(`<h2 class="title">Satz ${i + 1} ändern</h2>
    <div class="fields-2">
      <label class="field"><span>Gewicht (kg)</span><input class="input" name="weight" inputmode="decimal" value="${kg(s.weight)}"></label>
      <label class="field"><span>Wiederholungen</span><input class="input" name="reps" inputmode="numeric" value="${s.reps}"></label>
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
  open: (el) => openExercise(el.dataset.s, el.dataset.e),
  finish: (el) => finishSession(el.dataset.s),
  log(el) {
    const x = S.sessions.find((r) => r.id === el.dataset.s);
    if (!x) return;
    const eid = el.dataset.e;
    const ex = exerciseById(S, eid);
    const entry = entryFor(x, eid);
    entry.sets.push({ weight: ui.draft.weight, reps: ui.draft.reps });
    if (x.status === 'done') x.status = 'planned';
    ui.newPlate = `${x.id}:${eid}:${entry.sets.length - 1}`;
    buzz();
    if (entry.sets.length === ex.sets) toast(`${ex.name} erledigt`);
    commit();
  },
  'w-': () => { const ex = currentFocusExercise(); ui.draft.weight = Math.max(0, Math.round((ui.draft.weight - ex.step) * 100) / 100); render(); },
  'w+': () => { const ex = currentFocusExercise(); ui.draft.weight = Math.round((ui.draft.weight + ex.step) * 100) / 100; render(); },
  'r-': () => { ui.draft.reps = Math.max(1, ui.draft.reps - 1); render(); },
  'r+': () => { ui.draft.reps = Math.min(50, ui.draft.reps + 1); render(); },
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

window.addEventListener('hashchange', () => { closeSheet(); render(); });
window.addEventListener('storage', (e) => { if (e.key === 'trainingsplan.v1') { S = load(); render(); } });

render();

navigator.storage?.persist?.();
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
