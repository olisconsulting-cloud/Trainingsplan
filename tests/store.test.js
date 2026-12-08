import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyState, sessionsOn, materialize, moveSession, skipSession, spontaneousSession,
  entryFor, targetFor, weekStats, normalize, findSession,
} from '../src/store.js';

// 2026-11-30 ist ein Montag.
const MON = '2026-11-30', TUE = '2026-12-01', WED = '2026-12-02', FRI = '2026-12-04';

function setup() {
  const s = emptyState();
  s.createdAt = '2026-11-01';
  s.exercises.push({ id: 'bank', name: 'Bankdrücken', sets: 3, repMin: 6, repMax: 9, startWeight: 60, step: 2.5 });
  s.workouts.push({ id: 'push', name: 'Push', exerciseIds: ['bank'], weekdays: [0, 2, 4] });
  return s;
}

test('Wochenplan erzeugt geplante Einheiten an den gewählten Tagen', () => {
  const s = setup();
  assert.equal(sessionsOn(s, MON, MON).length, 1);
  assert.equal(sessionsOn(s, TUE, MON).length, 0);
  assert.equal(sessionsOn(s, MON, MON)[0].state, 'planned');
});

test('vergangene, nicht erledigte Einheit gilt als verpasst', () => {
  const s = setup();
  assert.equal(sessionsOn(s, MON, WED)[0].state, 'missed');
});

test('verschieben: Einheit verschwindet am alten Tag und erscheint am neuen', () => {
  const s = setup();
  const x = sessionsOn(s, MON, WED)[0];
  moveSession(s, x, TUE);
  assert.equal(sessionsOn(s, MON, WED).length, 0);
  const moved = sessionsOn(s, TUE, WED);
  assert.equal(moved.length, 1);
  assert.equal(moved[0].origin, MON);
});

test('auslassen: Einheit bleibt sichtbar, gilt nicht als verpasst', () => {
  const s = setup();
  skipSession(s, sessionsOn(s, MON, WED)[0]);
  assert.equal(sessionsOn(s, MON, WED)[0].state, 'skipped');
});

test('Zielvorgabe nutzt den letzten Durchgang, nicht die laufende Einheit', () => {
  const s = setup();
  const mon = materialize(s, sessionsOn(s, MON, MON)[0]);
  entryFor(mon, 'bank').sets.push(...[7, 7, 7].map((reps) => ({ weight: 60, reps })));
  mon.status = 'done';
  const wed = materialize(s, sessionsOn(s, WED, WED)[0]);
  entryFor(wed, 'bank').sets.push({ weight: 60, reps: 8 });
  const t = targetFor(s, 'bank', wed.id);
  assert.deepEqual([t.weight, t.reps, t.last.reps], [60, 8, 7]);
});

test('spontane Übung landet in einer spontanen Einheit des Tages', () => {
  const s = setup();
  const x = spontaneousSession(s, TUE);
  entryFor(x, 'bank').sets.push({ weight: 60, reps: 6 });
  assert.equal(spontaneousSession(s, TUE).id, x.id);
  assert.equal(sessionsOn(s, TUE, TUE).length, 1);
});

test('Wochenzählung: Sätze gesamt gegen Zielsätze', () => {
  const s = setup();
  const mon = materialize(s, sessionsOn(s, MON, FRI)[0]);
  entryFor(mon, 'bank').sets.push(...[7, 7, 7].map((reps) => ({ weight: 60, reps })));
  mon.status = 'done';
  const w = weekStats(s, MON, FRI);
  assert.equal(w.planned, 3);
  assert.equal(w.done, 1);
  assert.equal(w.setsDone, 3);
  assert.equal(w.setsTarget, 9);
});

test('virtuelle Einheit ist über ihre id auffindbar', () => {
  const s = setup();
  const x = sessionsOn(s, FRI, FRI)[0];
  assert.equal(findSession(s, x.id).date, FRI);
});

test('Import: fremde Daten werden abgelehnt', () => {
  assert.throws(() => normalize({ foo: 1 }));
  assert.ok(normalize({ exercises: [], sessions: [] }).workouts);
});

test('geloggte Sätze ohne Abschluss gelten am nächsten Tag als erledigt', () => {
  const s = setup();
  const x = spontaneousSession(s, TUE);
  entryFor(x, 'bank').sets.push({ weight: 60, reps: 6 });
  assert.equal(sessionsOn(s, TUE, TUE)[0].state, 'active');
  assert.equal(sessionsOn(s, TUE, WED)[0].state, 'done');
});
