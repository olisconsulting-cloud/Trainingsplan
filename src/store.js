// Datenmodell und Plan-Logik (siehe decisions/003-datenmodell.md).
// Alle Funktionen außer load/save sind rein und arbeiten auf einem state-Objekt.

import { addDays, range, today, weekday, weekDays } from './dates.js';
import { nextTarget } from './progression.js';

export const STORAGE_KEY = 'trainingsplan.v1';
export const SCHEMA = 1;

export function emptyState() {
  return { schema: SCHEMA, exercises: [], workouts: [], sessions: [], createdAt: today() };
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

// ---------- Speicher ----------

export function load(storage = globalThis.localStorage) {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return emptyState();
    return normalize(JSON.parse(raw));
  } catch {
    return emptyState();
  }
}

export function save(state, storage = globalThis.localStorage) {
  storage.setItem(STORAGE_KEY, JSON.stringify(state));
}

/** Prüft importierte oder geladene Daten und ergänzt fehlende Felder. Wirft bei unbrauchbaren Daten. */
export function normalize(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.exercises) || !Array.isArray(data.sessions)) {
    throw new Error('Keine Trainingsplan-Sicherung');
  }
  const base = emptyState();
  return {
    ...base,
    ...data,
    workouts: Array.isArray(data.workouts) ? data.workouts : [],
    schema: SCHEMA,
  };
}

// ---------- Nachschlagen ----------

export const exerciseById = (s, id) => s.exercises.find((e) => e.id === id);
export const workoutById = (s, id) => s.workouts.find((w) => w.id === id);
export const activeExercises = (s) => s.exercises.filter((e) => !e.archived);

// ---------- Plan: geplante und echte Einheiten ----------

/**
 * Alle Einheiten an einem Tag.
 * Echte Einheiten (gespeichert) plus geplante aus dem Wochenplan, die noch
 * nicht gespeichert wurden ("virtuell"). Eine geplante Einheit entfällt, wenn
 * es zu ihr schon eine echte gibt – am selben Tag oder dorthin verschoben.
 */
export function sessionsOn(s, date, ref = today()) {
  const real = s.sessions.filter((x) => x.date === date);
  const virtual = [];
  for (const w of s.workouts) {
    if (w.archived || !w.weekdays.includes(weekday(date))) continue;
    if (date < (w.activeFrom || s.createdAt)) continue;
    const taken = s.sessions.some(
      (x) => x.workoutId === w.id && (x.origin === date || (x.date === date && !x.origin)),
    );
    if (!taken) virtual.push(virtualSession(w, date));
  }
  return [...real, ...virtual].map((x) => ({ ...x, state: sessionState(x, ref) }));
}

export function virtualSession(w, date) {
  return { id: `v:${w.id}:${date}`, virtual: true, date, origin: null, workoutId: w.id, status: 'planned', entries: [] };
}

/** done | skipped | missed | active | planned */
export function sessionState(x, ref = today()) {
  if (x.status === 'done') return 'done';
  if (x.status === 'skipped') return 'skipped';
  // Was geloggt wurde, ist dokumentiert: Ein Tag mit Sätzen gilt im Nachhinein
  // als erledigt, auch wenn das Training nie ausdrücklich abgeschlossen wurde.
  const hasSets = x.entries.some((e) => e.sets.some((st) => st.reps > 0));
  if (x.date < ref) return hasSets ? 'done' : 'missed';
  return hasSets ? 'active' : 'planned';
}

/** Übungen einer Einheit in Reihenfolge: aus dem Wochenplan plus spontan ergänzte. */
export function sessionExerciseIds(s, x) {
  const ids = [];
  const w = x.workoutId ? workoutById(s, x.workoutId) : null;
  if (w && x.virtual) ids.push(...w.exerciseIds);
  for (const e of x.entries) if (!ids.includes(e.exerciseId)) ids.push(e.exerciseId);
  return ids.filter((id) => exerciseById(s, id));
}

export function sessionTitle(s, x) {
  if (!x.workoutId) return 'Spontan';
  return workoutById(s, x.workoutId)?.name || 'Training';
}

/** Macht aus einer geplanten Einheit eine gespeicherte. Gibt die echte Einheit zurück. */
export function materialize(s, x) {
  if (!x.virtual) return s.sessions.find((r) => r.id === x.id);
  const w = workoutById(s, x.workoutId);
  const real = {
    id: uid(),
    date: x.date,
    origin: null,
    workoutId: x.workoutId,
    status: 'planned',
    entries: (w?.exerciseIds || []).map((exerciseId) => ({ exerciseId, sets: [] })),
  };
  s.sessions.push(real);
  return real;
}

/** Findet eine Einheit über ihre id – echt oder virtuell ("v:<workout>:<datum>"). */
export function findSession(s, id) {
  if (id.startsWith('v:')) {
    const [, wid, date] = id.split(':');
    return sessionsOn(s, date).find((x) => x.id === id) || null;
  }
  const real = s.sessions.find((x) => x.id === id);
  return real ? { ...real, state: sessionState(real) } : null;
}

export function moveSession(s, x, toDate) {
  const real = materialize(s, x);
  if (!real.origin) real.origin = real.date;
  real.date = toDate;
  if (real.origin === toDate) real.origin = null;
  if (real.status === 'skipped') real.status = 'planned';
  return real;
}

export function skipSession(s, x) {
  const real = materialize(s, x);
  real.status = 'skipped';
  return real;
}

/** Spontane Einheit für einen Tag holen oder anlegen. */
export function spontaneousSession(s, date) {
  let x = s.sessions.find((r) => r.date === date && !r.workoutId);
  if (!x) {
    x = { id: uid(), date, origin: null, workoutId: null, status: 'planned', entries: [] };
    s.sessions.push(x);
  }
  if (x.status === 'done') x.status = 'planned';
  return x;
}

export function entryFor(real, exerciseId) {
  let e = real.entries.find((r) => r.exerciseId === exerciseId);
  if (!e) {
    e = { exerciseId, sets: [] };
    real.entries.push(e);
  }
  return e;
}

// ---------- Fortschritt ----------

/** Alle Durchgänge einer Übung, älteste zuerst: [{date, sessionId, sets}] */
export function historyOf(s, exerciseId, { excludeSessionId } = {}) {
  const out = [];
  for (const x of s.sessions) {
    if (x.id === excludeSessionId) continue;
    const e = x.entries.find((r) => r.exerciseId === exerciseId);
    if (e && e.sets.some((st) => st.reps > 0)) out.push({ date: x.date, sessionId: x.id, sets: e.sets, at: x.finishedAt || x.date });
  }
  return out.sort((a, b) => (a.date === b.date ? String(a.at).localeCompare(String(b.at)) : a.date.localeCompare(b.date)));
}

/** Zielvorgabe für eine Übung in einer bestimmten Einheit (die Einheit selbst zählt nicht als Vergangenheit). */
export function targetFor(s, exerciseId, sessionId) {
  const ex = exerciseById(s, exerciseId);
  const hist = historyOf(s, exerciseId, { excludeSessionId: sessionId });
  const lastSets = hist.length ? hist[hist.length - 1].sets : null;
  return nextTarget(ex, lastSets);
}

// ---------- Woche und Rückblick ----------

export function weekStats(s, anyDay, ref = today()) {
  let planned = 0, done = 0, setsDone = 0, setsTarget = 0;
  const days = weekDays(anyDay).map((date) => {
    const list = sessionsOn(s, date, ref);
    for (const x of list) {
      const scheduled = Boolean(x.workoutId);
      if (scheduled) planned++;
      if (scheduled && x.state === 'done') done++;
      for (const id of sessionExerciseIds(s, x)) {
        const ex = exerciseById(s, id);
        const e = x.entries.find((r) => r.exerciseId === id);
        const n = e ? e.sets.filter((st) => st.reps > 0).length : 0;
        setsDone += n;
        if (scheduled && x.state !== 'skipped') setsTarget += ex.sets;
        else setsTarget += n;
      }
    }
    return { date, sessions: list };
  });
  return { days, planned, done, setsDone, setsTarget };
}

/** Tagesmarke für Kalender: done | missed | planned | rest */
export function dayMark(sessions) {
  if (sessions.some((x) => x.state === 'done')) return 'done';
  if (sessions.some((x) => x.state === 'missed')) return 'missed';
  if (sessions.some((x) => x.state === 'planned' || x.state === 'active')) return 'planned';
  return 'rest';
}

export function lastWeeks(s, n, ref = today()) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) out.push(weekStats(s, addDays(ref, -7 * i), ref));
  return out;
}

export function daysBetween(s, from, to, ref = today()) {
  return range(from, to).map((date) => ({ date, mark: dayMark(sessionsOn(s, date, ref)) }));
}
